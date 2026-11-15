/**
 * P5b — Piante vive (solo con EXP.plants). Ogni pianta è un individuo con posizione, età, taglia, energia e
 * un genoma: nasce da un seme, cresce con fertilità e luce, fa ombra alle vicine, produce cibo, viene
 * pascolata, muore. Erba e alghe sono piante piccole a seme corto; i cespugli da bacche piante con il gene
 * "fruit" alto. Niente è fisso: dolcezza, difese, portata dei semi e forma le decide l'evoluzione.
 * Determinismo: tutte le scelte passano dall'RNG del mondo.
 */
import type { Rng } from './rng.js'
import { Grid } from './grid.js'

export const PLANT_GENES = [
  'size', // taglia massima: più grande = più ombra e più cibo, cresce più lenta
  'fruit', // 0 erba/alga .. 1 pianta da bacche
  'sweet', // zucchero delle bacche: nutre di più chi le digerisce, attira di più
  'nutrition', // quanto rende a chi la mangia (costa crescita)
  'defense', // spine o tossine: chi mangia paga energia (costa energia alla pianta)
  'seedRange', // portata dei semi
  'fecundity', // semi vs crescita
  'roots', // radici: resistenza alla siccità vs crescita
  'hue', // tinta (neutra, circolare)
  'shape', // forma: 0 fili d'erba .. 1 fronde larghe (neutra)
] as const
export type PlantGene = (typeof PLANT_GENES)[number]
export const PG = Object.fromEntries(PLANT_GENES.map((g, i) => [g, i])) as Record<PlantGene, number>
export const PLANT_GENE_COUNT = PLANT_GENES.length
export const MAX_PLANTS = 3000
export const PLANT_CELL = 32

export interface Plant {
  id: number
  x: number
  y: number
  water: boolean
  genes: Float64Array
  age: number
  /** 0..1 della taglia massima */
  size: number
  energy: number
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function randomPlantGenes(rng: Rng, water: boolean, fruitBias: number): Float64Array {
  const g = new Float64Array(PLANT_GENE_COUNT)
  for (let i = 0; i < PLANT_GENE_COUNT; i++) g[i] = rng.next()
  // le alghe non fanno bacche; a terra la partenza è dove stavano i cespugli (fruitBias) o quasi erba
  g[PG.fruit] = water ? 0.05 * rng.next() : clamp01(fruitBias + (rng.next() - 0.5) * 0.3)
  return g
}

export function mutatePlantGenes(rng: Rng, src: Float64Array): Float64Array {
  const g = Float64Array.from(src)
  for (let i = 0; i < PLANT_GENE_COUNT; i++) {
    if (!rng.chance(0.25)) continue
    if (i === PG.hue) {
      const v = g[i] + rng.gauss() * 0.08
      g[i] = v - Math.floor(v)
    } else g[i] = clamp01(g[i] + rng.gauss() * 0.06)
  }
  return g
}

/** Distanza genetica fra piante (0..1), tinta circolare, forma e tinta pesano poco (sono neutre). */
export function plantDistance(a: Float64Array, b: Float64Array): number {
  let sum = 0
  for (let i = 0; i < PLANT_GENE_COUNT; i++) {
    let d = Math.abs(a[i] - b[i])
    if (i === PG.hue) d = Math.min(d, 1 - d) * 0.5
    else if (i === PG.shape) d *= 0.5
    sum += d * d
  }
  return Math.sqrt(sum / PLANT_GENE_COUNT)
}

/** durata della vita in tick: da ~20 a ~80 minuti secondo la taglia */
export function plantLifespan(p: Plant): number {
  return 15 * 60 * (20 + 60 * p.genes[PG.size])
}

export class Plants {
  list: Plant[] = []
  nextId = 1
  readonly grid: Grid
  private xs: Float64Array
  private ys: Float64Array
  /** id -> indice, ricostruita a ogni rebuild */
  private index = new Map<number, number>()

  /** `cap`: quante piante al massimo tiene la memoria (nei mondi generati cresce con la superficie) */
  constructor(width: number, height: number, readonly cap = MAX_PLANTS) {
    this.xs = new Float64Array(cap + 64)
    this.ys = new Float64Array(cap + 64)
    this.grid = new Grid(width, height, PLANT_CELL, cap + 64)
  }

  rebuild(): void {
    const n = this.list.length
    this.index.clear()
    for (let i = 0; i < n; i++) {
      this.xs[i] = this.list[i].x
      this.ys[i] = this.list[i].y
      this.index.set(this.list[i].id, i)
    }
    this.stale = false
    this.grid.rebuild(n, this.xs, this.ys)
  }

