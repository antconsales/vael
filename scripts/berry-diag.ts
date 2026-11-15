import { readFileSync } from 'node:fs'
import { World, foodYield } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments, EXP } from '../src/sim/experiments.js'
const F = process.env.VAEL_FOUNDERS ?? 'scripts/founders-a.json'
setExperiments({ budding: 'fallback', mating: 'estrus', freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, assortEco: true, foundersFile: F, yield: 'convex', tasteMin: 0.7, dietMate: 0.2, berryEnergy: 2.2, vegWarm: 60, dietBase: 0.15, berryShare: Number(process.env.BS ?? 0.25) } as never)
const w = new World(1)
w.genesis(MEADOW, JSON.parse(readFileSync(F, 'utf8')))
const fru = new Set(w.creatures.filter((c) => c.genome.body[G.sweet] > 0.6 && c.genome.body[G.diet] < 0.4).map((c) => c.id))
console.log('frugivori alla genesi', fru.size, 'su', w.creatures.length)
const LAND = new Map<number, boolean>()
const steps = [15, 30, 60, 75, 90, 105, 120].map((m) => m * 60 * 15)
for (let i = 1; i <= steps.at(-1)!; i++) {
  w.step()
  const D = ((globalThis as any).__d ??= {})
  for (const e of w.drainEvents().events as any[]) if (e.t === 'death' && LAND.has(e.id)) { const k = (LAND.get(e.id) ? 'fru:' : 'gra:') + e.cause + (e.age ? '' : ''); D[k] = (D[k] ?? 0) + 1 }
  LAND.clear()
  for (const c of w.creatures) if (c.genome.body[G.diet] < 0.4) LAND.set(c.id, c.genome.body[G.sweet] > 0.6)
  if (steps.includes(i)) {
    const k = [0, 0, 0]
    for (const f of w.food) k[(f as { kind?: number }).kind ?? 0]++
    const cs = w.creatures
    const fr = cs.filter((c) => c.genome.body[G.sweet] > 0.6 && c.genome.body[G.diet] < 0.4)
    const aq = cs.filter((c) => c.genome.body[G.diet] > 0.6)
    const meanE = (a: typeof cs) => a.length ? (a.reduce((s, c) => s + c.energy, 0) / a.length).toFixed(0) : '-'
    const yB = fr.length ? (EXP.berryEnergy * foodYield(fr[0].genome.body[G.diet], fr[0].genome.body[G.sweet], 2)).toFixed(2) : '-'
    const yG = fr.length ? foodYield(fr[0].genome.body[G.diet], fr[0].genome.body[G.sweet], 0).toFixed(2) : '-'
    const land = cs.filter((c) => c.genome.body[G.diet] < 0.4)
    const h = [0, 0, 0, 0, 0]
    for (const c of land) h[Math.min(4, Math.floor(c.genome.body[G.sweet] * 5))]++
    const deaths = { ...((globalThis as any).__d ?? {}) }
    ;(globalThis as any).__d = {}
    console.log(`   sweet dei terrestri (0-.2/.2-.4/.4-.6/.6-.8/.8-1): ${h.join('/')} | morti frugivori per causa ${JSON.stringify(deaths)}`)
    console.log(`min ${i / 900}: pop ${cs.length} | frugivori ${fr.length} (energia ${meanE(fr)}, resa bacca ${yB} erba ${yG}) acquatici ${aq.length} | cibo erba/alghe/bacche ${k.join('/')} | arbusti ${(w.veg?.shrubCover ?? 0).toFixed?.(2) ?? w.veg?.shrubCover}`)
  }
}
