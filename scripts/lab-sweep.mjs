// Ricerca automatica dei parametri dell'ecologia: tutte le combinazioni della griglia, più seed, in parallelo;
// poi una classifica con un punteggio unico. Uso:
//   node scripts/lab-sweep.mjs <cartella> <ore> <seed=1,2> <paralleli=12> <base JSON> <griglia JSON>
// griglia: {"param": [valori...], ...}
import { spawn } from 'node:child_process'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const [out, hours = '12', seedsS = '1,2', parS = '12', baseS = '{}', gridS = '{}'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const base = JSON.parse(baseS)
const grid = JSON.parse(gridS)
let combos = [{}]
for (const [k, vals] of Object.entries(grid)) combos = combos.flatMap((c) => vals.map((v) => ({ ...c, [k]: v })))
const jobs = []
combos.forEach((c, ci) => {
  for (const s of seedsS.split(',')) jobs.push({ ci, c, s, f: join(out, `c${ci}-s${s}.json`) })
})
writeFileSync(join(out, 'combos.json'), JSON.stringify(combos, null, 1))
console.log(`${combos.length} combinazioni x ${seedsS.split(',').length} seed = ${jobs.length} corse`)
const queue = jobs.filter((j) => !existsSync(j.f))
let running = 0
await new Promise((done) => {
  const next = () => {
    if (!queue.length && !running) return done()
    while (running < Number(parS) && queue.length) {
      const j = queue.shift()
      running++
      const p = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/lab.ts', JSON.stringify({ ...base, ...j.c }), j.s, hours, j.f], { stdio: ['ignore', 'ignore', 'inherit'] })
      p.on('exit', () => {
        running--
        next()
      })
    }
  }
  next()
})
// punteggio: nicchie stabili prima di tutto, poi casate, specie, sesso, diversità; penalità se la popolazione è bassa
const score = (s) =>
  3 * s.niches3Share + 1.5 * (s.niches - 1) + 1 * Math.min(3, s.houses5 - 1) + 0.15 * s.species + 2 * Math.min(1, s.sexualShare / 0.5) + 4 * s.diversity - (s.pop < 80 ? (80 - s.pop) / 20 : 0)
const rows = combos.map((c, ci) => {
  const ss = jobs.filter((j) => j.ci === ci && existsSync(j.f)).map((j) => JSON.parse(readFileSync(j.f, 'utf8')).summary)
  const m = (k) => ss.reduce((a, s) => a + s[k], 0) / Math.max(1, ss.length)
  return { ci, c, n: ss.length, score: ss.length ? ss.map(score).reduce((a, b) => a + b, 0) / ss.length : -99, worst: ss.length ? Math.min(...ss.map(score)) : -99, niches: m('niches'), n3: m('niches3Share'), houses5: m('houses5'), species: m('species'), sex: m('sexualShare'), div: m('diversity'), pop: m('pop'), fruit: m('fruitShare'), water: m('waterShare') }
})
rows.sort((a, b) => b.score - a.score)
const f2 = (x) => (Math.round(x * 100) / 100).toString()
console.log(['#', 'punti', 'peggiore', 'nicchie', '3nicchie', 'casate5', 'specie', 'sesso', 'div', 'pop', 'bacche', 'acqua', 'parametri'].join('\t'))
for (const r of rows.slice(0, 15)) console.log([r.ci, f2(r.score), f2(r.worst), f2(r.niches), f2(r.n3), f2(r.houses5), f2(r.species), f2(r.sex), f2(r.div), f2(r.pop), f2(r.fruit), f2(r.water), JSON.stringify(r.c)].join('\t'))
writeFileSync(join(out, 'ranking.json'), JSON.stringify(rows, null, 1))
