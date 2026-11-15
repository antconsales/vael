/** Dove si blocca l'accoppiamento? Uso: npx tsx scripts/mate-diag.ts <variante> <seed> <ore> */
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { setExperiments } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'
const [v = 'base', seed = '1', hours = '2'] = process.argv.slice(2)
setExperiments(VARIANTS[v])
const w = new World(Number(seed))
w.genesis(MEADOW)
const T = Number(hours) * 3600 * CONFIG.TICKS_PER_SECOND
const H = 1800 * CONFIG.TICKS_PER_SECOND
let crSum = 0
for (let i = 1; i <= T; i++) {
  w.step()
  w.drainEvents()
  crSum += w.creatures.length
  if (i % H === 0) {
    const d = w.mateDiag
    const ct = crSum // creature-tick
    console.log(`h ${(i / 3600 / CONFIG.TICKS_PER_SECOND).toFixed(1)} pop ${w.creatures.length} | vuole ${(d.want / ct * 100).toFixed(1)}% dei creature-tick | fertili/tick ${(d.fertile / H).toFixed(2)} | a contatto ${(d.touch / Math.max(1, d.fertile) * 100).toFixed(2)}% | rifiuto corpo ${d.body} dieta ${d.diet} affollamento ${d.crowd} | accoppiati ${d.mated} gemmati ${d.budded}`)
    for (const k of Object.keys(d) as (keyof typeof d)[]) d[k] = 0
    crSum = 0
  }
}
