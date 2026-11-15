import { afterAll, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { generateMap } from '../src/sim/worldgen.js'
import { EXP, setExperiments } from '../src/sim/experiments.js'

/**
 * F8 / principio 7 della costituzione: un mondo ricaricato dal salvataggio prosegue identico a uno mai fermato.
 * Il confronto ignora l'ordine delle chiavi (un campo aggiunto in vita finisce in fondo, uno ricaricato no).
 */
const before = { ...EXP }
afterAll(() => setExperiments(before))
const stable = (v: unknown): string =>
  JSON.stringify(JSON.parse(JSON.stringify(v)), (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
const launch = JSON.parse(readFileSync('scripts/launch.exp.json', 'utf8'))
const founders = JSON.parse(readFileSync(launch.foundersFile, 'utf8'))

function check(exp: Record<string, unknown>, seed: number): void {
  setExperiments({ ...before, ...exp })
  const live = new World(seed)
  live.genesis(MEADOW, founders)
  for (let i = 0; i < 900; i++) live.step()
  const back = World.fromJSON(JSON.parse(JSON.stringify(live.toJSON())))
  for (let i = 0; i < 900; i++) {
    live.step()
    back.step()
  }
  expect(live.creatures.length).toBeGreaterThan(10)
  expect(stable(back.toJSON())).toBe(stable(live.toJSON()))
}

describe('ricaricare non cambia il futuro', () => {
  it('con le regole del lancio (piante vive, corpi generativi, predatori che evolvono)', () => check(launch, 21), 60_000)
  it('con le regole nuove (energia al posto del tetto, carne, cervello aperto, Ombre aperte)', () => check({ ...launch, sun: 1, crowdK: 5, meat: true, brainExt: true, predOpen: true }, 22), 60_000)

  it('mondo generato con il clima per regioni', () => {
    setExperiments({ ...before, ...launch, sun: 1, crowdK: 4, meat: true, climate: true })
    const live = new World(11)
    live.genesis(generateMap(11, 3, 2), founders)
    expect(live.climate).not.toBeNull()
    for (let i = 0; i < 600; i++) live.step()
    const back = World.fromJSON(JSON.parse(JSON.stringify(live.toJSON())))
    expect(back.climate).not.toBeNull()
    for (let i = 0; i < 600; i++) {
      live.step()
      back.step()
    }
    expect(live.creatures.length).toBeGreaterThan(10)
    expect(stable(back.toJSON())).toBe(stable(live.toJSON()))
  }, 120_000)

  it('nel mondo generato le piante non hanno il limite del prato', () => {
    setExperiments({ ...before, ...launch, sun: 1, crowdK: 4, meat: true })
    const w = new World(11)
    w.genesis(generateMap(11, 3, 2), founders)
    // sei schermi: sei volte la memoria di uno, e le piante oltre la tremillesima si trovano come le altre
    expect(w.plants!.cap).toBe(18000)
    expect(w.plants!.list.length).toBeGreaterThan(3200)
    w.plants!.rebuild()
    const last = w.plants!.list[w.plants!.list.length - 1]
    let found = false
    w.plants!.near(last.x, last.y, 4, (i) => {
      if (w.plants!.list[i].id === last.id) found = true
    })
    expect(found).toBe(true)
  }, 60_000)

  it('laghi, gelo e cervello aperto insieme: i laghi cambiano forma e un mondo ricaricato prosegue identico', () => {
    setExperiments({ ...before, ...launch, sun: 1, crowdK: 4, meat: true, climate: true, lakes: true, frost: true, brainExt: true })
    const live = new World(11)
    live.genesis(generateMap(11, 3, 2), founders)
    expect(live.lakes).not.toBeNull()
    const start = JSON.stringify(live.water)
    // i laghi veri si muovono in giorni: per la prova li si trova già gonfi, così al primo controllo cambiano forma
    live.lakes!.level = live.lakes!.level.map(() => 1.14)
    // otto minuti di mondo: il tempo perché qualche lago cambi gradino
    for (let i = 0; i < 15 * 500; i++) live.step()
    expect(live.waterVersion).toBeGreaterThan(0)
    expect(JSON.stringify(live.water)).not.toBe(start)
    // nessuna pianta dalla parte sbagliata della riva
    for (const p of live.plants!.list) expect(live.isWater(p.x, p.y)).toBe(p.water)
    // salvataggio compatto (cervelli in blocchi binari): deve ricaricare gli stessi bit
    const packed = JSON.stringify(live.toJSON(true))
    expect(packed).toContain('f64:')
    const back = World.fromJSON(JSON.parse(packed))
    expect(back.lakes).not.toBeNull()
    for (let i = 0; i < 15 * 70; i++) {
      live.step()
      back.step()
    }
    expect(stable(back.toJSON())).toBe(stable(live.toJSON()))
  }, 180_000)
})
