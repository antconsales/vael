import type { VegInfo, ClimateInfo, FrameMsg, HouseInfo, HelloMsg, LightInfo, Look, ServerMsg, SimEvent, SpeciesInfo } from '../shared/protocol.js'
import { CREATURE_STRIDE } from '../shared/protocol.js'
import { pickTravel } from '../shared/interest.js'
import { GLYPHS } from '../shared/glyphs.js'
import { buildSprite, drawGaze, makeHalo, type Sprite } from './creature.js'
import { WorldAudio } from './audio.js'
import { Rng } from '../sim/rng.js'
import { mutate, randomGenome } from '../sim/genome.js'
import { decodeMorph } from '../sim/morph.js'
import { setExperiments } from '../sim/experiments.js'

// ------------------------------------------------------------------ parametri
const params = new URLSearchParams(location.search)
const VIEW: 'landscape' | 'portrait' = params.get('view') === 'portrait' ? 'portrait' : 'landscape'
const SHOW_HUD = params.get('hud') !== '0'
const AUTO_AUDIO = params.get('audio') === '1'
const DEBUG = params.get('debug') === '1'
/** F5 (solo per guardare): tutto il mondo generato in una schermata */
const WIDE = params.get('wide') === '1'
/** solo per misurare (?off=mix,veg,...): spegne un pezzo del disegno alla volta, per trovare quale costa */
/** solo per misurare (?prof=1): tempi per pezzo, scritti a schermo. Le somme si azzerano ogni due secondi. */
const PROF = params.get('prof') === '1'
const profT: Record<string, number> = {}
let profFrames = 0
let profWorst = 0
let profSince = 0
let profShown = ''
function tm<T>(name: string, fn: () => T): T {
  if (!PROF) return fn()
  const t = performance.now()
  try {
    return fn()
  } finally {
    profT[name] = (profT[name] ?? 0) + performance.now() - t
  }
}
const OFF = new Set((params.get('off') ?? '').split(',').filter(Boolean))
const NORTH_TEST = params.get('north') === '1'
const LOOK = /^\d+,\d+$/.test(params.get('look') ?? '') ? params.get('look')!.split(',').map(Number) : null

const canvas = document.getElementById('world') as HTMLCanvasElement
const ctx = canvas.getContext('2d', { alpha: false })!
let VW = 0
let VH = 0
// risoluzione interna del disegno (?res=0.6): il browser la ingrandisce a tutto schermo. Sull'HP il
// disegno è tutto su CPU e il costo cresce con i pixel: a 0.6 si disegna circa un terzo dei pixel.
// 14/11: l'orizzontale in onda disegna all'85% (22-34 fps a piena risoluzione, micro scatti nello stream a 30)
const RES_MAX = Math.min(1, Math.max(0.3, Number(params.get('res') ?? (VIEW === 'landscape' ? 0.85 : 1))))
let RES = RES_MAX
// 14/11: il renderer dello stream (?beat=1) regola da solo la risoluzione interna. Lo stream esce a 30 fotogrammi:
// se il disegno resta sotto 28 per 4 s scende di un gradino (fino a 0.5); dopo un periodo tranquillo riprova a salire,
// e ogni discesa raddoppia l'attesa prima del tentativo successivo, così non oscilla. ?autores=0 lo spegne.
const AUTO_RES = params.get('beat') === '1' && params.get('autores') !== '0'
let resLow = 0
let resCalmSince = performance.now()
let resWait = 180_000
function tuneRes(fps: number, now: number): void {
  if (!AUTO_RES || document.hidden) return
  if (fps < 28) {
    resCalmSince = now
    if (++resLow >= 2 && RES > 0.5) {
      RES = Math.max(0.5, RES - 0.1)
      resLow = 0
      resWait = Math.min(resWait * 2, 20 * 60_000)
      resize()
    }
    return
  }
  resLow = 0
  if (RES < RES_MAX && now - resCalmSince > resWait) {
    RES = Math.min(RES_MAX, RES + 0.05)
    resCalmSince = now
    resize()
  }
}
function resize(): void {
  VW = canvas.width = Math.round(window.innerWidth * RES)
  VH = canvas.height = Math.round(window.innerHeight * RES)
}
window.addEventListener('resize', resize)
resize()

// ------------------------------------------------------------------ stato
interface Snap {
  x: number
  y: number
  a: number
  e: number
  f: number
  /** paura e affetto, 0-100 (stati interni veri) */
  fe: number
  af: number
}
let hello: HelloMsg | null = null
const looks = new Map<number, Look>()
const sprites = new Map<number, Sprite>()
let prev = new Map<number, Snap>()
let curr = new Map<number, Snap>()
let currAt = 0
let tick = 0
let dark = 0
let food: number[] = []
let lights: LightInfo[] = []
let species: SpeciesInfo[] = []
let maxGeneration = 0
const generation = new Map<number, number>()
const children = new Map<number, number>()
const feed: { text: string; at: number }[] = []
/** clima, cartelli dei grandi eventi, sottotitoli del narratore */
let climate: ClimateInfo | null = null
let titleCard: { title: string; sub: string; at: number } | null = null

// ------------------------------------------------------------------ genesi (la sequenza d'apertura, una volta sola)
/** stato dal server: fase, secondi di sequenza all'istante `at`, durata totale */
let genesis: { phase: 'waiting' | 'running'; t: number; total: number; at: number } | null = null
/** posto di ogni prima creatura nell'ordine del risveglio */
const genesisIndex = new Map<number, number>()
/** genesi in diretta: istante locale (performance.now) del via automatico, se il server ha un orario; altrimenti null */
let genStartsAt: number | null = null
function syncGenStart(startsIn: number | undefined, now: number): void {
  if (startsIn === undefined) {
    genStartsAt = null
    return
  }
  const at = now + startsIn * 1000
  // si riallinea solo se l'orologio locale si è scostato: i secondi non devono tremare
  if (genStartsAt === null || Math.abs(genStartsAt - at) > 700) genStartsAt = at
}
/** tappe della sequenza, in frazioni della durata: buio, alba, risvegli, consegna */
const GEN_DARK = 0.12
const GEN_DAWN = 0.36
const GEN_WAKE0 = 0.38
const GEN_WAKE1 = 0.8
const GEN_HUD = 0.88
interface GenesisView {
  waiting: boolean
  /** secondi dall'inizio e durata */
  t: number
  total: number
  /** frazione 0..1 */
  u: number
  dark: number
  /** velo nero sopra la valle */
  veil: number
  /** quanta vegetazione è comparsa (onda da sinistra a destra) e quanto sono visibili cibo e frutti */
  plants: number
  things: number
  /** quanto è visibile l'interfaccia */
  hud: number
}
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
function genesisView(now: number): GenesisView | null {
  if (!genesis) return null
  const waiting = genesis.phase === 'waiting'
  const t = waiting ? 0 : genesis.t + (now - genesis.at) / 1000
  const u = clamp01(t / genesis.total)
  return {
    waiting,
    t,
    total: genesis.total,
    u,
    dark: u < GEN_DARK ? 1 : u < GEN_DAWN ? 1 - smooth((u - GEN_DARK) / (GEN_DAWN - GEN_DARK)) : 0,
    veil: 0.62 * (1 - smooth(clamp01((u - GEN_DARK * 0.35) / (GEN_DARK * 0.65)))),
    plants: clamp01((u - GEN_DARK - 0.03) / (GEN_DAWN - 0.05 - GEN_DARK - 0.03)),
    things: clamp01((u - (GEN_DAWN - 0.05)) / 0.05),
    hud: clamp01((u - GEN_HUD) / (0.98 - GEN_HUD)),
  }
}
/** a quale secondo della sequenza si sveglia la creatura `id`, di posto i nell'ordine del server */
function genesisWakeAt(id: number, i: number, total: number): number {
  const w = genPlan?.wake.get(id)
  if (w !== undefined) return w
  return (GEN_WAKE0 + ((GEN_WAKE1 - GEN_WAKE0) * i) / Math.max(1, genesisIndex.size)) * total
}

/**
 * Mondo generato (12/11, dopo la prova sull'HP): 40 creature sparse su 12 schermi, nell'inquadratura ne stanno una
 * o due, quindi restare fermi sul "cuore" mostrava 3-4 risvegli su 40. Ora la telecamera fa una carrellata: parte
 * dal cuore, va ogni volta alla creatura più vicina non ancora vista, si ferma un attimo mentre si sveglia e riparte.
 * Chi entra in campo lungo la strada si sveglia quando compare. Solo regia: durante la genesi le creature sono
 * ferme e il mondo non ne sa nulla. Il piano dipende solo dalle posizioni: chi apre la pagina a metà vede lo stesso.
 */
interface GenStop {
  x: number
  y: number
  /** secondo della sequenza in cui la telecamera arriva qui, e quanto dura il viaggio per arrivarci */
  arrive: number
  travel: number
}
let genPlan: { stops: GenStop[]; wake: Map<number, number> } | null = null
/** sosta su ogni creatura mentre si sveglia, velocità massima della carrellata (px del mondo al secondo) */
const GEN_PAUSE = 1.3
const GEN_SPEED = 260
/** zoom della telecamera durante i risvegli (verticale) */
const GEN_ZOOM_P = 1.05

function buildGenPlan(total: number, vw: number, vh: number): void {
  const pts: { id: number; x: number; y: number }[] = []
  let heart = -1
  for (const [id, i] of genesisIndex) {
    const s = curr.get(id)
    if (!s) return // si aspetta di avere tutte le posizioni
    pts.push({ id, x: s.x, y: s.y })
    if (i === 0) heart = id
  }
  const w0 = GEN_WAKE0 * total
  const w1 = GEN_WAKE1 * total
  let cur = pts.find((p) => p.id === heart) ?? pts[0]
  const left = new Set(pts.map((p) => p.id))
  left.delete(cur.id)
  const stops: GenStop[] = [{ x: cur.x, y: cur.y, arrive: w0, travel: 0 }]
  const wake = new Map<number, number>([[cur.id, w0 + 0.4]])
  while (left.size) {
    let next: (typeof pts)[number] | null = null
    let nd = Infinity
    for (const p of pts) {
      if (!left.has(p.id)) continue
      const d = Math.hypot(p.x - cur.x, p.y - cur.y)
      if (d < nd) {
        nd = d
        next = p
      }
    }
    if (!next) break
    // viaggio con partenza e arrivo dolci: circa una volta e mezza il tempo a velocità piena
    const travel = Math.max(1.4, (1.5 * nd) / GEN_SPEED)
    const arrive = stops[stops.length - 1].arrive + GEN_PAUSE + travel
    if (arrive > w1) break
    stops.push({ x: next.x, y: next.y, arrive, travel })
    // si sveglia un attimo prima che la telecamera arrivi: la si vede comparire al centro
    wake.set(next.id, arrive - 0.5)
    left.delete(next.id)
    cur = next
  }
  genPlan = { stops, wake }
  // gli altri: si svegliano quando entrano in campo lungo la strada, o fuori campo se non ci entrano mai
  const unseen: number[] = []
  for (const p of pts) {
    if (wake.has(p.id)) continue
    let at = -1
    for (let t = w0; t <= w1 && at < 0; t += 0.1) {
      const c = genCamAt(t)
      if (Math.abs(p.x - c.x) < vw * 0.45 && Math.abs(p.y - c.y) < vh * 0.42) at = t
    }
    if (at >= 0) wake.set(p.id, at + 0.6)
    else unseen.push(p.id)
  }
  unseen.forEach((id, j) => wake.set(id, w0 + ((w1 - w0) * (j + 0.5)) / unseen.length))
}
/** dove guarda la carrellata al secondo t della sequenza */
function genCamAt(t: number): { x: number; y: number } {
  const st = genPlan!.stops
  let k = 0
  while (k + 1 < st.length && st[k + 1].arrive <= t) k++
  const a = st[k]
  const b = st[k + 1]
  if (!b) return a
  const dep = b.arrive - b.travel
  if (t <= dep) return a
  const f = smooth(clamp01((t - dep) / b.travel))
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
}
/** moltiplicatore di opacità per cibo e frutti (1 fuori dalla genesi) */
let thingsFade = 1
/** true mentre l'interfaccia è disegnata in dissolvenza dalla genesi: titoli e sottotitoli li disegna la genesi */
let genesisHud = false
let narration: { text: string; at: number } | null = null
const rain: { x: number; y: number; s: number }[] = []
const rings: { x: number; y: number; at: number; hue: number }[] = []
/** mondo materiale: oggetti liberi, frutti, nidi (ogni secondo), Ombre (ogni tick) */
let items: number[] = []
let fruits: number[] = []
let nests: number[] = []
let preds: number[] = []
/** Prowlers: predatori di giorno */
let prowls: number[] = []
/** predatori addormentati fuori orario [x, y, taglia*100, tipo] */
let sleepers: number[] = []
let prevProwls: number[] = []
let houses: HouseInfo[] = []
let prevPreds: number[] = []
/** vignette: rare, sempre legate a un evento vero */
type BubbleKind = 'heart' | 'alarm' | 'star' | 'hurt'
const bubbles: { id: number; kind: BubbleKind; at: number }[] = []
const bubbleCooldown = new Map<number, number>()
/** nascite (id -> istante) e morti visibili: animelle che salgono, fiori che restano un minuto */
const born = new Map<number, number>()
const ghosts: { x: number; y: number; sp: Sprite; face: number; k: number; at: number; predator: boolean }[] = []
const memorials: { x: number; y: number; at: number; hue: number }[] = []
/** frasi: ultime note di chi parla, mostrate come glifi */
const phrases = new Map<number, { notes: number[]; at: number }>()

/** dipinti caricati, per pannello (notte e giorno; gli specchiati sono già capovolti) */
type Pic = HTMLCanvasElement | HTMLImageElement
const panelPics: { night: Pic | null; day: Pic | null }[] = []
const haloFood = makeHalo(64, '255,226,150')
const haloLotus = makeHalo(64, '255,170,210')
const haloBody = makeHalo(96, '255,214,170')
let vignette: HTMLCanvasElement | null = null

const audio = new WorldAudio()
const audioHint = document.getElementById('audio-hint')!
if (AUTO_AUDIO) void audio.resume()
function tryAudio(): void {
  void audio.resume().then(() => audioHint.classList.add('hidden'))
}
window.addEventListener('pointerdown', tryAudio)
window.addEventListener('keydown', tryAudio)
setInterval(() => audioHint.classList.toggle('hidden', audio.running || AUTO_AUDIO), 1000)

// ------------------------------------------------------------------ rete
/** dal momento in cui il mondo non risponde (null = collegato); e se il server è in attesa */
let offlineSince: number | null = performance.now()
let standby = false
let sock: WebSocket | null = null
function connect(): void {
  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
  sock = ws
  ws.onmessage = (ev) => tm('messaggi', () => onMessage(JSON.parse(ev.data) as ServerMsg))
  ws.onclose = () => {
    if (offlineSince === null) offlineSince = performance.now()
    setTimeout(connect, 2000)
  }
}
/** ?sheet=1: tavola di prova dei corpi generativi (24 creature casuali, più mutate verso destra), senza mondo */
const SHEET = params.get('sheet') === '1'
function drawSheet(): void {
  setExperiments({ bodyGen: true, body: true, ecology: true } as never)
  const rng = new Rng(Number(params.get('seed') ?? 7))
  const n = 24
  const cols = 6
  const cell = 170
  canvas.width = cols * cell
  canvas.height = Math.ceil(n / cols) * cell
  ctx.fillStyle = '#23234a'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < n; i++) {
    const g = randomGenome(rng)
    const steps = (i % cols) * 8
    for (let k = 0; k < steps; k++) mutate(rng, g)
    const look: Look = { id: i + 1, body: Array.from(g.body), name: '', species: 0, generation: 0, morph: Array.from(g.morph!) }
    const sp = buildSprite(look)
    const x = (i % cols) * cell + cell / 2
    const y = Math.floor(i / cols) * cell + cell * 0.6
    const k = 2.4 / sp.scale
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    for (let j = 0; j < sp.legs.length; j++) {
      const img = sp.legSprites?.[j] ?? sp.leg
      if (img) ctx.drawImage(img, sp.legs[j].x - img.width / 2, sp.legs[j].y, img.width, img.height)
    }
    ctx.drawImage(sp.awake, -sp.half, -sp.half)
    ctx.restore()
    ctx.fillStyle = '#fff'
    ctx.font = '11px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(decodeMorph(look.morph!).signature, x, y + cell * 0.36)
  }
}
if (SHEET) drawSheet()
else connect()

// battito del renderer dello stream (?beat=1): il server lo espone in /api/health e il supervisore
// dello stream riavvia tutto se tace. Lo manda il ciclo di disegno, quindi un renderer bloccato tace.
let lastBeatAt = 0
function beat(now: number): void {
  if (params.get('beat') !== '1' || now - lastBeatAt < 10_000) return
  lastBeatAt = now
  if (sock?.readyState === WebSocket.OPEN) sock.send(JSON.stringify({ type: 'beat', view: VIEW, fps: Math.round(fpsAvg) }))
}

// Il renderer dello stream si ricarica da solo ogni N ore (?reload=6): le sessioni di settimane
// di un browser accumulano memoria. Il mondo vive nel server, quindi ricaricare non perde nulla.
const RELOAD_H = Number(params.get('reload') ?? 0)
if (RELOAD_H > 0) setTimeout(() => softReload(), RELOAD_H * 3_600_000)

// Passaggio morbido (14/11, correzioni a diretta accesa): una ricarica della pagina non è più un taglio.
// Prima di ricaricare lo schermo sfuma nel buio della notte e il suono si abbassa; la pagina nuova
// parte dal buio e riapre in dissolvenza appena arriva il primo fotogramma del mondo.
const PASS_OUT_MS = 1600
const PASS_IN_MS = 1800
let passOutAt: number | null = null
let passInAt: number | null = null
audio.fadeTo(0, 0.05)
function softReload(): void {
  if (passOutAt !== null) return
  passOutAt = performance.now()
  audio.fadeTo(0, PASS_OUT_MS / 1000)
  setTimeout(() => location.reload(), PASS_OUT_MS + 200)
}
function startPassIn(): void {
  if (passInAt !== null) return
  passInAt = performance.now()
  audio.fadeTo(1, PASS_IN_MS / 1000)
}
// se il mondo non risponde, la pagina di cortesia deve vedersi lo stesso: dopo 4 s si apre comunque
setTimeout(startPassIn, 4000)
/** quanto è coperto lo schermo dal buio del passaggio, 0..1 */
function passVeil(now: number): number {
  if (passOutAt !== null) return Math.min(1, (now - passOutAt) / PASS_OUT_MS)
  if (passInAt === null) return 1
  const k = Math.min(1, (now - passInAt) / PASS_IN_MS)
  return 1 - k * k * (3 - 2 * k)
}

// --- P5: vegetazione viva, disegnata una volta ogni aggiornamento su un livello a parte
/** macchie morbide (gradiente radiale) per la vegetazione, create una volta */
function softSprite(rgb: string): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, `rgba(${rgb},0.55)`)
  gr.addColorStop(0.55, `rgba(${rgb},0.3)`)
  gr.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = gr
  g.fillRect(0, 0, 64, 64)
  return c
}
const SOFT = { bare: softSprite('150,128,96'), lush: softSprite('120,220,140'), path: softSprite('226,206,170'), ash: softSprite('40,34,40') }
let vegLayer: HTMLCanvasElement | null = null
/** F5: dove sta nel mondo l'angolo in alto a sinistra dello strato della vegetazione (nei mondi grandi copre solo la zona guardata) */
let vegOX = 0
let vegOY = 0
/**
 * P5b: ogni pianta disegnata com'è: ciuffi d'erba (fili o fronde secondo la forma), alghe in acqua,
 * cespugli da bacche con i lobi del loro colore e le bacche. Tinta e forma sono geni: due piante
 * diverse si vedono diverse. Ordinate per y, così quelle davanti coprono quelle dietro.
 */
/** La fascia del masso dipinto sotto la base del poligono (fino a 22 unità): lì non si disegna vegetazione. */
function onRockApron(g: CanvasRenderingContext2D, x: number, y: number): boolean {
  for (const r of rockLayers) {
    if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.base + 22) continue
    if (g.isPointInPath(r.path, x - vegOX, Math.min(y, r.base - 1) - vegOY)) return true
  }
  return false
}

/**
 * F5: la pianta cadrebbe sul piede di un pezzo dipinto (fungo, albero, felce, ninfea...)? Lì non si disegna:
 * altrimenti erba e bacche spuntano sopra o attraverso il dipinto. La pianta esiste comunque nel mondo.
 */
function onDecorFoot(x: number, y: number, water: boolean): boolean {
  for (const d of decorNear) {
    const onWater = d.kit.startsWith('ninfea') || d.kit === 'foglie-acqua'
    if (onWater !== water) continue
    // impronta a terra: un'ellisse larga quanto il pezzo, un po' più lunga verso chi guarda
    // i pezzi grandi (colline, alberi) hanno il piede stretto rispetto alla chioma: si libera meno terra
    const big = d.w > 300
    const rx = d.w * (onWater ? 0.5 : big ? 0.36 : 0.46)
    const dx = (x - d.x) / rx
    if (dx > 1 || dx < -1) continue
    const cy = onWater ? d.y - d.w * 0.05 : d.y + d.w * 0.02
    const ry = d.w * (onWater ? 0.34 : y < cy ? (big ? 0.18 : 0.3) : big ? 0.07 : 0.16)
    const dy = (y - cy) / ry
    if (dx * dx + dy * dy < 1) return true
  }
  return false
}
/** i pezzi dipinti dentro la zona della vegetazione che si sta ridisegnando */
let decorNear: GenDecor[] = []

function drawPlantsLayer(g: CanvasRenderingContext2D, raw: string): void {
  const n = Math.floor(raw.length / 8)
  const order: number[] = []
  for (let i = 0; i < n; i++) order.push(i)
  const py = (i: number) => (raw.charCodeAt(i * 8 + 2) << 8) | raw.charCodeAt(i * 8 + 3)
  order.sort((a, b) => py(a) - py(b))
  for (const i of order) {
    const o = i * 8
    const x = (raw.charCodeAt(o) << 8) | raw.charCodeAt(o + 1)
    const y = py(i)
    const size = raw.charCodeAt(o + 4) / 255
    const hue01 = raw.charCodeAt(o + 5) / 255
    const shape = raw.charCodeAt(o + 6) / 255
    const flags = raw.charCodeAt(o + 7)
    const fruit = (flags & 1) === 1
    const water = (flags & 2) === 2
    const defense = (flags >> 2) / 63
    if (size < 0.08) continue
    if (onRockApron(g, x, y) || onDecorFoot(x, y, water)) continue
    const h = 5 + size * 15
    if (water) {
      if (drawPlantKit(g, 'alga', x, y, 11 + size * 17, hue01)) continue
      // alghe: fili blu-verdi che ondeggiano
      const hue = 165 + hue01 * 40
      g.strokeStyle = `hsla(${hue},55%,62%,0.7)`
      g.lineWidth = 1.2
      g.lineCap = 'round'
      for (let k = -1; k <= 1; k++) {
        g.beginPath()
        g.moveTo(x + k * 2.2, y + 2)
        g.quadraticCurveTo(x + k * 3.5, y - h * 0.5, x + k * 1.5, y - h)
        g.stroke()
      }
      continue
    }
    if (fruit) {
      // acerbo: cespuglietto senza bacche; maturo: con le bacche
      if (drawPlantKit(g, size > 0.35 ? 'bacche' : 'cespuglio-3', x, y + 3, (3 + size * 8) * 3.3, hue01)) continue
      const r = 3 + size * 8
      const hue = 100 + hue01 * 80
      g.fillStyle = 'rgba(20,30,60,0.22)'
      g.beginPath()
      g.ellipse(x, y + r * 0.6, r * 1.5, r * 0.5, 0, 0, Math.PI * 2)
      g.fill()
      const lobes: [number, number, number][] = [
        [-r * 0.65, 0, r * 0.8],
        [r * 0.65, 0.1 * r, r * 0.75],
        [0, -r * 0.4, r * 0.95],
      ]
      for (const [dx, dy, rr] of lobes) {
        const gr = g.createRadialGradient(x + dx - rr * 0.3, y + dy - rr * 0.4, rr * 0.1, x + dx, y + dy, rr)
        gr.addColorStop(0, `hsl(${hue},60%,82%)`)
        gr.addColorStop(0.6, `hsl(${hue},50%,58%)`)
        gr.addColorStop(1, `hsl(${hue},45%,40%)`)
        g.fillStyle = gr
        g.beginPath()
        g.arc(x + dx, y + dy, rr, 0, Math.PI * 2)
        g.fill()
      }
      // spine se la pianta si difende
      if (defense > 0.5) {
        g.strokeStyle = `hsla(${hue},30%,25%,0.7)`
        g.lineWidth = 0.9
        for (let k = 0; k < 5; k++) {
          const a = -Math.PI * 0.9 + k * 0.45
          g.beginPath()
          g.moveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.8)
          g.lineTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.2)
          g.stroke()
        }
      }
      // bacche: rosa, più scure se la pianta è dolce e matura
      if (size > 0.35) {
        g.fillStyle = '#ff5fa8'
        for (let k = 0; k < 2 + Math.round(size * 3); k++) {
          const a = k * 2.1 + hue01 * 6
          g.beginPath()
          g.arc(x + Math.cos(a) * r * 0.6, y - r * 0.2 + Math.sin(a) * r * 0.45, 1.3 + size, 0, Math.PI * 2)
          g.fill()
        }
      }
      continue
    }
    if (drawPlantKit(g, 'erba', x, y, 12 + size * 20, hue01)) continue
    // erba: fili sottili (forma bassa) o fronde larghe (forma alta), nel verde della pianta
    const hue = 85 + hue01 * 70
    const light = 48 + size * 16
    if (shape < 0.5) {
      // ciuffo: fili che si aprono a ventaglio, più scuri alla base
      const blades = 3 + Math.round(size * 4)
      for (let k = 0; k < blades; k++) {
        const t = k / (blades - 1) - 0.5
        const gr = g.createLinearGradient(x, y, x, y - h)
        gr.addColorStop(0, `hsla(${hue},50%,${light - 14}%,0.9)`)
        gr.addColorStop(1, `hsla(${hue},60%,${light + 10}%,0.85)`)
        g.strokeStyle = gr
        g.lineWidth = 1.2 + size * 1.4
        g.lineCap = 'round'
        const bend = (0.6 + 0.4 * Math.abs(t)) * (1 - Math.abs(t) * 0.5)
        g.beginPath()
        g.moveTo(x + t * 4, y + 1)
        g.quadraticCurveTo(x + t * 12, y - h * 0.55 * bend, x + t * 16, y - h * bend)
        g.stroke()
      }
    } else {
      // fronde larghe, tre foglie a ventaglio con la nervatura chiara
      for (let k = -1; k <= 1; k++) {
        g.fillStyle = `hsla(${hue},50%,${light + k * 4}%,0.88)`
        g.beginPath()
        g.ellipse(x + k * 4.5, y - h * 0.45, 3 + size * 3, h * 0.55, k * 0.55, 0, Math.PI * 2)
        g.fill()
        g.strokeStyle = `hsla(${hue},40%,${light + 22}%,0.6)`
        g.lineWidth = 0.8
        g.beginPath()
        g.moveTo(x + k * 2, y)
        g.lineTo(x + k * 6, y - h * 0.9)
        g.stroke()
      }
    }
    if (defense > 0.5) {
      g.strokeStyle = `hsla(${hue},30%,30%,0.6)`
      g.lineWidth = 0.8
      g.beginPath()
      g.moveTo(x - 3, y - h * 0.3)
      g.lineTo(x - 5, y - h * 0.6)
      g.moveTo(x + 3, y - h * 0.3)
      g.lineTo(x + 5, y - h * 0.6)
      g.stroke()
    }
  }
}

