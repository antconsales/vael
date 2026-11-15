import type { Patch } from '../shared/protocol.js'
import type { MapDef } from './map.js'
import { Rng } from './rng.js'
import { polyContains, type Poly } from './terrain.js'

/**
 * F5: il mondo generato dal seme. Tre campi continui (umidità, fertilità, temperatura) descrivono le regioni;
 * dai campi nascono laghi, rocce e radure. Stesso seme, stesso mondo. Non tocca le mappe dipinte.
 */
export const SCREEN_W = 1600
export const SCREEN_H = 900
/** proporzioni prese dal prato dipinto (scripts/map-stats.ts): quota d'acqua, radure di terra per schermo, superficie d'acqua per radura */
const WATER_SHARE = 0.2
const LAND_PATCHES = 16
const WATER_PATCH_AREA = 36000
/** lato di una cella dei campi delle regioni */
export const REGION_CELL = 200

export interface Regions {
  cols: number
  rows: number
  cell: number
  /** valori in [0,1], riga per riga */
  wet: number[]
  fertile: number[]
  warm: number[]
}
export interface GenMap extends MapDef {
  regions: Regions
  seed: number
}

/** rumore a valori su griglia, liscio, riproducibile: un intero mescolato per nodo */
function lattice(seed: number, ix: number, iy: number): number {
  let h = (seed ^ Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1)) | 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const smooth = (t: number) => t * t * (3 - 2 * t)
function noise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smooth(x - ix)
  const fy = smooth(y - iy)
  const a = lattice(seed, ix, iy)
  const b = lattice(seed, ix + 1, iy)
  const c = lattice(seed, ix, iy + 1)
  const d = lattice(seed, ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
/** due ottave: regioni larghe circa due schermi, con dettaglio più fine sopra */
function field(seed: number, x: number, y: number): number {
  const v = 0.7 * noise(seed, x / 3000, y / 3000) + 0.3 * noise(seed + 101, x / 900, y / 900)
  // allarga il contrasto: il rumore liscio sta troppo vicino a 0,5
  return Math.min(1, Math.max(0, (v - 0.5) * 1.8 + 0.5))
}

/** macchia irregolare: un poligono con il raggio che ondeggia (al più 1,28 volte il raggio dato) */
function blob(rng: Rng, x: number, y: number, rx: number, ry: number, sides = 20): Poly {
  const p: number[] = []
  const k1 = rng.range(0, Math.PI * 2)
  const k2 = rng.range(0, Math.PI * 2)
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    const m = 1 + 0.18 * Math.sin(2 * a + k1) + 0.1 * Math.sin(5 * a + k2)
    p.push(Math.round((x + Math.cos(a) * rx * m) * 10) / 10, Math.round((y + Math.sin(a) * ry * m) * 10) / 10)
  }
  return p
}

interface Spot {
  x: number
  y: number
  r: number
}
/** laghi e rocce sono schiacciati (alti al più 0,83 volte la larghezza): le distanze in verticale contano di più, così si sprecano meno corridoi */
const SQUASH = 0.7
const clear = (spots: Spot[], x: number, y: number, r: number, gap: number) => spots.every((s) => (s.x - x) ** 2 + ((s.y - y) / SQUASH) ** 2 > (s.r + r + gap) ** 2)

