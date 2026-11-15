/** Diagnosi: quanto si muovono davvero le creature (frazione ferme, velocità, sonno). */
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
const w = new World(Number(process.argv[2] ?? 2026))
w.genesis(MEADOW)
const mins = Number(process.argv[3] ?? 30)
for (let i = 1; i <= mins * 60 * CONFIG.TICKS_PER_SECOND; i++) {
  const before = new Map(w.creatures.map((c) => [c.id, [c.x, c.y]]))
  w.step()
  w.drainEvents()
  if (i % (CONFIG.TICKS_PER_SECOND * 60 * 3) === 0) {
    let still = 0, sleep = 0, sum = 0, n = 0
    for (const c of w.creatures) {
      const b = before.get(c.id)
      if (!b) continue
      const d = Math.hypot(c.x - b[0], c.y - b[1])
      n++
      sum += d
      if (c.sleeping) sleep++
      else if (d < 0.3) still++
    }
    console.log(`min ${i / 900} dark ${w.darkness().toFixed(2)} pop ${n} | dormono ${((sleep / n) * 100).toFixed(0)}% | sveglie ferme ${((still / n) * 100).toFixed(0)}% | vel media ${(sum / n).toFixed(2)} px/tick (${((sum / n) * 15).toFixed(0)} px/s, mondo largo 1600)`)
  }
}
