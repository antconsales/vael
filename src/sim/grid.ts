/**
 * Griglia spaziale numerica, ricostruita a ogni tick.
 * Liste concatenate in array tipizzati: zero allocazioni dopo la creazione.
 */
export class Grid {
  readonly cols: number
  readonly rows: number
  private head: Int32Array
  private next: Int32Array

  constructor(
    readonly width: number,
    readonly height: number,
    readonly cell: number,
    capacity: number,
  ) {
    this.cols = Math.ceil(width / cell)
    this.rows = Math.ceil(height / cell)
    this.head = new Int32Array(this.cols * this.rows)
    this.next = new Int32Array(capacity)
  }

  rebuild(count: number, xs: ArrayLike<number>, ys: ArrayLike<number>): void {
    if (count > this.next.length) this.next = new Int32Array(count * 2)
    this.head.fill(-1)
    for (let i = 0; i < count; i++) {
      const c = this.cellOf(xs[i], ys[i])
      this.next[i] = this.head[c]
      this.head[c] = i
    }
  }

  private cellOf(x: number, y: number): number {
    let cx = Math.floor(x / this.cell)
    let cy = Math.floor(y / this.cell)
    if (cx < 0) cx = 0
    else if (cx >= this.cols) cx = this.cols - 1
    if (cy < 0) cy = 0
    else if (cy >= this.rows) cy = this.rows - 1
    return cy * this.cols + cx
  }

  /** Chiama fn(indice) per ogni elemento nelle celle che toccano il raggio. Ordine deterministico. */
  query(x: number, y: number, r: number, fn: (i: number) => void): void {
    const x0 = Math.max(0, Math.floor((x - r) / this.cell))
    const x1 = Math.min(this.cols - 1, Math.floor((x + r) / this.cell))
    const y0 = Math.max(0, Math.floor((y - r) / this.cell))
    const y1 = Math.min(this.rows - 1, Math.floor((y + r) / this.cell))
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        for (let i = this.head[cy * this.cols + cx]; i !== -1; i = this.next[i]) fn(i)
      }
    }
  }
}
