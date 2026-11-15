/**
 * F1: quanto costa un tick con tante creature, misurato sulla macchina dove gira (PC o HP).
 *
 *   crea:   npx tsx scripts/bench-world.ts make '<interruttori JSON>' <seme> <300,1000,3000> <cartella> [ore massime]
 *           fa crescere un mondo e lo salva ogni volta che la popolazione raggiunge un traguardo
 *   misura: npx tsx scripts/bench-world.ts run <file salvato> [tick=600]
 *           ricarica il mondo e misura il tempo per tick (media, mediana, 95° percentile, peggiore)
 *
 * I mondi salvati contengono gli interruttori: la misura usa le stesse regole con cui sono cresciuti.
 * Non tocca nessun mondo in produzione: niente server, niente rete.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { generateMap } from '../src/sim/worldgen.js'
import { setExperiments, EXP } from '../src/sim/experiments.js'

const [mode, a, b, c, d, e] = process.argv.slice(2)
if (mode === 'make') {
  const exp = JSON.parse(a)
  setExperiments(exp)
  const seed = Number(b)
  const targets = c.split(',').map(Number).sort((x, y) => x - y)
  mkdirSync(d, { recursive: true })
  const maxTicks = Math.round(Number(e ?? '12') * 3600 * CONFIG.TICKS_PER_SECOND)
  const w = new World(seed)
  const gm = /^(\d+)x(\d+)$/.exec(EXP.genMap)
  w.genesis(gm ? generateMap(seed, Number(gm[1]), Number(gm[2])) : MEADOW, EXP.foundersFile ? JSON.parse(readFileSync(EXP.foundersFile, 'utf8')) : undefined)
  let next = 0
  for (let i = 1; i <= maxTicks && next < targets.length; i++) {
    w.step()
    if (i % 900 === 0) console.log(`minuto ${i / 900}: ${w.creatures.length} creature`)
    if (w.creatures.length >= targets[next]) {
      const f = join(d, `w-${targets[next]}.json`)
      writeFileSync(f, JSON.stringify({ exp, world: w.toJSON() }))
      console.log(`salvato ${f} a ${w.creatures.length} creature, ${w.plants?.list.length ?? 0} piante, minuto ${(i / 900).toFixed(1)}`)
      next++
    }
  }
} else if (mode === 'run') {
  const saved = JSON.parse(readFileSync(a, 'utf8'))
  setExperiments(saved.exp)
  const w = World.fromJSON(saved.world)
  const n = Number(b ?? '600')
  // riscaldamento: il primo secondo dopo la ricarica non conta
  for (let i = 0; i < 30; i++) w.step()
  const pop0 = w.creatures.length
  const ms: number[] = []
  for (let i = 0; i < n; i++) {
    const t = performance.now()
    w.step()
    ms.push(performance.now() - t)
  }
  const sorted = [...ms].sort((x, y) => x - y)
  const mean = ms.reduce((s, v) => s + v, 0) / n
  const q = (p: number) => sorted[Math.min(n - 1, Math.floor(n * p))]
  const budget = 1000 / CONFIG.TICKS_PER_SECOND
  console.log(
    JSON.stringify({
      file: a,
      creature: [pop0, w.creatures.length],
      piante: w.plants?.list.length ?? 0,
      mondo: `${w.width}x${w.height}`,
      msMedia: +mean.toFixed(2),
      msMediana: +q(0.5).toFixed(2),
      ms95: +q(0.95).toFixed(2),
      msPeggiore: +sorted[n - 1].toFixed(2),
      tempoRealePct: Math.round((mean / budget) * 100),
    }),
  )
} else {
  console.log('uso: bench-world.ts make <exp JSON> <seme> <traguardi> <cartella> [ore] | run <file> [tick]')
}
