/**
 * Riprende un salvataggio vero (world.json) e lo fa andare avanti per N minuti simulati, senza server.
 * Stampa l'impronta del mondo e un hash dello stato completo: due versioni del codice che danno gli stessi
 * numeri dallo stesso salvataggio non hanno cambiato il mondo. Lo usa scripts/hotfix-check.sh.
 * Uso: npx tsx scripts/replay.ts <world.json> [minuti]
 */
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'

const [file, minutes = '5'] = process.argv.slice(2)
if (!file) throw new Error('uso: npx tsx scripts/replay.ts <world.json> [minuti]')
const w = World.fromJSON(JSON.parse(readFileSync(file, 'utf8')))
const start = w.tick
const T = Math.round(Number(minutes) * 60 * CONFIG.TICKS_PER_SECOND)
const t0 = performance.now()
for (let i = 0; i < T; i++) {
  w.step()
  w.drainEvents()
}
// stato completo con le chiavi in ordine: un campo in più o in meno nel salvataggio cambia l'hash ma non l'impronta
const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x))
const state = createHash('sha256').update(stable(JSON.parse(JSON.stringify(w.toJSON())))).digest('hex').slice(0, 12)
console.log(`impronta ${w.fingerprint()} stato ${state} tick ${start}->${w.tick} pop ${w.creatures.length} ${((performance.now() - t0) / T).toFixed(2)} ms/tick`)
