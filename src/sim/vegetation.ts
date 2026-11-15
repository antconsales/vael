/**
 * P5 — vegetazione viva (solo con EXP.ecology). Una griglia di celle con:
 * - green: erba (a terra) o alghe (in acqua), 0..1
 * - shrub: cespugli da bacche (solo a terra), 0..1
 * - fert: fertilità del suolo, 0..1 (cresce con resti ed escrementi, torna piano verso la base)
 * - wear: usura dei passi: dove si cammina spesso l'erba non cresce e resta un sentiero
 * - ash: cenere dopo un incendio (fertile, poi sparisce)
 * Tutto è deterministico: nessuna estrazione dal generatore del mondo, solo un hash di (tick, cella).
 */
export const VEG_CELL = 32

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
/** numero pseudo-casuale in [0,1) da due interi, senza toccare lo stato del mondo */
export function hash01(a: number, b: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

export class Vegetation {
  readonly cols: number
  readonly rows: number
  green: Float32Array
  shrub: Float32Array
  fert: Float32Array
  wear: Float32Array
  ash: Float32Array
  /** 1 = cella d'acqua, 2 = roccia, 0 = terra (calcolata dalla geometria, non salvata) */
  kind: Uint8Array
  /**
   * F5: fertilità di fondo per cella (0..1), dalle regioni del mondo generato. Non si salva: si ricalcola dalla mappa.
   * Senza (mondi dipinti) il suolo torna verso una base uguale ovunque, come sempre.
   */
  base: Float32Array | null = null
  /** F6: quanto il clima del momento favorisce la crescita in ogni cella (1 = come sempre). Non si salva: lo ricalcola il mondo. */
  moist: Float32Array | null = null
  /** indici delle celle di terra e d'acqua (dalla geometria) */
  landCells: number[] = []
  /** quota di celle di terra coperte da cespugli (dall'ultimo passo di crescita) */
  shrubCover = 0
  waterCells: number[] = []

  constructor(width: number, height: number) {
    this.cols = Math.ceil(width / VEG_CELL)
    this.rows = Math.ceil(height / VEG_CELL)
    const n = this.cols * this.rows
    this.green = new Float32Array(n)
    this.shrub = new Float32Array(n)
    this.fert = new Float32Array(n)
    this.wear = new Float32Array(n)
    this.ash = new Float32Array(n)
    this.kind = new Uint8Array(n)
  }

  get size(): number {
    return this.cols * this.rows
  }
  cellAt(x: number, y: number): number {
    const cx = Math.min(this.cols - 1, Math.max(0, Math.floor(x / VEG_CELL)))
    const cy = Math.min(this.rows - 1, Math.max(0, Math.floor(y / VEG_CELL)))
    return cy * this.cols + cx
  }
  centerX(i: number): number {
    return (i % this.cols) * VEG_CELL + VEG_CELL / 2
  }
  centerY(i: number): number {
    return Math.floor(i / this.cols) * VEG_CELL + VEG_CELL / 2
  }

  /** Geometria: quali celle sono acqua o roccia (da ricalcolare dopo il caricamento). */
  classify(isWater: (x: number, y: number) => boolean, isRock: (x: number, y: number) => boolean, minY: number): void {
    for (let i = 0; i < this.size; i++) {
      const x = this.centerX(i)
      const y = this.centerY(i)
      this.kind[i] = y < minY || isRock(x, y) ? 2 : isWater(x, y) ? 1 : 0
    }
    this.landCells = []
    this.waterCells = []
    for (let i = 0; i < this.size; i++) if (this.kind[i] === 0) this.landCells.push(i)
    else if (this.kind[i] === 1) this.waterCells.push(i)
  }

  /** F5: imposta la fertilità di fondo da un campo (x, y) -> 0..1 */
  setBase(at: (x: number, y: number) => number): void {
    this.base = new Float32Array(this.size)
    for (let i = 0; i < this.size; i++) this.base[i] = clamp01(at(this.centerX(i), this.centerY(i)))
  }
  /** verso dove torna il suolo di terra della cella i: nelle regioni povere quasi niente, in quelle fertili più di oggi */
  private restOf(i: number): number {
    return this.base ? 0.08 + 0.6 * this.base[i] : 0.38
  }

  /** Mondo nuovo: suolo fertile attorno alle zone di cibo, prati e qualche cespuglio. */
  seed(patches: { x: number; y: number; r: number; water: boolean }[], salt: number): void {
    for (let i = 0; i < this.size; i++) {
      if (this.kind[i] === 2) continue
      const x = this.centerX(i)
      const y = this.centerY(i)
      let near = 0
      for (const p of patches) {
        const d = Math.hypot(p.x - x, p.y - y) / (p.r * 2.2)
        if (d < 1) near = Math.max(near, 1 - d)
      }
      this.fert[i] = this.base && this.kind[i] === 0 ? clamp01(this.restOf(i) - 0.1 + 0.45 * near) : 0.25 + 0.6 * near
      if (this.kind[i] === 1) this.green[i] = 0.5 + 0.3 * near
      else {
        this.green[i] = clamp01((this.base ? 0.4 * this.base[i] - 0.05 : 0.15) + 0.6 * near + 0.1 * hash01(i, salt))
        if (near > 0.3 && hash01(i, salt + 1) < 0.25) this.shrub[i] = 0.3 + 0.4 * hash01(i, salt + 2)
      }
    }
  }

  /**
   * Un passo di crescita (ogni secondo di mondo). kLand/kWater: quanto il clima favorisce la crescita;
   * berries: quanto i cespugli sono in frutto in questa stagione.
   */
  grow(tick: number, kLand: number, kWater: number): void {
    const { cols, rows, green, shrub, fert, wear, ash, kind } = this
    // concorrenza per lo spazio: i cespugli nuovi nascono sempre meno man mano che coprono il 35% della terra
    const room = Math.max(0, 1 - this.shrubCover / 0.35)
    let covered = 0
    for (let i = 0; i < this.size; i++) {
      const k = kind[i]
      if (k === 2) continue
      if (k === 1) {
        green[i] = clamp01(green[i] + 0.01 * kWater * (1 - green[i]) * (0.4 + fert[i]))
        fert[i] += 0.002 * (0.35 - fert[i])
        continue
      }
      // vicini: l'erba si diffonde dalle celle verdi
      const cx = i % cols
      const cy = (i / cols) | 0
      let sum = 0
      let cnt = 0
      if (cx > 0 && kind[i - 1] === 0) (sum += green[i - 1]), cnt++
      if (cx < cols - 1 && kind[i + 1] === 0) (sum += green[i + 1]), cnt++
      if (cy > 0 && kind[i - cols] === 0) (sum += green[i - cols]), cnt++
      if (cy < rows - 1 && kind[i + cols] === 0) (sum += green[i + cols]), cnt++
      const neigh = cnt ? sum / cnt : 0
      const trodden = 1 - Math.min(0.95, wear[i] * 1.6)
      // F5: nei mondi generati il suolo povero regge poca erba (il tetto segue la fertilita del momento:
      // dove si muore e si concima, il prato avanza). Nei mondi dipinti il tetto e 1, come sempre.
      const cap = this.base ? Math.min(1, 0.12 + 1.25 * fert[i]) : 1
      const kL = this.moist ? kLand * this.moist[i] : kLand
      green[i] = clamp01(green[i] + (0.006 * kL * fert[i] * (cap - green[i]) + 0.003 * (neigh - green[i])) * trodden)
      // cespugli: crescono lenti su suolo fertile e inerbito, soffrono i passi, invecchiano
      if (shrub[i] > 0 || (fert[i] > 0.4 && green[i] > 0.5 && wear[i] < 0.2 && hash01(tick, i) < 0.0006 * room)) {
        if (shrub[i] === 0) shrub[i] = 0.06
        shrub[i] = clamp01(shrub[i] + 0.003 * Math.max(0.3, kLand) * fert[i] * (1 - shrub[i]) - 0.002 * wear[i])
        if (hash01(i, tick) < 0.00015) shrub[i] *= 0.4 // un cespuglio vecchio muore
        if (shrub[i] < 0.03) shrub[i] = 0
        if (shrub[i] > 0.2) covered++
      }
      // sotto i cespugli l'erba cresce poco (ombra)
      if (shrub[i] > 0.4) green[i] = Math.min(green[i], 1 - shrub[i] * 0.6)
      fert[i] += 0.0015 * (this.restOf(i) - fert[i]) + 0.004 * ash[i]
      wear[i] *= 0.993
      // un cespuglio vecchio muore più facilmente dove sono troppi
      if (shrub[i] > 0 && this.shrubCover > 0.35 && hash01(tick + 7, i) < 0.003 * (this.shrubCover - 0.3) / 0.7 + 0.0004) shrub[i] *= 0.3
      ash[i] *= 0.985
      if (ash[i] < 0.01) ash[i] = 0
    }
    this.shrubCover = this.landCells.length ? covered / this.landCells.length : 0
  }

  /** Passi: dove si cammina l'erba si consuma. */
  trample(x: number, y: number, amount: number): void {
    const i = this.cellAt(x, y)
    if (this.kind[i] === 0) this.wear[i] = Math.min(1, this.wear[i] + amount)
  }

  enrich(x: number, y: number, amount: number): void {
    const i = this.cellAt(x, y)
    if (this.kind[i] !== 2) this.fert[i] = Math.min(1, this.fert[i] + amount)
  }

  /** Un seme portato da chi ha mangiato bacche: se il posto è adatto, nasce un cespuglio. */
  plant(x: number, y: number): boolean {
    const i = this.cellAt(x, y)
    if (this.kind[i] !== 0 || this.shrub[i] > 0.05 || this.fert[i] < 0.3 || this.wear[i] > 0.4 || this.shrubCover >= 0.35) return false
    this.shrub[i] = 0.08
    return true
  }

  /** Incendio: brucia erba e cespugli in un raggio di celle, lascia cenere fertile. */
  burn(ci: number, radius: number): number {
    const cx = ci % this.cols
    const cy = (ci / this.cols) | 0
    let burned = 0
    for (let dy = -radius; dy <= radius; dy++)
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue
        const x = cx + dx
        const y = cy + dy
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) continue
        const i = y * this.cols + x
        if (this.kind[i] !== 0) continue
        this.green[i] *= 0.1
        this.shrub[i] = 0
        this.ash[i] = 1
        this.fert[i] = Math.min(1, this.fert[i] + 0.35)
        burned++
      }
    return burned
  }

  toJSON(): Record<string, number[]> {
    // F8: valori esatti, senza arrotondare: un mondo ricaricato deve proseguire identico a quello che non si è mai fermato
    const r = (a: Float32Array) => Array.from(a)
    return { cols: [this.cols], rows: [this.rows], green: r(this.green), shrub: r(this.shrub), fert: r(this.fert), wear: r(this.wear), ash: r(this.ash) }
  }

  static fromJSON(d: any, width: number, height: number): Vegetation {
    const v = new Vegetation(width, height)
    v.green = Float32Array.from(d.green)
    v.shrub = Float32Array.from(d.shrub)
    v.fert = Float32Array.from(d.fert)
    v.wear = Float32Array.from(d.wear)
    v.ash = Float32Array.from(d.ash)
    return v
  }

  /** Istantanea compatta per i renderer: 4 byte per cella (erba, cespugli, sentiero, cenere). */
  snapshot(): Uint8Array {
    const n = this.size
    const b = new Uint8Array(n * 4)
    for (let i = 0; i < n; i++) {
      b[i * 4] = Math.round(this.green[i] * 255)
      b[i * 4 + 1] = Math.round(this.shrub[i] * 255)
      b[i * 4 + 2] = Math.round(this.wear[i] * 255)
      b[i * 4 + 3] = Math.round(this.ash[i] * 255)
    }
    return b
  }
}