function buildVeg(info: VegInfo | undefined): void {
  if (!info || !hello) return
  const raw = atob(info.data)
  const cs = info.cell
  // F5: uno strato grande quanto la zona ricevuta (tutto il mondo solo nei mondi piccoli)
  const zone = info.x0 !== undefined
  const W = zone ? info.cols * cs : hello.width
  const H = zone ? info.rows * cs : hello.height
  vegOX = info.x0 ?? 0
  vegOY = info.y0 ?? 0
  if (!vegLayer || vegLayer.width !== W || vegLayer.height !== H) {
    vegLayer = document.createElement('canvas')
    vegLayer.width = W
    vegLayer.height = H
  }
  const g = vegLayer.getContext('2d')!
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, W, H)
  // da qui si disegna in unità mondo
  g.setTransform(1, 0, 0, 1, -vegOX, -vegOY)
  // macchie sfumate già pronte (niente filtri di sfocatura: costano GPU a ogni ridisegno)
  const blob = (sprite: HTMLCanvasElement, x: number, y: number, r: number, a: number) => {
    g.globalAlpha = Math.min(1, a)
    g.drawImage(sprite, x - r, y - r, r * 2, r * 2)
  }
  for (let i = 0; i < info.cols * info.rows; i++) {
    const green = raw.charCodeAt(i * 4) / 255
    const wear = raw.charCodeAt(i * 4 + 2) / 255
    const ash = raw.charCodeAt(i * 4 + 3) / 255
    const x = vegOX + (i % info.cols) * cs + cs / 2
    const y = vegOY + Math.floor(i / info.cols) * cs + cs / 2
    if (y < (hello.minY ?? 0)) continue
    // prato spogliato dal pascolo: terra nuda color sabbia; prato rigoglioso: un velo verde vivo
    if (green < 0.35) blob(SOFT.bare, x, y, cs * 1.1, (0.35 - green) * 1.6)
    else if (green > 0.8) blob(SOFT.lush, x, y, cs * 1.0, (green - 0.8) * 1.6)
    // sentieri: dove si cammina spesso resta una traccia chiara
    if (wear > 0.2) blob(SOFT.path, x, y, cs * 0.75, (wear - 0.2) * 1.3)
    // cenere dopo un incendio
    if (ash > 0.05) blob(SOFT.ash, x, y, cs * 1.15, ash * 0.9)
    // F5: dove la cenere è fresca restano ceppi e arbusti bruciati (una cella su cinque, sempre le stesse)
    if (ash > 0.3 && hello.regions && (Math.imul(i, 2654435761) >>> 0) % 5 === 0) {
      const img = kit.get((Math.imul(i, 40503) >>> 0) % 2 ? 'ceppo-bruciato' : 'arbusto-bruciato')
      if (img) {
        const w = 30 + ((Math.imul(i, 9781) >>> 0) % 12)
        g.globalAlpha = Math.min(1, ash * 1.6)
        g.drawImage(img, x - w / 2, y + 6 - (w * img.height) / img.width, w, (w * img.height) / img.width)
      }
    }
  }
  g.globalAlpha = 1
  // P5b: piante individuali (al posto delle celle), se il mondo le ha
  if (info.plants) {
    decorNear = hello.regions ? terrainDecor.filter((d) => d.x > vegOX - 300 && d.x < vegOX + W + 300 && d.y > vegOY - 300 && d.y < vegOY + H + 300) : []
    drawPlantsLayer(g, atob(info.plants))
    return
  }
  // cespugli da bacche: macchie tonde con bacche rosa (non sfocate)
  for (let i = 0; i < info.cols * info.rows; i++) {
    const shrub = raw.charCodeAt(i * 4 + 1) / 255
    if (shrub < 0.2) continue
    const x = vegOX + (i % info.cols) * cs + cs / 2 + (((i * 37) % 11) - 5)
    const y = vegOY + Math.floor(i / info.cols) * cs + cs / 2 + (((i * 53) % 9) - 4)
    const r = 4 + shrub * 7
    // ombra morbida
    g.fillStyle = 'rgba(20,30,60,0.22)'
    g.beginPath()
    g.ellipse(x, y + r * 0.7, r * 1.6, r * 0.55, 0, 0, Math.PI * 2)
    g.fill()
    // tre lobi pastello, più chiari in alto (luce dall'alto come nel dipinto)
    const lobes: [number, number, number][] = [
      [-r * 0.7, 0, r * 0.85],
      [r * 0.7, 0.1 * r, r * 0.8],
      [0, -r * 0.45, r],
    ]
    for (const [dx, dy, rr] of lobes) {
      const gr = g.createRadialGradient(x + dx - rr * 0.3, y + dy - rr * 0.4, rr * 0.1, x + dx, y + dy, rr)
      gr.addColorStop(0, '#a6f0cf')
      gr.addColorStop(0.6, '#5cc4a3')
      gr.addColorStop(1, '#3b8f86')
      g.fillStyle = gr
      g.beginPath()
      g.arc(x + dx, y + dy, rr, 0, Math.PI * 2)
      g.fill()
    }
    if (shrub > 0.45) {
      for (let b = 0; b < 3 + Math.round(shrub * 3); b++) {
        const a = (b * 2.4 + i) % (Math.PI * 2)
        const bx = x + Math.cos(a) * r * 0.8
        const by = y - r * 0.2 + Math.sin(a) * r * 0.55
        g.fillStyle = '#ff6fae'
        g.beginPath()
        g.arc(bx, by, 1.8, 0, Math.PI * 2)
        g.fill()
        g.fillStyle = 'rgba(255,255,255,0.85)'
        g.beginPath()
        g.arc(bx - 0.6, by - 0.6, 0.6, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}

// ------------------------------------------------------------------ F6: il cielo per regioni
/** nuvole, suolo e pioggia per cella: `to` è l'ultimo valore arrivato, `cur` quello disegnato, che lo insegue piano */
let sky: { cols: number; rows: number; cell: number; to: Float32Array; cur: Float32Array; wx: number; wy: number } | null = null
/** quanto hanno camminato le nuvole da quando guardiamo (unità mondo): le fa scorrere fra un aggiornamento e l'altro */
let skyDriftX = 0
let skyDriftY = 0
let skyAt0 = 0
/** fulmini recenti: il lampo dura un attimo, il segno a terra resta mezzo minuto */
const strikes: { x: number; y: number; at: number; water?: boolean }[] = []
/** dove può comparire una pozzanghera in ogni cella (calcolato una volta: mai in acqua, mai su un masso) */
const puddleSpots = new Map<number, { x: number; y: number; w: number; flip: boolean }[]>()
const SKY_TEST = params.get('testsky') === '1' || params.get('testsky') === '2'
/** ?testsky=2: lo stesso fronte finto, ma d'inverno: nevica e la neve resta */
const SKY_TEST_SNOW = params.get('testsky') === '2'

function hash2(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b)) | 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

function setSky(info: { cols: number; rows: number; cell: number; data: string; wind: [number, number] }): void {
  const n = info.cols * info.rows
  const raw = atob(info.data)
  if (!sky || sky.to.length !== n * 4) sky = { cols: info.cols, rows: info.rows, cell: info.cell, to: new Float32Array(n * 4), cur: new Float32Array(n * 4), wx: 0, wy: 0 }
  const first = sky.cur.every((x) => x === 0)
  // l'ultimo strato (neve) manca nei mondi salvati prima del gelo: resta a zero
  for (let i = 0; i < n * 4; i++) sky.to[i] = i < raw.length ? raw.charCodeAt(i) / 255 : 0
  if (first) sky.cur.set(sky.to)
  // lo stesso passo che il mondo usa per spostare le nuvole (14 unità al secondo a vento pieno)
  const sp = (info.wind[1] / 100) * 14
  sky.wx = Math.cos(info.wind[0] / 100) * sp
  sky.wy = Math.sin(info.wind[0] / 100) * sp
}

/** solo per guardare (?testsky=1): un fronte finto che attraversa la vista, con pioggia e un fulmine ogni tanto; non tocca il mondo */
function fakeSky(now: number): void {
  if (!hello?.regions) return
  const g = hello.regions
  const n = g.cols * g.rows
  if (!sky) sky = { cols: g.cols, rows: g.rows, cell: g.cell, to: new Float32Array(n * 4), cur: new Float32Array(n * 4), wx: 9, wy: 3 }
  const t = now / 1000
  for (let k = 0; k < n; k++) {
    const i = k % g.cols
    const j = (k - i) / g.cols
    const front = 0.5 + 0.5 * Math.sin(i * 0.9 + j * 0.5 - t * 0.12)
    const c = Math.min(1, 0.15 + 0.95 * front * front)
    sky.to[k] = c
    sky.to[2 * n + k] = c > 0.55 ? Math.min(1, (c - 0.55) * 2) : 0
    sky.to[n + k] = Math.min(1, c * 1.25)
    if (SKY_TEST_SNOW) {
      sky.to[n + k] = 0.3
      sky.to[3 * n + k] = Math.min(1, 0.25 + front * 1.1)
    }
  }
  if (strikes.length === 0 || now - strikes[strikes.length - 1].at > 9000) {
    strikes.push({ x: camX + 240 * Math.sin(t), y: camY + 120 * Math.cos(t * 1.3), at: now })
    audio.thunder(0.8, Math.sin(t) * 0.3, 0.35)
  }
}

function stepSky(now: number): void {
  if (SKY_TEST) fakeSky(now)
  if (!sky) return
  const dt = Math.min(0.2, Math.max(0, (now - skyAt0) / 1000))
  skyAt0 = now
  // il suono del clima segue il centro della scena
  audio.setWeather(skyAt(2, camX, camY), Math.hypot(sky.wx, sky.wy) / 14)
  skyDriftX += sky.wx * dt
  skyDriftY += sky.wy * dt
  const k = Math.min(1, dt * 1.5)
  for (let i = 0; i < sky.cur.length; i++) sky.cur[i] += (sky.to[i] - sky.cur[i]) * k
}

/** Il tempo che fa al centro della scena, in una parola (per l'etichetta in alto). */
function localWeather(): string {
  const r = skyAt(2, camX, camY)
  const snow = skyAt(3, camX, camY)
  const cl = skyAt(0, camX, camY)
  if (r > 0.05) return snow > 0.25 ? 'snowing' : cl > 0.8 ? 'storm' : 'raining'
  if (snow > 0.3) return 'snow on the ground'
  return cl > 0.5 ? 'overcast' : cl > 0.3 ? 'cloudy' : 'clear'
}

/** valore di uno strato (0 nuvole, 1 suolo, 2 pioggia, 3 neve) in un punto del mondo, sfumato fra le celle */
function skyAt(layer: number, x: number, y: number): number {
  const s = sky!
  const fx = Math.min(s.cols - 1, Math.max(0, x / s.cell - 0.5))
  const fy = Math.min(s.rows - 1, Math.max(0, y / s.cell - 0.5))
  const i0 = Math.floor(fx)
  const j0 = Math.floor(fy)
  const i1 = Math.min(s.cols - 1, i0 + 1)
  const j1 = Math.min(s.rows - 1, j0 + 1)
  const u = fx - i0
  const w = fy - j0
  const o = layer * s.cols * s.rows
  const a = s.cur
  return (a[o + j0 * s.cols + i0] * (1 - u) + a[o + j0 * s.cols + i1] * u) * (1 - w) + (a[o + j1 * s.cols + i0] * (1 - u) + a[o + j1 * s.cols + i1] * u) * w
}

let snowMask: HTMLCanvasElement | null = null
/** il manto di neve della zona già dipinta (stessa zona e stessa scala del suolo), e dove sta nel mondo */
let snowCv: HTMLCanvasElement | null = null
let snowZone = { x: 0, y: 0, w: 0, h: 0 }
/** c'è neve nella zona dipinta (il manto è pronto in snowCv) */
let snowOn = false
let snowSig = -1
let snowSigAt = 0

/** un numero che cambia quando la neve nella zona cambia abbastanza da vedersi */
function snowSignature(z: { x: number; y: number; w: number; h: number }): number {
  if (!sky) return 0
  const s = sky
  const n = s.cols * s.rows
  const i0 = Math.max(0, Math.floor(z.x / s.cell) - 1)
  const i1 = Math.min(s.cols - 1, Math.floor((z.x + z.w) / s.cell) + 1)
  const j0 = Math.max(0, Math.floor(z.y / s.cell) - 1)
  const j1 = Math.min(s.rows - 1, Math.floor((z.y + z.h) / s.cell) + 1)
  let sig = 0
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) sig += Math.round(s.cur[3 * n + j * s.cols + i] * 12)
  return sig
}

/**
 * Manto di neve: il suolo dipinto di neve, ritagliato con una maschera sfumata presa dallo strato della neve.
 * Si dipinge insieme al suolo, su una tela a parte, solo quando serve: rifarlo a ogni fotogramma sull'HP costava
 * da 3 a 4 secondi ogni dieci, con fotogrammi fermi per secondi (misurato il 12/11).
 */
function paintSnow(z: { x: number; y: number; w: number; h: number; s: number }, W: number, H: number): void {
  snowOn = false
  snowZone = { x: z.x, y: z.y, w: z.w, h: z.h }
  if (!sky) return
  const neve = patternOf('suolo-neve')
  if (!neve) return
  if (snowSignature(z) === 0) return
  const s = sky
  const n = s.cols * s.rows
  if (!snowMask || snowMask.width !== s.cols || snowMask.height !== s.rows) {
    snowMask = document.createElement('canvas')
    snowMask.width = s.cols
    snowMask.height = s.rows
  }
  const mc = snowMask.getContext('2d')!
  const img = mc.createImageData(s.cols, s.rows)
  for (let k = 0; k < n; k++) {
    img.data[k * 4] = img.data[k * 4 + 1] = img.data[k * 4 + 2] = 255
    // un velo di brina già con poca neve, coperta piena oltre la metà
    img.data[k * 4 + 3] = Math.round(255 * Math.min(1, s.cur[3 * n + k] * 1.9) * 0.92)
  }
  mc.putImageData(img, 0, 0)
  if (!snowCv || snowCv.width !== W || snowCv.height !== H) {
    snowCv = document.createElement('canvas')
    snowCv.width = W
    snowCv.height = H
  }
  const m = snowCv.getContext('2d')!
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.globalCompositeOperation = 'source-over'
  m.clearRect(0, 0, W, H)
  m.setTransform(z.s, 0, 0, z.s, -z.x * z.s, -z.y * z.s)
  m.fillStyle = neve
  m.fillRect(z.x, z.y, z.w, z.h)
  m.setTransform(1, 0, 0, 1, 0, 0)
  m.globalCompositeOperation = 'destination-in'
  m.imageSmoothingEnabled = true
  m.drawImage(snowMask, z.x / s.cell, z.y / s.cell, z.w / s.cell, z.h / s.cell, 0, 0, W, H)
  m.globalCompositeOperation = 'source-over'
  snowOn = true
}

/** ingombro [x0, y0, x1, y1] di ogni lago, largo abbastanza da valere anche mentre la riva si sposta */
let waterBoxSrc: number[][] | null = null
let waterBoxList: number[][] = []
function waterBoxes(): number[][] {
  if (!hello) return []
  if (waterBoxSrc !== hello.water) {
    waterBoxSrc = hello.water
    waterBoxList = hello.water.map((p) => {
      let x0 = Infinity
      let y0 = Infinity
      let x1 = -Infinity
      let y1 = -Infinity
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i])
        x1 = Math.max(x1, p[i])
        y0 = Math.min(y0, p[i + 1])
        y1 = Math.max(y1, p[i + 1])
      }
      // un terzo di margine: i laghi crescono fino a 1,3 volte
      const mx = (x1 - x0) * 0.2
      const my = (y1 - y0) * 0.2
      return [x0 - mx, y0 - my, x1 + mx, y1 + my]
    })
  }
  return waterBoxList
}

/** centro di ogni lago disegnato, per sapere se sopra c'è gelo */
const waterCenters = new WeakMap<Path2D, [number, number]>()
function waterCenter(p: Path2D): [number, number] | undefined {
  let c = waterCenters.get(p)
  if (!c && terrainPaths && hello) {
    terrainPaths.water.forEach((q, k) => {
      const poly = hello!.water[k]
      let x = 0
      let y = 0
      for (let i = 0; i < poly.length; i += 2) {
        x += poly[i]
        y += poly[i + 1]
      }
      waterCenters.set(q, [x / (poly.length / 2), y / (poly.length / 2)])
    })
    c = waterCenters.get(p)
  }
  return c
}

/** Pozzanghere dove il suolo è zuppo: crescono e si ritirano con l'acqua nel terreno. Solo disegno. */
function drawPuddles(v: { x: number; y: number; w: number; h: number }): void {
  if (!sky || !terrainPaths || !kit.has('pozza')) return
  const s = sky
  const i0 = Math.max(0, Math.floor(v.x / s.cell))
  const i1 = Math.min(s.cols - 1, Math.floor((v.x + v.w) / s.cell))
  const j0 = Math.max(0, Math.floor(v.y / s.cell))
  const j1 = Math.min(s.rows - 1, Math.floor((v.y + v.h) / s.cell))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const k = j * s.cols + i
      let spots = puddleSpots.get(k)
      if (!spots) {
        spots = []
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        for (let q = 0; q < 3; q++) {
          const x = (i + 0.12 + 0.76 * hash2(k * 7 + q, 11)) * s.cell
          const y = (j + 0.12 + 0.76 * hash2(k * 7 + q, 23)) * s.cell
          if (y < (hello?.minY ?? 0) + 30) continue
          if (terrainPaths.water.some((p) => ctx.isPointInPath(p, x, y)) || terrainPaths.rocks.some((r) => ctx.isPointInPath(r.path, x, y))) continue
          spots.push({ x, y, w: 46 + 60 * hash2(k * 7 + q, 37), flip: hash2(k * 7 + q, 41) < 0.5 })
        }
        ctx.restore()
        puddleSpots.set(k, spots)
      }
      for (let q = 0; q < spots.length; q++) {
        const p = spots[q]
        // ogni pozza compare a una soglia sua: prima una, poi le altre
        const sn = (skyAt(3, p.x, p.y) - (0.35 + 0.12 * q)) / 0.3
        if (sn > 0 && kit.has('neve')) {
          // col gelo, al posto delle pozze, mucchi di neve che crescono
          const g = Math.min(1, sn)
          ctx.globalAlpha = Math.min(1, g * 2)
          drawKit('neve', p.x, p.y + 6, p.w * (0.7 + 0.9 * g), p.flip)
          ctx.globalAlpha = 1
          continue
        }
        const wet = (skyAt(1, p.x, p.y) - (0.72 + 0.07 * q)) / 0.2
        if (wet <= 0) continue
        const g = Math.min(1, wet)
        ctx.globalAlpha = Math.min(1, g * 2) * 0.85
        drawKit('pozza', p.x, p.y, p.w * (0.45 + 0.75 * g), p.flip)
        ctx.globalAlpha = 1
      }
    }
}

/** Nuvole basse che scorrono col vento sopra il mondo: più dense dove sta per piovere. In coordinate mondo. */
function drawClouds(v: { x: number; y: number; w: number; h: number }): void {
  if (!sky || !kit.has('nuvola')) return
  const L = 310
  const kx0 = Math.floor((v.x - skyDriftX - L * 1.2) / L)
  const kx1 = Math.ceil((v.x + v.w - skyDriftX + L * 1.2) / L)
  const ky0 = Math.floor((v.y - skyDriftY - L * 1.2) / L)
  const ky1 = Math.ceil((v.y + v.h - skyDriftY + L * 1.2) / L)
  for (let ky = ky0; ky <= ky1; ky++)
    for (let kx = kx0; kx <= kx1; kx++) {
      const x = (kx + 0.5 + 0.5 * (hash2(kx, ky) - 0.5)) * L + skyDriftX
      const y = (ky + 0.5 + 0.5 * (hash2(ky + 91, kx) - 0.5)) * L + skyDriftY
      const c = skyAt(0, x, y)
      // sotto un quarto di cielo coperto non si vede niente; un fronte pieno copre quasi tutto
      const a = Math.min(1, Math.max(0, (c - 0.25) / 0.5))
      if (a <= 0.02) continue
      const w = L * (1.5 + 0.9 * hash2(kx + 17, ky + 5))
      // sopra la neve le nuvole si alleggeriscono: chiaro su chiaro fa foschia e le creature spariscono
      ctx.globalAlpha = 0.55 * a * (1 - 0.5 * Math.min(1, skyAt(3, x, y) * 1.5))
      drawKit('nuvola', x, y + w * 0.3, w, hash2(kx, ky + 3) < 0.5)
    }
  ctx.globalAlpha = 1
}

/** Fulmini: la saetta e il lampo per un attimo, il segno a terra che sfuma in mezzo minuto. In coordinate mondo. */
/**
 * Il segno che il fulmine lascia a terra. È parte del suolo: si disegna prima di chi vive, che gli cammina sopra
 * (disegnato dopo, copriva le creature come se ci passassero sotto).
 */
function drawStrikeMarks(now: number, v: { x: number; y: number; w: number; h: number }): void {
  for (const st of strikes) {
    const age = (now - st.at) / 1000
    if (age > 18 || st.x < v.x - 100 || st.x > v.x + v.w + 100 || st.y < v.y - 100 || st.y > v.y + v.h + 100) continue
    if (st.water === undefined && terrainPaths) {
      // sull'acqua il fulmine non lascia il segno
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      st.water = terrainPaths.water.some((p) => ctx.isPointInPath(p, st.x, st.y))
      ctx.restore()
    }
    if (st.water) continue
    ctx.globalAlpha = Math.max(0, 1 - age / 18) * 0.85
    drawKit('fulmine', st.x, st.y + 24, 76, false)
    ctx.globalAlpha = 1
  }
}

function drawStrikes(now: number, v: { x: number; y: number; w: number; h: number; s: number }): void {
  for (let k = strikes.length - 1; k >= 0; k--) {
    const st = strikes[k]
    const age = (now - st.at) / 1000
    if (age > 30) {
      strikes.splice(k, 1)
      continue
    }
    if (st.x < v.x - 300 || st.x > v.x + v.w + 300 || st.y < v.y - 300 || st.y > v.y + v.h + 300) continue
    if (age < 0.45) {
      // due colpi ravvicinati, come un fulmine vero
      const f = age < 0.12 ? 1 : age < 0.2 ? 0.25 : Math.max(0, 1 - (age - 0.2) / 0.25)
      ctx.globalCompositeOperation = 'lighter'
      const r = 420
      const gr = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, r)
      gr.addColorStop(0, `rgba(190,225,255,${0.34 * f})`)
      gr.addColorStop(1, 'rgba(190,225,255,0)')
      ctx.fillStyle = gr
      ctx.fillRect(st.x - r, st.y - r, r * 2, r * 2)
      ctx.strokeStyle = `rgba(235,245,255,${0.95 * f})`
      ctx.lineWidth = 3.2
      ctx.lineJoin = 'round'
      ctx.beginPath()
      const top = v.y - 40
      const n = 9
      const lean = (hash2(st.x, st.y) - 0.5) * 260
      ctx.moveTo(st.x + lean, top)
      for (let q = 1; q <= n; q++) {
        const u = q / n
        const jx = q === n ? 0 : (hash2(st.x + q * 13, st.y) - 0.5) * 70
        ctx.lineTo(st.x + lean * (1 - u) + jx, top + (st.y - top) * u)
      }
      ctx.stroke()
      ctx.globalCompositeOperation = 'source-over'
    }
  }
}

const flakes: number[] = []
/** dov'era la vista al fotogramma prima (per tenere la pioggia ferma nel mondo) */
let rainCam: { x: number; y: number } | null = null
/** Pioggia solo dove piove: le gocce esistono su tutto lo schermo, si vedono dove sopra c'è una cella che piove. Coordinate schermo. */
function drawLocalRain(v: { x: number; y: number; w: number; h: number; s: number }): void {
  if (!sky) return
  const n = Math.round((VW * VH) / 5200)
  while (rain.length < n) rain.push({ x: Math.random() * VW, y: Math.random() * VH, s: 0.6 + Math.random() * 0.8 })
  rain.length = Math.min(rain.length, n)
  const u = Math.min(VW, VH) / 720
  // le gocce seguono il vento
  const lean = Math.max(-5, Math.min(5, sky.wx * 0.4))
  ctx.strokeStyle = 'rgba(220,232,255,0.34)'
  ctx.lineWidth = 1.3 * u
  ctx.beginPath()
  // la pioggia cade nel mondo, non sullo schermo: se la telecamera si sposta, le gocce restano dov'erano
  const camDX = rainCam ? (rainCam.x - v.x) * v.s : 0
  const camDY = rainCam ? (rainCam.y - v.y) * v.s : 0
  const jump = Math.abs(camDX) > VW * 0.5 || Math.abs(camDY) > VH * 0.5 // un viaggio: si riparte da capo
  rainCam = { x: v.x, y: v.y }
  for (const d of rain) {
    d.y += 10 * d.s * u + (jump ? 0 : camDY)
    d.x += lean * d.s * u + (jump ? 0 : camDX)
    if (d.x < 0) d.x += VW
    else if (d.x > VW) d.x -= VW
    if (d.y < -20) d.y += VH + 20
    if (d.y > VH) {
      d.y = -10
      d.x = Math.random() * VW
    }
    const wx = v.x + d.x / v.s
    const wy = v.y + d.y / v.s
    const r = skyAt(2, wx, wy)
    // ogni goccia ha la sua soglia: pioggia leggera = poche gocce, rovescio = tutte
    if (r * 1.5 <= (d.s - 0.6) / 0.8) continue
    if (skyAt(3, wx, wy) > 0.25) {
      // dove c'è neve a terra, quello che cade è neve: fiocchi che scendono piano
      d.y -= 6.5 * d.s * u
      flakes.push(d.x, d.y, (1.4 + d.s) * u)
      continue
    }
    ctx.moveTo(d.x, d.y)
    ctx.lineTo(d.x - lean * 1.4 * d.s * u, d.y - 14 * d.s * u)
  }
  ctx.stroke()
  if (flakes.length) {
    ctx.fillStyle = 'rgba(240,248,255,0.8)'
    ctx.beginPath()
    for (let i = 0; i < flakes.length; i += 3) {
      ctx.moveTo(flakes[i] + flakes[i + 2], flakes[i + 1])
      ctx.arc(flakes[i], flakes[i + 1], flakes[i + 2], 0, Math.PI * 2)
    }
    ctx.fill()
    flakes.length = 0
  }
}

/** incendi in corso: posizione e inizio (20 s di fiamme, poi fumo) */
const fires: { x: number; y: number; at: number }[] = []
// solo per guardare (?testfire=1): un incendio finto al centro della vista, 6 secondi dopo l'apertura; non tocca il mondo
if (params.get('testfire') === '1') setTimeout(() => fires.push({ x: camX, y: camY + 60, at: performance.now() }), 6000)

