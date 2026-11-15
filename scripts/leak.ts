/**
 * Prova di memoria accelerata: fa girare il mondo per molte ore simulate, come il server
 * (eventi drenati, metriche raccolte, salvataggio serializzato ogni "5 minuti"), e misura l'heap
 * dopo GC. Una perdita si vede come crescita costante dell'heap a popolazione stabile.
 *
 * Uso: node --expose-gc --import tsx scripts/leak.ts [seed] [ore simulate]
 */
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'

const seed = Number(process.argv[2] ?? 4242)
const hours = Number(process.argv[3] ?? 24)
const gc = (globalThis as any).gc as (() => void) | undefined
if (!gc) throw new Error('serve node --expose-gc')

const TPS = CONFIG.TICKS_PER_SECOND
let w = new World(seed)
w.genesis(MEADOW)
const samples: { h: number; heap: number; pop: number; items: number; species: number; save: number }[] = []
const t0 = performance.now()
for (let h = 1; h <= hours; h++) {
  for (let i = 0; i < TPS * 3600; i++) {
    w.step()
    w.drainEvents()
    if (w.tick % CONFIG.METRICS_EVERY_TICKS === 0) w.collectMetrics()
    if (w.tick % (TPS * 300) === 0) JSON.stringify(w.toJSON())
  }
  // ogni 6 ore: ripresa da salvataggio, come dopo un riavvio (deve restare tutto uguale)
  if (h % 6 === 0) w = World.fromJSON(JSON.parse(JSON.stringify(w.toJSON())))
  gc()
  gc()
  const heap = process.memoryUsage().heapUsed / 1e6
  const save = JSON.stringify(w.toJSON()).length / 1e6
  samples.push({ h, heap, pop: w.creatures.length, items: w.items.length, species: w.species.size, save })
  console.log(`ora ${String(h).padStart(3)} | heap ${heap.toFixed(1)} MB | salvataggio ${save.toFixed(2)} MB | pop ${w.creatures.length} | oggetti ${w.items.length} | specie ${w.species.size} | ${((performance.now() - t0) / 1000).toFixed(0)} s`)
}
// pendenza dell'heap sulla seconda metà (la prima contiene il riscaldamento)
const tail = samples.slice(Math.floor(samples.length / 2))
const n = tail.length
const mx = tail.reduce((a, s) => a + s.h, 0) / n
const my = tail.reduce((a, s) => a + s.heap, 0) / n
const slope = tail.reduce((a, s) => a + (s.h - mx) * (s.heap - my), 0) / Math.max(1e-9, tail.reduce((a, s) => a + (s.h - mx) ** 2, 0))
console.log(`pendenza heap (seconda metà): ${slope.toFixed(3)} MB/ora simulata → ${slope * 24 * 30 > 50 ? 'SOSPETTO' : 'ok'} (${(slope * 24 * 30).toFixed(1)} MB/mese)`)
