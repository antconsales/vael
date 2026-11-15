import { describe, expect, it } from 'vitest'
import { World } from '../src/sim/world.js'
import { Rng } from '../src/sim/rng.js'
import { crossover, randomGenome, BODY_GENE_COUNT } from '../src/sim/genome.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'

function run(seed: number, ticks: number): World {
  const w = new World(seed)
  w.genesis()
  for (let i = 0; i < ticks; i++) w.step()
  return w
}

describe('determinismo', () => {
  it('stesso seed => stessa storia', () => {
    expect(run(42, 600).fingerprint()).toBe(run(42, 600).fingerprint())
  })

  it('seed diversi => storie diverse', () => {
    expect(run(1, 300).fingerprint()).not.toBe(run(2, 300).fingerprint())
  })

  it('salvataggio e ripresa non cambiano il futuro', () => {
    const a = run(7, 400)
    const b = World.fromJSON(JSON.parse(JSON.stringify(a.toJSON())))
    for (let i = 0; i < 400; i++) {
      a.step()
      b.step()
    }
    expect(b.fingerprint()).toBe(a.fingerprint())
  })

  it('raccogliere metriche non altera la simulazione', () => {
    const a = new World(9)
    const b = new World(9)
    a.genesis()
    b.genesis()
    for (let i = 0; i < 500; i++) {
      a.step()
      b.step()
      if (i % 50 === 0) b.collectMetrics()
    }
    expect(b.fingerprint()).toBe(a.fingerprint())
  })
})

describe('genoma', () => {
  it('i geni del corpo restano in [0,1] dopo molte generazioni', () => {
    const rng = new Rng(3)
    let a = randomGenome(rng)
    let b = randomGenome(rng)
    for (let g = 0; g < 500; g++) {
      const c = crossover(rng, a, b)
      a = b
      b = c
    }
    for (let i = 0; i < BODY_GENE_COUNT; i++) {
      expect(b.body[i]).toBeGreaterThanOrEqual(0)
      expect(b.body[i]).toBeLessThanOrEqual(1)
    }
  })
})

describe('ecosistema', () => {
  it('la popolazione resta nei limiti e il mondo produce eventi', () => {
    const w = new World(123)
    w.genesis()
    let births = 0
    for (let i = 0; i < 3000; i++) {
      w.step()
      births += w.drainEvents().events.filter((e) => e.t === 'birth').length
      expect(w.creatures.length).toBeGreaterThanOrEqual(CONFIG.MIN_POPULATION)
      expect(w.creatures.length).toBeLessThanOrEqual(CONFIG.MAX_POPULATION)
    }
    expect(births).toBeGreaterThan(0)
  })
})

describe('interventi e apprendimento', () => {
  function withInterventions(seed: number, ticks: number, kind: 'food_rain' | 'light'): World {
    const w = new World(seed)
    w.genesis()
    for (let i = 0; i < ticks; i++) {
      if (i % 300 === 0) w.intervene({ kind, x: 400 + ((i / 300) % 4) * 250, y: 600, by: 'test' })
      w.step()
    }
    return w
  }

  it('gli interventi registrati riproducono la stessa storia', () => {
    expect(withInterventions(5, 1500, 'food_rain').fingerprint()).toBe(withInterventions(5, 1500, 'food_rain').fingerprint())
  })

  it('il salvataggio conserva luci e memorie imparate', () => {
    const a = withInterventions(11, 700, 'food_rain')
    const b = World.fromJSON(JSON.parse(JSON.stringify(a.toJSON())))
    expect(b.lights.length).toBe(a.lights.length)
    for (let i = 0; i < 400; i++) {
      a.step()
      b.step()
    }
    expect(b.fingerprint()).toBe(a.fingerprint())
  })

  it('le creature imparano che la luce col cibo vale, quella senza no', () => {
    const fed = withInterventions(21, 4500, 'food_rain').collectMetrics()
    const dry = withInterventions(21, 4500, 'light').collectMetrics()
    expect(fed.learnedSky).toBeGreaterThan(dry.learnedSky)
  })

  it('i salvataggi del vecchio formato vengono rifiutati', () => {
    expect(() => World.fromJSON({ v: 3, seed: 1 })).toThrow()
  })
})

describe('fisica', () => {
  it('nessuna creatura attraversa i massi o esce dal mondo', () => {
    const w = new World(77)
    w.genesis(MEADOW)
    let inside = 0
    for (let i = 0; i < 4000; i++) {
      w.step()
      if (i % 20 === 0)
        for (const c of w.creatures) {
          if (w.isRock(c.x, c.y)) inside++
          expect(c.x).toBeGreaterThanOrEqual(0)
          expect(c.x).toBeLessThanOrEqual(w.width)
          expect(c.y).toBeGreaterThanOrEqual(w.minY - 1)
        }
    }
    expect(inside).toBe(0)
  })

  it('le creature si muovono davvero (non stanno ferme)', () => {
    const w = new World(78)
    w.genesis(MEADOW)
    for (let i = 0; i < 1500; i++) w.step()
    const before = new Map(w.creatures.map((c) => [c.id, [c.x, c.y]]))
    for (let i = 0; i < 150; i++) w.step()
    const moved = w.creatures.filter((c) => {
      const b = before.get(c.id)
      return b && !c.sleeping && Math.hypot(c.x - b[0], c.y - b[1]) > 20
    }).length
    const awake = w.creatures.filter((c) => before.has(c.id) && !c.sleeping).length
    expect(moved / awake).toBeGreaterThan(0.5)
  })

  it('oggetti, frutti, nidi e Ombre restano nei limiti per un giorno intero', () => {
    const w = new World(31)
    w.genesis(MEADOW)
    let sawPredator = false
    let carried = 0
    for (let i = 0; i < CONFIG.DAY_TICKS + 500; i++) {
      w.step()
      if (i % 50 === 0) {
        expect(w.items.length).toBeLessThanOrEqual(CONFIG.MAX_ITEMS)
        expect(w.fruits.length).toBeLessThanOrEqual(CONFIG.MAX_FRUITS)
        expect(w.predators.length).toBeLessThanOrEqual(CONFIG.MAX_PREDATORS)
        if (w.predators.length) sawPredator = true
        carried += w.creatures.filter((c) => c.carrying !== null && c.carrying !== undefined && c.carrying !== -1).length
        for (const p of w.predators) expect(w.isRock(p.x, p.y)).toBe(false)
      }
      w.drainEvents()
    }
    expect(sawPredator).toBe(true)
    expect(carried).toBeGreaterThan(0)
  })

  it('salvare di notte, con Ombre e oggetti in giro, non cambia il futuro', () => {
    const a = new World(32)
    a.genesis(MEADOW)
    for (let i = 0; i < 3500; i++) a.step()
    const b = World.fromJSON(JSON.parse(JSON.stringify(a.toJSON())))
    for (let i = 0; i < 600; i++) {
      a.step()
      b.step()
    }
    expect(b.fingerprint()).toBe(a.fingerprint())
    expect(b.items.length).toBe(a.items.length)
    expect(b.predators.length).toBe(a.predators.length)
  })
})
