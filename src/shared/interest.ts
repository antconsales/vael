import { CREATURE_STRIDE, type FrameMsg } from './protocol.js'

/**
 * F5: "si simula tutto, si manda solo quello che si guarda". Un renderer dichiara il rettangolo che sta guardando;
 * il server gli manda creature, cibo, oggetti e predatori dentro quel rettangolo più un margine, e una volta al
 * secondo un riassunto leggero di tutte le creature (id, x, y) per la regia e la mappa piccola.
 * Non tocca la simulazione: è solo un filtro sul messaggio.
 */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** margine attorno al rettangolo: chi entra in scena c'è già da prima */
export const VIEW_MARGIN = 300
/** rettangolo più piccolo e più grande accettati da un renderer */
const MIN_SIDE = 200
const MAX_SIDE = 20000

/** Legge un rettangolo da un messaggio del renderer; null se non è valido (mai un'eccezione). */
export function parseView(m: unknown): Rect | null {
  const v = m as Partial<Rect> | null
  if (!v || typeof v !== 'object') return null
  const { x, y, w, h } = v
  for (const n of [x, y, w, h]) if (typeof n !== 'number' || !Number.isFinite(n)) return null
  if (w! < MIN_SIDE || h! < MIN_SIDE || w! > MAX_SIDE || h! > MAX_SIDE) return null
  if (Math.abs(x!) > 1e6 || Math.abs(y!) > 1e6) return null
  return { x: Math.round(x!), y: Math.round(y!), w: Math.round(w!), h: Math.round(h!) }
}

/** Tiene i record di un array piatto (`stride` numeri l'uno, x e y in posizione `xi`, `xi + 1`) dentro il rettangolo allargato. */
export function cullFlat(arr: number[], stride: number, r: Rect, xi = 0, margin = VIEW_MARGIN): number[] {
  const x0 = r.x - margin
  const y0 = r.y - margin
  const x1 = r.x + r.w + margin
  const y1 = r.y + r.h + margin
  const out: number[] = []
  for (let i = 0; i + stride <= arr.length; i += stride) {
    const x = arr[i + xi]
    const y = arr[i + xi + 1]
    if (x < x0 || x > x1 || y < y0 || y > y1) continue
    for (let k = 0; k < stride; k++) out.push(arr[i + k])
  }
  return out
}

/** Riassunto di tutte le creature: [id, x, y] interi. */
export function overview(c: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i + CREATURE_STRIDE <= c.length; i += CREATURE_STRIDE) out.push(c[i], Math.round(c[i + 1]), Math.round(c[i + 2]))
  return out
}

/** Il fotogramma per un renderer che guarda `r`. Il messaggio di partenza non viene modificato. */
export function cullFrame(msg: FrameMsg, r: Rect): FrameMsg {
  const out: FrameMsg = { ...msg, area: [r.x, r.y, r.w, r.h] }
  out.c = cullFlat(msg.c, CREATURE_STRIDE, r, 1)
  out.preds = cullFlat(msg.preds, 4, r)
  if (msg.prowls) out.prowls = cullFlat(msg.prowls, 4, r)
  if (msg.food) {
    out.food = cullFlat(msg.food, 3, r)
    // il riassunto viaggia con il cibo: una volta al secondo
    out.over = overview(msg.c)
  }
  if (msg.items) out.items = cullFlat(msg.items, 3, r)
  if (msg.fruits) out.fruits = cullFlat(msg.fruits, 3, r)
  if (msg.nests) out.nests = cullFlat(msg.nests, 3, r)
  if (msg.sleep) out.sleep = cullFlat(msg.sleep, 4, r)
  return out
}

/** lato delle celle con cui la regia cerca dove c'è vita */
export const TRAVEL_CELL = 800

/**
 * Dove far viaggiare la telecamera: il gruppo più numeroso lontano da dove si guarda adesso, saltando i posti
 * visitati da poco. `over` è il riassunto [id, x, y]; `recent` sono i centri degli ultimi viaggi.
 * Ritorna il baricentro del gruppo, o null se non c'è nessun posto lontano che valga il viaggio.
 */
export function pickTravel(over: number[], camX: number, camY: number, recent: { x: number; y: number }[], minDist = 1200, minCount = 3): { x: number; y: number; count: number } | null {
  const cells = new Map<string, { n: number; sx: number; sy: number }>()
  for (let i = 0; i + 3 <= over.length; i += 3) {
    const x = over[i + 1]
    const y = over[i + 2]
    const k = Math.floor(x / TRAVEL_CELL) + ',' + Math.floor(y / TRAVEL_CELL)
    const c = cells.get(k)
    if (c) {
      c.n++
      c.sx += x
      c.sy += y
    } else cells.set(k, { n: 1, sx: x, sy: y })
  }
  let best: { x: number; y: number; count: number } | null = null
  for (const c of cells.values()) {
    if (c.n < minCount) continue
    const x = c.sx / c.n
    const y = c.sy / c.n
    if (Math.hypot(x - camX, y - camY) < minDist) continue
    if (recent.some((r) => Math.hypot(x - r.x, y - r.y) < TRAVEL_CELL)) continue
    // a parità di gente vince il primo trovato: l'ordine del riassunto è stabile
    if (!best || c.n > best.count) best = { x: Math.round(x), y: Math.round(y), count: c.n }
  }
  return best
}