  /**
   * La pianta con questo id. L'indice si rifà ogni secondo (rebuild): nel frattempo piante nate o morte lo lasciano
   * vecchio. Prima si restituiva la pianta sbagliata (o nessuna) e, peggio, un mondo ricaricato dal salvataggio
   * (indice fresco) andava diverso da uno mai fermato. Ora l'indice si controlla e, se serve, si rifà (F8).
   */
  byId(id: number): Plant | undefined {
    if (this.stale) this.reindex()
    const i = this.index.get(id)
    return i === undefined ? undefined : this.list[i]
  }
  private stale = true
  /** da chiamare dopo aver tolto piante dalla lista a mano (incendio, morte): l'indice va rifatto */
  touch(): void {
    this.stale = true
  }
  private reindex(): void {
    this.index.clear()
    for (let i = 0; i < this.list.length; i++) this.index.set(this.list[i].id, i)
    this.stale = false
  }

  /** piante entro r da (x, y): chiama cb con l'indice */
  near(x: number, y: number, r: number, cb: (i: number) => void): void {
    this.grid.query(x, y, r, cb)
  }

  add(x: number, y: number, water: boolean, genes: Float64Array, size: number, energy: number): Plant {
    const p: Plant = { id: this.nextId++, x, y, water, genes, age: 0, size, energy }
    this.list.push(p)
    this.stale = true
    return p
  }

  /** `compact`: tutte le piante in pochi blocchi binari (bit esatti) invece di un oggetto per pianta: serve ai mondi grandi */
  toJSON(compact = false): unknown {
    if (compact) {
      const n = this.list.length
      const ng = n ? this.list[0].genes.length : 0
      const col = (f: (p: Plant) => number) => packPlantF64(Float64Array.from(this.list, f))
      const g = new Float64Array(n * ng)
      for (let i = 0; i < n; i++) g.set(this.list[i].genes, i * ng)
      return { nextId: this.nextId, pack: { n, ng, id: col((p) => p.id), x: col((p) => p.x), y: col((p) => p.y), w: col((p) => (p.water ? 1 : 0)), a: col((p) => p.age), s: col((p) => p.size), e: col((p) => p.energy), g: packPlantF64(g) } }
    }
    return {
      nextId: this.nextId,
      // F8: valori esatti (niente arrotondamenti): ricaricare non deve cambiare il futuro
      list: this.list.map((p) => ({ id: p.id, x: p.x, y: p.y, w: p.water ? 1 : 0, g: Array.from(p.genes, (v) => v), a: p.age, s: p.size, e: p.energy })),
    }
  }

  static fromJSON(d: any, width: number, height: number, cap = MAX_PLANTS): Plants {
    const ps = new Plants(width, height, cap)
    ps.nextId = d.nextId ?? 1
    ps.list = (expandPlantList(d) ?? []).map((q: any) => ({ id: q.id, x: q.x, y: q.y, water: q.w === 1, genes: Float64Array.from(q.g), age: q.a, size: q.s, energy: q.e }))
    ps.rebuild()
    return ps
  }

  /** "specie" di piante: raggruppamento greedy su un campione, soglia di distanza */
  speciesCount(threshold = 0.22, sample = 300): number {
    const n = this.list.length
    if (!n) return 0
    const step = Math.max(1, Math.floor(n / sample))
    const reps: Float64Array[] = []
    const counts: number[] = []
    for (let i = 0; i < n; i += step) {
      const g = this.list[i].genes
      let k = -1
      for (let j = 0; j < reps.length; j++) if (plantDistance(g, reps[j]) < threshold) { k = j; break }
      if (k < 0) reps.push(g), counts.push(1)
      else counts[k]++
    }
    const total = counts.reduce((a, b) => a + b, 0)
    return counts.filter((c) => c / total >= 0.03).length
  }
}

function packPlantF64(a: Float64Array): string {
  return 'f64:' + Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64')
}
function unpackPlantF64(v: string): Float64Array {
  const b = Buffer.from(v.slice(4), 'base64')
  return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
}
/** La lista delle piante di un salvataggio, in forma di sempre ({id,x,y,w,g,a,s,e}), anche se era stata scritta compatta. */
export function expandPlantList(d: any): any[] | undefined {
  if (!d?.pack) return d?.list
  const k = d.pack
  const [id, x, y, w, a, s, e, g] = [k.id, k.x, k.y, k.w, k.a, k.s, k.e, k.g].map(unpackPlantF64)
  const out: any[] = new Array(k.n)
  for (let i = 0; i < k.n; i++) out[i] = { id: id[i], x: x[i], y: y[i], w: w[i], g: Array.from(g.subarray(i * k.ng, (i + 1) * k.ng)), a: a[i], s: s[i], e: e[i] }
  return out
}
