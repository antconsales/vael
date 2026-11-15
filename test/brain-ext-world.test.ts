import { afterAll, describe, expect, it } from 'vitest'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { Rng } from '../src/sim/rng.js'
import { EXP, setExperiments } from '../src/sim/experiments.js'
import { EXT_SHAPE } from '../src/sim/genome.js'
import { mutateExt, extSize, type ExtGenome } from '../src/sim/brain-ext.js'

const before = { ...EXP }
afterAll(() => setExperiments(before))

/** un mondo con il cervello aperto acceso, dove ogni creatura riceve subito un'estensione casuale (anche plastica) */
function extWorld(seed: number): World {
  setExperiments({ ecology: true, body: true, brainV7: true, brainExt: true, meat: true })
  const w = new World(seed)
  w.genesis(MEADOW)
  const rng = new Rng(seed + 1)
  const any = w as any
  for (const c of w.creatures) {
    const g: ExtGenome = []
    for (let i = 0; i < 30; i++) mutateExt(rng, g, EXT_SHAPE, () => w.extIds.next++, { addNeuron: 0.5, delNeuron: 0.05, addConn: 0.6, delConn: 0.1, rate: 0.2, sigma: 0.3, plastic: 0.5 })
    c.genome.ext = g
    Object.assign(c, any.extOf(c.genome))
  }
  return w
}

describe('cervello aperto dentro il mondo', () => {
  it('le creature con estensione vivono, la ereditano e la pagano', () => {
    const w = extWorld(7)
    const first = new Set(w.creatures.map((c) => c.id))
    for (let i = 0; i < 2500; i++) w.step()
    expect(w.creatures.length).toBeGreaterThan(10)
    const born = w.creatures.filter((c) => !first.has(c.id))
    expect(born.length).toBeGreaterThan(0)
    expect(born.some((c) => extSize(c.genome.ext).neurons > 0)).toBe(true)
    for (const c of w.creatures) if (c.genome.ext?.length) expect(c.extCost).toBeGreaterThan(0)
  })

  it('salvare e ricaricare a metà non cambia il futuro (pesi imparati compresi)', () => {
    const live = extWorld(21)
    for (let i = 0; i < 500; i++) live.step()
    const back = World.fromJSON(JSON.parse(JSON.stringify(live.toJSON())))
    for (let i = 0; i < 500; i++) {
      live.step()
      back.step()
    }
    const stable = (v: unknown): string => JSON.stringify(JSON.parse(JSON.stringify(v)), (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
    expect(stable(back.toJSON())).toBe(stable(live.toJSON()))
  })
})
