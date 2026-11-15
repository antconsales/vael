/** P6c: gli acquatici perdono le pinne? pinne medie, quanti senza pinne, zampe medie, per nicchia, ogni 30 min. */
import { readFileSync } from 'node:fs'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'
const F = 'scripts/founders-a.json'
setExperiments({ ...VARIANTS[process.argv[2] ?? 'finalI'], foundersFile: F })
const w = new World(Number(process.argv[3] ?? 1))
w.genesis(MEADOW, JSON.parse(readFileSync(F, 'utf8')))
const H = Number(process.argv[4] ?? 6)
for (let i = 1; i <= H * 54000; i++) {
  w.step(); w.drainEvents()
  if (i % 27000 === 0) {
    const rows: string[] = []
    for (const [name, pick] of [['acq', (d: number) => d > 0.6], ['terra', (d: number) => d < 0.4]] as const) {
      const cs = w.creatures.filter((c) => pick(c.genome.body[G.diet]))
      if (!cs.length) { rows.push(`${name}: 0`); continue }
      const fins = cs.reduce((s, c) => s + c.traits.fins, 0) / cs.length
      const noFins = cs.filter((c) => c.traits.fins === 0).length
      const legs = cs.reduce((s, c) => s + c.traits.legs, 0) / cs.length
      const mass = cs.reduce((s, c) => s + c.traits.mass, 0) / cs.length
      const wp = cs.reduce((s, c) => s + c.traits.waterPower, 0) / cs.length
      const basal = cs.reduce((s, c) => s + c.traits.basalCost, 0) / cs.length
      const e = cs.reduce((s, c) => s + c.energy, 0) / cs.length
      rows.push(`${name} n=${cs.length} pinne ${fins.toFixed(2)} (senza ${noFins}) zampe ${legs.toFixed(1)} massa ${mass.toFixed(2)} spintaAcqua ${wp.toFixed(2)} basale ${basal.toFixed(3)} energia ${e.toFixed(0)}`)
    }
    console.log(`h ${(i / 54000).toFixed(1)} pop ${w.creatures.length} | ${rows.join(' | ')}`)
  }
}
