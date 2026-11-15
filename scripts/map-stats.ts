// F5: confronta le proporzioni di una mappa generata con il prato dipinto (acqua, rocce, radure per schermo).
// Uso: npx tsx scripts/map-stats.ts [seme=1] [colonne=3] [righe=2]
import { MEADOW, type MapDef } from '../src/sim/map.js'
import { generateMap, walkable } from '../src/sim/worldgen.js'
import { polyContains } from '../src/sim/terrain.js'
const [seed = '1', cols = '3', rows = '2'] = process.argv.slice(2)
function stats(m: MapDef) {
  const C = 20
  let land = 0
  let water = 0
  let rock = 0
  let all = 0
  for (let y = m.minY + C / 2; y < m.height; y += C)
    for (let x = C / 2; x < m.width; x += C) {
      all++
      if (m.water.some((p) => polyContains(p, x, y))) water++
      else if (m.rocks.some((p) => polyContains(p, x, y))) rock++
      else if (walkable(m, x, y)) land++
    }
  const screens = (m.width * (m.height - m.minY)) / (1600 * 900)
  const r = (v: number) => Math.round(v * 1000) / 1000
  return { nome: m.name, schermi: r(screens), acqua: r(water / all), rocce: r(rock / all), terra: r(land / all), laghi: m.water.length, radureTerra: r(m.patches.filter((p) => !p.water).length / screens), radureAcqua: r(m.patches.filter((p) => p.water).length / screens) }
}
console.log(JSON.stringify(stats(MEADOW)))
console.log(JSON.stringify(stats(generateMap(Number(seed), Number(cols), Number(rows)))))
