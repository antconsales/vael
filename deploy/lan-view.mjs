// VAEL - sola visione sulla rete di casa. Un piccolo passacarte davanti al mondo (che ascolta solo su 127.0.0.1):
// lascia passare la pagina, le immagini e il flusso dei fotogrammi; chiude Regia, API e ogni scrittura.
// Niente dipendenze: solo Node. Avvio: vael-lanview.service. Spegnimento: systemctl disable --now vael-lanview
import http from 'node:http'
import net from 'node:net'

const LISTEN_HOST = process.env.LANVIEW_HOST ?? '0.0.0.0'
const LISTEN_PORT = Number(process.env.LANVIEW_PORT ?? 8088)
const UP_HOST = '127.0.0.1'
const UP_PORT = Number(process.env.LANVIEW_UPSTREAM_PORT ?? 8080)
const MAX_VIEWERS = Number(process.env.LANVIEW_MAX ?? 2)
/** solo reti private: se un giorno la porta finisse esposta, da fuori non risponde */
const PRIVATE = /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^::1$/
let viewers = 0

function allowed(req) {
  if (!PRIVATE.test(req.socket.remoteAddress ?? '')) return false
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  const path = (req.url ?? '/').split('?')[0].toLowerCase()
  if (path.includes('..') || path.startsWith('/api') || path.startsWith('/admin')) return false
  return true
}
/** la pagina arriva sempre in sola visione: niente battito dello stream, niente parametri scelti da chi guarda */
function cleanUrl(url) {
  const [path, query = ''] = url.split('?')
  const q = new URLSearchParams(query)
  const out = new URLSearchParams()
  const view = q.get('view')
  if (view === 'portrait' || view === 'landscape') out.set('view', view)
  if (q.get('hud') === '1') out.set('hud', '1')
  if (q.get('audio') === '1') out.set('audio', '1')
  const s = out.toString()
  return path === '/' || path === '/index.html' ? path + (s ? '?' + s : '') : path
}

const server = http.createServer((req, res) => {
  if (!allowed(req)) {
    res.writeHead(403, { 'content-type': 'text/plain' })
    return res.end('view only')
  }
  const up = http.request({ host: UP_HOST, port: UP_PORT, method: req.method, path: cleanUrl(req.url ?? '/'), headers: { host: `${UP_HOST}:${UP_PORT}`, accept: req.headers.accept ?? '*/*', 'accept-encoding': req.headers['accept-encoding'] ?? '' } }, (r) => {
    res.writeHead(r.statusCode ?? 502, r.headers)
    r.pipe(res)
  })
  up.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' })
    res.end('the world is not answering')
  })
  up.end()
})

server.on('upgrade', (req, sock) => {
  const path = (req.url ?? '').split('?')[0]
  if (!PRIVATE.test(req.socket.remoteAddress ?? '') || path !== '/ws' || viewers >= MAX_VIEWERS) {
    sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
    return
  }
  viewers++
  let done = false
  const finish = () => {
    if (done) return
    done = true
    viewers--
    sock.destroy()
    up.destroy()
  }
  const up = net.connect(UP_PORT, UP_HOST, () => {
    // stretta di mano riscritta: Host locale e nessuna Origin, così il mondo la tratta come un renderer locale
    const h = req.headers
    up.write(
      `GET /ws HTTP/1.1\r\nHost: ${UP_HOST}:${UP_PORT}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${h['sec-websocket-key']}\r\nSec-WebSocket-Version: ${h['sec-websocket-version'] ?? '13'}\r\n\r\n`,
    )
    up.pipe(sock)
    // da chi guarda verso il mondo passano solo i telegrammi di controllo (pong, chiusura): mai dati.
    sock.on('data', (buf) => {
      // un telegramma WebSocket: primo byte FIN+opcode. 0x8 chiusura, 0x9 ping, 0xA pong; testo e binario si scartano
      const op = buf[0] & 0x0f
      if (op >= 0x8) up.write(buf)
    })
  })
  up.on('error', finish)
  up.on('close', finish)
  sock.on('error', finish)
  sock.on('close', finish)
})

server.listen(LISTEN_PORT, LISTEN_HOST, () => console.log(`VAEL sola visione su ${LISTEN_HOST}:${LISTEN_PORT} -> ${UP_HOST}:${UP_PORT}, al massimo ${MAX_VIEWERS} spettatori`))
