/** Diagnosi del "crollo della terra": verde/usura di terra e acqua, cibo per gruppo, morti per gruppo ed età. */
import { readFileSync } from 'node:fs'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments } from '../src/sim/experiments.js'
import { VARIANTS } from './lab-variants.js'
const F = process.env.VAEL_FOUNDERS ?? 'scripts/founders-a.json'
const extra = process.env.EXTRA ? JSON.parse(process.env.EXTRA) : {}
setExperiments({ ...VARIANTS.w31, foundersFile: F, berryShare: 0.3, ...extra })
const w = new World(Number(process.env.SEED ?? 1))
w.genesis(MEADOW, JSON.parse(readFileSync(F, 'utf8')))
const v = w.veg!
const grp = (c: { genome: { body: Float64Array } }) => (c.genome.body[G.diet] > 0.6 ? 'acq' : c.genome.body[G.sweet] > 0.6 ? 'fru' : 'bru')
const D: Record<string, number> = {}
const G2 = new Map<number, { g: string; born: number }>()
const mean = (idx: number[], a: Float32Array | Float64Array) => (idx.reduce((s, i) => s + a[i], 0) / Math.max(1, idx.length)).toFixed(2)
const minutes = Number(process.env.MIN ?? 150)
const seen = new WeakSet<object>()
const eats: Record<string, number> = {}
w.onEat = (c, k) => { const key = `${grp(c)}>${['erba', 'alghe', 'bacche'][k]}`; eats[key] = (eats[key] ?? 0) + 1 }
const births = [0, 0, 0]
for (let i = 1; i <= minutes * 900; i++) {
  w.step()
  for (const f of w.food) if (!seen.has(f)) { seen.add(f); births[(f as { kind?: number }).kind ?? 0]++ }
  for (const e of w.drainEvents().events as { t: string; id?: number; cause?: string; age?: number }[]) {
    if (e.t === 'climate' || e.t === 'season' || e.t === 'fire' || e.t === 'immigrant') {
      const ev = e as unknown as Record<string, unknown>
      if (e.t !== 'immigrant' || i % 300 === 0) console.log(`      [${(i / 900).toFixed(1)} min] ${e.t} ${ev.kind ?? ev.season ?? ''} ${ev.phase ?? ''}`)
    }
    if (e.t === 'death' && e.id !== undefined) {
      const g = G2.get(e.id)
      if (!g) continue
      const k = `${g.g}:${e.cause}:${(e.age ?? 0) < 900 ? 'neonato' : (e.age ?? 0) < 5400 ? 'giovane' : 'adulto'}`
      D[k] = (D[k] ?? 0) + 1
    }
  }
  for (const c of w.creatures) if (!G2.has(c.id)) G2.set(c.id, { g: grp(c), born: w.tick })
  if (i % (15 * 900) === 0) {
    const n: Record<string, number> = { bru: 0, fru: 0, acq: 0 }
    for (const c of w.creatures) n[grp(c)]++
    const k = [0, 0, 0]
    for (const f of w.food) k[(f as { kind?: number }).kind ?? 0]++
    console.log(`min ${i / 900}: pop ${w.creatures.length} bru ${n.bru} fru ${n.fru} acq ${n.acq} | cibo erba/alghe/bacche ${k.join('/')} | verde terra ${mean(v.landCells, v.green)} acqua ${mean(v.waterCells, v.green)} usura ${mean(v.landCells, v.wear)} fert terra ${mean(v.landCells, v.fert)} arbusti ${v.shrubCover.toFixed(2)}`)
    // per gruppo: energia media, cibo mangiato per minuto di vita, distanza media dal cibo del proprio tipo, quanti senza cibo in vista (120 px)
    const want: Record<string, number> = { bru: 0, acq: 1, fru: 2 }
    const rows: string[] = []
    for (const g of ['bru', 'fru', 'acq']) {
      const cs = w.creatures.filter((c) => grp(c) === g)
      if (!cs.length) continue
      let e = 0, rate = 0, dist = 0, far = 0
      for (const c of cs) {
        e += c.energy
        rate += c.eaten / Math.max(1, c.age / 900)
        let best = Infinity
        for (const f of w.food) if (((f as { kind?: number }).kind ?? 0) === want[g]) best = Math.min(best, Math.hypot(f.x - c.x, f.y - c.y))
        dist += Math.min(best, 999)
        if (best > 120) far++
      }
      rows.push(`${g}: energia ${(e / cs.length).toFixed(0)}, pasti/min ${(rate / cs.length).toFixed(2)}, dist cibo ${(dist / cs.length).toFixed(0)}, senza cibo entro 120px ${far}/${cs.length}`)
    }
    console.log(`   nascite cibo/min erba ${(births[0] / 15).toFixed(1)} alghe ${(births[1] / 15).toFixed(1)} bacche ${(births[2] / 15).toFixed(1)}`)
    births.fill(0)
    console.log(`   pasti/min: ${Object.entries(eats).sort().map(([a, b]) => `${a} ${(b / 15).toFixed(0)}`).join(', ')}`)
    for (const k in eats) delete eats[k]
    console.log(`   ${rows.join(' | ')}`)
    const parts = { armor: 0, pouch: 0, camo: 0, spines: 0 }
    for (const c of w.creatures) { if (c.traits.armor > 0) parts.armor++; if (c.traits.pouch > 0) parts.pouch++; if (c.traits.camo > 0) parts.camo++; if (c.traits.spines > 0) parts.spines++ }
    const byG: Record<string, number[]> = { bru: [0, 0], fru: [0, 0], acq: [0, 0] }
    for (const c of w.creatures) { const g = grp(c); byG[g][0]++; if (c.traits.pouch > 0) byG[g][1]++ }
    console.log(`   parti: ${JSON.stringify(parts)} | sacca per gruppo: ${Object.entries(byG).map(([k, v]) => `${k} ${v[1]}/${v[0]}`).join(', ')}`)
    console.log(`   morti: ${Object.entries(D).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${a} ${b}`).join(', ')}`)
    for (const key in D) delete D[key]
  }
}