function drawFires(now: number): void {
  for (let k = fires.length - 1; k >= 0; k--) {
    const f = fires[k]
    const age = (now - f.at) / 1000
    if (age > 40) {
      fires.splice(k, 1)
      continue
    }
    const flame = age < 20 ? 1 : Math.max(0, 1 - (age - 20) / 5)
    const f1 = kit.get('fiamma-1')
    const f2 = kit.get('fiamma-2')
    if (hello?.regions && f1 && f2 && flame > 0) {
      // F5: fiamme dipinte, dal fondo verso chi guarda, che respirano ognuna col suo tempo
      const spots: [number, number, number][] = []
      for (let j = 0; j < 11; j++) {
        const a = j * 2.39996
        const rr = 14 + (j % 5) * 15
        spots.push([f.x + Math.cos(a) * rr, f.y + Math.sin(a) * rr * 0.6, j])
      }
      spots.sort((p, q) => p[1] - q[1])
      // bagliore a terra
      const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 150)
      gr.addColorStop(0, `rgba(255,150,80,${0.28 * flame})`)
      gr.addColorStop(1, 'rgba(255,150,80,0)')
      ctx.fillStyle = gr
      ctx.fillRect(f.x - 150, f.y - 150, 300, 300)
      for (const [fx, fy, j] of spots) {
        const img = j % 3 ? f1 : f2
        const grow = Math.min(1, age / 2 + 0.3) * flame
        const w = (22 + (j % 4) * 7) * grow * (1 + 0.08 * Math.sin(now / 110 + j * 1.9))
        const h = ((w * img.height) / img.width) * (1 + 0.12 * Math.sin(now / 85 + j * 2.7))
        ctx.globalAlpha = Math.min(1, flame * 1.2)
        ctx.drawImage(img, fx - w / 2, fy + 3 - h, w, h)
      }
      ctx.globalAlpha = 1
    } else {
    ctx.globalCompositeOperation = 'lighter'
    for (let j = 0; j < 14; j++) {
      const a = j * 2.39996
      const rr = 18 + (j % 5) * 14
      const fx = f.x + Math.cos(a) * rr
      const fy = f.y + Math.sin(a) * rr * 0.6
      const h = 8 + 7 * Math.sin(now / 90 + j * 1.7)
      ctx.globalAlpha = 0.5 * flame
      ctx.fillStyle = j % 3 ? '#ff8a3c' : '#ffd36b'
      ctx.beginPath()
      ctx.ellipse(fx, fy - h / 2, 4 + (j % 3), h, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    }
    // fumo che sale
    const smoke = Math.min(1, age / 3) * (age < 30 ? 1 : Math.max(0, 1 - (age - 30) / 10))
    for (let j = 0; j < 6; j++) {
      const t = (now / 2500 + j / 6) % 1
      ctx.globalAlpha = 0.25 * smoke * (1 - t)
      ctx.fillStyle = '#5a5060'
      ctx.beginPath()
      ctx.arc(f.x + Math.sin(j * 3 + now / 1500) * 20, f.y - 20 - t * 120, 14 + t * 30, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}

function onMessage(msg: ServerMsg): void {
  if (msg.type === 'hello') {
    if (msg.slept) wakeCard(msg.slept)
    hello = msg
    tick = msg.tick
    genesis = msg.genesis ? { phase: msg.genesis.phase, t: msg.genesis.t, total: msg.genesis.total, at: performance.now() } : null
    genStartsAt = null
    syncGenStart(msg.genesis?.startsIn, performance.now())
    genesisIndex.clear()
    genPlan = null
    ;(msg.genesis?.order ?? []).forEach((id, i) => genesisIndex.set(id, i))
    looks.clear()
    sprites.clear()
    for (const l of msg.looks) looks.set(l.id, l)
    buildVeg(msg.veg)
    // la generazione più alta parte dallo stato reale, non da zero all'apertura della pagina
    maxGeneration = msg.looks.reduce((m, l) => Math.max(m, l.generation), maxGeneration)
    species = msg.species
    lights = msg.lights ?? []
    if (!panelPics.length) loadPanels(msg.panels)
    buildRockLayers(msg.rocks, msg.occluders)
    return
  }
  if (msg.type === 'reload') {
    softReload()
    return
  }
  if (msg.type === 'standby') {
    standby = true
    if (offlineSince === null) offlineSince = performance.now() - 10_000
    return
  }
  standby = false
  offlineSince = null
  onFrame(msg)
  startPassIn()
}

/** F5: riassunto di tutte le creature [id, x, y] (solo quando il server manda una zona) e chi è vivo secondo il riassunto */
let over: number[] = []
let aliveIds: Set<number> | null = null

function onFrame(msg: FrameMsg): void {
  for (const l of msg.looks) looks.set(l.id, l)
  if (msg.over) {
    over = msg.over
    aliveIds = new Set()
    for (let i = 0; i < over.length; i += 3) aliveIds.add(over[i])
  } else if (!msg.area) aliveIds = null
  prev = curr
  curr = new Map()
  const c = msg.c
  for (let i = 0; i < c.length; i += CREATURE_STRIDE) {
    curr.set(c[i], { x: c[i + 1], y: c[i + 2], a: c[i + 3] / 100, e: c[i + 4], f: c[i + 5], fe: c[i + 6], af: c[i + 7] })
  }
  currAt = performance.now()
  tick = msg.tick
  dark = msg.dark
  if (msg.genesis) {
    // l'orologio locale scorre da solo; si riallinea solo se si è scostato (o se la fase è cambiata)
    const local = genesis && genesis.phase === 'running' ? genesis.t + (currAt - genesis.at) / 1000 : -1
    if (!genesis || genesis.phase !== msg.genesis.phase || Math.abs(local - msg.genesis.t) > 0.6) genesis = { phase: msg.genesis.phase, t: msg.genesis.t, total: msg.genesis.total, at: currAt }
    syncGenStart(msg.genesis.startsIn, currAt)
  } else if (genesis) {
    // primo fotogramma del mondo vivo: la genesi è finita
    genesis = null
    titleCard = { title: 'Day 1', sub: 'the world begins', at: currAt }
  }
  if (msg.food) food = msg.food
  if (msg.veg) tm('rifaVeg', () => buildVeg(msg.veg))
  if (msg.species) species = msg.species
  if (msg.lights) lights = msg.lights
  if (msg.items) items = msg.items
  if (msg.fruits) fruits = msg.fruits
  if (msg.nests) nests = msg.nests
  if (msg.climate) climate = msg.climate
  if (msg.sky && !SKY_TEST) setSky(msg.sky)
  if (msg.water && hello) {
    // F6: i laghi hanno cambiato forma: il terreno dipinto e le pozzanghere si rifanno
    if (terrainPaths && msg.water.length === hello.water.length && msg.water.every((p, k) => p.length === hello!.water[k].length)) {
      // stessa forma, solo più larga o più stretta: la riva scivola in tre secondi, poi il terreno si rifà una volta
      lakeMove = { from: hello.water, to: msg.water, at: performance.now() }
    } else {
      hello.water = msg.water
      terrainLayer = null
    }
    puddleSpots.clear()
  }
  if (msg.narration) narration = { text: msg.narration, at: performance.now() }
  prevPreds = preds
  preds = msg.preds ?? []
  prevProwls = prowls
  prowls = msg.prowls ?? []
  if (msg.sleep) sleepers = msg.sleep
  if (msg.houses) houses = msg.houses
  for (const e of msg.events) onEvent(e)
  audio.setDarkness(dark)
  // pulizia: se un evento di morte è andato perso (rete), le mappe non devono crescere comunque
  if (msg.tick % 450 === 0) {
    // con l'invio per zona chi è fuori vista è vivo lo stesso: aspetto, generazione e figli si tengono per tutti i vivi
    const keep = aliveIds
    for (const m of [sprites, anims, headPos, bubbleCooldown] as Map<number, unknown>[]) for (const id of m.keys()) if (!curr.has(id)) m.delete(id)
    for (const m of [looks, generation, children] as Map<number, unknown>[]) for (const id of m.keys()) if (!(keep ? keep.has(id) : curr.has(id))) m.delete(id)
  }
}

function nameOf(id: number): string {
  return looks.get(id)?.name ?? `#${id}`
}
function speciesName(id: number): string {
  return species.find((s) => s.id === id)?.name ?? 'unknown species'
}
/** Vignetta sopra una creatura: al massimo 3 insieme, una ogni 10 s per creatura. */
function bubble(id: number, kind: BubbleKind): void {
  const now = performance.now()
  if (!curr.has(id) || (bubbleCooldown.get(id) ?? 0) > now) return
  for (let i = bubbles.length - 1; i >= 0; i--) if (now - bubbles[i].at > 2600) bubbles.splice(i, 1)
  if (bubbles.length >= 3 && id !== focusId) return
  if (bubbles.length >= 4) bubbles.shift()
  bubbles.push({ id, kind, at: now })
  bubbleCooldown.set(id, now + 10000)
}
/** In verticale la camera corre dal protagonista di un momento forte (le clip nascono da qui). */
function follow(id: number): void {
  if (VIEW !== 'portrait' || !curr.has(id)) return
  if (focusId === id) return
  // la camera non rincorre ogni momento forte: resta sul protagonista almeno 25 s, e almeno 50 s
  // se il nuovo è lontano (più di uno schermo), così non è sempre in viaggio
  const now = performance.now()
  const held = now - focusSince
  const s = curr.get(id)!
  const far = Math.hypot(s.x - camX, s.y - camY) > 520
  if (focusId !== -1 && curr.has(focusId) && held < (far ? 50_000 : 25_000)) return
  focusId = id
  focusSince = now
}

function onScreen(x: number, y: number): boolean {
  const v = viewRect()
  return x > v.x && x < v.x + v.w && y > v.y && y < v.y + v.h
}
let lastNestSay = -1e9
function say(text: string): void {
  feed.push({ text, at: performance.now() })
  if (feed.length > 5) feed.shift()
}

function onEvent(e: SimEvent): void {
  switch (e.t) {
    case 'birth':
      generation.set(e.id, e.generation)
      born.set(e.id, performance.now())
      if (born.size > 200) for (const [k, t] of born) if (performance.now() - t > 2000) born.delete(k)
      if (e.parents) for (const p of new Set(e.parents)) children.set(p, (children.get(p) ?? 0) + 1)
      if (e.generation > maxGeneration) {
        maxGeneration = e.generation
        if (e.generation % 5 === 0) say(`Generation ${e.generation} is born`)
      }
      if (e.parents && e.parents.includes(focusId)) say(`${nameOf(focusId)} had a little one: ${nameOf(e.id)}`)
      break
    case 'death':
      if (e.id === focusId) say(`${nameOf(e.id)} has passed away${e.cause === 'age' ? ' of old age' : ''}`)
      if (e.cause === 'predator' && onScreen(e.x, e.y)) say(`${nameOf(e.id)} was carried away`)
      {
        const sp = sprites.get(e.id)
        if (sp && onScreen(e.x, e.y) && hello) {
          const depth = CREATURE_VIS * (0.72 + 0.45 * depthAt(e.y))
          ghosts.push({ x: e.x, y: e.y, sp, face: anims.get(e.id)?.face ?? 1, k: depth / sp.scale, at: performance.now(), predator: e.cause === 'predator' })
          if (ghosts.length > 12) ghosts.shift()
          memorials.push({ x: e.x, y: e.y, at: performance.now(), hue: sp.hue })
          if (memorials.length > 30) memorials.shift()
        }
      }
      born.delete(e.id)
      sprites.delete(e.id)
      anims.delete(e.id)
      phrases.delete(e.id)
      bubbleCooldown.delete(e.id)
      looks.delete(e.id)
      generation.delete(e.id)
      children.delete(e.id)
      break
    case 'species':
      if (e.from !== null) say(`✦ New species: ${e.name}`)
      break
    case 'extinct':
      say(`Extinct: ${e.name}`)
      break
    case 'signal': {
      rings.push({ x: e.x, y: e.y, at: performance.now(), hue: 200 + e.degree * 16 })
      if (rings.length > 40) rings.shift()
      const v = viewRect()
      const inX = (e.x - v.x) / v.w
      const inY = (e.y - v.y) / v.h
      const near = inX >= -0.1 && inX <= 1.1 && inY >= -0.1 && inY <= 1.1 ? 1 : 0.15
      audio.note(e.degree, e.timbre, inX * 2 - 1, near)
      if (near === 1) {
        const ph = phrases.get(e.id)
        const now = performance.now()
        if (ph && now - ph.at < 2500) {
          ph.notes.push(e.degree)
          if (ph.notes.length > 5) ph.notes.shift()
          ph.at = now
        } else phrases.set(e.id, { notes: [e.degree], at: now })
        if (phrases.size > 24) for (const [k, q] of phrases) if (now - q.at > 3000) phrases.delete(k)
      }
      break
    }
    case 'give':
      bubble(e.id, 'heart')
      if (morsels.length < 40) morsels.push({ from: e.id, to: e.target, at: performance.now() })
      if (e.id === focusId || e.target === focusId) say(`${nameOf(e.id)} shared food with ${nameOf(e.target)}`)
      break
    case 'bite': {
      const now = performance.now()
      const a = anims.get(e.id)
      const tg = anims.get(e.target)
      const pa = curr.get(e.id)
      const pt = curr.get(e.target)
      if (a && pa && pt) {
        a.biteAt = now
        a.biteDir = pt.x >= pa.x ? 1 : -1
        a.face = a.biteDir
      }
      if (tg) tg.hitAt = now + 120
      bubble(e.target, 'hurt')
      break
    }
    case 'fruit':
      for (const id of e.by) bubble(id, 'star')
      follow(e.by[0])
      cue(performance.now(), e.by[0], e.x, e.y)
      if (onScreen(e.x, e.y)) say(`${e.by.map(nameOf).join(' and ')} cracked a fruit together`)
      break
    case 'nest':
      if (performance.now() - lastNestSay > 60000) {
        lastNestSay = performance.now()
        say(`A nest has formed: ${e.size} things piled up`)
      }
      break
    case 'predation':
      if (!e.killed) {
        bubble(e.id, 'alarm')
        follow(e.id)
        cue(performance.now(), e.id, e.x, e.y)
      } else cue(performance.now(), -1, e.x, e.y)
      break
    // P6b: predatori che evolvono e prede che si difendono
    case 'predhit':
      bubble(e.id, 'alarm')
      follow(e.id)
      cue(performance.now(), e.id, e.x, e.y)
      break
    case 'preddeath':
      if (e.cause === 'killed' && e.by !== undefined) {
        say(`${nameOf(e.by)} and the others stood together: a ${e.kind === 'prowler' ? 'Prowler' : 'Shade'} will hunt no more`)
        cue(performance.now(), e.by, e.x, e.y)
      } else if (onScreen(e.x, e.y)) say(`A ${e.kind === 'prowler' ? 'Prowler' : 'Shade'} grew weak and faded into the mist`)
      break
    case 'predbirth':
      if (onScreen(e.x, e.y)) say(`A young ${e.kind === 'prowler' ? 'Prowler' : 'Shade'} is born`)
      break
    case 'leader':
      if (e.phase === 'rise') {
        leaders.add(e.id)
        say(`${nameOf(e.id)} is followed by ${e.followers}: a leader rises`)
        follow(e.id)
      } else {
        leaders.delete(e.id)
        if (onScreen(curr.get(e.id)?.x ?? -1e9, curr.get(e.id)?.y ?? -1e9)) say(`${nameOf(e.id)} is no longer followed`)
      }
      break
    case 'imitate':
      if (e.id === focusId || e.from === focusId) bubble(e.from, 'heart')
      break
    case 'landmark':
      if (e.phase === 'rise') {
        places.set(e.id, { x: e.x, y: e.y, name: e.name, at: performance.now() })
        say(`A place has earned a name: ${e.name}`)
        titleCard = { title: e.name, sub: 'where they gather and sing, with no food to find', at: performance.now() }
        cue(performance.now(), -1, e.x, e.y)
      } else {
        places.delete(e.id)
        say(`${e.name} is forgotten`)
      }
      break
    case 'cult':
      if (e.phase === 'rise') {
        say(`The House of ${e.houseName} gathers to sing at ${e.placeName}`)
        titleCard = { title: `${e.placeName}`, sub: `where the House of ${e.houseName} comes to sing`, at: performance.now() }
      } else say(`${e.placeName} is no longer the place of ${e.houseName}`)
      break
    case 'wall':
      say(`A wall of ${e.stones} stones has risen`)
      cue(performance.now(), -1, e.x, e.y)
      if (onScreen(e.x, e.y)) titleCard = { title: 'A Wall', sub: `${e.stones} stones set side by side: the Shades will not pass`, at: performance.now() }
      break
    case 'rescue':
      say(`Strangers arrive from beyond the border, kin of %s`.replace('%s', ['the meadows', 'the waters', 'the berry groves'][e.niche] ?? 'far lands'))
      titleCard = { title: 'Newcomers', sub: `${e.count} strangers from beyond the border`, at: performance.now() }
      break
    case 'immigrant':
      break
    case 'house':
      if (e.phase === 'rise') {
        say(`♛ The House of ${e.name} now counts ${e.count}`)
        if (e.count >= 30) titleCard = { title: `The House of ${e.name}`, sub: `${e.count} living, across ${e.generations} generations`, at: performance.now() }
      } else say(`The House of ${e.name} fades, after ${e.count} lives and ${e.generations} generations`)
      break
    case 'season': {
      const w = WEATHER_LABEL[e.weather]
      if (sky) {
        // col clima per regioni la stagione non ha un meteo solo: lo decide il cielo, posto per posto
        say(`🍃 ${cap(e.season)}`)
        titleCard = { title: cap(e.season), sub: 'a new season begins', at: performance.now() }
        break
      }
      say(`🍃 ${cap(e.season)} · ${w}`)
      // il voto arriva un istante dopo il cambio: un solo cartello per stagione
      if (titleCard && titleCard.title === cap(e.season) && performance.now() - titleCard.at < 8000) titleCard.sub = `a ${w} season, chosen by the viewers`
      else titleCard = { title: cap(e.season), sub: `a ${w} season`, at: performance.now() }
      break
    }
    case 'blackout':
      wakeCard(e.sleptS)
      break
    case 'strike': {
      strikes.push({ x: e.x, y: e.y, at: performance.now() })
      // il tuono arriva dopo il lampo: più tardi e più sordo se è lontano
      const d = Math.hypot(e.x - camX, e.y - camY)
      // un fulmine lontano vale il viaggio una volta ogni tanto (l'incendio, se nasce, lo chiama comunque)
      if (d > 1200 && hash2(e.x, e.y) < 0.35) goToMoment(e.x, e.y, performance.now())
      if (d < 3000) audio.thunder(Math.max(0, 1 - d / 1500), Math.max(-1, Math.min(1, (e.x - camX) / 800)), Math.min(4, d / 700))
      break
    }
    case 'fire':
      fires.push({ x: e.x, y: e.y, at: performance.now() })
      goToMoment(e.x, e.y, performance.now())
      // se lì è appena caduto un fulmine, l'incendio è suo
      if (strikes.some((st) => performance.now() - st.at < 4000 && Math.hypot(st.x - e.x, st.y - e.y) < 320)) {
        titleCard = { title: 'Lightning fire', sub: 'a dry storm sets the grass alight', at: performance.now() }
        say('✦ Lightning sets the dry grass alight')
      } else {
        titleCard = { title: 'Wildfire', sub: 'the dry brush burns', at: performance.now() }
        say('✦ A fire spreads through the dry brush')
      }
      break
    case 'climate': {
      const c = CLIMATE_CARD[e.kind]
      if (e.phase === 'start') {
        titleCard = { title: c[0], sub: c[1], at: performance.now() }
        say(`✦ ${c[0]}`)
      } else if (e.kind !== 'strangers') say(`✦ ${c[2]}`)
      break
    }
    case 'intervention':
      say(e.kind === 'food_rain' ? `☀ ${e.by} lit a light that brings food` : `☀ ${e.by} lit a light from the sky`)
      lights.push({ x: e.x, y: e.y, r: 130, until: tick + (hello?.tps ?? 15) * 20, food: e.kind === 'food_rain' })
      break
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const WEATHER_LABEL: Record<string, string> = { mild: 'mild', rain: 'rainy', dry: 'dry' }
const CLIMATE_CARD: Record<string, [string, string, string]> = {
  drought: ['Drought', 'the ponds shrink, food is scarce', 'The drought is over'],
  superbloom: ['Superbloom', 'food everywhere, for a while', 'The superbloom fades'],
  longnight: ['The Long Night', 'darkness stays, and the Shades multiply', 'The long night is over'],
  strangers: ['Strangers', 'newcomers arrive from beyond the edge', ''],
}

const picCache = new Map<string, Promise<HTMLImageElement>>()
function loadImage(src: string): Promise<HTMLImageElement> {
  let p = picCache.get(src)
  if (!p) {
    p = new Promise((res, rej) => {
      const img = new Image()
      img.onload = () => res(img)
      img.onerror = rej
      img.src = src
    })
    picCache.set(src, p)
  }
  return p
}

function mirrored(img: Pic): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = img.width
  cv.height = img.height
  const c2 = cv.getContext('2d')!
  c2.translate(img.width, 0)
  c2.scale(-1, 1)
  c2.drawImage(img, 0, 0)
  return cv
}

/** Finché non c'è il dipinto diurno: versione schiarita e più calda della notte. */
function fakeDay(img: Pic): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = img.width
  cv.height = img.height
  const c2 = cv.getContext('2d')!
  c2.filter = 'brightness(1.6) saturate(0.85) hue-rotate(-18deg) contrast(0.9)'
  c2.drawImage(img, 0, 0)
  c2.filter = 'none'
  // cielo di giorno: copre luna e stelle del dipinto notturno e sfuma verso le colline
  const sky = c2.createLinearGradient(0, 0, 0, cv.height * 0.42)
  sky.addColorStop(0, 'rgba(150,196,236,0.97)')
  sky.addColorStop(0.55, 'rgba(190,215,240,0.8)')
  sky.addColorStop(1, 'rgba(225,230,240,0)')
  c2.fillStyle = sky
  c2.fillRect(0, 0, cv.width, cv.height * 0.42)
  // qualche nuvola morbida
  c2.fillStyle = 'rgba(255,255,255,0.55)'
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 0.37 + 0.11) % 1) * cv.width
    const cy = cv.height * (0.05 + ((i * 0.53) % 1) * 0.14)
    const r = cv.width * 0.035
    for (let k = 0; k < 4; k++) {
      c2.beginPath()
      c2.ellipse(cx + (k - 1.5) * r * 0.9, cy + (k % 2) * r * 0.2, r, r * 0.55, 0, 0, Math.PI * 2)
      c2.fill()
    }
  }
  c2.globalCompositeOperation = 'soft-light'
  const g = c2.createLinearGradient(0, 0, 0, cv.height)
  g.addColorStop(0, 'rgba(255,190,150,0.9)')
  g.addColorStop(1, 'rgba(255,240,210,0.4)')
  c2.fillStyle = g
  c2.fillRect(0, 0, cv.width, cv.height)
  return cv
}

/**
 * Il mondo è il dipinto affiancato alla sua copia a specchio: senza questo, in cielo ci sarebbero due lune.
 * Nella copia la luna viene coperta con una striscia di cielo pulito presa lì accanto (il cielo sfuma solo in
 * verticale, quindi allargarla non si vede), con il bordo sfumato. Posizioni in frazioni del dipinto.
 */
function withoutMoon(img: HTMLImageElement): HTMLCanvasElement {
  const w = img.naturalWidth || img.width
  const h = img.naturalHeight || img.height
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c = cv.getContext('2d')!
  c.drawImage(img, 0, 0)
  const dw = Math.round(0.16 * w)
  const dh = Math.round(0.2 * h)
  const patch = document.createElement('canvas')
  patch.width = dw
  patch.height = dh
  const pc = patch.getContext('2d')!
  pc.drawImage(img, 0.688 * w, 0, 0.02 * w, dh, 0, 0, dw, dh)
  pc.globalCompositeOperation = 'destination-in'
  const g = pc.createRadialGradient(dw / 2, dh * 0.42, 0, dw / 2, dh * 0.42, dw * 0.5)
  g.addColorStop(0, 'rgba(0,0,0,1)')
  g.addColorStop(0.6, 'rgba(0,0,0,1)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  pc.fillStyle = g
  pc.fillRect(0, 0, dw, dh)
  c.drawImage(patch, Math.round(0.708 * w), 0)
  return cv
}

function loadPanels(panels: HelloMsg['panels']): void {
  panels.forEach((p, i) => {
    panelPics[i] = { night: null, day: null }
    void loadImage(p.night).then(async (img) => {
      const night: Pic = p.mirror ? mirrored(withoutMoon(img)) : img
      let day: Pic
      if (p.day) {
        const d = await loadImage(p.day)
        day = p.mirror ? mirrored(d) : d
      } else day = fakeDay(night)
      panelPics[i] = { night, day }
    })
  })
}

// ------------------------------------------------------------------ camera
let camX = 800
let camY = 500
let camZoom = 1
let focusId = -1
let focusSince = 0
/** 8.3: chi è seguito da molti (eventi leader rise/end) */
const leaders = new Set<number>()
/** 8.6b: luoghi con nome (eventi landmark rise/fade) */
const places = new Map<number, { x: number; y: number; name: string; at: number }>()

function baseScale(): number {
  if (!hello) return 1
  // F5: in un mondo generato la scala è quella di uno schermo, non del mondo intero
  if (hello.regions && WIDE) return Math.min(VW / hello.width, VH / hello.height)
  if (hello.regions) return VIEW === 'portrait' ? VH / (hello.screenH ?? 900) : Math.max(VW / 1600, VH / (hello.screenH ?? 900))
  return VIEW === 'portrait' ? VH / hello.height : Math.max(VW / hello.width, VH / hello.height)
}

function viewRect(): { x: number; y: number; w: number; h: number; s: number } {
  const s = baseScale() * camZoom
  const w = VW / s
  const h = VH / s
  return { x: camX - w / 2, y: camY - h / 2, w, h, s }
}

function pickFocus(now: number): void {
  const alive = focusId !== -1 && curr.has(focusId)
  if (alive && now - focusSince < 75_000) return
  // protagonista: adulta, sveglia, con più figli; a parità, la più vicina alla camera
  let best = -1
  let bestScore = -Infinity
  for (const [id, s] of curr) {
    if (id === focusId) continue
    const kids = children.get(id) ?? 0
    const awake = s.f & 1 ? 0 : 1
    const d = Math.hypot(s.x - camX, s.y - camY)
    // eroi: chi appartiene alla casata più grande ha la precedenza
    const house = looks.get(id)?.house
    const hero = houses.length && house === houses[0].id ? 4 : houses.some((h) => h.id === house) ? 2 : 0
    // inquadratura piena: conta chi le sta vicino (in verticale si vede ~300 unità attorno)
    let near = 0
    for (const o of curr.values()) if (Math.abs(o.x - s.x) < 160 && Math.abs(o.y - s.y) < 240) near++
    const score = kids * 3 + awake * 2 + hero + s.e / 50 - d / 400 + Math.min(10, near - 1) * (VIEW === 'portrait' ? 0.8 : 0.3)
    if (score > bestScore) {
      bestScore = score
      best = id
    }
  }
  if (best !== -1 && best !== focusId) {
    focusId = best
    focusSince = now
    if (VIEW === 'portrait') say(`Now following ${nameOf(best)}`)
  }
}

const SCENE_CELL = 500
let sceneX = -1
let sceneY = -1
let sceneSince = -1e9
function pickScene(now: number): { x: number; y: number } {
  const h = hello!
  const cols = Math.ceil(h.width / SCENE_CELL)
  const score = new Float64Array(cols)
  const sumX = new Float64Array(cols)
  const sumY = new Float64Array(cols)
  const cnt = new Float64Array(cols)
  for (const s of curr.values()) {
    const c = Math.min(cols - 1, Math.floor(s.x / SCENE_CELL))
    // regia: conta chi è sveglio, e di più chi ha paura o porta qualcosa (sta succedendo qualcosa)
    const w = (s.f & 1 ? 0.3 : 1) + (s.fe > 50 ? 1 : 0) + (s.f & 16 ? 0.3 : 0)
    score[c] += w
    sumX[c] += s.x
    sumY[c] += s.y
    cnt[c]++
  }
  for (const r of rings) score[Math.min(cols - 1, Math.max(0, Math.floor(r.x / SCENE_CELL)))] += 0.5
  const col = (x: number) => Math.min(cols - 1, Math.max(0, Math.floor(x / SCENE_CELL)))
  // un'Ombra vicino a qualcuno è la scena più forte; un frutto è una promessa di cooperazione
  for (let i = 0; i < preds.length; i += 4) {
    const c = col(preds[i])
    if (cnt[c] > 0) score[c] += 6
  }
  for (let i = 0; i < prowls.length; i += 4) {
    const c = col(prowls[i])
    if (cnt[c] > 0) score[c] += 5
  }
  for (let i = 0; i < fruits.length; i += 3) score[col(fruits[i])] += 1.5
  // una scena larga una vista: somma con le colonne vicine
  let best = 0
  let bestS = -1
  for (let c = 0; c < cols; c++) {
    const s = score[c] + (score[c - 1] ?? 0) * 0.6 + (score[c + 1] ?? 0) * 0.6
    if (s > bestS) {
      bestS = s
      best = c
    }
  }
  const cur = sceneX < 0 ? -1 : Math.min(cols - 1, Math.floor(sceneX / SCENE_CELL))
  const curS = cur < 0 ? -1 : score[cur] + (score[cur - 1] ?? 0) * 0.6 + (score[cur + 1] ?? 0) * 0.6
  if (cur < 0 || (now - sceneSince > 40_000 && bestS > curS * 1.3) || curS <= 0) {
    if (best !== cur) sceneSince = now
    sceneX = (best + 0.5) * SCENE_CELL
  }
  const c = Math.min(cols - 1, Math.floor(sceneX / SCENE_CELL))
  // dentro la scena, segue dolcemente il baricentro di chi c'è
  if (cnt[c] > 0) {
    sceneX = sceneX * 0.995 + (sumX[c] / cnt[c]) * 0.005
    sceneY = sumY[c] / cnt[c]
  } else sceneY = h.regions ? camY : (h.height + h.minY) / 2
  // 15/11: il richiamo verso metà altezza serviva alla valle alta una schermata. Nel mondo generato (alto tre) tirava
  // ogni scena verso la fascia centrale: salti lunghi, dissolvenze e sempre gli stessi posti.
  if (h.regions) return { x: sceneX, y: sceneY }
  return { x: sceneX, y: sceneY * 0.5 + ((h.height + h.minY) / 2) * 0.5 }
}

/**
 * Stato "fermo" per il disegno: il cervello può accendere e spegnere il sonno a ogni tick (un dormiveglia vero),
 * ma a schermo un cambio vale solo se dura almeno `ms`. Non tocca il mondo: è solo come lo si mostra.
 * `owner` azzera la memoria quando la chiave passa a un'altra creatura (la scheda del protagonista).
 */
const steadyMem = new Map<string, { v: number; cand: number; since: number; owner: number; seen: number }>()
function steady(key: string, raw: number, ms: number, owner = 0): number {
  const now = performance.now()
  let m = steadyMem.get(key)
  if (!m || m.owner !== owner) {
    m = { v: raw, cand: raw, since: now, owner, seen: now }
    steadyMem.set(key, m)
    if (steadyMem.size > 4000) for (const [k, x] of steadyMem) if (now - x.seen > 30_000) steadyMem.delete(k)
  }
  m.seen = now
  if (raw !== m.cand) {
    m.cand = raw
    m.since = now
  } else if (raw !== m.v && now - m.since >= ms) m.v = raw
  return m.v
}

/** velocità attuale della camera verticale, in unità di mondo al secondo */
let camSpeed = 0
// ------------------------------------------------------------------ F5: zona in vista e viaggi
/** nel mondo generato il renderer chiede al server solo la zona che guarda */
let lastViewSentAt = 0
function sendView(now: number, force = false): void {
  if (!hello?.regions || WIDE || (!force && now - lastViewSentAt < 300)) return
  if (sock?.readyState !== WebSocket.OPEN) return
  lastViewSentAt = now
  const v = viewRect()
  sock.send(JSON.stringify({ type: 'view', x: Math.round(v.x), y: Math.round(v.y), w: Math.round(v.w), h: Math.round(v.h) }))
}
/** viaggio in corso: la scena sfuma, la telecamera salta, la scena torna */
const TRAVEL_FADE = 450
/** buio pieno dopo il salto (15/11: da 250 a 600 ms, così suolo e creature della zona nuova sono pronti alla riapertura) */
const TRAVEL_HOLD = 600
let travel: { at: number; x: number; y: number; done: boolean; keepShot?: boolean } | null = null
let lastTravelAt = 0
let emptySince = 0
const travelLog: { x: number; y: number }[] = []
/** E2: fino a quando la telecamera resta su un momento raro anche se lì non c'è nessuno */
let momentUntil = 0
let lastMomentAt = -1e9
/**
 * E2: è successo qualcosa di raro (un incendio, un fulmine): se non è già in scena, la telecamera ci va e ci resta
 * un quarto di minuto. Al massimo una volta al minuto, mai durante la genesi o un altro viaggio.
 */
function goToMoment(x: number, y: number, now: number): void {
  if (!hello?.regions || WIDE || travel || genesisView(now) || now - lastMomentAt < 60_000) return
  const v = viewRect()
  if (x > v.x + v.w * 0.15 && x < v.x + v.w * 0.85 && y > v.y + v.h * 0.15 && y < v.y + v.h * 0.85) {
    // è già in scena: basta non andarsene
    momentUntil = now + 10_000
    lastTravelAt = now
    return
  }
  lastMomentAt = now
  momentUntil = now + TRAVEL_FADE + 15_000
  lastTravelAt = now
  travel = { at: now, x, y, done: false }
}

function updateTravel(now: number): void {
  if (!hello?.regions || WIDE || genesisView(now)) return
  if (!lastTravelAt) lastTravelAt = now
  if (travel) {
    if (!travel.done && now - travel.at >= TRAVEL_FADE) {
      const v = viewRect()
      camX = Math.min(hello.width - v.w / 2, Math.max(v.w / 2, travel.x))
      camY = Math.min(hello.height - v.h / 2, Math.max(v.h / 2 - skyRoom(v.h), travel.y))
      camSpeed = 0
      focusId = -1
      focusSince = 0
      if (!travel.keepShot) {
        // 14/11: in orizzontale dopo un viaggio si resta lì con un'inquadratura di scena. Con shot = null la regia
        // ripartiva dalla panoramica al centro del mondo, cioè un secondo cambio subito dopo il primo.
        shot = VIEW === 'landscape' ? { kind: 'scene', start: now, until: now + 35_000 + Math.random() * 15_000, id: -1, x: camX, y: camY } : null
        sceneX = -1
      }
      travel.done = true
      sendView(now, true)
    }
    if (now - travel.at >= TRAVEL_FADE * 2 + TRAVEL_HOLD) travel = null
    return
  }
  // si parte quando qui non c'è nessuno da un po', oppure ogni tanto per mostrare il resto del mondo
  if (curr.size === 0 && now > momentUntil) emptySince ||= now
  else emptySince = 0
  const due = now - lastTravelAt > (VIEW === 'portrait' ? 80_000 : 100_000) || (emptySince > 0 && now - emptySince > 4000)
  if (!due || !over.length) return
  // 14/11: un viaggio non parte subito dopo un cambio di inquadratura della regia (due cambi di fila)
  if (VIEW === 'landscape' && shot && now - shot.start < 20_000 && !emptySince) return
  const t = pickTravel(over, camX, camY, travelLog)
  lastTravelAt = now
  if (!t) {
    // nessun posto nuovo: si dimenticano i vecchi viaggi e si riprova al prossimo giro
    travelLog.length = 0
    return
  }
  travelLog.push({ x: t.x, y: t.y })
  if (travelLog.length > 4) travelLog.shift()
  travel = { at: now, x: t.x, y: t.y, done: false }
}
/** velo scuro del viaggio, sopra tutto tranne il nulla: 0 = niente */
function travelVeil(now: number): number {
  if (!travel) return 0
  const t = now - travel.at
  if (t < TRAVEL_FADE) return t / TRAVEL_FADE
  if (t < TRAVEL_FADE + TRAVEL_HOLD) return 1
  return Math.max(0, 1 - (t - TRAVEL_FADE - TRAVEL_HOLD) / TRAVEL_FADE)
}

function updateCamera(now: number, dt: number): void {
  if (!hello) return
  const gv = genesisView(now)
  if (gv && gv.hud <= 0) {
    // genesi: una carrellata lenta sulla valle, poi la camera accompagna chi si sta svegliando
    let gx = hello.width * (0.38 + 0.24 * clamp01(gv.u / GEN_WAKE0))
    let gy = (hello.height + hello.minY) / 2
    let gz = VIEW === 'portrait' ? 1.02 + 0.1 * clamp01(gv.u / GEN_WAKE0) : 1
    if (hello.regions && genesisIndex.size && !genPlan) {
      const z = VIEW === 'portrait' ? GEN_ZOOM_P : 1
      const s = baseScale() * z
      buildGenPlan(gv.total, VW / s, VH / s)
    }
    if (hello.regions && genPlan) {
      // mondo generato: la carrellata (vedi buildGenPlan); prima dei risvegli si aspetta sul cuore
      const c = genCamAt(gv.t)
      gx = c.x
      gy = c.y - 20
      gz = VIEW === 'portrait' ? GEN_ZOOM_P - 0.07 + 0.07 * smooth(clamp01(gv.u / GEN_WAKE0)) : 1
    } else if (hello.regions && genesisIndex.size) {
      // mondo generato (12/11): la telecamera resta sul "cuore" della genesi, dove si sveglia la prima creatura;
      // il server ordina i risvegli dal cuore verso fuori, quindi i primi avvengono tutti qui. Solo un lento avvicinamento.
      for (const [id, i] of genesisIndex) {
        if (i !== 0) continue
        const s = curr.get(id)
        if (s) {
          gx = s.x
          gy = s.y - 20
        }
      }
      gz = VIEW === 'portrait' ? 1.1 + 0.2 * smooth(clamp01(gv.u / GEN_WAKE1)) : 1 + 0.1 * smooth(clamp01(gv.u / GEN_WAKE1))
    } else if (VIEW === 'portrait' && gv.u >= GEN_WAKE0 && genesisIndex.size) {
      const k = Math.min(genesisIndex.size - 1, Math.floor(((gv.u - GEN_WAKE0) / (GEN_WAKE1 - GEN_WAKE0)) * genesisIndex.size))
      for (const [id, i] of genesisIndex) {
        if (i !== k) continue
        const s = curr.get(id)
        if (s) {
          gx = s.x
          gy = s.y - 20
        }
      }
      gz = 1.3
    }
    // con il giro delle tappe il percorso è già morbido: la telecamera lo segue da vicino
    const gk = gv.waiting ? 1 : 1 - Math.pow(0.5, dt / (genPlan ? 250 : 2400))
    camX += (gx - camX) * gk
    camY += (gy - camY) * gk
    camZoom += (gz - camZoom) * gk
    const v0 = viewRect()
    camX = Math.min(hello.width - v0.w / 2, Math.max(v0.w / 2, camX))
    camY = Math.min(hello.height - v0.h / 2, Math.max(v0.h / 2 - skyRoom(v0.h), camY))
    return
  }
  let tx = hello.width / 2
  let ty = (hello.height + hello.minY) / 2
  let tz = 1
  if (VIEW === 'portrait') {
    pickFocus(now)
    const f = curr.get(focusId)
    if (f) {
      // zona morta: finché il protagonista resta nel centro dell'inquadratura la camera non lo rincorre,
      // così scatti e giravolte della creatura non diventano scatti dell'immagine
      const dx = f.x - camX
      const dy = f.y - 30 - camY
      tx = camX + Math.sign(dx) * Math.max(0, Math.abs(dx) - 60)
      ty = camY + Math.sign(dy) * Math.max(0, Math.abs(dy) - 90)
    } else {
      tx = camX
      ty = camY
    }
    tz = 1.45 + 0.1 * Math.sin(now / 23_000)
  } else {
    // regista: alterna piano largo, scena viva e inseguimento di un eroe; i momenti forti tagliano
    const t = shotTarget(now)
    tx = t.x
    ty = t.y
    tz = t.z
    // 14/11: un'inquadratura lontana non si raggiunge con una panoramica veloce (a scatti in diretta, e il mondo
    // nuovo arriva in ritardo): la scena sfuma, la telecamera salta e la scena torna, come nei viaggi
    if (!travel && hello.regions && !WIDE && Math.hypot(tx - camX, ty - camY) > viewRect().w * 0.75) {
      travel = { at: now, x: tx, y: ty, done: false, keepShot: true }
    }
    if (travel && !travel.done) {
      tx = camX
      ty = camY
    }
  }
  const k = 1 - Math.pow(0.5, dt / (VIEW === 'portrait' ? 1500 : shot?.kind === 'wide' ? 2600 : 1500))
  let mx = (tx - camX) * k
  let my = (ty - camY) * k
  {
    // velocità massima: un cambio di protagonista è un viaggio lento sulla valle, non uno strappo (dal 14/11 anche in orizzontale).
    // La velocità cambia piano (accelerazione limitata), quindi la camera parte e si ferma dolcemente.
    const dist = Math.hypot(tx - camX, ty - camY)
    const vmax = VIEW === 'portrait' ? Math.min(380, 90 + 0.22 * dist) : Math.min(460, 110 + 0.3 * dist)
    const want = Math.hypot(mx, my) / Math.max(1, dt) * 1000
    const aim = Math.min(want, vmax)
    camSpeed += (aim - camSpeed) * (1 - Math.pow(0.5, dt / 700))
    const sc = want > 1e-6 ? Math.min(1, camSpeed / want) : 0
    mx *= sc
    my *= sc
  }
  camX += mx
  camY += my
  camZoom += (tz - camZoom) * k
  // la vista non esce mai dal dipinto
  const v = viewRect()
  camX = Math.min(hello.width - v.w / 2, Math.max(v.w / 2, camX))
  camY = Math.min(hello.height - v.h / 2, Math.max(v.h / 2 - skyRoom(v.h), camY))
  // solo per guardare (?north=1): la telecamera resta al bordo nord, dove si vede l'orizzonte
  if (NORTH_TEST) camY = v.h / 2 - skyRoom(v.h)
  // solo per guardare (?look=x,y): la telecamera resta ferma su quel punto, da vicino
  if (LOOK) {
    camX = LOOK[0]
    camY = LOOK[1]
    camZoom = 2
  }
}

// ------------------------------------------------------------------ regia orizzontale
type Shot = { kind: 'wide' | 'scene' | 'follow'; start: number; until: number; id: number; x: number; y: number }
let shot: Shot | null = null
let lastWide = -1e9

/** Un eroe da seguire: casata grande, figli, sveglio; non quello appena seguito. */
function pickHero(avoid: number): number {
  let best = -1
  let bestScore = -Infinity
  for (const [id, s] of curr) {
    if (id === avoid || s.f & 1) continue
    const house = looks.get(id)?.house
    const hero = houses.length && house === houses[0].id ? 4 : houses.some((h) => h.id === house) ? 2 : 0
    const score = (children.get(id) ?? 0) * 3 + hero + s.e / 40 + (s.f & 16 ? 1 : 0) + Math.random()
    if (score > bestScore) {
      bestScore = score
      best = id
    }
  }
  return best
}

function nextShot(now: number): Shot {
  const h = hello!
  const prev = shot
  if (!prev || now - lastWide > 180_000) {
    lastWide = now
    // 15/11: nel mondo generato la panoramica si allarga dov'è la telecamera. Tornare ogni tre minuti al centro del
    // mondo, sempre la stessa inquadratura, sembrava un video che riparte.
    if (h.regions) return { kind: 'wide', start: now, until: now + 24_000, id: -1, x: camX, y: camY }
    return { kind: 'wide', start: now, until: now + 24_000, id: -1, x: h.width / 2, y: (h.height + h.minY) / 2 }
  }
  if (prev.kind !== 'follow') {
    const id = pickHero(prev.id)
    if (id !== -1) return { kind: 'follow', start: now, until: now + 35_000 + Math.random() * 15_000, id, x: 0, y: 0 }
  }
  sceneX = -1 // scegli la scena più viva adesso, senza inerzia
  const sc = pickScene(now)
  return { kind: 'scene', start: now, until: now + 35_000 + Math.random() * 15_000, id: -1, x: sc.x, y: sc.y }
}

/** Un momento forte taglia l'inquadratura, ma non più di una volta ogni 25 s (14/11: a 8 s la genesi tagliava di continuo). */
function cue(now: number, id: number, x: number, y: number): void {
  if (VIEW !== 'landscape' || !hello) return
  if (shot && now - shot.start < 25_000) return
  if (id !== -1 && curr.has(id)) shot = { kind: 'follow', start: now, until: now + 25_000, id, x: 0, y: 0 }
  else shot = { kind: 'scene', start: now, until: now + 25_000, id: -1, x, y }
}

function shotTarget(now: number): { x: number; y: number; z: number } {
  if (!shot || now > shot.until || (shot.kind === 'follow' && !curr.has(shot.id))) shot = nextShot(now)
  const breathe = 0.06 * Math.sin(now / 9000)
  if (shot.kind === 'follow') {
    const s = curr.get(shot.id)!
    return { x: s.x, y: s.y - 20, z: 2.0 + breathe }
  }
  if (shot.kind === 'scene') return { x: shot.x, y: shot.y, z: 1.65 + breathe }
  return { x: shot.x, y: shot.y, z: 1.0 }
}

// ------------------------------------------------------------------ disegno
let lastFrame = performance.now()
let fpsAvg = 60
// fps veri: frame contati in finestre di 2 s (la media di 1000/dt sovrastimava molto quando i frame sono irregolari)
let fpsCount = 0
let fpsSince = performance.now()

let drawErrors = 0
function frame(rafNow: number): void {
  // performance.now() e non il timestamp di rAF: gli eventi arrivati dopo l'inizio del frame
  // hanno istanti più recenti, e i tempi negativi rompevano le animazioni
  const now = Math.max(rafNow, performance.now())
  if (PROF && lastFrame && now - lastFrame > profWorst) profWorst = now - lastFrame
  const dt = Math.min(100, now - lastFrame)
  lastFrame = now
  fpsCount++
  if (now - fpsSince >= 2000) {
    if (PROF) {
      // ogni dieci secondi: fotogrammi, fotogramma peggiore, e per ogni pezzo i millisecondi spesi in tutto
      profFrames += fpsCount
      if (now - profSince >= 10_000) {
        profShown = `fps ${((profFrames * 1000) / (now - profSince)).toFixed(1)} peggiore ${profWorst.toFixed(0)}ms err ${drawErrors} | ms in 10s: ` + Object.entries(profT).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(' ')
        for (const k of Object.keys(profT)) profT[k] = 0
        profFrames = 0
        profWorst = 0
        profSince = now
      }
    }
    fpsAvg = (fpsCount * 1000) / (now - fpsSince)
    tuneRes(fpsAvg, now)
    fpsCount = 0
    fpsSince = now
  }
  try {
    tm('telecamera', () => {
      updateTravel(now)
      updateCamera(now, dt)
      sendView(now)
    })
    tm('disegno', () => draw(now))
    if (PROF && profShown) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)'
      ctx.fillRect(0, VH * 0.42, VW, 110)
      ctx.fillStyle = '#fff'
      ctx.font = '18px monospace'
      ctx.textBaseline = 'top'
      const per = Math.max(20, Math.floor((VW - 20) / 11))
      for (let i = 0; i < 4; i++) ctx.fillText(profShown.slice(i * per, (i + 1) * per), 10, VH * 0.42 + 6 + i * 26)
    }
    const veil = travelVeil(now)
    if (veil > 0) {
      ctx.fillStyle = `rgba(10,8,30,${veil})`
      ctx.fillRect(0, 0, VW, VH)
    }
    const pass = passVeil(now)
    if (pass > 0.002) {
      ctx.globalAlpha = 1
      ctx.fillStyle = `rgba(6,5,20,${pass.toFixed(3)})`
      ctx.fillRect(0, 0, VW, VH)
    }
    beat(now)
  } catch (e) {
    // un errore di disegno non deve mai fermare il renderer dello stream; reset() svuota anche
    // la pila dei save() rimasti aperti, che altrimenti crescerebbe a ogni errore
    ;(ctx as unknown as { reset?: () => void }).reset?.()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    if (drawErrors++ < 5) console.error('draw error', e)
  }
  requestAnimationFrame(frame)
}
if (!SHEET) requestAnimationFrame(frame)

