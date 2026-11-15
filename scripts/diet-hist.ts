/** Istogramma della dieta nel tempo: la nicchia divide la popolazione? Uso: npx tsx scripts/diet-hist.ts [seed] [minuti] */
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
const seed = Number(process.argv[2] ?? 2026)
const minutes = Number(process.argv[3] ?? 60)
const w = new World(seed)
w.genesis(MEADOW)
const T = minutes * 60 * CONFIG.TICKS_PER_SECOND
for (let i = 1; i <= T; i++) {
  w.step()
  w.drainEvents()
  if (i % (CONFIG.TICKS_PER_SECOND * 600) === 0) {
    const h = new Array(10).fill(0)
    for (const c of w.creatures) h[Math.min(9, Math.floor(c.genome.body[G.diet] * 10))]++
    console.log(`min ${i / CONFIG.TICKS_PER_SECOND / 60} pop ${w.creatures.length} specie ${w.speciesList().length} dieta ${h.join(' ')}`)
  }
}
