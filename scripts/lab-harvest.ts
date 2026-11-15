/**
 * A12 — Fondatori del lancio: i più riusciti di ogni nicchia dopo N ore nel mondo con le regole finali.
 *
 * I mondi a un solo cibo di lab-founders.ts non valgono più con le piante vive (il cibo nasce dalle piante,
 * e una popolazione casuale si estingue prima di specializzarsi). Qui si parte dai fondatori esistenti,
 * si lascia vivere il mondo del lancio e si raccolgono, per nicchia, gli adulti con più figli:
 * genomi già passati per piante vive, predatori, corpi generativi e cervello v7.
 * Se una nicchia ha meno individui del richiesto, si completa con i fondatori di partenza.
 *
 * Uso: npx tsx scripts/lab-harvest.ts <ore> <file di uscita> [seed=100] [per nicchia=10]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { World, type Founder } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments, EXP } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'

const [hoursS = '24', out = 'founders-launch.json', seedS = '100', perS = '10'] = process.argv.slice(2)
const per = Number(perS)
setExperiments(VARIANTS.launch)
const start = JSON.parse(readFileSync(EXP.foundersFile, 'utf8')) as Founder[]
const w = new World(Number(seedS))
w.genesis(MEADOW, start)
const T = Number(hoursS) * 3600 * CONFIG.TICKS_PER_SECOND
for (let i = 0; i < T; i++) {
  w.step()
  w.drainEvents()
}
const nicheOf = (b: ArrayLike<number>): number => (b[G.diet] > 0.65 ? 1 : b[G.diet] < 0.35 ? (b[G.sweet] >= 0.5 ? 2 : 0) : -1)
const NAMES = ['grass', 'algae', 'berries']
const r4 = (v: number) => Math.round(v * 1e4) / 1e4
const founders: Founder[] = []
for (const niche of [0, 1, 2]) {
  const pool = w.creatures.filter((c) => nicheOf(c.genome.body) === niche)
  const best = [...pool].sort((a, b) => b.children - a.children || b.age - a.age).slice(0, per)
  for (const c of best) founders.push({ body: Array.from(c.genome.body, r4), brain: Array.from(c.genome.brain, r4), niche })
  const fill = start.filter((f) => f.niche === niche).slice(0, per - best.length)
  founders.push(...fill)
  const mean = (k: number) => (best.length ? (best.reduce((s, c) => s + c.genome.body[k], 0) / best.length).toFixed(2) : '-')
  console.log(`${NAMES[niche]}: ${pool.length} vivi, ${best.length} raccolti (+${fill.length} di partenza), figli ${best.map((c) => c.children).join(',')}, gen max ${Math.max(0, ...pool.map((c) => c.generation))}, dieta ${mean(G.diet)}, golosità ${mean(G.sweet)}`)
}
writeFileSync(out, JSON.stringify(founders))
console.log(`${founders.length} fondatori in ${out} (pop finale ${w.creatures.length})`)