function draw(now: number): void {
  ctx.fillStyle = '#141433'
  ctx.fillRect(0, 0, VW, VH)
  if (!hello) {
    ctx.fillStyle = '#c9c3ff'
    ctx.font = '20px sans-serif'
    ctx.fillText('VAEL is waking up...', 30, 50)
    return
  }
  const gv = genesisView(now)
  if (gv) dark = gv.dark
  const v = viewRect()
  tm('sfondo', () => drawBackground(v))

  ctx.save()
  ctx.scale(v.s, v.s)
  ctx.translate(-v.x, -v.y)
  if (DEBUG) drawTerrainDebug()
  drawLights(now, false)
  if (vegLayer && !OFF.has('veg')) {
    if (gv && gv.plants < 1) drawVegReveal(vegLayer, gv.plants, v)
    else {
      // F5: nel mondo composto le piante vive stanno un passo indietro rispetto ai pezzi dipinti
      if (hello.regions) ctx.globalAlpha = 0.72
      ctx.drawImage(vegLayer, vegOX, vegOY)
      ctx.globalAlpha = 1
      if (snowOn && snowCv) {
        // F6: la neve copre anche l'erba: ne spuntano solo le punte
        ctx.globalAlpha = 0.45
        ctx.drawImage(snowCv, snowZone.x, snowZone.y, snowZone.w, snowZone.h)
        ctx.globalAlpha = 1
      }
    }
  }
  if (hello.regions) drawNorthHills(v)
  stepSky(now)
  if (sky) {
    // le pozze sono pioggia di ieri: prima del primo giorno non ci sono
    if (!gv) drawPuddles(v)
    drawStrikeMarks(now, v)
  }
  genPtr = 0
  thingsFade = gv ? gv.things : 1
  if (thingsFade > 0) {
    if (thingsFade > 0.5) drawNests(v)
    if (!OFF.has('food')) drawFood(now, v)
    drawFruits(now, v)
    if (thingsFade > 0.5) drawItems(v)
  }
  thingsFade = 1
  drawRings(now)
  drawMemorials(now, v)
  drawPlaces(now)
  drawSleepers(now)
  if (!OFF.has('cre')) tm('creature', () => drawCreatures(now, v))
  // F5: i pezzi dipinti davanti a tutte le creature
  if (hello.regions && !OFF.has('decor')) drawGenUpTo(Infinity, v, now)
  drawPuffs(now)
  stepLeaves(now, v)
  drawGhosts(now)
  drawPredators(now)
  drawProwlers(now)
  drawSleeperZ(now)
  drawFires(now)
  if (sky) {
    drawStrikes(now, v)
    if (!OFF.has('clouds')) drawClouds(v)
  }
  drawPhrases(now)
  drawBubbles(now)
  drawMorsels(now)
  drawLights(now, true)
  if (!gv || gv.u >= GEN_DAWN) drawFireflies(now)
  ctx.restore()

  if (!gv) drawWeather(now)
  if (!gv && sky && !OFF.has('rain')) drawLocalRain(v)
  if (!vignette || vignette.width !== VW || vignette.height !== VH) vignette = makeVignette()
  ctx.drawImage(vignette, 0, 0)
  if (gv) {
    drawGenesisOverlay(now, gv)
    if (SHOW_HUD && gv.hud > 0) {
      // l'interfaccia entra in dissolvenza solo alla fine, quando il mondo passa a loro
      genesisHud = true
      ctx.filter = `opacity(${gv.hud.toFixed(3)})`
      try {
        drawHud(now)
      } finally {
        ctx.filter = 'none'
        genesisHud = false
      }
    }
    return
  }
  if (SHOW_HUD) tm('hud', () => drawHud(now))
}

/** Genesi: la vegetazione compare come un'onda da sinistra a destra, a strisce verticali sfumate. */
function drawVegReveal(layer: HTMLCanvasElement, p: number, v: { x: number; w: number }): void {
  if (p <= 0) return
  const W = layer.width
  const strip = 16
  const soft = 0.3
  const x0 = Math.max(0, Math.floor((v.x - vegOX) / strip) * strip)
  const x1 = Math.min(W, v.x - vegOX + v.w)
  for (let x = x0; x < x1; x += strip) {
    const a = clamp01((p * (1 + soft) - x / W) / soft)
    if (a <= 0) break
    ctx.globalAlpha = a
    const w = Math.min(strip, W - x)
    ctx.drawImage(layer, x, 0, w, layer.height, x + vegOX, vegOY, w, layer.height)
  }
  ctx.globalAlpha = 1
}

/** Genesi: velo del buio, il nome del mondo prima della luce, e i sottotitoli del narratore. In coordinate schermo. */
function drawGenesisOverlay(now: number, gv: GenesisView): void {
  const u = Math.min(VW, VH) / 720
  // mondo generato (12/11): il dipinto notturno è già luminoso di suo, il velo leggero non bastava a fare buio.
  // Prima dell'alba quasi nero (si intravedono solo i funghi che brillano), poi schiarisce con l'alba.
  const veil = hello?.regions ? Math.max(gv.veil, 0.9 * smooth(gv.dark)) : gv.veil
  if (veil > 0.004) {
    ctx.fillStyle = `rgba(6,5,20,${veil.toFixed(3)})`
    ctx.fillRect(0, 0, VW, VH)
  }
  // il nome del mondo: fermo durante l'attesa, se ne va quando arriva la luce
  const mark = gv.waiting ? 0.75 : 0.75 * (1 - smooth(clamp01(gv.u / (GEN_DARK * 0.9))))
  if (mark > 0.01) {
    ctx.save()
    ctx.globalAlpha = mark
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#fff8ec'
    ctx.font = `600 ${44 * u}px "Nunito", "Trebuchet MS", sans-serif`
    const y = VH * (VIEW === 'portrait' ? 0.36 : 0.42)
    ctx.fillText('V A E L', VW / 2, y)
    if (gv.waiting && genStartsAt !== null) {
      ctx.restore()
      drawGenesisCountdown(now, u, y)
      ctx.save()
    } else if (gv.waiting) {
      ctx.fillStyle = 'rgba(230,225,255,0.8)'
      ctx.font = `${17 * u}px "Nunito", "Trebuchet MS", sans-serif`
      ctx.fillText('the world has not begun yet', VW / 2, y + 44 * u)
    }
    ctx.restore()
  }
  if (SHOW_HUD) drawNarration(now, u, VIEW === 'portrait' ? u * HUD_SCALE : u)
  ctx.shadowBlur = 0
}