export function generateMap(seed: number, cols: number, rows: number): GenMap {
  const W = SCREEN_W * cols
  const H = SCREEN_H * rows
  const rng = new Rng(seed)
  const s = seed | 0
  const wetAt = (x: number, y: number) => field(s + 11, x, y)
  const fertileAt = (x: number, y: number) => field(s + 23, x, y)
  const warmAt = (x: number, y: number) => field(s + 37, x, y)

  const rc = Math.ceil(W / REGION_CELL)
  const rr = Math.ceil(H / REGION_CELL)
  const regions: Regions = { cols: rc, rows: rr, cell: REGION_CELL, wet: [], fertile: [], warm: [] }
  const r2 = (v: number) => Math.round(v * 100) / 100
  for (let j = 0; j < rr; j++)
    for (let i = 0; i < rc; i++) {
      const x = (i + 0.5) * REGION_CELL
      const y = (j + 0.5) * REGION_CELL
      regions.wet.push(r2(wetAt(x, y)))
      regions.fertile.push(r2(fertileAt(x, y)))
      regions.warm.push(r2(warmAt(x, y)))
    }

  // laghi dove è umido, rocce dove è povero: si tirano punti a caso e si accettano secondo il campo.
  // Fra una macchia e l'altra, e fra le macchie e il bordo, resta sempre un corridoio:
  // il terreno calpestabile è un pezzo solo.
  const screens = cols * rows
  const solid: Spot[] = []
  const lakes: Spot[] = []
  const water: Poly[] = []
  const rocks: Poly[] = []
  const margin = 70
  const GAP = 90
  let guard = 0
  // tanta acqua quanta nel prato dipinto (un quinto del mondo): e la misura con cui le tre nicchie reggono
  let lakeArea = 0
  const lakeDims: { rx: number; ry: number }[] = []
  while (lakeArea < WATER_SHARE * W * H && guard++ < screens * 3000) {
    // uno su quattro e un lago vero, grande fino a mezzo schermo; gli altri sono pozze
    const rx = rng.chance(0.25) ? rng.range(300, 520) : rng.range(110, 260)
    const ry = rx * rng.range(0.4, 0.65)
    const x = rng.range(margin + rx * 1.3, W - margin - rx * 1.3)
    const y = rng.range(margin + ry * 1.3, H - margin - ry * 1.3)
    const u = rng.next()
    if (u > wetAt(x, y) ** 2 * 1.4) continue
    if (!clear(solid, x, y, rx * 1.3, GAP)) continue
    solid.push({ x, y, r: rx * 1.3 })
    lakes.push({ x, y, r: Math.min(rx, ry) })
    lakeDims.push({ rx, ry })
    lakeArea += Math.PI * rx * ry
    water.push(blob(rng, x, y, rx, ry))
  }
  guard = 0
  let nRocks = 0
  while (nRocks < Math.round(screens * 3) && guard++ < screens * 600) {
    const rx = rng.range(40, 130)
    const ry = rx * rng.range(0.4, 0.6)
    const x = rng.range(margin + rx * 1.3, W - margin - rx * 1.3)
    const y = rng.range(margin + ry * 1.3, H - margin - ry * 1.3)
    const u = rng.next()
    if (u > (1 - fertileAt(x, y)) ** 2 * 1.4) continue
    if (!clear(solid, x, y, rx * 1.3, GAP)) continue
    solid.push({ x, y, r: rx * 1.3 })
    rocks.push(blob(rng, x, y, rx, ry, 14))
    nRocks++
  }

  // radure di cibo: in acqua una per lago; a terra dove è fertile, fuori da laghi e rocce
  const patches: Patch[] = []
  lakes.forEach((l, i) => {
    // radure d'acqua in proporzione alla superficie: una al centro, le altre sparse dentro il lago
    const { rx, ry } = lakeDims[i]
    const n = Math.max(1, Math.round((Math.PI * rx * ry) / WATER_PATCH_AREA))
    for (let k = 0; k < n; k++) {
      const a = rng.range(0, Math.PI * 2)
      const d = k === 0 ? 0 : rng.range(0.25, 0.6)
      patches.push({ x: Math.round(l.x + Math.cos(a) * rx * d), y: Math.round(l.y + Math.sin(a) * ry * d), r: Math.round(Math.min(60, l.r * 0.5)), water: true })
    }
  })
  const land: Spot[] = []
  guard = 0
  while (land.length < Math.round(screens * LAND_PATCHES) && guard++ < screens * 2000) {
    const r = rng.range(50, 80)
    const x = Math.round(rng.range(margin + r, W - margin - r))
    const y = Math.round(rng.range(margin + r, H - margin - r))
    const u = rng.next()
    if (u > 0.15 + fertileAt(x, y)) continue
    if (!clear(solid, x, y, 0, 10) || !land.every((q) => (q.x - x) ** 2 + (q.y - y) ** 2 > (q.r + r + 40) ** 2)) continue
    land.push({ x, y, r })
    patches.push({ x, y, r: Math.round(r), water: false })
  }

  return { name: `gen-${seed}-${cols}x${rows}`, seed, width: W, height: H, panels: [], minY: 0, water, rocks, occluders: [], patches, regions }
}

/** La mappa generata che ha questo nome (`gen-<seme>-<colonne>x<righe>`), o null: così chi ricarica un mondo salvato ritrova le regioni. */
export function mapFromName(name: string): GenMap | null {
  const m = /^gen-(\d+)-(\d+)x(\d+)$/.exec(name)
  return m ? generateMap(Number(m[1]), Number(m[2]), Number(m[3])) : null
}

/** valore di un campo delle regioni in un punto del mondo (cella più vicina) */
export function regionAt(g: Regions, f: 'wet' | 'fertile' | 'warm', x: number, y: number): number {
  const i = Math.min(g.cols - 1, Math.max(0, Math.floor(x / g.cell)))
  const j = Math.min(g.rows - 1, Math.max(0, Math.floor(y / g.cell)))
  return g[f][j * g.cols + i]
}

/** per i test: il punto è su terreno calpestabile? */
export function walkable(m: MapDef, x: number, y: number): boolean {
  if (x < 0 || y < m.minY || x >= m.width || y >= m.height) return false
  for (const p of m.water) if (polyContains(p, x, y)) return false
  for (const p of m.rocks) if (polyContains(p, x, y)) return false
  return true
}

/** come regionAt, ma interpolato fra i centri delle celle: niente gradini fra una cella e la vicina */
export function regionSmooth(g: Regions, f: 'wet' | 'fertile' | 'warm', x: number, y: number): number {
  const fx = Math.min(g.cols - 1, Math.max(0, x / g.cell - 0.5))
  const fy = Math.min(g.rows - 1, Math.max(0, y / g.cell - 0.5))
  const i = Math.min(g.cols - 2, Math.floor(fx))
  const j = Math.min(g.rows - 2, Math.floor(fy))
  const tx = fx - i
  const ty = fy - j
  const v = g[f]
  const a = v[j * g.cols + i]
  const b = v[j * g.cols + i + 1]
  const c = v[(j + 1) * g.cols + i]
  const d = v[(j + 1) * g.cols + i + 1]
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty
}

/** il rumore liscio del generatore, per chi deve restare riproducibile dallo stesso seme (clima) */
export const valueNoise = noise
