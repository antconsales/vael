/**
 * Corsa accelerata senza grafica: quanto costa un tick e come evolve il mondo.
 * Uso: npx tsx scripts/soak.ts [seed] [minuti simulati] [interventi/ora: luci col cibo dal pubblico]
 */
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'

const seed = Number(process.argv[2] ?? 2026)
const minutes = Number(process.argv[3] ?? 20)
const perHour = Number(process.argv[4] ?? 0)
const ticks = minutes * 60 * CONFIG.TICKS_PER_SECOND
const w = new World(seed)
w.genesis(MEADOW)

const counts: Record<string, number> = {}
let worst = 0
const t0 = performance.now()
for (let i = 1; i <= ticks; i++) {
  if (perHour > 0 && i % Math.round((3600 * CONFIG.TICKS_PER_SECOND) / perHour) === 0)
    w.intervene({ kind: 'food_rain', x: 300 + ((i * 7919) % 1000), y: 450 + ((i * 104729) % 350), by: 'soak' })
  const s = performance.now()
  w.step()
  const dt = performance.now() - s
  if (dt > worst) worst = dt
  for (const e of w.drainEvents().events) counts[e.t] = (counts[e.t] ?? 0) + 1
  if (i % (CONFIG.TICKS_PER_SECOND * 60 * 2) === 0) {
    const m = w.collectMetrics()
    console.log(
      `min ${String(i / CONFIG.TICKS_PER_SECOND / 60).padStart(3)} | pop ${String(m.population).padStart(3)} | specie ${String(m.species).padStart(2)} | gen max ${String(m.maxGeneration).padStart(3)} | cibo ${String(m.food).padStart(3)} | div ${m.diversity} | MI ${m.signalMI} | canti ${m.songsInUse} H ${m.songEntropy} dialetti ${m.dialectMI} | nidi ${m.nests}/${m.nestItems} porta ${m.carrying} morsi ${m.bites} doni ${m.gifts} frutti ${m.fruitsOpened} predaz ${m.predations} allarmeMI ${m.alarmMI} invitoMI ${m.inviteMI} paura ${m.meanFear} `,
    )
  }
}
const total = performance.now() - t0
console.log(`\n${ticks} tick in ${(total / 1000).toFixed(1)} s => ${(total / ticks).toFixed(3)} ms/tick medio, peggiore ${worst.toFixed(2)} ms (budget a ${CONFIG.TICKS_PER_SECOND} tps: ${(1000 / CONFIG.TICKS_PER_SECOND).toFixed(0)} ms)`)
console.log('eventi:', counts)
console.log('specie vive:', w.speciesList().map((s) => `${s.name} (${s.count})`).join(', '))
