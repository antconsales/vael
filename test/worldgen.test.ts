import { describe, expect, it } from 'vitest'
import { generateMap, regionAt, walkable } from '../src/sim/worldgen.js'
import { World } from '../src/sim/world.js'

describe('F5: mondo generato dal seme', () => {
  it('stesso seme, stesso mondo; semi diversi, mondi diversi', () => {
    const a = JSON.stringify(generateMap(7, 6, 4))
    expect(JSON.stringify(generateMap(7, 6, 4))).toBe(a)
    expect(JSON.stringify(generateMap(8, 6, 4))).not.toBe(a)
  })

  it('ha laghi, rocce e radure dentro i confini, e le radure di terra sono calpestabili', () => {
    const m = generateMap(3, 6, 4)
    expect(m.width).toBe(9600)
    expect(m.height).toBe(3600)
    expect(m.water.length).toBeGreaterThan(15)
    expect(m.rocks.length).toBeGreaterThan(30)
    expect(m.patches.filter((p) => !p.water).length).toBeGreaterThan(80)
    for (const poly of [...m.water, ...m.rocks])
      for (let i = 0; i < poly.length; i += 2) {
        expect(poly[i]).toBeGreaterThanOrEqual(0)
        expect(poly[i]).toBeLessThanOrEqual(m.width)
        expect(poly[i + 1]).toBeGreaterThanOrEqual(0)
        expect(poly[i + 1]).toBeLessThanOrEqual(m.height)
      }
    for (const p of m.patches) expect(walkable(m, p.x, p.y)).toBe(!p.water)
  })

  it('le regioni sono diverse fra loro: zone umide e zone secche, fertili e povere', () => {
    const m = generateMap(5, 6, 4)
    for (const f of ['wet', 'fertile', 'warm'] as const) {
      const v = m.regions[f]
      expect(Math.min(...v)).toBeLessThan(0.3)
      expect(Math.max(...v)).toBeGreaterThan(0.7)
    }
    expect(regionAt(m.regions, 'wet', 100, 100)).toBe(m.regions.wet[0])
  })

  it('il terreno calpestabile è un pezzo solo (nessuna zona murata)', () => {
    for (const seed of [1, 2, 3]) {
      const m = generateMap(seed, 6, 4)
      const C = 20
      const cols = Math.floor(m.width / C)
      const rows = Math.floor(m.height / C)
      const ok = new Uint8Array(cols * rows)
      let total = 0
      let start = -1
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++)
          if (walkable(m, (i + 0.5) * C, (j + 0.5) * C)) {
            ok[j * cols + i] = 1
            total++
            if (start < 0) start = j * cols + i
          }
      const stack = [start]
      ok[start] = 2
      let seen = 0
      while (stack.length) {
        const k = stack.pop()!
        seen++
        const i = k % cols
        const j = (k - i) / cols
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di
          const b = j + dj
          if (a < 0 || b < 0 || a >= cols || b >= rows) continue
          const n = b * cols + a
          if (ok[n] === 1) {
            ok[n] = 2
            stack.push(n)
          }
        }
      }
      expect(seen).toBe(total)
      expect(total / (cols * rows)).toBeGreaterThan(0.7)
    }
  })

  it('un mondo vero ci nasce e ci vive', () => {
    const w = new World(4)
    w.genesis(generateMap(4, 3, 2))
    expect(w.width).toBe(4800)
    for (let i = 0; i < 600; i++) w.step()
    expect(w.creatures.length).toBeGreaterThan(10)
  })
})
