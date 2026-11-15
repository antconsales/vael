/**
 * Server della biblioteca: l'unica cosa esposta al pubblico (dietro Cloudflare Tunnel).
 * Solo GET/HEAD di file statici, niente elenchi di cartelle, intestazioni di sicurezza strette,
 * limite di richieste per IP con memoria limitata. Non conosce la simulazione né i suoi segreti.
 */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'

const ROOT = resolve(process.env.VAEL_LIBRARY_OUT ?? 'library-site')
const PORT = Number(process.env.VAEL_LIBRARY_PORT ?? 8081)
const HOST = process.env.VAEL_LIBRARY_HOST ?? '127.0.0.1'
/** richieste al minuto per IP */
const RATE = Number(process.env.VAEL_LIBRARY_RATE ?? 240)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
}

export const SECURITY_HEADERS: Record<string, string> = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'cross-origin-opener-policy': 'same-origin',
  'x-frame-options': 'DENY',
}

/** finestra di un minuto per IP; la mappa si svuota a ogni finestra, quindi non cresce */
let window0 = Date.now()
const hits = new Map<string, number>()
function allowed(ip: string): boolean {
  const now = Date.now()
  if (now - window0 > 60_000 || hits.size > 50_000) {
    hits.clear()
    window0 = now
  }
  const n = (hits.get(ip) ?? 0) + 1
  hits.set(ip, n)
  return n <= RATE
}

/** Risolve un percorso richiesto dentro ROOT, o null se esce dalla radice. */
export function safePath(root: string, urlPath: string): string | null {
  let p: string
  try {
    p = decodeURIComponent(urlPath)
  } catch {
    return null
  }
  if (p.includes('\0')) return null
  if (p.endsWith('/')) p += 'index.html'
  const file = normalize(join(root, p))
  return file === root || file.startsWith(root + sep) ? file : null
}

const server = createServer(async (req, res) => {
  // dietro Cloudflare l'IP vero è in cf-connecting-ip; altrimenti quello della connessione
  const ip = String(req.headers['cf-connecting-ip'] ?? req.socket.remoteAddress ?? '?')
  const head = { ...SECURITY_HEADERS }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...head, allow: 'GET, HEAD' }).end()
    return
  }
  if (!allowed(ip)) {
    res.writeHead(429, { ...head, 'retry-after': '60', 'content-type': 'text/plain; charset=utf-8' }).end('too many requests')
    return
  }
  const url = (req.url ?? '/').split('?')[0]
  const file = safePath(ROOT, url)
  const ext = file ? extname(file) : ''
  if (!file || !MIME[ext]) {
    res.writeHead(404, { ...head, 'content-type': 'text/plain; charset=utf-8' }).end('not found')
    return
  }
  try {
    const s = await stat(file)
    if (!s.isFile()) throw new Error('not a file')
    const body = await readFile(file)
    res.writeHead(200, {
      ...head,
      'content-type': MIME[ext],
      'content-length': String(body.length),
      // le pagine cambiano ogni ora; gli asset sono piccoli
      'cache-control': ext === '.html' ? 'public, max-age=300' : 'public, max-age=3600',
      ...(url.startsWith('/data/') ? { 'access-control-allow-origin': '*' } : {}),
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    res.writeHead(404, { ...head, 'content-type': 'text/plain; charset=utf-8' }).end('not found')
  }
})
server.requestTimeout = 10_000
server.headersTimeout = 5_000

if (process.argv[1] && resolve(process.argv[1]).endsWith(join('library', 'serve.js'))) {
  server.listen(PORT, HOST, () => console.log(`biblioteca su http://${HOST}:${PORT} da ${ROOT}`))
}