/** "1:02:07" sopra l'ora, "02:07" sotto */
function clockText(s: number): string {
  const t = Math.max(0, Math.ceil(s))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const ss = String(t % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${String(m).padStart(2, '0')}:${ss}`
}
/** Genesi in diretta: il conto alla rovescia sotto il nome del mondo, mentre il mondo è fermo al buio. */
function drawGenesisCountdown(now: number, u: number, y: number): void {
  const left = ((genStartsAt ?? now) - now) / 1000
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 12 * u
  ctx.fillStyle = 'rgba(230,225,255,0.75)'
  ctx.font = `600 ${15 * u}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText('F I R S T   L I G H T   I N', VW / 2, y + 62 * u)
  // nell'ultimo minuto il numero respira piano, al ritmo dei secondi
  const frac = left - Math.floor(left)
  const pulse = left < 60 && left > 0 ? 1 + 0.05 * Math.max(0, (frac - 0.7) / 0.3) : 1
  ctx.fillStyle = '#fff8ec'
  ctx.font = `700 ${Math.round(68 * u * pulse)}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText(left > 0.05 ? clockText(left) : 'now', VW / 2, y + 128 * u)
  ctx.fillStyle = 'rgba(230,225,255,0.7)'
  ctx.font = `${16 * u}px "Nunito", "Trebuchet MS", sans-serif`
  const n = genesisIndex.size
  if (n > 0) ctx.fillText(`${n} creatures wait in the dark.`, VW / 2, y + 190 * u)
  ctx.fillText('Nobody will steer what they become.', VW / 2, y + 216 * u)
  ctx.restore()
}

/** Profondità 0..1 di un punto: nel dipinto chi sta più in basso è più vicino; nel mondo generato (visto dall'alto) è uguale per tutti. */
function depthAt(y: number): number {
  if (!hello) return 0.5
  if (hello.regions) return 0.6
  return (y - hello.minY) / (hello.height - hello.minY)
}

// ------------------------------------------------------------------ F5: terreno composto con i pezzi dipinti
/** unità mondo per pixel degli strati a bassa risoluzione (tinta delle regioni, maschera del suolo povero) */
const TERRAIN_K = 4
/** lato in unità mondo di una piastrella dei fondi dipinti */
const TILE_WORLD = 620
let terrainLayer: HTMLCanvasElement | null = null
let poorMask: HTMLCanvasElement | null = null
let mixCv: HTMLCanvasElement | null = null
let terrainPaths: { water: Path2D[]; rocks: { path: Path2D; x0: number; x1: number; y0: number; y1: number }[] } | null = null
/** pezzi dipinti a terra e in acqua, fissi e decisi dal seme: nome del pezzo, piede (x, y), larghezza nel mondo, specchiato */
let terrainDecor: { x: number; y: number; kit: string; w: number; flip: boolean; glow: number }[] = []

/** i pezzi dipinti (docs/ARTE.md, scripts/kit-build.py) */
const KIT_NAMES = ['suolo-erba', 'suolo-povero', 'acqua', 'cielo', 'luna', 'collina', 'collina-2', 'fungo-1', 'fungo-2', 'fungo-3', 'ninfea', 'ninfea-2', 'ninfea-3', 'foglie-acqua', 'cespuglio', 'cespuglio-2', 'cespuglio-3', 'masso', 'masso-2', 'masso-3', 'masso-4', 'lampada', 'canneto', 'felce', 'fiori', 'tronco', 'sassi', 'albero', 'gigante', 'cristalli', 'erba-alta', 'arbusto', 'erba', 'bacche', 'alga', 'fiamma-1', 'fiamma-2', 'ceppo-bruciato', 'arbusto-bruciato', 'suolo-bruciato', 'pozza', 'suolo-fango', 'suolo-neve', 'neve', 'nuvola', 'fulmine', 'ghiaccio'] as const
const kit = new Map<string, HTMLImageElement>()
const kitPattern = new Map<string, CanvasPattern>()
let kitAsked = false
function loadKit(): void {
  if (kitAsked) return
  kitAsked = true
  for (const n of KIT_NAMES) {
    const img = new Image()
    img.onload = () => kit.set(n, img)
    img.src = `/assets/kit/${n}.webp`
  }
}
/**
 * Piante vive della simulazione disegnate con i pezzi dipinti: quattro tinte per pezzo, preparate una volta
 * (il colore della pianta viene dai suoi geni; un filtro per ogni pianta a ogni ridisegno costerebbe troppo).
 */
const PLANT_TINTS = [-32, -10, 12, 36]
const plantTints = new Map<string, HTMLCanvasElement[]>()
function plantSprite(name: string, hue01: number): HTMLCanvasElement | null {
  let set = plantTints.get(name)
  if (!set) {
    const img = kit.get(name)
    if (!img) return null
    set = PLANT_TINTS.map((deg) => {
      const cv = document.createElement('canvas')
      cv.width = 96
      cv.height = Math.max(1, Math.round((96 * img.height) / img.width))
      const g = cv.getContext('2d')!
      g.filter = `hue-rotate(${deg}deg)`
      g.drawImage(img, 0, 0, cv.width, cv.height)
      return cv
    })
    plantTints.set(name, set)
  }
  return set[Math.min(set.length - 1, Math.floor(hue01 * set.length))]
}
/** disegna una pianta viva col suo pezzo dipinto, piede in (x, y); false se il pezzo non è ancora arrivato */
function drawPlantKit(g: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, hue01: number): boolean {
  if (!hello?.regions) return false
  const sp = plantSprite(name, hue01)
  if (!sp) return false
  const h = (w * sp.height) / sp.width
  g.drawImage(sp, x - w / 2, y + 2 - h, w, h)
  return true
}

function patternOf(name: string): CanvasPattern | null {
  let p = kitPattern.get(name)
  if (p) return p
  const img = kit.get(name)
  if (!img) return null
  p = ctx.createPattern(img, 'repeat') ?? undefined
  if (!p) return null
  p.setTransform(new DOMMatrix().scale(TILE_WORLD / img.width))
  kitPattern.set(name, p)
  return p
}

function blobPath(p: number[]): Path2D {
  // curva morbida per i punti medi dei lati
  const path = new Path2D()
  const n = p.length / 2
  const mx = (i: number) => (p[(i % n) * 2] + p[((i + 1) % n) * 2]) / 2
  const my = (i: number) => (p[(i % n) * 2 + 1] + p[((i + 1) % n) * 2 + 1]) / 2
  path.moveTo(mx(0), my(0))
  for (let i = 1; i <= n; i++) path.quadraticCurveTo(p[(i % n) * 2], p[(i % n) * 2 + 1], mx(i), my(i))
  path.closePath()
  return path
}

function buildTerrain(): void {
  if (!hello?.regions) return
  loadKit()
  const g = hello.regions
  const seed = hello.seed
  const w = Math.ceil(hello.width / TERRAIN_K)
  const h = Math.ceil(hello.height / TERRAIN_K)
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const c2 = cv.getContext('2d')!
  const img = c2.createImageData(w, h)
  const d = img.data
  const mk = document.createElement('canvas')
  mk.width = w
  mk.height = h
  const m2 = mk.getContext('2d')!
  const mimg = m2.createImageData(w, h)
  const md = mimg.data
  // campo interpolato fra i centri delle celle
  const at = (f: number[], x: number, y: number): number => {
    const fx = Math.min(g.cols - 1, Math.max(0, x / g.cell - 0.5))
    const fy = Math.min(g.rows - 1, Math.max(0, y / g.cell - 0.5))
    const i = Math.min(g.cols - 2, Math.floor(fx))
    const j = Math.min(g.rows - 2, Math.floor(fy))
    const tx = fx - i
    const ty = fy - j
    const a = f[j * g.cols + i]
    const b = f[j * g.cols + i + 1]
    const c = f[(j + 1) * g.cols + i]
    const e = f[(j + 1) * g.cols + i + 1]
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + e) * tx * ty
  }
  const hash = (x: number, y: number) => {
    let n = (Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed) | 0
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  for (let py = 0; py < h; py++)
    for (let px = 0; px < w; px++) {
      const x = px * TERRAIN_K
      const y = py * TERRAIN_K
      const f = at(g.fertile, x, y)
      const wt = at(g.wet, x, y)
      const wm = at(g.warm, x, y)
      // tinta delle regioni: si stende leggera sopra il prato dipinto (l'umido tira al blu, il caldo al magenta)
      const k = (py * w + px) * 4
      d[k] = 44 - 20 * f + 26 * wm - 6 * wt
      d[k + 1] = 38 + 44 * f + 6 * wt - 6 * wm
      d[k + 2] = 82 - 14 * f + 30 * wt
      d[k + 3] = 255
      // maschera del suolo povero: piena sotto 0,25 di fertilità, niente sopra 0,55, col bordo mosso
      const edge = (hash(px >> 2, py >> 2) - 0.5) * 0.08
      const poor = Math.min(1, Math.max(0, (0.55 - f + edge) / 0.3))
      md[k] = md[k + 1] = md[k + 2] = 255
      md[k + 3] = 255 * poor * poor * (3 - 2 * poor)
    }
  c2.putImageData(img, 0, 0)
  m2.putImageData(mimg, 0, 0)
  terrainLayer = cv
  poorMask = mk
  terrainPaths = {
    water: hello.water.map(blobPath),
    rocks: hello.rocks.map((p) => {
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (let i = 0; i < p.length; i += 2) {
        x0 = Math.min(x0, p[i])
        x1 = Math.max(x1, p[i])
        y0 = Math.min(y0, p[i + 1])
        y1 = Math.max(y1, p[i + 1])
      }
      return { path: blobPath(p), x0, x1, y0, y1 }
    }),
  }
  // pezzi dipinti: una cella ogni 150 unità, il seme decide se e cosa
  terrainDecor = []
  const inAny = (paths: Path2D[], x: number, y: number) => paths.some((q) => c2.isPointInPath(q, x, y))
  const rockPaths = terrainPaths.rocks.map((r) => r.path)
  const waterAt = (x: number, y: number) => inAny(terrainPaths!.water, x, y)
  const around = (x: number, y: number, r: number, test: (x: number, y: number) => boolean) => [test(x + r, y), test(x - r, y), test(x, y + r), test(x, y - r)]
  const CELL = 150
  for (let cy = 0; cy * CELL < hello.height; cy++)
    for (let cx = 0; cx * CELL < hello.width; cx++) {
      const u = hash(cx + 500, cy + 700)
      const x = (cx + 0.15 + 0.7 * hash(cx + 31, cy + 17)) * CELL
      const y = (cy + 0.15 + 0.7 * hash(cx + 77, cy + 5)) * CELL
      if (inAny(rockPaths, x, y)) continue
      const flip = hash(cx + 9, cy + 41) < 0.5
      const size = 0.85 + 0.35 * hash(cx + 3, cy + 91)
      const put = (name: string, width: number, glow = 0) => terrainDecor.push({ x, y, kit: name, w: width * size, flip, glow })
      if (waterAt(x, y)) {
        // solo ben dentro l'acqua
        if (!around(x, y, 45, waterAt).every(Boolean)) continue
        if (u < 0.3) put(['ninfea', 'ninfea-2', 'ninfea-3'][Math.floor(hash(cx + 1, cy + 2) * 3)], 78, 1)
        else if (u < 0.62) put('foglie-acqua', 120)
        continue
      }
      if (around(x, y, 40, waterAt).some(Boolean)) {
        if (u < 0.6) put('canneto', 100)
        continue
      }
      const f = at(g.fertile, x, y)
      const pick = hash(cx + 1, cy + 2)
      const wetHere = at(g.wet, x, y)
      if (u < 0.035 && f > 0.5) {
        // collinette e alberi vogliono spazio: niente acqua né rocce attorno
        if (!around(x, y - 60, 230, (a, b) => waterAt(a, b) || inAny(rockPaths, a, b)).some(Boolean)) pick < 0.4 ? put('albero', 340, 0.8) : put(pick < 0.7 ? 'collina' : 'collina-2', 470, 0.5)
      } else if (u < 0.085) {
        if (f > 0.4) pick < 0.4 ? put('fungo-1', 175, 1) : pick < 0.75 ? put('fungo-2', 175, 1) : put('fungo-3', 80, 1)
        else pick < 0.45 ? put('cristalli', 74, 1) : pick < 0.75 ? put('masso-4', 92) : put('sassi', 72)
      } else if (u < 0.17) {
        if (f > 0.45) put(['cespuglio', 'cespuglio-2', 'cespuglio-3'][Math.floor(pick * 3)], 110)
        else pick < 0.5 ? put('arbusto', 112) : put('sassi', 60)
      } else if (u < 0.25) {
        if (f > 0.4) wetHere > 0.6 && pick < 0.4 ? put('gigante', 200) : put('felce', 100)
        else if (pick < 0.6) put('erba-alta', 105)
      } else if (u < 0.31) {
        if (f > 0.3) put('lampada', 84, 1)
      } else if (u < 0.37) {
        if (f > 0.5) put('fiori', 90, 0.6)
      } else if (u < 0.4) put('tronco', 180, 0.3)
    }
  // chi sta più in basso è più vicino: si disegna dopo
  // 14/11: gli oggetti bassi (tronchi, cespugli, sassi, fiori) non sono ostacoli nel mondo e le creature li attraversano:
  // contano dalla loro cima invece che dal piede, così chi li attraversa viene disegnato sopra e sembra scavalcarli
  // invece di passarci sotto. Gli oggetti alti (funghi, alberi, colline, massi) coprono ancora chi sta dietro.
  const LOW = /^(tronco|cespuglio|arbusto|sassi|fiori)/
  genList = [...terrainPaths.rocks.map((r) => ({ y: r.y1, rock: r })), ...terrainDecor.map((d) => ({ y: LOW.test(d.kit) ? d.y - d.w * 0.55 : d.y, decor: d }))].sort((a, b) => a.y - b.y)
}

function drawKit(name: string, x: number, y: number, w: number, flip: boolean): number {
  const img = kit.get(name)
  if (!img) return 0
  const h = (w * img.height) / img.width
  if (flip) {
    ctx.save()
    ctx.translate(x, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(img, -w / 2, y - h, w, h)
    ctx.restore()
  } else ctx.drawImage(img, x - w / 2, y - h, w, h)
  return h
}

type GenRock = { path: Path2D; x0: number; x1: number; y0: number; y1: number }
type GenDecor = { x: number; y: number; kit: string; w: number; flip: boolean; glow: number }
/** massi e pezzi dipinti in un solo elenco ordinato per piede: si disegnano intrecciati alle creature, chi è più in basso copre */
let genList: { y: number; rock?: GenRock; decor?: GenDecor }[] = []
let genPtr = 0

function drawDecorItem(d: GenDecor, day: number, now: number): void {
  const water = d.kit.startsWith('ninfea') || d.kit === 'foglie-acqua'
  if (!water) {
    // ombra morbida al piede
    // sfumata dal centro: una macchia piena sembrava una chiazza di terra nuda
    const sw = d.w * (d.w > 300 ? 0.3 : 0.4)
    const sh = d.w * 0.075
    const sg = ctx.createRadialGradient(d.x, d.y - 2, 0, d.x, d.y - 2, sw)
    sg.addColorStop(0, 'rgba(8,6,28,0.4)')
    sg.addColorStop(0.6, 'rgba(8,6,28,0.2)')
    sg.addColorStop(1, 'rgba(8,6,28,0)')
    ctx.save()
    ctx.translate(d.x, d.y - 2)
    ctx.scale(1, sh / sw)
    ctx.translate(-d.x, -(d.y - 2))
    ctx.fillStyle = sg
    ctx.beginPath()
    ctx.arc(d.x, d.y - 2, sw, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // sull'acqua i pezzi dondolano appena
  const bob = water ? Math.sin(now / 1900 + d.x * 0.03) * 1.5 : 0
  const h = drawKit(d.kit, d.x, d.y + (water ? d.w * 0.3 : 4) + bob, d.w, d.flip)
  if (h && d.glow > 0 && day < 0.9) {
    // di notte chi fa luce la spande attorno (i cristalli fredda, gli altri calda)
    const pulse = 0.85 + 0.15 * Math.sin(now / 2300 + d.x * 0.01 + d.y * 0.02)
    const gy = d.y - h * (water ? 0.2 : 0.55)
    const r = d.w * 0.9
    const rgb = d.kit === 'cristalli' ? '150,225,255' : '255,205,150'
    const gr = ctx.createRadialGradient(d.x, gy, 0, d.x, gy, r)
    gr.addColorStop(0, `rgba(${rgb},${0.2 * d.glow * (1 - day) * pulse})`)
    gr.addColorStop(1, `rgba(${rgb},0)`)
    ctx.globalCompositeOperation = 'lighter'
    ctx.fillStyle = gr
    ctx.fillRect(d.x - r, gy - r, r * 2, r * 2)
    ctx.globalCompositeOperation = 'source-over'
  }
}

function drawRockItem(r: GenRock): void {
  // il pezzo dipinto, largo quanto l'ingombro vero, col piede sul bordo basso
  const w = (r.x1 - r.x0) * 1.12
  const cx = (r.x0 + r.x1) / 2
  ctx.fillStyle = 'rgba(8,6,24,0.4)'
  ctx.beginPath()
  ctx.ellipse(cx + 4, r.y1 - 2, w * 0.5, (r.y1 - r.y0) * 0.32, 0, 0, Math.PI * 2)
  ctx.fill()
  // tre massi dipinti: quelli piatti dove l'ingombro è basso e largo
  const flat = (r.y1 - r.y0) / (r.x1 - r.x0) < 0.47
  const name = flat ? (Math.round(r.x0) % 2 ? 'masso-2' : 'masso-3') : 'masso'
  if (kit.has(name)) drawKit(name, cx, r.y1 + 6, w, Math.round(r.y0) % 2 === 0)
  else if (kit.has('masso')) drawKit('masso', cx, r.y1 + 6, w, false)
  else {
    ctx.fillStyle = '#57488a'
    ctx.fill(r.path)
  }
}

/**
 * Disegna massi e pezzi dipinti col piede sopra `yTo` che non sono ancora stati disegnati in questo fotogramma
 * (dentro la trasformazione del mondo). Si chiama prima di ogni creatura, in ordine di y, e alla fine con Infinity.
 */
function drawGenUpTo(yTo: number, v: { x: number; y: number; w: number; h: number }, now: number): void {
  const day = smooth(1 - dark)
  while (genPtr < genList.length && genList[genPtr].y < yTo) {
    const it = genList[genPtr++]
    if (it.rock) {
      const r = it.rock
      if (r.x1 < v.x - 60 || r.x0 > v.x + v.w + 60 || r.y1 < v.y - 60 || r.y0 > v.y + v.h + 200) continue
      drawRockItem(r)
    } else if (it.decor) {
      const d = it.decor
      if (d.x < v.x - d.w || d.x > v.x + v.w + d.w || d.y < v.y - 20 || d.y > v.y + v.h + d.w) continue
      drawDecorItem(d, day, now)
    }
  }
}

/** una volta al secondo: la neve nella zona dipinta è cambiata? */
function snowChanged(now: number): boolean {
  if (now - snowSigAt < 1000) return false
  snowSigAt = now
  return snowSignature(groundCache) !== snowSig
}

/** quanto margine (unità mondo) ha il suolo già dipinto attorno alla vista */
const GROUND_MARGIN = 420
/** il suolo si dipinge a risoluzione ridotta e si ingrandisce: è una pittura morbida, non si nota, e costa un terzo */
const GROUND_Q = 0.6
const groundCache: { cv: HTMLCanvasElement | null; x: number; y: number; w: number; h: number; s: number; day: number; terrain: HTMLCanvasElement | null } = { cv: null, x: 0, y: 0, w: 0, h: 0, s: 1, day: -1, terrain: null }

/** Dipinge il suolo di una zona del mondo (z, alla scala z.s) su una tela di W x H pixel. */
function paintGround(g: CanvasRenderingContext2D, z: { x: number; y: number; w: number; h: number; s: number }, W: number, H: number, day: number, erba: CanvasPattern | null, povero: CanvasPattern | null): void {
  if (!terrainLayer || !poorMask) return
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalCompositeOperation = 'source-over'
  g.globalAlpha = 1
  g.imageSmoothingEnabled = true
  g.clearRect(0, 0, W, H)
  if (erba) {
    // prato dipinto, ancorato al mondo
    g.setTransform(z.s, 0, 0, z.s, -z.x * z.s, -z.y * z.s)
    g.fillStyle = erba
    g.fillRect(z.x, z.y, z.w, z.h)
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (povero && !OFF.has('mix')) {
      // suolo povero solo dove la fertilità è bassa: si dipinge a parte e si ritaglia con la maschera
      if (!mixCv || mixCv.width !== W || mixCv.height !== H) {
        mixCv = document.createElement('canvas')
        mixCv.width = W
        mixCv.height = H
      }
      const m = mixCv.getContext('2d')!
      m.globalCompositeOperation = 'source-over'
      m.clearRect(0, 0, W, H)
      m.setTransform(z.s, 0, 0, z.s, -z.x * z.s, -z.y * z.s)
      m.fillStyle = povero
      m.fillRect(z.x, z.y, z.w, z.h)
      m.setTransform(1, 0, 0, 1, 0, 0)
      m.globalCompositeOperation = 'destination-in'
      m.drawImage(poorMask, z.x / TERRAIN_K, z.y / TERRAIN_K, z.w / TERRAIN_K, z.h / TERRAIN_K, 0, 0, W, H)
      g.drawImage(mixCv, 0, 0)
    }
    // tinta delle regioni, leggera
    g.globalAlpha = OFF.has('tint') ? 0 : 0.22
    g.drawImage(terrainLayer, z.x / TERRAIN_K, z.y / TERRAIN_K, z.w / TERRAIN_K, z.h / TERRAIN_K, 0, 0, W, H)
    g.globalAlpha = 1
  } else g.drawImage(terrainLayer, z.x / TERRAIN_K, z.y / TERRAIN_K, z.w / TERRAIN_K, z.h / TERRAIN_K, 0, 0, W, H)
  if (day > 0.01 && !OFF.has('day')) {
    // di giorno il terreno si schiarisce e si scalda
    g.globalCompositeOperation = 'screen'
    g.fillStyle = `rgba(70,130,84,${0.42 * day})`
    g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = 'source-over'
  }
}

function drawGenTerrain(v: { x: number; y: number; w: number; h: number; s: number }): void {
  if (!hello) return
  if (!terrainLayer) tm('rifaTerreno', () => buildTerrain())
  if (!terrainLayer || !terrainPaths || !poorMask) return
  const day = smooth(1 - dark)
  const now = performance.now()
  const tGen = performance.now()
  const erba = patternOf('suolo-erba')
  const povero = patternOf('suolo-povero')
  const acqua = patternOf('acqua')
  ctx.imageSmoothingEnabled = true
  // Il suolo (prato, suolo povero, tinta delle regioni, luce del giorno) si dipinge su una tela a parte, grande
  // quanto la vista più un margine, e a ogni fotogramma si copia e basta. Sull'HP ridipingerlo ogni volta costava
  // 150 ms a fotogramma (misurato il 12/11); così si ridipinge solo quando la telecamera esce dal margine,
  // cambia molto l'ingrandimento o cambia la luce.
  const gc = groundCache
  const stale =
    !gc.cv ||
    v.x < gc.x || v.y < gc.y || v.x + v.w > gc.x + gc.w || v.y + v.h > gc.y + gc.h ||
    v.s > gc.s * 1.12 || v.s < gc.s * 0.8 ||
    Math.abs(day - gc.day) > 0.06 || gc.terrain !== terrainLayer ||
    snowChanged(now)
  if (stale) {
    const m = GROUND_MARGIN
    gc.x = v.x - m
    gc.y = v.y - m
    gc.w = v.w + 2 * m
    gc.h = v.h + 2 * m
    gc.s = v.s
    gc.day = day
    gc.terrain = terrainLayer
    const W = Math.ceil(gc.w * v.s * GROUND_Q)
    const H = Math.ceil(gc.h * v.s * GROUND_Q)
    const zq = { x: gc.x, y: gc.y, w: gc.w, h: gc.h, s: v.s * GROUND_Q }
    if (!gc.cv || gc.cv.width !== W || gc.cv.height !== H) {
      gc.cv = document.createElement('canvas')
      gc.cv.width = W
      gc.cv.height = H
    }
    tm('rifaSuolo', () => paintGround(gc.cv!.getContext('2d')!, zq, W, H, day, erba, povero))
    tm('rifaNeve', () => paintSnow(zq, W, H))
    snowSig = snowSignature(gc)
  }
  ctx.drawImage(gc.cv!, (gc.x - v.x) * v.s, (gc.y - v.y) * v.s, gc.w * v.s, gc.h * v.s)
  // F6: il manto di neve sta sul terreno e sotto l'acqua
  if (PROF) profT.sfondoPrima = (profT.sfondoPrima ?? 0) + performance.now() - tGen
  if (snowOn && snowCv) ctx.drawImage(snowCv, (gc.x - v.x) * v.s, (gc.y - v.y) * v.s, gc.w * v.s, gc.h * v.s)
  const tAcqua = performance.now()
  ctx.save()
  ctx.scale(v.s, v.s)
  ctx.translate(-v.x, -v.y)
  ctx.lineJoin = 'round'
  const boxes = waterBoxes()
  for (let wi = 0; wi < (OFF.has('water') ? 0 : terrainPaths.water.length); wi++) {
    const p = terrainPaths.water[wi]
    // fuori vista non si disegna: ogni lago costa una decina di tracciati, e in un mondo grande sono decine
    const bb = boxes[wi]
    if (bb && (bb[2] < v.x - 60 || bb[0] > v.x + v.w + 60 || bb[3] < v.y - 60 || bb[1] > v.y + v.h + 60)) continue
    // riva: sabbia umida, poi alone chiaro
    ctx.strokeStyle = day > 0.5 ? 'rgba(196,186,150,0.5)' : 'rgba(92,96,140,0.5)'
    ctx.lineWidth = 34
    ctx.stroke(p)
    ctx.strokeStyle = `rgba(120,225,235,${0.2 + 0.1 * day})`
    ctx.lineWidth = 18
    ctx.stroke(p)
    ctx.fillStyle = acqua ?? (day > 0.5 ? '#2f8fb5' : '#1c4f86')
    ctx.fill(p)
    // acqua bassa lungo il bordo
    ctx.save()
    ctx.clip(p)
    if (day > 0.01) {
      ctx.fillStyle = `rgba(90,170,210,${0.3 * day})`
      ctx.fill(p)
    }
    if (sky) {
      // F6: col gelo il lago si vela di ghiaccio, dal bordo verso il centro
      const wc = waterCenter(p)
      const ice = wc ? Math.min(1, Math.max(0, (skyAt(3, wc[0], wc[1]) - 0.2) / 0.5)) : 0
      if (ice > 0) {
        // solo un bordo di ghiaccio lungo la riva: chi nuota al centro resta in acqua libera (nessuna regola nuova)
        ctx.fillStyle = `rgba(214,236,250,${0.1 * ice})`
        ctx.fill(p)
        ctx.strokeStyle = `rgba(236,248,255,${0.6 * ice})`
        ctx.lineWidth = 24 + 46 * ice
        ctx.stroke(p)
      }
    }
    ctx.strokeStyle = day > 0.5 ? 'rgba(120,215,225,0.4)' : 'rgba(70,150,200,0.32)'
    ctx.lineWidth = 46
    ctx.stroke(p)
    ctx.strokeStyle = day > 0.5 ? 'rgba(190,240,240,0.3)' : 'rgba(120,200,235,0.24)'
    ctx.lineWidth = 16
    ctx.stroke(p)
    ctx.restore()
    ctx.strokeStyle = `rgba(190,245,255,${0.5 + 0.2 * day})`
    ctx.lineWidth = 2.5
    ctx.stroke(p)
  }
  ctx.restore()
  if (PROF) profT.acqua = (profT.acqua ?? 0) + performance.now() - tAcqua
  if (OFF.has('vig')) return
  // luce d'insieme: bordi più scuri, e di notte un chiarore freddo dall'alto
  const vg = ctx.createRadialGradient(VW / 2, VH * 0.45, Math.min(VW, VH) * 0.35, VW / 2, VH * 0.5, Math.max(VW, VH) * 0.78)
  vg.addColorStop(0, 'rgba(8,6,30,0)')
  vg.addColorStop(1, `rgba(8,6,30,${0.5 - 0.25 * day})`)
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, VW, VH)
  if (day < 0.99) {
    const mg = ctx.createRadialGradient(VW * 0.68, -VH * 0.1, 0, VW * 0.68, -VH * 0.1, VH * 0.9)
    mg.addColorStop(0, `rgba(170,190,255,${0.2 * (1 - day)})`)
    mg.addColorStop(1, 'rgba(170,190,255,0)')
    ctx.fillStyle = mg
    ctx.fillRect(0, 0, VW, VH)
  }
}

/** F5: quanta vista può salire oltre il bordo nord del mondo generato, per mostrare l'orizzonte (frazione dell'altezza) */
const SKY_ROOM = 0.4
function skyRoom(h: number): number {
  return hello?.regions && !WIDE ? SKY_ROOM * h : 0
}

/**
 * F5: oltre il bordo nord c'è l'orizzonte: colline dipinte, il cielo e la luna. Si vede quando la telecamera segue
 * qualcuno vicino al bordo. In coordinate schermo; chi vive sta sempre davanti (si disegna dopo).
 */
function drawNorthSky(v: { x: number; y: number; w: number; h: number; s: number }): void {
  if (v.y >= 0) return
  const hy = Math.min(VH, -v.y * v.s) // dove cade l'orizzonte sullo schermo
  const day = smooth(1 - dark)
  const cielo = kit.get('cielo')
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, VW, hy)
  ctx.clip()
  ctx.fillStyle = '#0c0f2e'
  ctx.fillRect(0, 0, VW, hy)
  // il cielo dipinto: alto quanto la fascia che la telecamera può mostrare, appoggiato all'orizzonte, scorre piano
  const band = Math.max(SKY_ROOM * VH, 1)
  if (cielo) {
    const tw = (band * cielo.width) / cielo.height
    // il dipinto del cielo è già senza cuciture in orizzontale: si ripete così com'è (specchiarlo crea nuvole gemelle)
    const off = (((v.x * v.s * 0.12) % tw) + tw) % tw
    for (let x = -off; x < VW; x += tw) ctx.drawImage(cielo, x, hy - band, tw + 1, band)
    if (hy > band + 1) {
      // quando si vede più cielo di quanto ne copre il dipinto (vista dall'alto), in cima sfuma nel blu fondo
      // invece di finire con un bordo netto che taglia le nuvole
      const fade = ctx.createLinearGradient(0, hy - band, 0, hy - band * 0.55)
      fade.addColorStop(0, 'rgba(12,15,46,1)')
      fade.addColorStop(1, 'rgba(12,15,46,0)')
      ctx.fillStyle = fade
      ctx.fillRect(0, hy - band - 1, VW, band * 0.45 + 2)
    }
  }
  // la luna: una sola, lontana, quasi ferma mentre il mondo scorre
  const luna = kit.get('luna')
  if (luna && hello) {
    const lw = Math.min(VW, VH) * 0.26
    const lx = VW * 0.5 + (hello.width / 2 - (v.x + v.w / 2)) * v.s * 0.04
    ctx.globalAlpha = 1 - 0.85 * day
    ctx.drawImage(luna, lx - lw / 2, hy - band * 0.86, lw, (lw * luna.height) / luna.width)
    ctx.globalAlpha = 1
  }
  if (day > 0.01) {
    // di giorno il cielo si schiarisce
    const g = ctx.createLinearGradient(0, hy - band, 0, hy)
    g.addColorStop(0, `rgba(96,150,214,${0.75 * day})`)
    g.addColorStop(1, `rgba(190,224,236,${0.8 * day})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, VW, hy)
  }
  ctx.restore()
}

/** Le colline dell'orizzonte e la foschia, sopra l'erba del bordo e dietro a chi vive. In coordinate mondo. */
function drawNorthHills(v: { x: number; y: number; w: number; h: number }): void {
  if (v.y >= 60) return
  const day = smooth(1 - dark)
  // sempre le stesse nello stesso posto, col piede appena dentro il mondo
  // colline piccole e fitte: l'orizzonte è uno sfondo, non deve coprire chi vive
  const step = 360
  for (let k = Math.floor((v.x - 600) / step); k <= Math.ceil((v.x + v.w + 600) / step); k++) {
    const img = kit.get(hash2(k, 77) < 0.5 ? 'collina' : 'collina-2')
    if (!img) continue
    const wx = (k + 0.5 + 0.5 * (hash2(k, 31) - 0.5)) * step
    const ww = 360 + 170 * hash2(k, 13)
    const hh = (ww * img.height) / img.width
    ctx.drawImage(img, wx - ww / 2, 30 - hh, ww, hh)
  }
  // un velo di foschia dove la terra incontra le colline
  const mist = ctx.createLinearGradient(0, -10, 0, 130)
  const tone = day > 0.5 ? '200,228,236' : '70,84,150'
  mist.addColorStop(0, `rgba(${tone},0)`)
  mist.addColorStop(0.35, `rgba(${tone},0.5)`)
  mist.addColorStop(1, `rgba(${tone},0)`)
  ctx.fillStyle = mist
  ctx.fillRect(v.x, -10, v.w, 140)
}

/** F6: laghi che stanno cambiando forma: da dove, verso dove, da quando */
let lakeMove: { from: number[][]; to: number[][]; at: number } | null = null
const LAKE_MOVE_MS = 3000
function stepLakeMove(now: number): void {
  if (!lakeMove || !hello || !terrainPaths) return
  const u = Math.min(1, (now - lakeMove.at) / LAKE_MOVE_MS)
  const e = u * u * (3 - 2 * u)
  const mid = lakeMove.to.map((p, k) => p.map((n, i) => lakeMove!.from[k][i] + (n - lakeMove!.from[k][i]) * e))
  if (u >= 1) {
    hello.water = lakeMove.to
    lakeMove = null
    terrainLayer = null
    return
  }
  terrainPaths.water = mid.map(blobPath)
}

function drawBackground(v: { x: number; y: number; w: number; h: number; s: number }): void {
  if (!hello) return
  if (hello.regions) {
    tm('laghiMossi', () => stepLakeMove(performance.now()))
    tm('terreno', () => drawGenTerrain(v))
    tm('cieloNord', () => drawNorthSky(v))
    return
  }
  const day = smooth(1 - dark)
  hello.panels.forEach((p, i) => {
    const pics = panelPics[i]
    if (!pics?.night) return
    // parte del pannello che cade nella vista
    const x0 = Math.max(v.x, p.x)
    const x1 = Math.min(v.x + v.w, p.x + p.w)
    if (x1 <= x0) return
    const kx = pics.night.width / p.w
    const ky = pics.night.height / hello!.height
    const sx = (x0 - p.x) * kx
    const sw = (x1 - x0) * kx
    const sy = v.y * ky
    const sh = v.h * ky
    // +1 px di sovrapposizione: niente cuciture tra pannelli
    const dx = Math.floor((x0 - v.x) * v.s)
    const dw = Math.ceil((x1 - x0) * v.s) + 1
    ctx.drawImage(pics.night, sx, sy, sw, sh, dx, 0, dw, VH)
    if (pics.day && day > 0.01) {
      ctx.globalAlpha = day
      ctx.drawImage(pics.day, sx, sy, sw, sh, dx, 0, dw, VH)
      ctx.globalAlpha = 1
    }
  })
}

