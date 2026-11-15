// F6: numeri del clima su un mese, per tararlo. Uso: npx tsx scripts/climate-diag.ts [seme=5] [giorni=30]
import { Climate } from '../src/sim/climate.js'
import { generateMap } from '../src/sim/worldgen.js'
const [seedS = '5', daysS = '30'] = process.argv.slice(2)
const map = generateMap(Number(seedS), 6, 4)
const c = new Climate(map.regions, Number(seedS))
const DAY = 480
const n = c.clouds.length
const rainT = new Float64Array(n)
let strikes = 0
let dryStrikes = 0
const mean = (a: ArrayLike<number>) => Array.from(a).reduce((s, v) => s + v, 0) / a.length
for (let d = 0; d < Number(daysS); d++) {
  for (let s = 0; s < DAY; s++) {
    const t = c.t
    const st = c.step(0.5 - 0.5 * Math.cos((t / (DAY * 12)) * Math.PI * 2), 0.5 - 0.5 * Math.cos((t / DAY) * Math.PI * 2))
    strikes += st.length
    // quanti cadono su suolo abbastanza asciutto da prendere fuoco (la soglia del mondo: 0,35)
    for (const k of st) if (c.soilAt(k.x, k.y) <= 0.35) dryStrikes++
    for (let i = 0; i < n; i++) if (c.rain[i] > 0) rainT[i]++
  }
  if (d % 5 === 4) console.log(`giorno ${d + 1}: nuvole ${mean(c.clouds).toFixed(3)} (max ${Math.max(...c.clouds).toFixed(2)}) suolo ${mean(c.soil).toFixed(3)} fulmini ${strikes}`)
}
const share = Array.from(rainT).map((v) => v / (Number(daysS) * DAY))
const wet = share.filter((_, i) => map.regions.wet[i] > 0.7)
const dry = share.filter((_, i) => map.regions.wet[i] < 0.3)
console.log(`pioggia: media ${mean(share).toFixed(3)} del tempo, zone umide ${mean(wet).toFixed(3)}, zone secche ${mean(dry).toFixed(3)}, cella piu piovosa ${Math.max(...share).toFixed(3)}, piu asciutta ${Math.min(...share).toFixed(3)}`)
const soilWet = Array.from(c.soil).filter((_, i) => map.regions.wet[i] > 0.7)
const soilDry = Array.from(c.soil).filter((_, i) => map.regions.wet[i] < 0.3)
console.log(`fulmini: ${strikes} in tutto, ${dryStrikes} su suolo asciutto (${(dryStrikes / Number(daysS)).toFixed(2)} al giorno)`)
console.log(`suolo: zone umide ${mean(soilWet).toFixed(3)}, zone secche ${mean(soilDry).toFixed(3)}`)
