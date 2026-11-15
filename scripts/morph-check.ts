/** P6c: confronto fra i tratti del corpo classico e quelli del corpo tradotto in moduli (fondatori). */
import { readFileSync } from 'node:fs'
import { deriveTraits } from '../src/sim/phenotype.js'
import { morphFromClassic } from '../src/sim/morph.js'
import { setExperiments } from '../src/sim/experiments.js'
import { BODY_GENE_COUNT } from '../src/sim/genome.js'
const founders = JSON.parse(readFileSync(process.argv[2] ?? 'scripts/founders-a.json', 'utf8')) as { body: number[]; niche: number }[]
const pad = (b: number[]) => { const o = new Float64Array(BODY_GENE_COUNT).fill(0.5); for (let i = 0; i < Math.min(b.length, BODY_GENE_COUNT); i++) o[i] = b[i]; return o }
const keys = ['mass', 'landPower', 'waterPower', 'landTurn', 'waterTurn', 'vision', 'hearing', 'basalCost', 'maxEnergy'] as const
const acc: Record<number, Record<string, number[]>> = {}
for (const f of founders) {
  const body = pad(f.body)
  setExperiments({ body: true, ecology: true, bodyGen: false } as never)
  const a = deriveTraits(body)
  setExperiments({ body: true, ecology: true, bodyGen: true } as never)
  const b = deriveTraits(body, morphFromClassic(body))
  acc[f.niche] ??= {}
  for (const k of keys) (acc[f.niche][k] ??= []).push((b as any)[k] / (a as any)[k])
}
const names = ['erba', 'alghe', 'bacche']
for (const n of [0, 1, 2]) {
  const r = acc[n]
  if (!r) continue
  console.log(names[n] + ': ' + keys.map((k) => k + ' x' + (r[k].reduce((s, v) => s + v, 0) / r[k].length).toFixed(2)).join('  '))
}
