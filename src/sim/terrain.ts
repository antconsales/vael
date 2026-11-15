/**
 * Terreno: una griglia di celle (terra, acqua, roccia) rasterizzata da poligoni.
 * I poligoni ricalcano il dipinto; la griglia rende ogni domanda ("qui è acqua?")
 * una lettura di memoria, anche con centinaia di creature e sensi tattili.
 */
export const LAND = 0
export const WATER = 1
export const ROCK = 2

/** Poligono piatto: [x0, y0, x1, y1, ...] in unità mondo. */
export type Poly = number[]

export class Terrain {
  readonly cols: number
  readonly rows: number
  readonly data: Uint8Array

  constructor(
    readonly width: number,
    readonly height: number,
    readonly cell: number,
    water: Poly[],
    rocks: Poly[],
  ) {
    this.cols = Math.ceil(width / cell)
    this.rows = Math.ceil(height / cell)
    this.data = new Uint8Array(this.cols * this.rows)
    for (const p of water) this.fill(p, WATER)
    for (const p of rocks) this.fill(p, ROCK)
  }

  at(x: number, y: number): number {
    const cx = Math.floor(x / this.cell)
    const cy = Math.floor(y / this.cell)
    if (cx < 0 || cy < 0 || cx >= this.cols || cy >= this.rows) return ROCK
    return this.data[cy * this.cols + cx]
  }

  isWater(x: number, y: number): boolean {
    return this.at(x, y) === WATER
  }

  isRock(x: number, y: number): boolean {
    return this.at(x, y) === ROCK
  }

  /** Riempie le celle il cui centro sta nel poligono (scanline, regola pari-dispari). */
  private fill(poly: Poly, value: number): void {
    const n = poly.length / 2
    const xs: number[] = []
    for (let row = 0; row < this.rows; row++) {
      const y = (row + 0.5) * this.cell
      xs.length = 0
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const yi = poly[i * 2 + 1]
        const yj = poly[j * 2 + 1]
        if (yi > y !== yj > y) {
          const xi = poly[i * 2]
          const xj = poly[j * 2]
          xs.push(xi + ((y - yi) / (yj - yi)) * (xj - xi))
        }
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const c0 = Math.max(0, Math.ceil(xs[k] / this.cell - 0.5))
        const c1 = Math.min(this.cols - 1, Math.floor(xs[k + 1] / this.cell - 0.5))
        for (let c = c0; c <= c1; c++) this.data[row * this.cols + c] = value
      }
    }
  }
}

/** Ellisse come poligono (per le mappe casuali dei test). */
export function ellipsePoly(x: number, y: number, rx: number, ry: number, sides = 24): Poly {
  const p: Poly = []
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2
    p.push(x + Math.cos(a) * rx, y + Math.sin(a) * ry)
  }
  return p
}

/** Punto dentro il poligono (regola pari-dispari): per i test e per gli strumenti. */
export function polyContains(poly: Poly, x: number, y: number): boolean {
  let inside = false
  const n = poly.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2]
    const yi = poly[i * 2 + 1]
    const xj = poly[j * 2]
    const yj = poly[j * 2 + 1]
    if (yi > y !== yj > y && x < xi + ((y - yi) / (yj - yi)) * (xj - xi)) inside = !inside
  }
  return inside
}
