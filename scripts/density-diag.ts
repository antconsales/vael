/** F2 (diagnosi): quanti vicini ha una creatura entro un raggio, nel mondo del lancio. Uso: npx tsx scripts/density-diag.ts [ore=2] [raggio=90] [sun=0] */
import { readFileSync } from 'node:fs'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { setExperiments } from '../src/sim/experiments.js'
const [hours = '2', rS = '90', sun = '0'] = process.argv.slice(2)
const launch = JSON.parse(readFileSync('scripts/launch.exp.json', 'utf8'))
setExperiments({ ...launch, sun: Number(sun) })
const w = new World(1)
w.genesis(MEADOW, JSON.parse(readFileSync(launch.foundersFile, 'utf8')))
const R2 = Number(rS) ** 2
const T = Number(hours) * 3600 * CONFIG.TICKS_PER_SECOND
for (let i = 1; i <= T; i++) {
  w.step()
  w.drainEvents()
  if (i % (CONFIG.TICKS_PER_SECOND * 600) === 0) {
    const cs = w.creatures
    const counts = cs.map((a) => cs.reduce((k, b) => k + (b !== a && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < R2 ? 1 : 0), 0)).sort((a, b) => a - b)
    const q = (p: number) => counts[Math.floor(p * (counts.length - 1))] ?? 0
    console.log(`min ${i / 900} pop ${cs.length} vicini: mediana ${q(0.5)} p25 ${q(0.25)} p75 ${q(0.75)} p90 ${q(0.9)} max ${q(1)}`)
  }
}
