import { describe, expect, it } from 'vitest'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { highlightOf, captionOf } from '../src/server/highlights.js'
import { choose, clipName, pickSegments, pruneOrder } from '../src/clips/cut.js'

function world(seed: number, ticks: number): World {
  const w = new World(seed)
  w.genesis()
  for (let i = 0; i < ticks; i++) w.step()
  return w
}

describe('casate', () => {
  it('i conti delle casate tornano con le creature vive', () => {
    const w = world(13, 3000)
    const counts = new Map<number, number>()
    for (const c of w.creatures) counts.set(c.house, (counts.get(c.house) ?? 0) + 1)
    for (const [id, n] of counts) expect(w.houses.get(id)?.count).toBe(n)
    for (const h of w.houses.values()) expect(counts.get(h.id)).toBe(h.count)
  })

  it('i figli ereditano la casata del primo genitore', () => {
    const w = world(14, 3000)
    const byId = new Map(w.creatures.map((c) => [c.id, c]))
    let checked = 0
    for (const c of w.creatures) {
      const p = c.parents && byId.get(c.parents[0])
      if (p) {
        expect(c.house).toBe(p.house)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(0)
  })

  it('salvare con casate e Prowlers in giro non cambia il futuro', () => {
    const a = world(15, 1500)
    a.prowlers.push({ id: 99999, x: 500, y: 500, angle: 0, rest: 0 })
    const b = World.fromJSON(JSON.parse(JSON.stringify(a.toJSON())))
    expect([...b.houses.values()]).toEqual([...a.houses.values()])
    for (let i = 0; i < 800; i++) {
      a.step()
      b.step()
    }
    expect(b.fingerprint()).toBe(a.fingerprint())
  })

  it('i salvataggi senza casate si ricostruiscono', () => {
    const a = world(16, 600)
    const data = JSON.parse(JSON.stringify(a.toJSON()))
    delete data.houses
    for (const c of data.creatures) delete c.house
    const b = World.fromJSON(data)
    let sum = 0
    for (const h of b.houses.values()) sum += h.count
    expect(sum).toBe(b.creatures.length)
  })
})

describe('Prowlers', () => {
  it('di giorno compaiono e restano nei limiti, mai in acqua', () => {
    const w = world(17, 10)
    let seen = 0
    for (let i = 0; i < CONFIG.DAY_TICKS; i++) {
      w.step()
      expect(w.prowlers.length).toBeLessThanOrEqual(CONFIG.MAX_PROWLERS)
      for (const p of w.prowlers) {
        expect(w.isWater(p.x, p.y)).toBe(false)
        seen++
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('momenti forti e clip', () => {
  const name = (id: number) => `C${id}`
  it('sceglie i momenti giusti e non fa clip delle morti', () => {
    expect(highlightOf({ t: 'climate', kind: 'drought', phase: 'start' }, name)?.score).toBe(9)
    expect(highlightOf({ t: 'climate', kind: 'drought', phase: 'end' }, name)).toBeNull()
    expect(highlightOf({ t: 'predation', id: 1, x: 0, y: 0, killed: true }, name)).toBeNull()
    expect(highlightOf({ t: 'predation', id: 1, x: 0, y: 0, killed: false, by: 'prowler' }, name)?.title).toBe('C1 escapes a Prowler')
    expect(highlightOf({ t: 'species', id: 3, name: 'Rofou yavou', from: null }, name)).toBeNull()
    expect(captionOf({ title: 'X', kind: 'house-rise' }).hashtags).toContain('family')
  })

  it('i segmenti coprono il momento, senza quello ancora in scrittura', () => {
    const t0 = 1_000_000
    const segs = Array.from({ length: 30 }, (_, i) => ({ path: `s${i}`, end: t0 + (i + 1) * 4000 }))
    const at = t0 + 60_000
    const use = pickSegments(segs, at, 20, 16, 4)
    expect(use[0].end - 4000).toBeLessThanOrEqual(at - 20_000)
    expect(use[use.length - 1].end).toBeGreaterThanOrEqual(at + 16_000)
    expect(use.some((s) => s.path === 's29')).toBe(false)
  })

  it('aspetta il "dopo" e preferisce il momento più forte', () => {
    const now = 10_000_000
    const h = (at: number, score: number) => ({ at, tick: 0, kind: 'k', score, title: 't' })
    expect(choose([h(now - 5000, 9)], now, 5, 18, 480)).toBeNull()
    expect(choose([h(now - 60_000, 6), h(now - 50_000, 8), h(now - 40_000, 3)], now, 5, 18, 480)?.score).toBe(8)
    expect(choose([h(now - 470_000, 9)], now, 5, 18, 480)).toBeNull()
    expect(clipName({ at: Date.UTC(2026, 10, 8, 15, 21, 39), kind: 'climate-drought' })).toBe('20261108-152139-climate-drought')
  })

  it('un incendio vero è un momento raro, la scintilla no', () => {
    expect(highlightOf({ t: 'fire', x: 10, y: 10, cells: 9 }, name)?.score).toBe(8)
    expect(highlightOf({ t: 'fire', x: 10, y: 10, cells: 1 }, name)).toBeNull()
  })

  it('sopra i tetti cancella prima le clip meno forti, poi le più vecchie', () => {
    const MB = 1024 * 1024
    const f = (name: string, score: number, mtime: number) => ({ name, bytes: 25 * MB, mtime, score })
    const files = [f('a', 9, 1), f('b', 5, 2), f('c', 6, 3), f('d', 5, 4), f('e', 8, 5)]
    expect(pruneOrder(files, 60, 60 * MB)).toEqual(['b', 'd', 'c'])
    expect(pruneOrder(files, 4, 1000 * MB)).toEqual(['b'])
    expect(pruneOrder(files, 60, 1000 * MB)).toEqual([])
  })
})
