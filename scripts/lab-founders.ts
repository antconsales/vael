/**
 * 8.5 — Fondatori: tre popolazioni evolute separatamente, ognuna in un mondo con un solo cibo
 * (solo erba, solo alghe, solo bacche). Il mondo nuovo nasce da loro, ognuno nel suo habitat:
 * la diversità c'è dal primo giorno, come dopo una speciazione allopatrica.
 *
 * Uso: npx tsx scripts/lab-founders.ts <variante base> <ore per nicchia> <file di uscita> [seed] [per nicchia]
 */
import { writeFileSync } from 'node:fs'
import { World, type Founder } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'

const [variant = 'ecoA', hoursS = '6', out = 'founders.json', seedS = '100', perS = '10'] = process.argv.slice(2)
const per = Number(perS)
const founders: Founder[] = []
const NAMES = ['grass', 'algae', 'berries']
for (const niche of [0, 1, 2]) {
  setExperiments({ ...VARIANTS[variant], foodOnly: niche, foundersFile: '' })
  const w = new World(Number(seedS) + niche)
  w.genesis(MEADOW)
  const T = Number(hoursS) * 3600 * CONFIG.TICKS_PER_SECOND
  for (let i = 0; i < T; i++) {
    w.step()
    w.drainEvents()
  }
  // i più riusciti: adulti con più figli (a parità, i più vecchi)
  const best = [...w.creatures].sort((a, b) => b.children - a.children || b.age - a.age).slice(0, per)
  for (const c of best) founders.push({ body: Array.from(c.genome.body, (v) => Math.round(v * 1e4) / 1e4), brain: Array.from(c.genome.brain, (v) => Math.round(v * 1e4) / 1e4), niche })
  const mean = (k: number) => (best.reduce((s, c) => s + c.genome.body[k], 0) / best.length).toFixed(2)
  console.log(`${NAMES[niche]}: pop ${w.creatures.length}, gen max ${Math.max(...w.creatures.map((c) => c.generation))}, dieta ${mean(G.diet)}, golosità ${mean(G.sweet)}`)
}
writeFileSync(out, JSON.stringify(founders))
console.log(`${founders.length} fondatori in ${out}`)
