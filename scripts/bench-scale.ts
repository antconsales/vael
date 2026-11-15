/**
 * F1: quanto costa la simulazione quando il mondo e la vita crescono. Per ogni larghezza (in pannelli del prato)
 * crea un mondo con le regole del lancio, lo riempie al 60% del tetto con i fondatori, lo scalda e misura il tick.
 * Il tetto scala con la larghezza (70 creature per pannello, come oggi: 140 su 2), così la densità resta quella vera.
 * Uso: npx tsx scripts/bench-scale.ts [pannelli=2,4,14,43] [minuti di riscaldamento=20] [minuti di misura=10]
 * È una misura di costo, non un mondo credibile: i fondatori vengono aggiunti a mano per non aspettare giorni.
 */
import { readFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { meadowWide } from '../src/sim/map.js'
import { setExperiments } from '../src/sim/experiments.js'

const [panelsS = '2,4,14,43', warmS = '20', measS = '10'] = process.argv.slice(2)
const launch = JSON.parse(readFileSync('scripts/launch.exp.json', 'utf8'))
const founders = JSON.parse(readFileSync(launch.foundersFile, 'utf8'))
const TPS = CONFIG.TICKS_PER_SECOND
console.log(`macchina: ${cpus()[0]?.model ?? '?'} x${cpus().length}, node ${process.version}`)
console.log(['pannelli', 'schermi', 'tetto', 'creature', 'piante', 'cibo', 'ms/tick', 'p99 ms', 'max ms', 'x tempo reale', 'MB'].join('	'))
for (const n of panelsS.split(',').map(Number)) {
  setExperiments({ ...launch, popMax: 70 * n })
  const w = new World(1)
  w.genesis(meadowWide(n), founders)
  const any = w as any
  let guard = 0
  while (w.creatures.length < 0.6 * 70 * n && guard++ < 70 * n * 4) any.spawnFounder(founders[guard % founders.length], false)
  for (let i = 0; i < Number(warmS) * 60 * TPS; i++) {
    w.step()
    w.drainEvents()
  }
  const T = Number(measS) * 60 * TPS
  const ts = new Float64Array(T)
  let pop = 0
  for (let i = 0; i < T; i++) {
    const t0 = performance.now()
    w.step()
    w.drainEvents()
    ts[i] = performance.now() - t0
    pop += w.creatures.length
  }
  const sorted = Array.from(ts).sort((a, b) => a - b)
  const avg = sorted.reduce((a, b) => a + b, 0) / T
  const f = (x: number) => x.toFixed(2)
  console.log([n, f(w.width / 1067), 70 * n, Math.round(pop / T), any.plants?.list.length ?? 0, w.food.length, f(avg), f(sorted[Math.floor(T * 0.99)]), f(sorted[T - 1]), f(1000 / TPS / avg), Math.round(process.memoryUsage().rss / 1e6)].join('	'))
}