/** Debug: contorni di acqua (azzurro) e massi (rosso) sopra il dipinto. */
function drawTerrainDebug(): void {
  if (!hello) return
  ctx.lineWidth = 2
  const poly = (p: number[]) => {
    ctx.beginPath()
    ctx.moveTo(p[0], p[1])
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.fillStyle = 'rgba(0,255,255,0.15)'
  ctx.strokeStyle = 'rgba(0,255,255,0.8)'
  hello.water.forEach(poly)
  ctx.fillStyle = 'rgba(255,60,60,0.15)'
  ctx.strokeStyle = 'rgba(255,60,60,0.8)'
  hello.rocks.forEach(poly)
}

function drawFood(now: number, v: { x: number; y: number; w: number; h: number }): void {
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < food.length; i += 3) {
    const x = food[i]
    const y = food[i + 1]
    if (x < v.x - 20 || x > v.x + v.w + 20 || y < v.y - 20 || y > v.y + v.h + 20) continue
    // F3: la carne non brilla (è un resto, non un fiore)
    if (food[i + 2] === 3) continue
    const pulse = 0.75 + 0.25 * Math.sin(now / 900 + i)
    const r = 9 * pulse
    ctx.globalAlpha = (0.55 + dark * 0.4) * thingsFade
    ctx.drawImage(food[i + 2] === 1 ? haloLotus : haloFood, x - r, y - r, r * 2, r * 2)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  for (let i = 0; i < food.length; i += 3) {
    const x = food[i]
    const y = food[i + 1]
    if (x < v.x - 20 || x > v.x + v.w + 20 || y < v.y - 20 || y > v.y + v.h + 20) continue
    const fk = food[i + 2]
    if (fk === 3) {
      // F3: un pezzo di carcassa: sobrio, opaco, senza sangue: due lobi malva che sfumano nel terreno
      ctx.globalAlpha = 0.85 * thingsFade
      ctx.fillStyle = '#9c7791'
      ctx.beginPath()
      ctx.ellipse(x - 1.2, y, 3.1, 2.2, 0.4, 0, Math.PI * 2)
      ctx.ellipse(x + 1.6, y + 0.6, 2.2, 1.7, -0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = 1
      continue
    }
    ctx.fillStyle = fk === 1 ? '#ffc6dc' : fk === 2 ? '#ff5fa8' : '#fff0b8'
    ctx.beginPath()
    ctx.arc(x, y, fk === 2 ? 3.2 : 2.4, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Luce dal cielo: alone a terra (sotto) e colonna morbida (sopra le creature). Sprite fatti una volta. */
const beam = (() => {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 256
  const g = c.getContext('2d')!
  const h = g.createLinearGradient(0, 0, 64, 0)
  h.addColorStop(0, 'rgba(255,240,200,0)')
  h.addColorStop(0.5, 'rgba(255,240,200,1)')
  h.addColorStop(1, 'rgba(255,240,200,0)')
  g.fillStyle = h
  g.fillRect(0, 0, 64, 256)
  g.globalCompositeOperation = 'destination-in'
  const v = g.createLinearGradient(0, 0, 0, 256)
  v.addColorStop(0, 'rgba(0,0,0,0)')
  v.addColorStop(0.6, 'rgba(0,0,0,0.55)')
  v.addColorStop(1, 'rgba(0,0,0,0.9)')
  g.fillStyle = v
  g.fillRect(0, 0, 64, 256)
  return c
})()
const pool = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,236,190,0.9)')
  r.addColorStop(0.5, 'rgba(255,220,170,0.35)')
  r.addColorStop(1, 'rgba(255,220,170,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return c
})()
function drawLights(now: number, top: boolean): void {
  if (!lights.length || !hello) return
  ctx.globalCompositeOperation = 'lighter'
  for (const l of lights) {
    const left = (l.until - tick) / hello.tps
    if (left <= 0) continue
    const fade = Math.min(1, left / 3) * (0.8 + 0.2 * Math.sin(now / 700 + l.x))
    if (top) {
      const w = l.r * 0.9
      const h = l.y - hello.minY + 120
      ctx.globalAlpha = 0.28 * fade
      ctx.drawImage(beam, l.x - w / 2, l.y - h, w, h)
    } else {
      ctx.globalAlpha = (l.food ? 0.75 : 0.5) * fade
      ctx.drawImage(pool, l.x - l.r, l.y - l.r * 0.5, l.r * 2, l.r)
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  if (top) lights = lights.filter((l) => l.until > tick)
}

function drawRings(now: number): void {
  ctx.lineWidth = 1.2
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]
    const t = (now - r.at) / 1600
    if (t > 1) {
      rings.splice(i, 1)
      continue
    }
    ctx.strokeStyle = `hsla(${r.hue},90%,80%,${(1 - t) * 0.5})`
    ctx.beginPath()
    ctx.ellipse(r.x, r.y, 6 + t * 40, (6 + t * 40) * 0.55, 0, 0, Math.PI * 2)
    ctx.stroke()
  }
}

/** Stato d'animazione per creatura: solo grafica, non tocca la simulazione. */
interface Anim {
  phase: number
  face: number
  tilt: number
  bumpAt: number
  /** ultima giravolta: si girano di scatto con un saltello, non ruotando come una carta */
  turnAt: number
  blinkAt: number
  lastA: number
  lastT: number
  /** mangiare: l'energia sale -> masticata con briciole */
  lastE: number
  eatAt: number
  /** morso: scatto in avanti verso il bersaglio; colpito: sobbalzo */
  biteAt: number
  biteDir: number
  hitAt: number
  /** C2: sguardo (coordinate del mondo, versore) e quando è stato scelto il bersaglio */
  gx: number
  gy: number
  gazeAt: number
}
const anims = new Map<number, Anim>()

/** C2: dove guarda una creatura: il cibo più vicino se è a portata, il partner quando corteggia, altrimenti davanti a sé. */
function gazeTarget(c: { x: number; y: number; a: number; f: number }, id: number): [number, number] {
  let bx = Math.cos(c.a)
  let by = Math.sin(c.a)
  let best = 45 * 45
  if ((c.f & 2) === 2) {
    // corteggia: guarda il più vicino degli altri
    for (const [oid, o] of curr) {
      if (oid === id) continue
      const d = (o.x - c.x) ** 2 + (o.y - c.y) ** 2
      if (d < best) (best = d), (bx = o.x - c.x), (by = o.y - c.y)
    }
  } else {
    for (let i = 0; i < food.length; i += 3) {
      const d = (food[i] - c.x) ** 2 + (food[i + 1] - c.y) ** 2
      if (d < best) (best = d), (bx = food[i] - c.x), (by = food[i + 1] - c.y)
    }
  }
  const n = Math.hypot(bx, by) || 1
  return [bx / n, by / n]
}
/** bocconi donati in volo da chi dà a chi riceve */
const morsels: { from: number; to: number; at: number }[] = []
/** briciole di chi mangia */
const crumbs: { x: number; y: number; vx: number; vy: number; at: number }[] = []
/** P7: polvere dei passi di corsa e spruzzi del nuoto; foglie d'autunno che cadono */
const puffs: { x: number; y: number; vx: number; vy: number; at: number; kind: 0 | 1 | 2; face?: number }[] = []
const leaves: { x: number; y: number; vx: number; vy: number; rot: number; at: number; hue: number }[] = []
let lastLeafAt = 0
/** 8.6b: il nome di un luogo, scritto piano sul terreno, con un alone che si accende alla nascita */
function drawPlaces(now: number): void {
  if (!places.size) return
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const p of places.values()) {
    const age = (now - p.at) / 1000
    const glow = age < 12 ? (1 - age / 12) * 0.5 : 0
    if (glow > 0) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = glow
      ctx.drawImage(haloFood, p.x - 70, p.y - 50, 140, 100)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.globalAlpha = 0.55
    ctx.font = 'italic 600 12px "Nunito", "Trebuchet MS", sans-serif'
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(20,16,50,0.5)'
    ctx.strokeText(p.name, p.x, p.y + 18)
    ctx.fillStyle = 'rgba(255,248,230,0.95)'
    ctx.fillText(p.name, p.x, p.y + 18)
  }
  ctx.restore()
}
function drawPuffs(now: number): void {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const q = puffs[i]
    const t = (now - q.at) / (q.kind === 0 ? 700 : q.kind === 2 ? 1400 : 450)
    if (t >= 1) {
      puffs.splice(i, 1)
      continue
    }
    if (q.kind === 2) {
      // P7: erba piegata dal passaggio: due fili che si inclinano e tornano su
      const lean = (1 - t) * 0.9 * (q.face ?? 1)
      ctx.globalAlpha = 1
      ctx.strokeStyle = `rgba(120,200,120,${(1 - t) * 0.6})`
      ctx.lineWidth = 1.2
      ctx.lineCap = 'round'
      for (const d of [-2.5, 2.5]) {
        ctx.beginPath()
        ctx.moveTo(q.x + d, q.y)
        ctx.quadraticCurveTo(q.x + d + lean * 3, q.y - 3, q.x + d + lean * 6, q.y - 5)
        ctx.stroke()
      }
      continue
    }
    const px = q.x + q.vx * t
    const py = q.y + q.vy * t + (q.kind === 1 ? 40 * t * t : -6 * t)
    ctx.globalAlpha = (1 - t) * (q.kind === 0 ? 0.28 : 0.6)
    ctx.fillStyle = q.kind === 0 ? 'rgba(210,190,160,1)' : 'rgba(220,240,255,1)'
    ctx.beginPath()
    ctx.arc(px, py, q.kind === 0 ? 2 + 5 * t : 1.6 - t, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
function stepLeaves(now: number, v: { x: number; y: number; w: number; h: number }): void {
  if (climate?.season === 'autumn' && now - lastLeafAt > 260 && leaves.length < 40) {
    lastLeafAt = now
    leaves.push({ x: v.x + Math.random() * v.w, y: v.y - 10, vx: 8 + Math.random() * 10, vy: 18 + Math.random() * 10, rot: Math.random() * 6, at: now, hue: 20 + Math.random() * 40 })
  }
  for (let i = leaves.length - 1; i >= 0; i--) {
    const l = leaves[i]
    const t = (now - l.at) / 1000
    const x = l.x + l.vx * t + Math.sin(t * 1.7 + l.rot) * 14
    const y = l.y + l.vy * t
    if (y > v.y + v.h + 10 || t > 40) {
      leaves.splice(i, 1)
      continue
    }
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(l.rot + t * 1.3)
    ctx.fillStyle = `hsla(${l.hue},70%,62%,0.85)`
    ctx.beginPath()
    ctx.ellipse(0, 0, 3.2, 1.6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

/** quanto disegnare grandi le creature rispetto al loro raggio fisico */
type Expr = 'smile' | 'joy' | 'fear' | 'pain' | 'eat' | 'hungry' | 'sleep'

/** L'espressione segue lo stato vero: dolore, paura, cibo, affetto, fame, sonno. */
function expression(c: Snap, an: Anim, now: number, asleep: boolean, hurt: boolean): Expr {
  if (asleep) return 'sleep'
  if (hurt || now - an.hitAt < 1200) return 'pain'
  if (now - an.eatAt < 520) return 'eat'
  if (c.fe > 45) return 'fear'
  if (c.af > 45 || now - an.biteAt < 0) return 'joy'
  if (c.e < 22) return 'hungry'
  return 'smile'
}

function drawMouth(sp: Sprite, ex: Expr, now: number, id: number): void {
  const { x, y, r, lw } = sp.mouth
  ctx.strokeStyle = '#3a2f5a'
  ctx.fillStyle = '#5a2f4a'
  ctx.lineWidth = lw
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  switch (ex) {
    case 'smile':
      ctx.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85)
      ctx.stroke()
      break
    case 'sleep':
      ctx.arc(x, y + r * 0.3, r * 0.6, Math.PI * 0.2, Math.PI * 0.8)
      ctx.stroke()
      break
    case 'joy':
      // sorriso aperto
      ctx.moveTo(x - r * 1.05, y + r * 0.1)
      ctx.quadraticCurveTo(x, y + r * 1.6, x + r * 1.05, y + r * 0.1)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      break
    case 'fear': {
      // piccola "o" che trema
      const w = 1 + Math.sin(now / 40 + id) * 0.12
      ctx.ellipse(x, y + r * 0.45, r * 0.42 * w, r * 0.55, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'pain':
      // "ahi": una boccuccia ondulata, da fiaba, non una smorfia
      ctx.moveTo(x - r * 0.8, y + r * 0.45)
      ctx.quadraticCurveTo(x - r * 0.4, y + r * 0.15, x, y + r * 0.45)
      ctx.quadraticCurveTo(x + r * 0.4, y + r * 0.75, x + r * 0.8, y + r * 0.45)
      ctx.stroke()
      break
    case 'eat': {
      // mastica: la bocca si apre e si chiude
      const o = Math.abs(Math.sin(now / 70)) * r * 0.6 + r * 0.1
      ctx.ellipse(x, y + r * 0.45, r * 0.6, o, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      break
    }
    case 'hungry':
      // broncio
      ctx.arc(x, y + r * 1.15, r * 0.75, Math.PI * 1.2, Math.PI * 1.8)
      ctx.stroke()
      break
  }
}

/** Quanto è vecchio: 0 fino a due terzi della vita, poi sale a 1 alla fine. */
function elder(id: number): number {
  const L = looks.get(id)
  if (L?.born === undefined || !L.lifespan) return 0
  return Math.min(1, Math.max(0, ((tick - L.born) / L.lifespan - 0.62) / 0.33))
}

/** Rughe: righe sulla fronte e pieghe ai lati della bocca, più marcate con l'età. */
function drawWrinkles(sp: Sprite, old: number): void {
  const r = sp.radius
  const m = sp.mouth
  ctx.strokeStyle = `rgba(70,35,70,${0.22 + 0.33 * old})`
  ctx.lineWidth = Math.max(1, m.lw * 0.55)
  ctx.lineCap = 'round'
  const lines = old > 0.55 ? 3 : 2
  for (let i = 0; i < lines; i++) {
    const y = -r * (0.66 - i * 0.11)
    const w = r * (0.3 - i * 0.04)
    ctx.beginPath()
    ctx.moveTo(-w, y + r * 0.03)
    ctx.quadraticCurveTo(-w * 0.5, y - r * 0.04, 0, y)
    ctx.quadraticCurveTo(w * 0.5, y - r * 0.04, w, y + r * 0.03)
    ctx.stroke()
  }
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(m.x + s * m.r * 1.35, m.y - m.r * 0.55)
    ctx.quadraticCurveTo(m.x + s * m.r * 1.7, m.y, m.x + s * m.r * 1.4, m.y + m.r * 0.5)
    ctx.stroke()
  }
}

const SHOW_BARS = params.get('bars') !== '0'
/** Barra dell'energia sopra la testa: verde pieno, giallo a metà, rosso quando ha fame. */
function drawEnergyBar(x: number, y: number, e: number, w: number): void {
  const f = Math.min(1, Math.max(0, e / 100))
  const h = 4
  ctx.fillStyle = 'rgba(15,10,35,0.55)'
  ctx.beginPath()
  ctx.roundRect(x - w / 2 - 1, y - 1, w + 2, h + 2, 3)
  ctx.fill()
  ctx.fillStyle = f > 0.5 ? '#7fe08a' : f > 0.25 ? '#f2d16b' : '#f07a6a'
  ctx.beginPath()
  ctx.roundRect(x - w / 2, y, Math.max(h, w * f), h, 2)
  ctx.fill()
}

/** I piccoli nascono a metà taglia e crescono fino all'età adulta (con un po' di margine dopo). */
function youth(id: number): number {
  const b = looks.get(id)?.born
  if (b === undefined || !hello) return 1
  const grow = (hello.maturityTicks ?? 900) * 2
  const t = Math.min(1, Math.max(0, (tick - b) / grow))
  return 0.5 + 0.5 * (1 - (1 - t) * (1 - t))
}

const CREATURE_VIS = Number(params.get('scale') ?? 2.1)
const order: number[] = []
/** Massi come quinte: ritagliati dal dipinto e ridisegnati davanti a chi sta dietro. */
interface RockLayer {
  path: Path2D
  x0: number
  x1: number
  y0: number
  base: number
  /** la quinta ritagliata dal dipinto seguendo i colori del masso (costruita al primo disegno, quando i pannelli sono carichi) */
  spr?: { night: HTMLCanvasElement; day: HTMLCanvasElement | null; x: number; y: number; w: number; h: number } | null
}
let rockLayers: RockLayer[] = []
function buildRockLayers(rocks: number[][], occluders: { poly: number[]; base: number }[]): void {
  const items = [...rocks.map((poly) => ({ poly, base: -1 })), ...occluders]
  rockLayers = items
    .map(({ poly: p, base }) => {
      const path = new Path2D()
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (let i = 0; i < p.length; i += 2) {
        if (i === 0) path.moveTo(p[0], p[1])
        else path.lineTo(p[i], p[i + 1])
        x0 = Math.min(x0, p[i])
        x1 = Math.max(x1, p[i])
        y0 = Math.min(y0, p[i + 1])
        y1 = Math.max(y1, p[i + 1])
      }
      path.closePath()
      return { path, x0, x1, y0, base: base >= 0 ? base : y1 }
    })
    .sort((a, b) => a.base - b.base)
}

/**
 * Costruisce la quinta di un masso: la regione del dipinto dentro il poligono, ma tenendo solo i pixel
 * del colore del masso. Il poligono è grossolano (otto punti, fondo piatto) e prende anche terreno ed erba:
 * senza questa maschera il masso sembrava una lastra appoggiata sopra la scena.
 */
function buildRockSprite(r: RockLayer): RockLayer['spr'] {
  if (!hello) return null
  const panels = hello.panels.map((p, i) => ({ p, pics: panelPics[i] })).filter(({ p, pics }) => pics?.night && p.x < r.x1 + 2 && p.x + p.w > r.x0 - 2)
  if (!panels.length || panels.some(({ pics }) => !pics.night)) return null
  const K = 2 // pixel della quinta per unità mondo
  const x = r.x0 - 2
  const y = r.y0 - 2
  const w = r.x1 - r.x0 + 4
  const h = r.base - r.y0 + 4
  const make = (which: 'night' | 'day'): HTMLCanvasElement | null => {
    const cv = document.createElement('canvas')
    cv.width = Math.ceil(w * K)
    cv.height = Math.ceil(h * K)
    const g = cv.getContext('2d')!
    g.scale(K, K)
    g.translate(-x, -y)
    g.clip(r.path)
    let drew = false
    for (const { p, pics } of panels) {
      const pic = pics[which]
      if (!pic) continue
      const x0 = Math.max(x, p.x)
      const x1 = Math.min(x + w, p.x + p.w)
      if (x1 <= x0) continue
      const kx = pic.width / p.w
      const ky = pic.height / hello!.height
      g.drawImage(pic, (x0 - p.x) * kx, y * ky, (x1 - x0) * kx, h * ky, x0, y, x1 - x0, h)
      drew = true
    }
    return drew ? cv : null
  }
  const night = make('night')
  if (!night) return null
  const day = make('day')
  // il colore del masso: la media del nucleo (metà centrale del riquadro, sopra il fondo piatto)
  const g = night.getContext('2d')!
  const img = g.getImageData(0, 0, night.width, night.height)
  const d = img.data
  const W = night.width
  const H = night.height
  let sr = 0
  let sg = 0
  let sb = 0
  let n = 0
  for (let py = Math.floor(H * 0.2); py < H * 0.6; py++)
    for (let px = Math.floor(W * 0.25); px < W * 0.75; px++) {
      const k = (py * W + px) * 4
      if (d[k + 3] < 200) continue
      sr += d[k]
      sg += d[k + 1]
      sb += d[k + 2]
      n++
    }
  if (n < 50) return { night, day, x, y, w, h }
  sr /= n
  sg /= n
  sb /= n
  // maschera: vicino al colore del masso = opaco, lontano (erba, terra, acqua) = trasparente, con sfumatura
  const alpha = new Uint8ClampedArray(W * H)
  for (let i = 0; i < W * H; i++) {
    const k = i * 4
    if (d[k + 3] === 0) continue
    const dr = d[k] - sr
    const dg = d[k + 1] - sg
    const db = d[k + 2] - sb
    const dist = Math.sqrt(dr * dr + dg * dg + db * db) / 441
    alpha[i] = Math.round(255 * Math.min(1, Math.max(0, (0.34 - dist) / 0.1)))
  }
  // un po' di chiusura: un pixel di masso circondato da masso resta, un buco isolato si riempie
  const soft = new Uint8ClampedArray(alpha)
  for (let py = 1; py < H - 1; py++)
    for (let px = 1; px < W - 1; px++) {
      const i = py * W + px
      const m = (alpha[i - 1] + alpha[i + 1] + alpha[i - W] + alpha[i + W] + alpha[i] * 2) / 6
      soft[i] = Math.round(m)
    }
  // verso il fondo piatto del poligono la quinta sfuma (ultime 14 unità): il masso dipinto continua sotto la base,
  // e un taglio netto farebbe sembrare il masso una lastra appoggiata sopra chi gli sta davanti
  const fadeRows = Math.round(14 * K)
  for (let py = H - fadeRows; py < H; py++) {
    const f = Math.max(0, (H - 1 - py) / fadeRows)
    for (let px = 0; px < W; px++) soft[py * W + px] = Math.round(soft[py * W + px] * f)
  }
  const apply = (cv: HTMLCanvasElement) => {
    const c = cv.getContext('2d')!
    const im = c.getImageData(0, 0, W, H)
    const dd = im.data
    for (let i = 0; i < W * H; i++) dd[i * 4 + 3] = Math.min(dd[i * 4 + 3], soft[i])
    c.putImageData(im, 0, 0)
  }
  apply(night)
  if (day) apply(day)
  return { night, day, x, y, w, h }
}

function drawRockLayer(r: RockLayer): void {
  if (!hello) return
  if (r.spr === undefined) r.spr = buildRockSprite(r) ?? undefined
  if (!r.spr) return
  const day = smooth(1 - dark)
  ctx.drawImage(r.spr.night, r.spr.x, r.spr.y, r.spr.w, r.spr.h)
  if (r.spr.day && day > 0.01) {
    ctx.globalAlpha = day
    ctx.drawImage(r.spr.day, r.spr.x, r.spr.y, r.spr.w, r.spr.h)
    ctx.globalAlpha = 1
  }
}

function drawCreatures(now: number, v: { x: number; y: number; w: number; h: number; s: number }): void {
  if (!hello) return
  const alpha = Math.min(1, (now - currAt) / (1000 / hello.tps))
  order.length = 0
  for (const id of curr.keys()) order.push(id)
  if (headPos.size > curr.size * 2) for (const id of headPos.keys()) if (!curr.has(id)) headPos.delete(id)
  order.sort((a, b) => curr.get(a)!.y - curr.get(b)!.y)
  const depthSpan = hello.height - hello.minY
  let ri = 0
  const gv = genesisView(now)
  let genFilter = false

  for (const id of order) {
    const c = curr.get(id)!
    const p = prev.get(id) ?? c
    const x = p.x + (c.x - p.x) * alpha
    const y = p.y + (c.y - p.y) * alpha
    // profondità: i massi che stanno davanti a questa creatura vanno disegnati dopo chi sta dietro
    while (ri < rockLayers.length && rockLayers[ri].base < y) {
      const r = rockLayers[ri++]
      if (r.x1 > v.x && r.x0 < v.x + v.w && r.base > v.y && r.y0 < v.y + v.h) drawRockLayer(r)
    }
    // F5: i pezzi dipinti che stanno dietro a questa creatura vanno disegnati prima di lei
    if (hello.regions && !OFF.has('decor')) drawGenUpTo(y, v, now)
    if (x < v.x - 60 || x > v.x + v.w + 60 || y < v.y - 60 || y > v.y + v.h + 60) continue
    const look = looks.get(id)
    if (!look) continue
    let sp = sprites.get(id)
    if (!sp) {
      sp = tm('sprite', () => buildSprite(look!))
      sprites.set(id, sp)
    }
    let genAsleep = false
    let genLabel = 0
    if (genFilter) {
      ctx.filter = 'none'
      genFilter = false
    }
    if (gv) {
      const gi = genesisIndex.get(id)
      if (gi !== undefined) {
        const since = gv.t - genesisWakeAt(id, gi, gv.total)
        if (gv.waiting || since < 0) continue
        if (since < 1.6) {
          ctx.filter = `opacity(${(since / 1.6).toFixed(3)})`
          genFilter = true
        }
        genAsleep = since < 2.6
        genLabel = clamp01(Math.min((since - 0.3) / 0.6, (4.6 - since) / 1.1))
      }
    }
    const asleep = steady(`z${id}`, (c.f & 1) === 1 ? 1 : 0, 900) === 1 || genAsleep
    const inWater = (c.f & 4) === 4
    const carrying = (c.f & 16) === 16
    const twig = (c.f & 32) === 32
    const hurt = (c.f & 128) === 128
    const fear = c.fe / 100
    if (fear > 0.7 && !asleep) bubble(id, 'alarm')
    const depth = CREATURE_VIS * (0.72 + 0.45 * depthAt(y))
    // --- animazione: passo legato allo spostamento reale, inclinazione in curva, giravolta
    let an = anims.get(id)
    if (!an) {
      an = { phase: id, face: Math.cos(c.a) < 0 ? -1 : 1, tilt: 0, bumpAt: -1e9, turnAt: -1e9, blinkAt: now + 1000 + ((id * 977) % 4000), lastA: c.a, lastT: now, lastE: c.e, eatAt: -1e9, biteAt: -1e9, biteDir: 1, hitAt: -1e9, gx: Math.cos(c.a), gy: Math.sin(c.a), gazeAt: -1e9 }
      anims.set(id, an)
    }
    const dt = Math.min(0.1, (now - an.lastT) / 1000)
    an.lastT = now
    // mangiare: un salto d'energia senza un dono ricevuto
    if (c.e > an.lastE + 4 && now - an.eatAt > 700 && !morsels.some((m) => m.to === id && now - m.at < 900)) {
      an.eatAt = now
      if (crumbs.length < 120)
        for (let q = 0; q < 3; q++) crumbs.push({ x: x + an.face * 6, y: y - 4, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 25, at: now })
    }
    an.lastE = c.e
    const speed = Math.hypot(c.x - p.x, c.y - p.y) * hello.tps // unità/s
    const gait = Math.min(1, speed / 25)
    an.phase += (speed / (6 + sp.radius / sp.scale)) * dt * Math.PI * 2
    let da = c.a - an.lastA
    if (da > Math.PI) da -= Math.PI * 2
    else if (da < -Math.PI) da += Math.PI * 2
    an.lastA = c.a
    // si girano solo quando la direzione è chiaramente cambiata e non troppo spesso
    const cosA = Math.cos(c.a)
    if (!asleep && now - an.turnAt > 450 && ((an.face > 0 && cosA < -0.35) || (an.face < 0 && cosA > 0.35))) {
      an.face = -an.face
      an.turnAt = now
    }
    const targetTilt = asleep ? 0 : Math.max(-0.35, Math.min(0.35, (da / Math.max(dt, 0.016)) * 0.05)) + gait * 0.08
    an.tilt += (targetTilt - an.tilt) * Math.min(1, dt * 6)
    if ((c.f & 8) === 8 && now - an.bumpAt > 400) an.bumpAt = now
    if (now > an.blinkAt + 140) an.blinkAt = now + 2200 + Math.random() * 4500
    const blinking = now > an.blinkAt && now < an.blinkAt + 140

    const step = Math.sin(an.phase)
    const turnT = (now - an.turnAt) / 220
    const turnHop = turnT < 1 ? Math.sin(turnT * Math.PI) : 0
    const hop = asleep || inWater ? 0 : Math.abs(step) * gait * sp.radius * 0.07 + turnHop * sp.radius * 0.18
    const bumpT = (now - an.bumpAt) / 260
    // urto: si schiaccia; giravolta: si allunga un attimo nel saltello
    const bump = (bumpT < 1 ? Math.sin(bumpT * Math.PI) * 0.16 : 0) - turnHop * 0.08
    const breath = Math.sin(now / (asleep ? 1300 : 800) + id) * (asleep ? 0.035 : 0.02)
    const sy = 1 + breath - bump + (asleep ? 0 : Math.cos(an.phase * 2) * gait * 0.05)
    const sxs = 1 / sy
    let k = (depth / sp.scale) * youth(id)
    const bornAt = born.get(id)
    if (bornAt !== undefined) {
      const bt = (now - bornAt) / 900
      if (bt >= 1) born.delete(id)
      else {
        // esce come da un bocciolo: da piccolo a pieno, con un piccolo rimbalzo
        const e = bt - 1
        k *= Math.max(0.05, 1 + 2.7 * e * e * e + 1.7 * e * e)
        ctx.globalCompositeOperation = 'lighter'
        for (let q = 0; q < 8; q++) {
          const a = (q / 8) * Math.PI * 2 + id
          const r = sp.radius * depth / sp.scale * (0.6 + bt * 2.2)
          ctx.globalAlpha = (1 - bt) * 0.9
          ctx.drawImage(haloFood, x + Math.cos(a) * r - 4, y - sp.radius * k * 0.5 + Math.sin(a) * r * 0.6 - 4, 8, 8)
        }
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
      }
    }
    // P7: corteggiamento (periodo fertile): dondolio ritmato e luci che pulsano
    const courting = (c.f & 2) === 2 && !asleep
    const sway = courting ? Math.sin(now / 160 + id) * 0.12 : 0
    const rock = (inWater ? Math.sin(now / 650 + id) * 0.07 : 0) + sway
    if (courting && dark < 0.6) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.18 + 0.14 * Math.sin(now / 160 + id)
      const hr = sp.radius * k * 2.4
      ctx.drawImage(haloBody, x - hr, y - hr, hr * 2, hr * 2)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }
    // P7: polvere a terra quando si corre, spruzzi in acqua quando si nuota
    // P7: erba piegata dove si passa (a terra, a passo normale)
    if (gait > 0.25 && !inWater && !asleep && puffs.length < 220 && Math.random() < 0.12) puffs.push({ x: x - an.face * sp.radius * k * 0.3, y: y + sp.radius * k * 0.9, vx: 0, vy: 0, at: now, kind: 2, face: an.face })
    if (gait > 0.6 && !asleep && puffs.length < 160 && Math.random() < 0.25) {
      if (inWater) puffs.push({ x: x - an.face * sp.radius * k * 0.6, y: y + sp.radius * k * 0.2, vx: -an.face * (10 + Math.random() * 15), vy: -30 - Math.random() * 25, at: now, kind: 1 })
      else puffs.push({ x: x - an.face * sp.radius * k * 0.5, y: y + sp.radius * k * 0.9, vx: -an.face * (8 + Math.random() * 10), vy: -4, at: now, kind: 0 })
    }
    // linguaggio del corpo: la paura fa tremare e rannicchiare
    const shiver = fear > 0.25 && !asleep ? Math.sin(now / 28 + id) * fear * sp.radius * 0.05 : 0
    const eatT = (now - an.eatAt) / 520
    // masticare: due piccoli inchini veloci
    const munch = eatT < 1 ? Math.abs(Math.sin(eatT * Math.PI * 2)) * 0.1 : 0
    const old = elder(id)
    // gli anziani stanno un po' curvi
    const crouch = (fear > 0.25 ? fear * 0.08 : 0) + munch + old * 0.05
    // morso: scatto in avanti e ritorno; colpito: sobbalzo all'indietro
    const biteT = (now - an.biteAt) / 320
    const hitT = (now - an.hitAt) / 380
    const lunge = (biteT < 1 ? Math.sin(biteT * Math.PI) * sp.radius * 0.7 * an.biteDir : 0) + (hitT < 1 ? Math.sin(hitT * Math.PI * 3) * (1 - hitT) * sp.radius * 0.25 : 0)

    // 8.3: anello dorato sotto chi guida
    if (leaders.has(id)) {
      ctx.strokeStyle = `rgba(255,214,120,${0.55 + 0.25 * Math.sin(now / 500)})`
      ctx.lineWidth = Math.max(1.2, sp.radius * k * 0.12)
      ctx.beginPath()
      ctx.ellipse(x, y + sp.radius * k * 0.95, sp.radius * k * 1.45, sp.radius * k * 0.42, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // ombra
    if (!inWater) {
      ctx.fillStyle = 'rgba(20,10,40,0.22)'
      ctx.beginPath()
      ctx.ellipse(x, y + sp.radius * k * 0.95, sp.radius * k * 1.1, sp.radius * k * 0.28, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // alone notturno dalle macchie luminose
    if (dark > 0.25 && sp.glow > 0.3) {
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = (dark - 0.25) * sp.glow * 0.9
      const hr = sp.radius * k * 3.2
      ctx.drawImage(haloBody, x - hr, y - hr, hr * 2, hr * 2)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
    }

    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    // i piedi restano a terra: si schiaccia e si allunga a partire dal basso
    const foot = sp.radius * 0.9
    ctx.translate(shiver + lunge, foot - hop)
    ctx.rotate(an.tilt * an.face + rock)
    ctx.scale(an.face * sxs * (1 + crouch * 0.5), sy * (1 - crouch))
    ctx.translate(0, -foot)
    if (inWater) {
      // in acqua si vede solo la parte sopra il pelo dell'acqua
      ctx.beginPath()
      ctx.rect(-sp.half, -sp.half, sp.half * 2, sp.half + sp.radius * 0.35)
      ctx.clip()
    }
    // A10: pinne: in acqua remano con il passo, fuori ondeggiano appena, da addormentati stanno ferme
    if (sp.finParts) {
      for (const f of sp.finParts) {
        const wave = asleep ? 0 : inWater ? Math.sin(now / 170 + f.phase + id) * (0.25 + 0.35 * gait) : Math.sin(now / 1100 + f.phase + id) * 0.06
        ctx.save()
        ctx.translate(f.x, f.y)
        ctx.rotate(wave)
        ctx.drawImage(f.img, -f.img.width / 2, -f.img.height / 2)
        ctx.restore()
      }
    }
    if (sp.leg && !inWater) {
      for (let i = 0; i < sp.legs.length; i++) {
        const L = sp.legs[i]
        // P6c: ogni zampa può avere la sua lunghezza e la sua fase; altrimenti passo alternato pari/dispari
        const img = sp.legSprites?.[i] ?? sp.leg
        const lw = img.width
        const lh = img.height
        const ph = sp.legPhase?.[i] ?? (i % 2) * Math.PI
        const lift = asleep ? -lh * 0.25 : Math.max(0, Math.sin(an.phase + ph)) * gait * lh * 0.45
        const swing = asleep ? 0 : Math.cos(an.phase + ph) * gait * lw * 0.35
        ctx.drawImage(img, L.x - lw / 2 + swing, L.y - lift, lw, lh)
      }
    }
    if (asleep || blinking) ctx.drawImage(sp.asleep, -sp.half, -sp.half)
    else {
      // C2: gli occhi seguono cibo e partner; il bersaglio si sceglie ogni 250 ms, lo sguardo lo raggiunge morbido
      ctx.drawImage(sp.awakeBlank, -sp.half, -sp.half)
      if (now - an.gazeAt > 250) {
        const [tx, ty] = gazeTarget(c, id)
        an.gazeAt = now
        an.gx += (tx - an.gx) * 0.5
        an.gy += (ty - an.gy) * 0.5
      }
      // lo sprite è specchiato con an.face: la x dello sguardo segue
      drawGaze(ctx, sp, an.gx * an.face, an.gy * 0.6)
    }
    if (old > 0) drawWrinkles(sp, old)
    drawMouth(sp, expression(c, an, now, asleep, hurt), now, id)
    if (hurt) {
      // dolore: un rossore che pulsa, solo sulla sagoma (sprite colorato a parte)
      ctx.globalAlpha = 0.3 + 0.2 * Math.sin(now / 90)
      ctx.drawImage(hurtSprite(sp), -sp.half, -sp.half)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    if (carrying) drawItem(x + an.face * sp.radius * k * 0.2, y - sp.radius * k * 1.25 - hop * k, twig ? 1 : 0, 1.7)
    headPos.set(id, { x, y: y - sp.radius * k * (carrying ? 2.1 : 1.5) })
    // energia: sempre per chi ha fame o è inquadrato, per gli altri solo da svegli
    // nel mondo grande, con tante creature in vista, la barra resta solo a chi ha fame, al protagonista e a chi gli sta accanto
    const fo = hello?.regions ? curr.get(focusId) : undefined
    const quiet = !!hello?.regions && id !== focusId && c.e >= 30 && !(fo && Math.hypot(c.x - fo.x, c.y - fo.y) < 190)
    if (SHOW_BARS && !inWater && !quiet && (!asleep || c.e < 30 || id === focusId)) {
      const bw = Math.max(14, sp.radius * k * 1.1)
      drawEnergyBar(x, y - sp.radius * k * (carrying ? 2.45 : 1.9) - hop * k, c.e, bw)
    }

    if (inWater) {
      ctx.strokeStyle = 'rgba(200,230,255,0.45)'
      ctx.lineWidth = 1
      const rr = sp.radius * depth * 1.25 / sp.scale
      ctx.beginPath()
      ctx.ellipse(x, y + rr * 0.3, rr * (1.2 + 0.1 * Math.sin(now / 400 + id)), rr * 0.3, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (genLabel > 0) {
      // genesi: il nome di chi si è appena svegliato, per qualche secondo
      const name = looks.get(id)?.name
      if (name) {
        ctx.save()
        ctx.filter = 'none'
        ctx.globalAlpha = genLabel
        ctx.font = `700 10px "Nunito", "Trebuchet MS", sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.lineWidth = 2.5
        ctx.strokeStyle = 'rgba(20,16,50,0.55)'
        const ny = y - (sp.radius / sp.scale) * depth * 2.4 - 3
        ctx.strokeText(name, x, ny)
        ctx.fillStyle = 'rgba(255,248,230,0.95)'
        ctx.fillText(name, x, ny)
        ctx.restore()
      }
    }
    if (id === focusId && VIEW === 'portrait') {
      ctx.fillStyle = 'rgba(255,240,200,0.9)'
      ctx.beginPath()
      ctx.arc(x, y - (sp.radius / sp.scale) * depth * 2.4, 2.2, 0, Math.PI * 2)
      ctx.fill()
      // nome piccolo sopra il protagonista (la scheda grande compare solo per pochi secondi)
      const name = looks.get(id)?.name
      if (name) {
        ctx.save()
        ctx.font = `700 9px "Nunito", "Trebuchet MS", sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.lineWidth = 2.5
        ctx.strokeStyle = 'rgba(20,16,50,0.55)'
        const ny = y - (sp.radius / sp.scale) * depth * 2.4 - 5
        ctx.strokeText(name, x, ny)
        ctx.fillStyle = 'rgba(255,248,230,0.95)'
        ctx.fillText(name, x, ny)
        ctx.restore()
      }
    }
  }
  if (genFilter) ctx.filter = 'none'
}

const hurtCache = new WeakMap<Sprite, HTMLCanvasElement>()
function hurtSprite(sp: Sprite): HTMLCanvasElement {
  let c = hurtCache.get(sp)
  if (!c) {
    c = document.createElement('canvas')
    c.width = sp.awake.width
    c.height = sp.awake.height
    const g = c.getContext('2d')!
    g.drawImage(sp.awake, 0, 0)
    g.globalCompositeOperation = 'source-atop'
    g.fillStyle = '#ff6f86'
    g.fillRect(0, 0, c.width, c.height)
    hurtCache.set(sp, c)
  }
  return c
}

/** Morte: si addormenta e sale come un'animella tra lucine che svaniscono. Portata via da un cacciatore: lo stesso, con luci più fredde. */
function drawGhosts(now: number): void {
  for (let i = ghosts.length - 1; i >= 0; i--) {
    const g = ghosts[i]
    const t = (now - g.at) / 2600
    if (t > 1) {
      ghosts.splice(i, 1)
      continue
    }
    const rise = t * t * 46
    ctx.save()
    ctx.globalAlpha = (1 - t) * 0.85
    ctx.translate(g.x + Math.sin(t * 6 + g.x) * 4, g.y - rise)
    const sc = g.k * (1 - t * 0.35)
    ctx.scale(g.face * sc, sc * (1 + t * 0.25))
    if (g.predator) ctx.filter = 'saturate(0.55) brightness(1.08)'
    ctx.drawImage(g.sp.asleep, -g.sp.half, -g.sp.half)
    ctx.filter = 'none'
    ctx.restore()
    ctx.globalCompositeOperation = 'lighter'
    for (let q = 0; q < 6; q++) {
      const a = q * 1.7 + g.x
      ctx.globalAlpha = (1 - t) * 0.7
      const px = g.x + Math.cos(a) * (8 + t * 22)
      const py = g.y - rise * (0.5 + (q % 3) * 0.3) - 6
      ctx.drawImage(haloLotus, px - 3, py - 3, 6, 6)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }
}

/** Dove qualcuno è morto resta per un minuto un fiorellino luminoso del suo colore. */
function drawMemorials(now: number, v: { x: number; y: number; w: number; h: number }): void {
  for (let i = memorials.length - 1; i >= 0; i--) {
    const m = memorials[i]
    const t = (now - m.at) / 60000
    if (t > 1) {
      memorials.splice(i, 1)
      continue
    }
    if (!inView(m.x, m.y, v)) continue
    const grow = Math.max(0.01, Math.min(1, (now - m.at) / 1500))
    const a = (1 - t) * grow
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = a * (0.4 + dark * 0.4)
    ctx.drawImage(haloLotus, m.x - 10, m.y - 12, 20, 20)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = a
    ctx.strokeStyle = 'rgba(150,200,150,0.9)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(m.x, m.y + 4)
    ctx.quadraticCurveTo(m.x + 2, m.y, m.x, m.y - 3 * grow)
    ctx.stroke()
    ctx.fillStyle = `hsl(${m.hue},70%,82%)`
    for (let q = 0; q < 5; q++) {
      const pa = (q / 5) * Math.PI * 2
      ctx.beginPath()
      ctx.ellipse(m.x + Math.cos(pa) * 2.2 * grow, m.y - 4 * grow + Math.sin(pa) * 2.2 * grow, 1.6 * grow, 1.1 * grow, pa, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
}

/** dove disegnare vignette e glifi: sopra la testa, aggiornato a ogni frame */
const headPos = new Map<number, { x: number; y: number }>()

/** Sasso (0) o rametto (1). */
function drawItem(x: number, y: number, kind: number, s: number): void {
  if (kind === 0) {
    ctx.fillStyle = 'rgba(20,10,40,0.25)'
    ctx.beginPath()
    ctx.ellipse(x, y + 2.2 * s, 4.2 * s, 1.3 * s, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#b9b4d6'
    ctx.beginPath()
    ctx.ellipse(x, y, 3.8 * s, 2.8 * s, 0.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.beginPath()
    ctx.ellipse(x - 1.1 * s, y - 1 * s, 1.4 * s, 0.8 * s, 0.2, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.strokeStyle = '#a77b63'
    ctx.lineCap = 'round'
    ctx.lineWidth = 1.6 * s
    ctx.beginPath()
    ctx.moveTo(x - 5 * s, y + 1.5 * s)
    ctx.lineTo(x + 5 * s, y - 1.5 * s)
    ctx.moveTo(x + 1 * s, y - 0.3 * s)
    ctx.lineTo(x + 3 * s, y - 3.2 * s)
    ctx.stroke()
    ctx.fillStyle = '#9fd6a0'
    ctx.beginPath()
    ctx.ellipse(x + 3.3 * s, y - 3.6 * s, 1.5 * s, 0.9 * s, -0.6, 0, Math.PI * 2)
    ctx.fill()
  }
}

function inView(x: number, y: number, v: { x: number; y: number; w: number; h: number }, m = 30): boolean {
  return x > v.x - m && x < v.x + v.w + m && y > v.y - m && y < v.y + v.h + m
}

function drawItems(v: { x: number; y: number; w: number; h: number }): void {
  for (let i = 0; i < items.length; i += 3) if (inView(items[i], items[i + 1], v)) drawItem(items[i], items[i + 1], items[i + 2], 1.9)
}

/** Nido: conca intrecciata più scura, cresce con gli oggetti. */
function drawNests(v: { x: number; y: number; w: number; h: number }): void {
  for (let i = 0; i < nests.length; i += 3) {
    const x = nests[i]
    const y = nests[i + 1]
    if (!inView(x, y, v, 60)) continue
    const r = 14 + Math.min(16, nests[i + 2] * 1.2)
    ctx.fillStyle = 'rgba(40,20,50,0.28)'
    ctx.beginPath()
    ctx.ellipse(x, y + 2, r * 1.1, r * 0.42, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(190,150,120,0.75)'
    ctx.lineWidth = 1.3
    for (let k = 0; k < 9; k++) {
      const a0 = (k / 9) * Math.PI * 2 + x
      ctx.beginPath()
      ctx.ellipse(x, y, r * (0.75 + 0.25 * Math.sin(k * 2.1)), r * 0.32, 0, a0, a0 + 1.6)
      ctx.stroke()
    }
  }
}

/** Frutto grande: globo che pulsa; si incrina a ogni colpo. */
const haloFruit = makeHalo(64, '255,190,120')
function drawFruits(now: number, v: { x: number; y: number; w: number; h: number }): void {
  for (let i = 0; i < fruits.length; i += 3) {
    const x = fruits[i]
    const y = fruits[i + 1]
    if (!inView(x, y, v)) continue
    const pulse = 0.85 + 0.15 * Math.sin(now / 500 + x)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = (0.6 + dark * 0.35) * thingsFade
    const hr = 26 * pulse
    ctx.drawImage(haloFruit, x - hr, y - 6 - hr, hr * 2, hr * 2)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    const g = ctx.createRadialGradient(x - 2, y - 9, 1, x, y - 6, 8)
    g.addColorStop(0, '#fff2c4')
    g.addColorStop(1, '#ff9f7a')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y - 6, 7 * pulse, 0, Math.PI * 2)
    ctx.fill()
    if (fruits[i + 2] > 0) {
      ctx.strokeStyle = 'rgba(120,50,60,0.7)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x - 2, y - 12)
      ctx.lineTo(x + 1, y - 7)
      ctx.lineTo(x - 1, y - 3)
      ctx.stroke()
    }
  }
}

/** Ombre: sagome morbide e scure con due occhi pallidi. Interpolate tra i tick. */
const shadeSprite = (() => {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 4, 64, 64, 64)
  r.addColorStop(0, 'rgba(14,8,30,0.92)')
  r.addColorStop(0.55, 'rgba(20,10,40,0.6)')
  r.addColorStop(1, 'rgba(20,10,40,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return c
})()
function drawPredators(now: number): void {
  if (!hello || !preds.length) return
  const alpha = Math.min(1, (now - currAt) / (1000 / hello.tps))
  const same = prevPreds.length === preds.length
  for (let i = 0; i < preds.length; i += 4) {
    const x = same ? prevPreds[i] + (preds[i] - prevPreds[i]) * alpha : preds[i]
    const y = same ? prevPreds[i + 1] + (preds[i + 1] - prevPreds[i + 1]) * alpha : preds[i + 1]
    const a = preds[i + 2] / 100
    // P7: le Ombre giovani sono piccole
    const sz = (preds[i + 3] ?? 100) / 100
    const wob = Math.sin(now / 400 + i)
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(sz, sz)
    ctx.translate(-x, -y)
    // alone viola appena percettibile: la sagoma si stacca dal buio senza diventare un mostro
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.18 + 0.06 * wob
    ctx.drawImage(haloLotus, x - 60, y - 66, 120, 100)
    ctx.globalCompositeOperation = 'source-over'
    for (let k = 0; k < 3; k++) {
      // tre veli sovrapposti che ondeggiano: niente contorni netti
      const r = 44 + k * 9 + wob * 4
      ctx.globalAlpha = 0.55 - k * 0.12
      ctx.drawImage(shadeSprite, x - r - Math.cos(a) * k * 6, y - r * 0.8 - Math.sin(a) * k * 4 - 10, r * 2, r * 1.6)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'lighter'
    const ex = x + Math.cos(a) * 10
    const ey = y - 20 + Math.sin(now / 900 + i) * 1.5
    ctx.fillStyle = 'rgba(200,220,255,0.85)'
    for (const s of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(ex + s * 6, ey, 2.4, 1.6 + 0.7 * Math.max(0, Math.sin(now / 1700 + i)), 0, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
    ctx.restore()
  }
}

/**
 * Predatori fuori orario: non spariscono, dormono a terra dove si sono fermati. L'Ombra è un velo
 * raccolto che respira piano, il Vagabondo si accuccia sulle zampe con l'occhio chiuso.
 * Sopra, qualche "z" lenta. Solo grafica: nel mondo sono già fermi e non cacciano.
 */
function drawSleepers(now: number): void {
  if (!sleepers.length) return
  for (let i = 0; i < sleepers.length; i += 4) {
    const x = sleepers[i]
    const y = sleepers[i + 1]
    // appena sveglio passa negli altri elenchi: per quel secondo non lo si disegna due volte
    let awake = false
    for (let j = 0; j < preds.length && !awake; j += 4) awake = Math.abs(preds[j] - x) < 30 && Math.abs(preds[j + 1] - y) < 30
    for (let j = 0; j < prowls.length && !awake; j += 4) awake = Math.abs(prowls[j] - x) < 30 && Math.abs(prowls[j + 1] - y) < 30
    if (awake) continue
    const sz = (sleepers[i + 2] || 100) / 100
    const shade = sleepers[i + 3] === 0
    const br = Math.sin(now / 1400 + i) // respiro lento
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(sz, sz)
    if (shade) {
      // un velo raccolto a terra, quasi trasparente: di giorno l'Ombra riposa
      ctx.globalCompositeOperation = 'lighter'
      ctx.globalAlpha = 0.2 + 0.06 * br
      ctx.drawImage(haloLotus, -50, -44, 100, 68)
      ctx.globalCompositeOperation = 'source-over'
      for (let k = 0; k < 3; k++) {
        const w = 34 + k * 8 + br * 2
        ctx.globalAlpha = 0.7 - k * 0.16
        ctx.drawImage(shadeSprite, -w, -w * 0.42 - 4, w * 2, w * 0.84)
      }
      ctx.globalAlpha = 0.75
      ctx.strokeStyle = 'rgba(200,220,255,0.9)'
      ctx.lineWidth = 1.4
      ctx.lineCap = 'round'
      for (const s of [-1, 1]) {
        // occhi chiusi: due archetti
        ctx.beginPath()
        ctx.arc(s * 6, -8, 2.4, 0.15 * Math.PI, 0.85 * Math.PI)
        ctx.stroke()
      }
    } else {
      // il Vagabondo accucciato: zampe ripiegate, corpo a terra, occhio chiuso, cristalli spenti
      ctx.globalAlpha = 0.92
      ctx.fillStyle = 'rgba(30,20,50,0.25)'
      ctx.beginPath()
      ctx.ellipse(0, 4, 26, 6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#2b2346'
      ctx.lineWidth = 3.2
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      for (let k = 0; k < 3; k++) {
        const fx = (k - 1) * 20
        ctx.beginPath()
        ctx.moveTo((k - 1) * 8, -10)
        ctx.lineTo((k - 1) * 22, -20)
        ctx.lineTo(fx, 0)
        ctx.stroke()
      }
      const bodyY = -14 + br * 0.8
      const g = ctx.createRadialGradient(-5, bodyY - 8, 2, 0, bodyY, 20)
      g.addColorStop(0, '#4d6890')
      g.addColorStop(1, '#232040')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(0, bodyY, 18, 13 + br * 0.6, 0, 0, Math.PI * 2)
      ctx.fill()
      // cristalli quasi spenti, con un bagliore che va e viene col respiro
      ctx.fillStyle = `rgba(158,240,226,${0.5 + 0.15 * br})`
      for (let k = -2; k <= 2; k++) {
        const h = 7 - Math.abs(k) * 2
        const cx = k * 6
        const cy = bodyY - 11 + Math.abs(k) * 1.5
        ctx.beginPath()
        ctx.moveTo(cx - 2.5, cy + 2)
        ctx.lineTo(cx, cy - h)
        ctx.lineTo(cx + 2.5, cy + 2)
        ctx.fill()
      }
      // occhio chiuso: una palpebra con tre ciglia, si legge "dorme"
      ctx.strokeStyle = '#fff4dc'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(5, bodyY - 1, 5, 0.12 * Math.PI, 0.88 * Math.PI)
      ctx.stroke()
      ctx.lineWidth = 1.2
      for (const q of [0.3, 0.5, 0.7]) {
        const an = q * Math.PI
        ctx.beginPath()
        ctx.moveTo(5 + Math.cos(an) * 5, bodyY - 1 + Math.sin(an) * 5)
        ctx.lineTo(5 + Math.cos(an) * 8, bodyY - 1 + Math.sin(an) * 8)
        ctx.stroke()
      }
    }
    ctx.restore()
  }
}

/** Le "z" dei predatori che dormono: sopra la vegetazione, perché si vedano anche tra i cespugli. */
function drawSleeperZ(now: number): void {
  if (!sleepers.length) return
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(8,6,26,0.8)'
  ctx.shadowBlur = 4
  for (let i = 0; i < sleepers.length; i += 4) {
    const x = sleepers[i]
    const y = sleepers[i + 1]
    let awake = false
    for (let j = 0; j < preds.length && !awake; j += 4) awake = Math.abs(preds[j] - x) < 30 && Math.abs(preds[j + 1] - y) < 30
    for (let j = 0; j < prowls.length && !awake; j += 4) awake = Math.abs(prowls[j] - x) < 30 && Math.abs(prowls[j + 1] - y) < 30
    if (awake) continue
    const sz = (sleepers[i + 2] || 100) / 100
    const top = y - (sleepers[i + 3] === 0 ? 20 : 34) * sz
    for (let k = 0; k < 3; k++) {
      const p = (now / 2600 + k / 3 + i * 0.13) % 1
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.85
      ctx.fillStyle = '#ece6ff'
      ctx.font = `700 ${10 + p * 8}px "Nunito", "Trebuchet MS", sans-serif`
      ctx.fillText('z', x + 12 + p * 14 + Math.sin(p * 6) * 2, top - p * 30)
    }
  }
  ctx.restore()
}

/**
 * Prowler: un trampoliere alieno su tre zampe sottili, con un corpo a bulbo, una cresta di
 * cristalli e un solo grande occhio che proietta un fascio di luce davanti a sé: chi ci
 * finisce dentro viene inseguito. Di giorno, solo a terra (acqua e nidi sono rifugio).
 */
function drawProwlers(now: number): void {
  if (!hello || !prowls.length) return
  const alpha = Math.min(1, (now - currAt) / (1000 / hello.tps))
  const same = prevProwls.length === prowls.length
  for (let i = 0; i < prowls.length; i += 4) {
    const x = same ? prevProwls[i] + (prowls[i] - prevProwls[i]) * alpha : prowls[i]
    const y = same ? prevProwls[i + 1] + (prowls[i + 1] - prevProwls[i + 1]) * alpha : prowls[i + 1]
    const a = prowls[i + 2] / 100
    const psz = (prowls[i + 3] ?? 100) / 100
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(psz, psz)
    ctx.translate(-x, -y)
    const moving = same ? Math.hypot(prowls[i] - prevProwls[i], prowls[i + 1] - prevProwls[i + 1]) : 0
    const run = Math.min(1, moving / 2)
    const t = now / (220 - run * 90) + i
    const bob = Math.sin(t * 2) * (1.5 + run * 2)
    const bodyY = -58 + bob
    const eyeX = Math.cos(a) * 7
    const eyeY = bodyY + 2
    // fascio di luce dall'occhio, verso dove guarda (si muove avanti e indietro mentre cerca)
    const sweep = a + Math.sin(now / 1300 + i) * (0.35 - run * 0.25)
    const reach = 120
    const spread = 0.32
    ctx.save()
    ctx.translate(x, y)
    ctx.globalCompositeOperation = 'lighter'
    const beam = ctx.createRadialGradient(eyeX, eyeY, 4, eyeX, eyeY, reach)
    beam.addColorStop(0, `rgba(255,${run > 0.5 ? 150 : 210},120,0.38)`)
    beam.addColorStop(1, 'rgba(255,180,120,0)')
    ctx.fillStyle = beam
    ctx.beginPath()
    ctx.moveTo(eyeX, eyeY)
    // il fascio scende a terra: ellisse schiacciata in prospettiva
    for (let q = 0; q <= 12; q++) {
      const ang = sweep - spread + (q / 12) * spread * 2
      ctx.lineTo(eyeX + Math.cos(ang) * reach, eyeY + 50 + Math.sin(ang) * reach * 0.45)
    }
    ctx.closePath()
    ctx.fill()
    ctx.globalCompositeOperation = 'source-over'
    // ombra a terra
    ctx.fillStyle = 'rgba(30,20,50,0.25)'
    ctx.beginPath()
    ctx.ellipse(0, 4, 24, 6, 0, 0, Math.PI * 2)
    ctx.fill()
    // tre zampe sottili a trampolo, con un ginocchio alto che si piega a turno
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (let k = 0; k < 3; k++) {
      const ph = t + (k * Math.PI * 2) / 3
      const lift = Math.max(0, Math.sin(ph)) * (4 + run * 6)
      const fx = (k - 1) * 18 + Math.cos(ph) * (3 + run * 7)
      const kx = (k - 1) * 26
      const ky = bodyY - 14 - lift * 0.5
      ctx.strokeStyle = '#2b2346'
      ctx.lineWidth = 3.2
      ctx.beginPath()
      ctx.moveTo((k - 1) * 8, bodyY + 6)
      ctx.lineTo(kx, ky)
      ctx.lineTo(fx, -lift)
      ctx.stroke()
      // punte luminose ai piedi
      ctx.fillStyle = '#7fe3d4'
      ctx.beginPath()
      ctx.arc(fx, -lift, 2, 0, Math.PI * 2)
      ctx.fill()
    }
    // filamenti che pendono dal ventre
    ctx.strokeStyle = 'rgba(120,230,215,0.55)'
    ctx.lineWidth = 1.3
    for (let k = -2; k <= 2; k++) {
      const sw = Math.sin(now / 500 + k + i) * 4
      ctx.beginPath()
      ctx.moveTo(k * 5, bodyY + 10)
      ctx.quadraticCurveTo(k * 5 + sw, bodyY + 20, k * 5 - sw * 0.5, bodyY + 28 + Math.abs(k) * -2)
      ctx.stroke()
    }
    // corpo a bulbo
    const g = ctx.createRadialGradient(-5, bodyY - 8, 2, 0, bodyY, 20)
    g.addColorStop(0, '#5a7aa0')
    g.addColorStop(1, '#232040')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(0, bodyY, 18, 14, 0, 0, Math.PI * 2)
    ctx.fill()
    // cresta di cristalli
    ctx.fillStyle = '#9ef0e2'
    for (let k = -2; k <= 2; k++) {
      const h = 9 - Math.abs(k) * 2 + Math.sin(now / 700 + k) * 1
      const cx = k * 6
      const cy = bodyY - 12 + Math.abs(k) * 1.5
      ctx.beginPath()
      ctx.moveTo(cx - 2.5, cy + 2)
      ctx.lineTo(cx, cy - h)
      ctx.lineTo(cx + 2.5, cy + 2)
      ctx.fill()
    }
    // l'unico grande occhio: iride calda, pupilla verticale che segue il fascio
    ctx.fillStyle = '#fff4dc'
    ctx.beginPath()
    ctx.arc(eyeX, eyeY, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = run > 0.5 ? '#ff8a5c' : '#ffc56b'
    ctx.beginPath()
    ctx.arc(eyeX + Math.cos(sweep) * 2, eyeY + Math.sin(sweep) * 1.5, 4.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1a1030'
    ctx.beginPath()
    ctx.ellipse(eyeX + Math.cos(sweep) * 2.5, eyeY + Math.sin(sweep) * 1.8, 1.4, 3.6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.restore() // chiude la scala della taglia (P7)
  }
}

/** Glifi delle note: ogni grado ha un segno fisso, così chi guarda impara le "parole". */
function drawGlyph(d: number, x: number, y: number, s: number): void {
  const g = GLYPHS[((d % GLYPHS.length) + GLYPHS.length) % GLYPHS.length]
  ctx.beginPath()
  for (const line of g) {
    ctx.moveTo(x + line[0] * s, y + line[1] * s)
    for (let i = 2; i < line.length; i += 2) ctx.lineTo(x + line[i] * s, y + line[i + 1] * s)
  }
  ctx.stroke()
}
/** Simbolo della voce: una crome (♪) piena, con il contorno scuro per leggersi su ogni sfondo. */
function drawNoteIcon(x: number, y: number, s: number, fill: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const shape = (): void => {
    ctx.beginPath()
    ctx.ellipse(-2, 3.5, 3, 2.2, -0.4, 0, Math.PI * 2)
    ctx.moveTo(0.8, 3)
    ctx.lineTo(0.8, -6)
    ctx.quadraticCurveTo(3.5, -4.5, 4.5, -1.5)
  }
  shape()
  ctx.strokeStyle = 'rgba(20,10,40,0.6)'
  ctx.lineWidth = 3
  ctx.stroke()
  shape()
  ctx.strokeStyle = fill
  ctx.lineWidth = 1.4
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(-2, 3.5, 3, 2.2, -0.4, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.restore()
}

function drawPhrases(now: number): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const [id, ph] of phrases) {
    const age = now - ph.at
    if (age > 2600) {
      phrases.delete(id)
      continue
    }
    const h = headPos.get(id)
    if (!h) continue
    const fade = Math.min(1, (2600 - age) / 600)
    const s = 0.8
    const w = ph.notes.length * 11
    let x = h.x - w / 2 + 7
    // sopra la barra dell'energia
    const y = h.y - 24
    ctx.globalAlpha = fade
    const hue = 200 + ph.notes[ph.notes.length - 1] * 16
    // la nota salta un po' a ogni suono
    const hopN = age < 250 ? Math.sin((age / 250) * Math.PI) * 3 : 0
    drawNoteIcon(h.x - w / 2 - 6, y - hopN, 1.15, `hsl(${hue},90%,82%)`)
    // onde sonore che si allargano dalla testa appena parla
    if (age < 700) {
      const t = age / 700
      ctx.strokeStyle = `hsla(${hue},90%,85%,${(1 - t) * 0.8})`
      ctx.lineWidth = 1.5
      for (let q = 0; q < 2; q++) {
        const r = 6 + t * 10 + q * 5
        ctx.beginPath()
        ctx.arc(h.x, h.y + 4, r, -Math.PI * 0.8, -Math.PI * 0.2)
        ctx.stroke()
      }
    }
    ctx.globalAlpha = fade * 0.9
    ctx.strokeStyle = 'rgba(20,10,40,0.55)'
    ctx.lineWidth = 2.6
    for (const d of ph.notes) (drawGlyph(d, x, y, s), (x += 11))
    x = h.x - w / 2 + 7
    ctx.lineWidth = 1.2
    for (const d of ph.notes) {
      ctx.strokeStyle = `hsl(${200 + d * 16},85%,86%)`
      drawGlyph(d, x, y, s)
      x += 11
    }
  }
  ctx.globalAlpha = 1
}

function drawBubbles(now: number): void {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i]
    const t = (now - b.at) / 2600
    const h = headPos.get(b.id)
    if (t > 1 || !h) {
      bubbles.splice(i, 1)
      continue
    }
    const pop = Math.max(0.01, Math.min(1, t < 0.12 ? t / 0.12 : t > 0.8 ? (1 - t) / 0.2 : 1))
    const x = h.x + 9
    const y = h.y - 14 - t * 6
    ctx.globalAlpha = pop
    ctx.fillStyle = 'rgba(255,250,240,0.92)'
    ctx.beginPath()
    ctx.ellipse(x, y, 8 * pop, 7 * pop, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(x - 5, y + 4)
    ctx.lineTo(x - 9, y + 10)
    ctx.lineTo(x - 1, y + 6)
    ctx.fill()
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(pop, pop)
    if (b.kind === 'heart') {
      ctx.fillStyle = '#ff8fb0'
      ctx.beginPath()
      ctx.moveTo(0, 3.5)
      ctx.bezierCurveTo(-6, -1, -3, -6, 0, -2.5)
      ctx.bezierCurveTo(3, -6, 6, -1, 0, 3.5)
      ctx.fill()
    } else if (b.kind === 'star') {
      ctx.fillStyle = '#ffc86a'
      ctx.beginPath()
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 2 : 4.6
        const a = (k / 10) * Math.PI * 2 - Math.PI / 2
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
      }
      ctx.fill()
    } else bubbleIcon(b.kind)
    ctx.restore()
  }
  ctx.globalAlpha = 1
}

/** Icona di una nuvoletta, centrata nell'origine (scala ~ 10 px). */
function bubbleIcon(kind: BubbleKind): void {
  if (kind === 'heart') {
    ctx.fillStyle = '#ff8fb0'
    ctx.beginPath()
    ctx.moveTo(0, 3.5)
    ctx.bezierCurveTo(-6, -1, -3, -6, 0, -2.5)
    ctx.bezierCurveTo(3, -6, 6, -1, 0, 3.5)
    ctx.fill()
  } else if (kind === 'star') {
    ctx.fillStyle = '#ffc86a'
    ctx.beginPath()
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 2 : 4.6
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
    }
    ctx.fill()
  } else if (kind === 'alarm') {
    ctx.fillStyle = '#8a6cff'
    ctx.fillRect(-1.1, -4.5, 2.2, 5.5)
    ctx.beginPath()
    ctx.arc(0, 3.4, 1.3, 0, Math.PI * 2)
    ctx.fill()
  } else {
    // dolore: una lacrima azzurra, morbida (niente rosso, niente fulmini)
    ctx.fillStyle = '#7ec4ff'
    ctx.beginPath()
    ctx.moveTo(0, -5)
    ctx.bezierCurveTo(1.2, -2.6, 3.6, 0, 3.6, 1.8)
    ctx.arc(0, 1.8, 3.6, 0, Math.PI)
    ctx.bezierCurveTo(-3.6, 0, -1.2, -2.6, 0, -5)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.75)'
    ctx.beginPath()
    ctx.arc(-1.2, 1.4, 0.9, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Leggenda dei simboli: in basso a destra (orizzontale) o sotto le statistiche (verticale). */
/**
 * F5: mappa piccola del mondo generato: dov'è la vita (un puntino per creatura, dal riassunto che arriva ogni secondo),
 * dov'è l'acqua e quale zona stiamo guardando. Si accende a ogni viaggio della telecamera, poi resta in sordina.
 */
let miniCv: HTMLCanvasElement | null = null
let miniAt = 0
function drawMiniMap(now: number, u: number, t = u): void {
  if (!hello?.regions || WIDE) return
  const W = hello.width
  const H = hello.height
  const mw = (VIEW === 'portrait' ? 150 : 170) * u
  const mh = (mw * H) / W
  const x0 = VIEW === 'portrait' ? VW - (SAFE_RIGHT + 20) * u - mw : VW - 28 * u - mw
  // in verticale sotto la legenda, che scala con il testo
  const y0 = VIEW === 'portrait' ? 104 * t : 76 * u
  const k = mw / W
  // nascosta di solito: compare solo per qualche secondo dopo un viaggio, così non copre la scena
  const since = (now - lastTravelAt) / 1000
  const pulse = !lastTravelAt ? 0 : since < 0.6 ? since / 0.6 : since < 6 ? 1 : since < 8 ? 1 - (since - 6) / 2 : 0
  // 14/11: in orizzontale resta sempre accesa (chi guarda da PC capisce dove siamo), più piena dopo un viaggio
  const a = VIEW === 'landscape' ? Math.max(0.85, pulse) : pulse
  if (a <= 0) return
  ctx.save()
  ctx.shadowBlur = 0
  ctx.globalAlpha = a
  ctx.fillStyle = 'rgba(10,10,34,0.62)'
  ctx.strokeStyle = 'rgba(200,210,255,0.35)'
  ctx.lineWidth = 1 * u
  ctx.beginPath()
  ctx.rect(x0 - 3 * u, y0 - 3 * u, mw + 6 * u, mh + 6 * u)
  ctx.fill()
  ctx.stroke()
  // acqua e puntini stanno su una tela a parte, rifatta una volta al secondo: a ogni fotogramma si copia e basta
  const pw = Math.max(1, Math.round(mw))
  const ph = Math.max(1, Math.round(mh))
  if (!miniCv || miniCv.width !== pw || miniCv.height !== ph || now - miniAt > 1000) {
    if (!miniCv || miniCv.width !== pw || miniCv.height !== ph) {
      miniCv = document.createElement('canvas')
      miniCv.width = pw
      miniCv.height = ph
    }
    miniAt = now
    const m = miniCv.getContext('2d')!
    m.clearRect(0, 0, pw, ph)
    m.fillStyle = 'rgba(80,160,220,0.55)'
    for (const p of hello.water) {
      m.beginPath()
      for (let i = 0; i < p.length; i += 2) {
        if (i === 0) m.moveTo(p[i] * k, p[i + 1] * k)
        else m.lineTo(p[i] * k, p[i + 1] * k)
      }
      m.fill()
    }
    m.fillStyle = 'rgba(255,236,170,0.9)'
    const d = Math.max(1, 1.3 * u)
    if (over.length) for (let i = 0; i + 2 < over.length; i += 3) m.fillRect(over[i + 1] * k - d / 2, over[i + 2] * k - d / 2, d, d)
    else for (const c of curr.values()) m.fillRect(c.x * k - d / 2, c.y * k - d / 2, d, d)
  }
  ctx.drawImage(miniCv, x0, y0)
  // la zona inquadrata
  const v = viewRect()
  const vx = Math.max(0, v.x)
  const vy = Math.max(0, v.y)
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'
  ctx.lineWidth = 1.5 * u
  ctx.strokeRect(x0 + vx * k, y0 + vy * k, (Math.min(W, v.x + v.w) - vx) * k, (Math.min(H, v.y + v.h) - vy) * k)
  ctx.restore()
}

/** La legenda serve a chi arriva: i primi 20 secondi, poi 12 secondi ogni 8 minuti. */
const LEGEND_EVERY_MS = 8 * 60_000
function legendAlpha(now: number): number {
  const s = now / 1000
  const p = s < 20 ? s : (now % LEGEND_EVERY_MS) / 1000
  const len = s < 20 ? 20 : 12
  return p < 0.8 ? p / 0.8 : p < len - 1.5 ? 1 : p < len ? (len - p) / 1.5 : 0
}

function drawLegend(u: number, now: number): void {
  // 14/11: in orizzontale la legenda resta sempre visibile, così chi arriva capisce i simboli
  const la = VIEW === 'landscape' ? Math.max(0.85, legendAlpha(now)) : legendAlpha(now)
  if (la <= 0) return
  const items: [BubbleKind | 'note', string][] = [
    ['heart', 'affection'],
    ['star', 'teamwork'],
    ['alarm', 'fear'],
    ['hurt', 'pain'],
    ['note', 'voice'],
  ]
  ctx.save()
  ctx.globalAlpha = la
  ctx.font = `${12 * u}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.textBaseline = 'middle'
  const gap = 14 * u
  const icon = 18 * u
  const widths = items.map(([, t]) => icon + ctx.measureText(t).width)
  const total = widths.reduce((a, b) => a + b, 0) + gap * (items.length - 1) + 24 * u
  const h = 26 * u
  const x0 = VIEW === 'landscape' ? VW - 28 * u - total : 28 * u
  const y0 = VIEW === 'landscape' ? VH - 30 * u - h : 104 * u
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(18,14,44,0.45)'
  roundRect(x0, y0, total, h, h / 2)
  ctx.fill()
  let x = x0 + 12 * u
  items.forEach(([k, t], i) => {
    ctx.save()
    ctx.translate(x + 8 * u, y0 + h / 2)
    ctx.fillStyle = 'rgba(255,250,240,0.92)'
    ctx.beginPath()
    ctx.arc(0, 0, 8 * u, 0, Math.PI * 2)
    ctx.fill()
    if (k === 'note') {
      ctx.restore()
      drawNoteIcon(x + 8.5 * u, y0 + h / 2, 0.95 * u, 'hsl(232,70%,62%)')
    } else {
      ctx.scale(u * 0.95, u * 0.95)
      bubbleIcon(k)
      ctx.restore()
    }
    ctx.fillStyle = 'rgba(240,235,255,0.85)'
    ctx.fillText(t, x + icon, y0 + h / 2 + 1)
    x += widths[i] + gap
  })
  ctx.restore()
}

/** Bocconi donati che volano da chi dà a chi riceve; briciole di chi mangia. */
function drawMorsels(now: number): void {
  for (let i = morsels.length - 1; i >= 0; i--) {
    const m = morsels[i]
    const t = (now - m.at) / 650
    const a = headPos.get(m.from)
    const b = headPos.get(m.to)
    if (t > 1 || !a || !b) {
      morsels.splice(i, 1)
      continue
    }
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 18 + 8
    ctx.fillStyle = '#9be27a'
    ctx.beginPath()
    ctx.arc(x, y, 3.2, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.beginPath()
    ctx.arc(x - 1, y - 1, 1.1, 0, Math.PI * 2)
    ctx.fill()
  }
  for (let i = crumbs.length - 1; i >= 0; i--) {
    const c = crumbs[i]
    const t = (now - c.at) / 600
    if (t > 1) {
      crumbs.splice(i, 1)
      continue
    }
    const s = t * 0.6
    ctx.globalAlpha = 1 - t
    ctx.fillStyle = '#b8e68f'
    ctx.fillRect(c.x + c.vx * s - 1, c.y + c.vy * s + 60 * s * s - 1, 2.2, 2.2)
  }
  ctx.globalAlpha = 1
}

// lucciole: puramente decorative, solo di notte
const flies = Array.from({ length: 70 }, (_, i) => ({ x: Math.random(), y: 0.2 + Math.random() * 0.8, p: i * 1.7 }))
function drawFireflies(now: number): void {
  const a = smooth((dark - 0.35) / 0.65)
  if (a <= 0 || !hello) return
  ctx.globalCompositeOperation = 'lighter'
  // nel mondo (dentro la trasformazione della camera): restano ferme quando la camera si muove
  const W = hello.width
  const H = hello.height - hello.minY
  for (const f of flies) {
    const x = (f.x + Math.sin(now / 9000 + f.p) * 0.03) * W
    const y = hello.minY + (f.y + Math.cos(now / 7000 + f.p) * 0.02) * H
    const tw = 0.5 + 0.5 * Math.sin(now / 600 + f.p * 3)
    ctx.globalAlpha = a * tw * 0.8
    ctx.drawImage(haloFood, x - 7, y - 7, 14, 14)
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

function makeVignette(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = VW
  cv.height = VH
  const c = cv.getContext('2d')!
  const g = c.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75)
  g.addColorStop(0, 'rgba(10,8,30,0)')
  g.addColorStop(1, 'rgba(10,8,30,0.45)')
  c.fillStyle = g
  c.fillRect(0, 0, VW, VH)
  return cv
}

// ------------------------------------------------------------------ HUD
function dayLabel(): string {
  if (!hello) return ''
  const phase = (tick % hello.dayTicks) / hello.dayTicks
  const day = Math.floor(tick / hello.dayTicks) + 1
  const part = phase < 0.12 || phase > 0.88 ? 'day' : phase < 0.3 ? 'dusk' : phase < 0.7 ? 'night' : 'dawn'
  const c = climate
  // col clima per regioni il meteo è quello del posto inquadrato, non quello del mondo intero
  const here = sky ? localWeather() : c ? WEATHER_LABEL[c.weather] : ''
  return c ? `day ${day} · ${part} · ${c.season}, ${here}` : `day ${day} · ${part}`
}

/** Velo del meteo: pioggia leggera, calura secca, luce della notte lunga. In coordinate schermo. */
function drawWeather(now: number): void {
  const c = climate
  if (!c) return
  const dry = c.event === 'drought' ? 0.13 : c.weather === 'dry' ? 0.06 : 0
  if (dry > 0) {
    ctx.fillStyle = `rgba(255,180,90,${dry})`
    ctx.fillRect(0, 0, VW, VH)
  }
  if (c.event === 'superbloom') {
    ctx.fillStyle = 'rgba(190,255,200,0.06)'
    ctx.fillRect(0, 0, VW, VH)
  }
  // F6: col cielo per regioni la pioggia si disegna solo dove piove (drawLocalRain)
  if (sky) return
  if (c.weather !== 'rain') {
    rain.length = 0
    return
  }
  const n = Math.round((VW * VH) / 9000)
  while (rain.length < n) rain.push({ x: Math.random() * VW, y: Math.random() * VH, s: 0.6 + Math.random() * 0.8 })
  rain.length = Math.min(rain.length, n)
  const u = Math.min(VW, VH) / 720
  ctx.strokeStyle = 'rgba(220,230,255,0.28)'
  ctx.lineWidth = 1.2 * u
  ctx.beginPath()
  for (const d of rain) {
    d.y += 9 * d.s * u
    d.x -= 2 * d.s * u
    if (d.y > VH) {
      d.y = -10
      d.x = Math.random() * VW * 1.1
    }
    ctx.moveTo(d.x, d.y)
    ctx.lineTo(d.x + 3 * d.s * u, d.y - 14 * d.s * u)
  }
  ctx.stroke()
  void now
}

/** Cartello centrale dei grandi momenti (stagioni, eventi rari): entra, resta, sfuma. */
/** "The long dark": il titolo del risveglio dopo un'assenza lunga (una volta sola). */
let wokeShown = false
function wakeCard(s: number): void {
  if (wokeShown) return
  wokeShown = true
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  const span = h > 0 ? `${h} h ${m} min` : `${m} min`
  titleCard = { title: 'The long dark', sub: `the world slept for ${span}`, at: performance.now() }
  say(`✦ The world slept for ${span}`)
}

/**
 * Pagina di cortesia: se il mondo non risponde da più di 8 s (guasto, riavvio lungo; un aggiornamento ferma il mondo 4-5 s
 * e non deve mostrarla: prima del 14/11 erano 3 s)
 * o il server è in attesa. Il dipinto e le lucciole restano vivi dietro un velo: chi guarda capisce
 * che è una pausa, non un'immagine congelata.
 */
function drawCourtesy(now: number, u: number): void {
  if (offlineSince === null) return
  const t = (now - offlineSince) / 1000 - 8
  if (t < 0) return
  const a = Math.min(1, t / 1.5)
  ctx.save()
  ctx.globalAlpha = a * 0.55
  ctx.fillStyle = '#120a2a'
  ctx.fillRect(0, 0, VW, VH)
  ctx.globalAlpha = a
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const y = VH * (VIEW === 'portrait' ? 0.42 : 0.45)
  // un respiro lento: la luna che pulsa
  const pulse = 0.5 + 0.5 * Math.sin(now / 1400)
  ctx.globalCompositeOperation = 'lighter'
  ctx.globalAlpha = a * (0.25 + 0.2 * pulse)
  const r = 90 * u
  const g = ctx.createRadialGradient(VW / 2, y - 70 * u, 2, VW / 2, y - 70 * u, r)
  g.addColorStop(0, 'rgba(255,236,190,0.9)')
  g.addColorStop(1, 'rgba(255,236,190,0)')
  ctx.fillStyle = g
  ctx.fillRect(VW / 2 - r, y - 70 * u - r, r * 2, r * 2)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = a
  ctx.fillStyle = '#fff8ec'
  ctx.font = `700 ${40 * u}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText('VAEL is sleeping for a moment', VW / 2, y)
  ctx.fillStyle = 'rgba(240,235,255,0.9)'
  ctx.font = `${19 * u}px "Nunito", "Trebuchet MS", sans-serif`
  const lines = standby
    ? ['The world is safe on disk.', 'The keepers are waking it up — it will resume right where it stopped.']
    : ['The world is saved and will wake up', 'right where it stopped.']
  lines.forEach((l, i) => ctx.fillText(l, VW / 2, y + (40 + i * 28) * u))
  ctx.restore()
}

function drawTitleCard(now: number, u: number): void {
  if (!titleCard) return
  const age = (now - titleCard.at) / 1000
  if (age > 7) {
    titleCard = null
    return
  }
  const a = Math.min(1, age / 0.8, (7 - age) / 1.5)
  ctx.save()
  ctx.globalAlpha = a
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  // nel terzo alto: il centro della scena resta a chi vive
  const y = VH * (VIEW === 'portrait' ? 0.2 : 0.22) - (1 - a) * 12 * u
  ctx.fillStyle = '#fff8ec'
  ctx.font = `700 ${42 * u}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText(titleCard.title, VW / 2, y)
  ctx.fillStyle = 'rgba(240,235,255,0.9)'
  ctx.font = `${20 * u}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText(titleCard.sub, VW / 2, y + 38 * u)
  ctx.restore()
}

/** Sottotitolo del narratore, in basso al centro. */
function drawNarration(now: number, u: number, t: number): void {
  if (!narration) return
  const age = (now - narration.at) / 1000
  if (age > NARRATION_S) {
    narration = null
    return
  }
  const a = Math.min(1, age / 0.6, (NARRATION_S - age) / 1.5)
  ctx.save()
  ctx.globalAlpha = a
  ctx.font = `italic ${(VIEW === 'portrait' ? 17 : 18) * t}px "Nunito", "Trebuchet MS", sans-serif`
  const maxW = VW * (VIEW === 'portrait' ? 0.78 : 0.46)
  // in verticale il testo è più grande: una riga in più, perché la frase non resti tagliata
  const lines = wrap(narration.text, maxW, VIEW === 'portrait' ? 4 : 3)
  const lh = 24 * t
  const h = lines.length * lh + 12 * t
  const w = Math.min(maxW, Math.max(...lines.map((l) => ctx.measureText(l).width))) + 40 * t
  const y = VIEW === 'portrait' ? VH - SAFE_BOTTOM * u - 120 * t - h : VH - 70 * u - h
  // un sottotitolo, non una finestra: alone morbido e trasparente, il mondo si vede attraverso
  ctx.shadowBlur = 0
  const g = ctx.createLinearGradient(VW / 2 - w / 2, 0, VW / 2 + w / 2, 0)
  g.addColorStop(0, 'rgba(14,10,36,0)')
  g.addColorStop(0.15, 'rgba(14,10,36,0.32)')
  g.addColorStop(0.85, 'rgba(14,10,36,0.32)')
  g.addColorStop(1, 'rgba(14,10,36,0)')
  ctx.fillStyle = g
  roundRect(VW / 2 - w / 2, y, w, h, h / 2)
  ctx.fill()
  ctx.shadowColor = 'rgba(8,6,26,0.9)'
  ctx.shadowBlur = 10 * t
  ctx.fillStyle = '#fbf7ff'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  lines.forEach((l, i) => ctx.fillText(l, VW / 2, y + 6 * t + i * lh))
  ctx.restore()
}

function wrap(text: string, maxW: number, maxLines = 3): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word
    if (line && ctx.measureText(t).width > maxW) {
      out.push(line)
      line = word
    } else line = t
  }
  if (line) out.push(line)
  return out.slice(0, maxLines)
}

function drawHud(now: number): void {
  const u = Math.min(VW, VH) / 720
  // in verticale il testo si legge su un telefono: più grande, margini di sicurezza invariati
  const t = VIEW === 'portrait' ? u * HUD_SCALE : u
  {
    // un velo scuro che sfuma dall'alto: il testo chiaro si legge anche sopra creature e neve chiare
    const top = ctx.createLinearGradient(0, 0, 0, 110 * t)
    top.addColorStop(0, 'rgba(8,6,26,0.45)')
    top.addColorStop(1, 'rgba(8,6,26,0)')
    ctx.fillStyle = top
    ctx.fillRect(0, 0, VW, 110 * t)
  }
  ctx.textBaseline = 'top'
  ctx.shadowColor = 'rgba(10,8,30,0.6)'
  ctx.shadowBlur = 8 * t
  ctx.fillStyle = 'rgba(245,240,255,0.92)'
  // la testata è corta: nome, giorno, una riga di numeri. Il resto dello schermo è del mondo.
  ctx.font = `600 ${22 * t}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText('V A E L', 28 * t, 22 * t)
  ctx.font = `${13 * t}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillStyle = 'rgba(230,225,255,0.78)'
  ctx.fillText(dayLabel(), 28 * t, 52 * t)
  // nei mondi grandi arrivano in dettaglio solo le creature inquadrate: il totale viene dalla panoramica
  const pop = over.length ? over.length / 3 : curr.size
  // la prossima stagione si annuncia solo quando è vicina
  const soon = climate && climate.nextSeasonS < 180 ? ` · new season in ${Math.max(1, Math.round(climate.nextSeasonS / 60))} min` : ''
  const stats = `${pop} creatures · ${species.filter((s) => s.count > 0).length} species${VIEW === 'landscape' ? ` · gen. ${maxGeneration}` : ''}${soon}`
  ctx.fillStyle = 'rgba(230,225,255,0.62)'
  ctx.fillText(stats, 28 * t, 72 * t)

  // eventi recenti, che sfumano: al massimo due righe, in basso a sinistra (in verticale sopra la scheda)
  const baseY = VIEW === 'portrait' ? VH - SAFE_BOTTOM * u - 96 * t : VH - 44 * u
  ctx.font = `${13.5 * t}px "Nunito", "Trebuchet MS", sans-serif`
  let row = 0
  for (let i = feed.length - 1; i >= 0 && row < 2; i--) {
    const age = (now - feed[i].at) / 1000
    if (age > 10) continue
    ctx.globalAlpha = Math.min(1, (10 - age) / 2.5) * 0.85
    ctx.fillStyle = '#f3eeff'
    ctx.fillText(feed[i].text, 28 * t, baseY - row * 22 * t)
    row++
  }
  ctx.globalAlpha = 1

  if (VIEW === 'portrait') drawFocusCard(u, t)
  drawLegend(t, now)
  // la mappa piccola arriva solo quando il mondo è partito, non durante la dissolvenza della genesi
  if (!genesisHud) drawMiniMap(now, u, t)
  if (!genesisHud) {
    drawTitleCard(now, u)
    drawNarration(now, u, t)
  }
  drawCourtesy(now, u)
  ctx.shadowBlur = 0

  if (DEBUG) {
    ctx.font = `${12 * u}px monospace`
    ctx.fillStyle = '#9f9'
    ctx.fillText(`fps ${fpsAvg.toFixed(0)} tick ${tick} sprites ${sprites.size}`, 28 * u, VH - 20 * u)
  }
}

/**
 * Zone sicure del verticale (pixel a 720x1280): in basso didascalia e pulsanti di TikTok/Shorts,
 * a destra la colonna di like/commenti. Le schede importanti restano fuori da queste fasce.
 */
const SAFE_BOTTOM = Number(params.get('safeBottom') ?? 270)
const SAFE_RIGHT = Number(params.get('safeRight') ?? 100)
/** testo del verticale rispetto all'orizzontale: su un telefono le scritte devono restare leggibili */
const HUD_SCALE = Math.max(1, Number(params.get('hudScale') ?? 1.45) || 1.45)
/** quanto resta a schermo una frase del narratore */
const NARRATION_S = 10

function drawFocusCard(u: number, t: number): void {
  const look = looks.get(focusId)
  const s = curr.get(focusId)
  if (!look || !s) return
  // compare solo quando la camera sceglie un nuovo protagonista, poi sfuma: resta il nome sopra la creatura
  const age = (performance.now() - focusSince) / 1000
  const alpha = age < 0.5 ? age / 0.5 : age < 6 ? 1 : age < 7 ? 7 - age : 0
  if (alpha <= 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  // compatta e leggera: una striscia informativa, non una finestra. Larghezza massima, così anche
  // in una finestra larga non copre la scena.
  // nome e una riga: larga quanto il testo, mai oltre la colonna dei pulsanti di Shorts
  const hs = houses.find((x) => x.id === look.house)
  const sub = `${speciesName(look.species)} · gen ${generation.get(focusId) ?? look.generation}${hs ? ` · House of ${hs.name}` : ''}`
  ctx.font = `700 ${19 * t}px "Nunito", "Trebuchet MS", sans-serif`
  const nw = ctx.measureText(look.name).width
  ctx.font = `${12.5 * t}px "Nunito", "Trebuchet MS", sans-serif`
  const sw = ctx.measureText(sub).width
  const h = 62 * t
  const x = 24 * t
  const y = VH - SAFE_BOTTOM * u - h
  const w = Math.min(VW - 24 * t - SAFE_RIGHT * u, Math.max(nw, sw) + 32 * t)
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(20,16,50,0.5)'
  roundRect(x, y, w, h, 14 * t)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = `700 ${19 * t}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillText(look.name, x + 16 * t, y + 9 * t)
  ctx.font = `${12.5 * t}px "Nunito", "Trebuchet MS", sans-serif`
  ctx.fillStyle = 'rgba(235,230,255,0.85)'
  ctx.fillText(sub, x + 16 * t, y + 34 * t, w - 32 * t)
  // energia: un filo sotto
  ctx.fillStyle = 'rgba(255,255,255,0.12)'
  roundRect(x + 16 * t, y + h - 8 * t, w - 32 * t, 3 * t, 1.5 * t)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,224,150,0.85)'
  roundRect(x + 16 * t, y + h - 8 * t, ((w - 32 * t) * Math.max(0, s.e)) / 100, 3 * t, 1.5 * t)
  ctx.fill()
  ctx.restore()
}

function roundRect(x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}
