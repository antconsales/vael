import { valueNoise, type Regions } from './worldgen.js'

/**
 * F6: clima per regioni (docs/CLIMA.md). Tre campi sulle celle delle regioni (nuvole, umidità del suolo, e la
 * temperatura che si calcola), più un vento unico che gira piano. Tutto viene dal seme e dal tempo del mondo:
 * nessun dado tirato a parte, quindi stesso seme = stesso clima, e un mondo ricaricato prosegue identico.
 * Questo modulo non conosce il mondo: riceve le regioni e il tempo, restituisce campi ed eventi.
 */
export interface Strike {
  x: number
  y: number
}

/** ogni quanti secondi di mondo si fa un passo */
export const CLIMATE_STEP_S = 1
/** quanto dura un giro completo delle "idee" del vento, in secondi di mondo */
const WIND_PERIOD = 2400
/** velocità massima del vento in unità mondo al secondo */
const WIND_MAX = 14
/** soglia sopra cui una cella piove, e sopra cui può cadere un fulmine */
export const RAIN_AT = 0.55
export const STORM_AT = 0.8
/** sotto questa temperatura nevica e la neve resta; sopra, si scioglie */
export const FREEZE_AT = 0.22
/** quanta neve a terra basta perché conti per chi vive (erba ferma, passo pesante) */
export const SNOW_DEEP = 0.3
/** forza dei fronti: quanto copre il cielo il culmine di un'onda su una regione umida */
const FRONT = 2.6
/** quanto lontano dal cuore del temporale può cadere un fulmine, in celle: è così che trova terra asciutta */
export const STRIKE_REACH = 1
/** temporale secco: cielo che si chiude sopra terra calda e asciutta, senza ancora piovere. È lui che accende gli incendi. */
export const DRY_CLOUD = 0.4
export const DRY_SOIL = 0.4
export const DRY_TEMP = 0.5
export const DRY_RATE = 0.00004
/** probabilità di un fulmine per cella in temporale, per secondo di mondo */
export const STRIKE_RATE = 0.0015

export class Climate {
  readonly cols: number
  readonly rows: number
  readonly cell: number
  clouds: Float32Array
  soil: Float32Array
  /** pioggia caduta nell'ultimo passo, per cella (0..1): serve a chi disegna e ai laghi */
  rain: Float32Array
  /** neve a terra per cella, 0..1: si posa col freddo (di più se nevica), si scioglie col caldo */
  snow: Float32Array
  private scratch: Float32Array
  /** secondi di mondo già simulati */
  t = 0

  constructor(
    private regions: Regions,
    private seed: number,
  ) {
    this.cols = regions.cols
    this.rows = regions.rows
    this.cell = regions.cell
    const n = this.cols * this.rows
    this.clouds = new Float32Array(n)
    this.soil = new Float32Array(n)
    this.rain = new Float32Array(n)
    this.snow = new Float32Array(n)
    this.scratch = new Float32Array(n)
    // si parte con il suolo umido come la regione e un po' di nuvole sulle zone umide
    for (let i = 0; i < n; i++) {
      this.soil[i] = 0.25 + 0.5 * regions.wet[i]
      this.clouds[i] = 0.35 * regions.wet[i]
    }
  }

  /** vento al tempo t: direzione (radianti) e forza (0..1). Dipende solo dal seme e dal tempo. */
  windAt(t: number): { angle: number; speed: number } {
    const a = valueNoise(this.seed + 701, t / WIND_PERIOD, 0.5)
    const s = valueNoise(this.seed + 709, t / (WIND_PERIOD * 0.6), 7.5)
    return { angle: a * Math.PI * 4, speed: 0.25 + 0.75 * s }
  }

  /** temperatura 0..1 della cella i: regione, stagione (0 inverno .. 1 estate), ora (0 notte .. 1 mezzogiorno), nuvole */
  tempOf(i: number, summer: number, noon: number): number {
    const v = 0.15 + 0.5 * this.regions.warm[i] + 0.25 * summer + 0.1 * noon - 0.12 * this.clouds[i]
    return v < 0 ? 0 : v > 1 ? 1 : v
  }

