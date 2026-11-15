/**
 * Monitor dal vivo: si collega al server come un renderer e controlla la coerenza
 * fisica per N secondi. Uso: npx tsx scripts/monitor.ts [url ws] [secondi]
 */
import WebSocket from 'ws'
import { MAPS } from '../src/sim/map.js'
import { Terrain } from '../src/sim/terrain.js'
import { CREATURE_STRIDE, type ServerMsg } from '../src/shared/protocol.js'

const url = process.argv[2] ?? 'ws://127.0.0.1:8091/ws'
const secs = Number(process.argv[3] ?? 120)
let terrain: Terrain | null = null
let minY = 0
const last = new Map<number, { x: number; y: number; t: number; movedAt: number }>()
const n = { frames: 0, samples: 0, inRock: 0, waterFlagWrong: 0, teleports: 0, outOfWorld: 0, stuckAwake: 0, aboveSky: 0, maxStep: 0 }
const examples: string[] = []
const stuckWhy: Record<string, number> = { controOstacolo: 0, inAcqua: 0, accantoAlCibo: 0, altro: 0 }
const stuckEx: string[] = []
let food: number[] = []
const note = (s: string) => examples.length < 12 && examples.push(s)

const ws = new WebSocket(url)
ws.on('message', (raw) => {
  const m = JSON.parse(String(raw)) as ServerMsg
  if (m.type === 'hello') {
    const map = Object.values(MAPS).find((mm) => mm.width === m.width)
    terrain = new Terrain(m.width, m.height, 4, m.water, m.rocks)
    minY = m.minY
    console.log(`collegato: mondo ${m.width}x${m.height}, ${m.looks.length} creature, mappa ${map?.name ?? '?'}`)
    return
  }
  if (!terrain) return
  n.frames++
  if (m.food) food = m.food
  const c = m.c
  for (let i = 0; i < c.length; i += CREATURE_STRIDE) {
    const id = c[i], x = c[i + 1], y = c[i + 2], f = c[i + 5]
    n.samples++
    if (terrain.isRock(x, y)) (n.inRock++, note(`t${m.tick} #${id} dentro un masso a ${x},${y}`))
    if (((f & 4) === 4) !== terrain.isWater(x, y)) (n.waterFlagWrong++, note(`t${m.tick} #${id} flag acqua incoerente a ${x},${y}`))
    if (x < 0 || y < 0 || x > terrain.width || y > terrain.height) n.outOfWorld++
    if (y < minY - 0.5) n.aboveSky++
    const p = last.get(id)
    if (p) {
      const d = Math.hypot(x - p.x, y - p.y)
      if (d > n.maxStep) n.maxStep = d
      if (d > 15) (n.teleports++, note(`t${m.tick} #${id} salto di ${d.toFixed(1)}`))
      if (d > 0.5) p.movedAt = m.tick
      if (!(f & 1) && m.tick - p.movedAt > 15 * 20 && m.tick - p.movedAt <= 15 * 20 + 1) {
        n.stuckAwake++
        // perché è ferma? vicino a roccia/bordo, in acqua, o accanto a cibo
        let rock = false
        for (let a = 0; a < 8 && !rock; a++) rock = terrain.isRock(x + Math.cos(a) * 22, y + Math.sin(a) * 22) || y < minY + 6
        let foodNear = false
        for (let k = 0; k < food.length && !foodNear; k += 3) foodNear = Math.hypot(food[k] - x, food[k + 1] - y) < 40
        stuckWhy[rock ? 'controOstacolo' : (f & 4) ? 'inAcqua' : foodNear ? 'accantoAlCibo' : 'altro']++
        stuckEx.length < 8 && stuckEx.push(`#${id} a ${x},${y} energia ${c[i + 4]}% ${rock ? 'contro ostacolo' : ''}`)
      }
      p.x = x
      p.y = y
    } else last.set(id, { x, y, t: m.tick, movedAt: m.tick })
  }
})
setTimeout(() => {
  console.log(JSON.stringify(n, null, 1))
  console.log('immobili, perché:', stuckWhy, '\n  ' + stuckEx.join('\n  '))
  if (examples.length) console.log('esempi:\n  ' + examples.join('\n  '))
  ws.close()
  process.exit(0)
}, secs * 1000)
