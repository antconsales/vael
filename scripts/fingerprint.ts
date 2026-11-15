/**
 * Impronta del mondo dopo N minuti simulati, e costo medio del tick: serve a verificare che
 * un'ottimizzazione non cambi nulla (stessa impronta prima e dopo).
 * Uso: npx tsx scripts/fingerprint.ts [seed] [minuti] [variante]
 */
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { CONFIG } from '../src/sim/config.js'
import { setExperiments } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'
const [seed = '2026', minutes = '60', variant = ''] = process.argv.slice(2)
if (variant) setExperiments(VARIANTS[variant])
const w = new World(Number(seed))
w.genesis(MEADOW)
const T = Number(minutes) * 60 * CONFIG.TICKS_PER_SECOND
const t0 = performance.now()
for (let i = 0; i < T; i++) {
  w.step()
  w.drainEvents()
}
console.log(`impronta ${w.fingerprint()}  pop ${w.creatures.length}  ${((performance.now() - t0) / T).toFixed(3)} ms/tick`)