  /**
   * Un passo di clima (un secondo di mondo). `summer` e `noon` in 0..1.
   * Ritorna i fulmini caduti in questo passo (pochi, di solito nessuno).
   */
  step(summer: number, noon: number): Strike[] {
    const { cols, rows, cell, clouds, soil, rain, scratch, regions } = this
    const t = this.t
    const w = this.windAt(t)
    // spostamento delle nuvole in celle per passo
    const dx = (Math.cos(w.angle) * w.speed * WIND_MAX * CLIMATE_STEP_S) / cell
    const dy = (Math.sin(w.angle) * w.speed * WIND_MAX * CLIMATE_STEP_S) / cell
    // 1) il vento porta le nuvole: ogni cella prende da dove viene il vento (interpolato; fuori dal mondo c'è cielo medio)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const sx = i - dx
        const sy = j - dy
        const i0 = Math.floor(sx)
        const j0 = Math.floor(sy)
        const fx = sx - i0
        const fy = sy - j0
        const at = (a: number, b: number) => (a < 0 || b < 0 || a >= cols || b >= rows ? 0.2 : clouds[b * cols + a])
        scratch[j * cols + i] = at(i0, j0) * (1 - fx) * (1 - fy) + at(i0 + 1, j0) * fx * (1 - fy) + at(i0, j0 + 1) * (1 - fx) * fy + at(i0 + 1, j0 + 1) * fx * fy
      }
    const strikes: Strike[] = []
    for (let k = 0; k < cols * rows; k++) {
      const i = k % cols
      const j = (k - i) / cols
      let c = scratch[k]
      // 2) le nuvole nascono dove c'è acqua che evapora: regioni umide e suolo bagnato, di più col caldo; a ondate lente
      const temp = this.tempOf(k, summer, noon)
      // due onde che scorrono in versi diversi: i fronti nascono dove si sommano
      const wave = 0.5 * (valueNoise(this.seed + 733, i / 5 + t / 300, j / 5 - t / 420) + valueNoise(this.seed + 739, i / 3 - t / 500, j / 3 + t / 260))
      // ogni cella tende a un cielo "giusto" per il momento: quasi sempre sereno, coperto quando passa un fronte
      // (dove le due onde si sommano), di più sulle regioni umide, sul suolo bagnato e col caldo.
      // Tendere a un valore, invece di sommare sorgenti e perdite, tiene il clima stabile da un seme all'altro.
      const feed = ((0.5 + 0.75 * regions.wet[k] + 0.2 * soil[k]) / 1.3) * (0.6 + 0.6 * temp)
      const target = 0.1 + FRONT * feed * Math.pow(wave, 2.5)
      c += (target - c) * 0.006
      // 3) piove dove le nuvole sono dense: l'acqua passa dalle nuvole al suolo
      let r = 0
      if (c > RAIN_AT) {
        r = (c - RAIN_AT) * 0.03
        c -= r * 0.3
        soil[k] = Math.min(1, soil[k] + r * 1.0)
        // 4) temporale: nuvole molto dense e caldo. Un fulmine ogni tanto, nel punto che decide il seme.
        if (c > STORM_AT && temp > 0.5) {
          const h = hash3(this.seed, k, t)
          if (h < STRIKE_RATE) {
            // il fulmine cade attorno al temporale, non solo sotto: spesso sul bordo, dove non ha ancora piovuto
            const sx = (i + 0.5 + (hash3(this.seed + 1, k, t) - 0.5) * 2 * STRIKE_REACH) * cell
            const sy = (j + 0.5 + (hash3(this.seed + 2, k, t) - 0.5) * 2 * STRIKE_REACH) * cell
            strikes.push({ x: Math.min(cols * cell - 1, Math.max(0, sx)), y: Math.min(rows * cell - 1, Math.max(0, sy)) })
          }
        }
      }
      else if (c > DRY_CLOUD && soil[k] < DRY_SOIL && temp > DRY_TEMP) {
        // 4b) temporale secco: più probabile quanto più la terra è asciutta
        if (hash3(this.seed + 3, k, t) < DRY_RATE * (1 - soil[k] / DRY_SOIL)) strikes.push({ x: (i + hash3(this.seed + 4, k, t)) * cell, y: (j + hash3(this.seed + 5, k, t)) * cell })
      }
      rain[k] = Math.min(1, r * 60)
      // 6) neve: col gelo si posa piano la brina, in fretta se sta piovendo; col caldo si scioglie
      const cold = FREEZE_AT - temp
      this.snow[k] = Math.min(1, Math.max(0, this.snow[k] + (cold > 0 ? 0.0015 + r * 1.5 : cold * 0.02)))
      clouds[k] = c < 0 ? 0 : c > 1 ? 1 : c
      // 5) il suolo asciuga col caldo e sotto il cielo aperto
      soil[k] = Math.max(0, soil[k] - 0.0004 * soil[k] * (0.3 + temp) * (1 - 0.6 * clouds[k]))
    }
    this.t += CLIMATE_STEP_S
    return strikes
  }

  private idx(x: number, y: number): number {
    const i = Math.min(this.cols - 1, Math.max(0, Math.floor(x / this.cell)))
    const j = Math.min(this.rows - 1, Math.max(0, Math.floor(y / this.cell)))
    return j * this.cols + i
  }
  cloudsAt(x: number, y: number): number {
    return this.clouds[this.idx(x, y)]
  }
  soilAt(x: number, y: number): number {
    return this.soil[this.idx(x, y)]
  }
  rainAt(x: number, y: number): number {
    return this.rain[this.idx(x, y)]
  }
  snowAt(x: number, y: number): number {
    return this.snow[this.idx(x, y)]
  }

  /** valori esatti: un mondo ricaricato deve proseguire identico */
  toJSON(): { t: number; clouds: number[]; soil: number[]; snow: number[] } {
    return { t: this.t, clouds: Array.from(this.clouds), soil: Array.from(this.soil), snow: Array.from(this.snow) }
  }
  static fromJSON(d: { t: number; clouds: number[]; soil: number[]; snow?: number[] }, regions: Regions, seed: number): Climate {
    const c = new Climate(regions, seed)
    c.t = d.t
    c.clouds = Float32Array.from(d.clouds)
    c.soil = Float32Array.from(d.soil)
    if (d.snow) c.snow = Float32Array.from(d.snow)
    return c
  }
}

/** numero in [0,1) da tre interi, riproducibile */
function hash3(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) | 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
