import { describe, expect, it } from 'vitest'
import { cullFlat, cullFrame, overview, parseView, pickTravel, VIEW_MARGIN } from '../src/shared/interest.js'
import { CREATURE_STRIDE, type FrameMsg } from '../src/shared/protocol.js'

const creature = (id: number, x: number, y: number) => [id, x, y, 0, 50, 0, 0, 0]
const frame = (): FrameMsg => ({
  type: 'frame',
  tick: 15,
  dark: 0,
  c: [...creature(1, 100, 100), ...creature(2, 5000, 2000), ...creature(3, 1600 + VIEW_MARGIN - 1, 450)],
  looks: [],
  events: [],
  preds: [200, 200, 0, 100, 9000, 3000, 0, 100],
  food: [50, 60, 0, 8000, 100, 2],
  items: [10, 10, 0, 9000, 9000, 1],
})

describe('F5: invio della sola zona in vista', () => {
  it('tiene chi è dentro il rettangolo o nel margine, scarta il resto', () => {
    const r = { x: 0, y: 0, w: 1600, h: 900 }
    const out = cullFrame(frame(), r)
    const ids = []
    for (let i = 0; i < out.c.length; i += CREATURE_STRIDE) ids.push(out.c[i])
    expect(ids).toEqual([1, 3])
    expect(out.preds).toEqual([200, 200, 0, 100])
    expect(out.food).toEqual([50, 60, 0])
    expect(out.items).toEqual([10, 10, 0])
    expect(out.area).toEqual([0, 0, 1600, 900])
  })

  it('il riassunto ha tutte le creature, anche quelle fuori vista, e viaggia solo con il cibo', () => {
    const f = frame()
    const out = cullFrame(f, { x: 0, y: 0, w: 1600, h: 900 })
    expect(out.over).toEqual([1, 100, 100, 2, 5000, 2000, 3, 1600 + VIEW_MARGIN - 1, 450])
    delete f.food
    expect(cullFrame(f, { x: 0, y: 0, w: 1600, h: 900 }).over).toBeUndefined()
  })

  it('non modifica il messaggio di partenza', () => {
    const f = frame()
    const before = JSON.stringify(f)
    cullFrame(f, { x: 4000, y: 1500, w: 1600, h: 900 })
    expect(JSON.stringify(f)).toBe(before)
  })

  it('un rettangolo che copre tutto il mondo non scarta niente', () => {
    const f = frame()
    const out = cullFrame(f, { x: 0, y: 0, w: 9600, h: 3600 })
    expect(out.c).toEqual(f.c)
    expect(out.food).toEqual(f.food)
    expect(overview(f.c).length).toBe(9)
  })

  it('i record tronchi non rompono il filtro', () => {
    expect(cullFlat([1, 2, 3, 4], 3, { x: 0, y: 0, w: 500, h: 500 })).toEqual([1, 2, 3])
  })

  it('rifiuta i rettangoli malformati', () => {
    expect(parseView({ x: 0, y: 0, w: 1600, h: 900 })).toEqual({ x: 0, y: 0, w: 1600, h: 900 })
    expect(parseView(null)).toBeNull()
    expect(parseView({ x: 0, y: 0, w: 10, h: 900 })).toBeNull()
    expect(parseView({ x: 0, y: 0, w: 1e9, h: 900 })).toBeNull()
    expect(parseView({ x: 'a', y: 0, w: 1600, h: 900 })).toBeNull()
    expect(parseView({ x: NaN, y: 0, w: 1600, h: 900 })).toBeNull()
    expect(parseView({ x: 1e12, y: 0, w: 1600, h: 900 })).toBeNull()
  })

  it('la regia viaggia verso il gruppo più numeroso lontano, non verso chi è vicino o appena visitato', () => {
    const over: number[] = []
    let id = 1
    const group = (x: number, y: number, n: number) => {
      for (let i = 0; i < n; i++) over.push(id++, x + i * 10, y + i * 5)
    }
    group(900, 500, 20) // vicino alla telecamera
    group(5000, 2000, 8)
    group(8000, 900, 12)
    group(3000, 3000, 2) // troppo pochi
    const a = pickTravel(over, 800, 450, [])
    expect(a?.count).toBe(12)
    expect(Math.abs(a!.x - 8055)).toBeLessThan(2)
    const b = pickTravel(over, 800, 450, [{ x: a!.x, y: a!.y }])
    expect(b?.count).toBe(8)
    expect(pickTravel(over, 800, 450, [{ x: a!.x, y: a!.y }, { x: b!.x, y: b!.y }])).toBeNull()
    expect(pickTravel([], 0, 0, [])).toBeNull()
  })
})
