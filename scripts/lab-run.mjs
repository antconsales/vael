// Lancia il laboratorio su più varianti e seed in parallelo e stampa la tabella dei riassunti.
// Uso: node scripts/lab-run.mjs <cartella di uscita> [ore=24] [seed=1,2,3] [varianti=tutte] [paralleli=12]
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
const [out, hours = '24', seedsS = '1,2,3', variantsS = 'base,e1off,e1costly,e2islands,e3linear,e4water,e5freq,combo', parS = '12'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const jobs = []
for (const v of variantsS.split(',')) for (const s of seedsS.split(',')) jobs.push({ v, s, f: join(out, `${v}-${s}.json`) })
let running = 0
const queue = jobs.filter((j) => !existsSync(j.f))
await new Promise((done) => {
  const next = () => {
    if (!queue.length && !running) return done()
    while (running < Number(parS) && queue.length) {
      const j = queue.shift()
      running++
      const p = spawn(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'scripts/lab.ts', j.v, j.s, hours, j.f], { stdio: ['ignore', 'ignore', 'inherit'] })
      p.on('exit', (c) => {
        running--
        console.log(`${new Date().toISOString()} ${j.v} seed ${j.s} -> ${c === 0 ? 'ok' : 'ERRORE ' + c}`)
        next()
      })
    }
  }
  next()
})
const keys = ['pop', 'species', 'houses5', 'landShare', 'waterShare', 'bimodalShare', 'niches', 'niches3Share', 'fruitShare', 'vegGreen', 'vegShrub', 'vegPaths', 'fires', 'sexualShare', 'diversity', 'D', 'AnewTotal', 'minPop', 'msPerTick']
console.log(['variante', 'seed', ...keys].join('\t'))
for (const j of jobs) {
  if (!existsSync(j.f)) continue
  const s = JSON.parse(readFileSync(j.f, 'utf8')).summary
  console.log([j.v, j.s, ...keys.map((k) => s[k])].join('\t'))
}
