/**
 * Laboratorio fuori linea (8-0): un mondo, una variante degli esperimenti E1–E5, più veloce del tempo reale.
 * Non tocca la produzione: niente server, niente salvataggi. Scrive un JSON con la serie e il riassunto.
 *
 * Uso: npx tsx scripts/lab.ts <variante> <seed> <ore simulate> <file di uscita>
 * Varianti: vedi VARIANTS qui sotto. Il lanciatore in parallelo è scripts/lab-run.mjs.
 *
 * Metriche (perché la monocoltura sia misurabile, non a occhio):
 * - dieta: quota di specialisti di terra (<0.35) e d'acqua (>0.65); "bimodale" se entrambe >= 15%
 * - nascite sessuate: quota di nascite con due genitori diversi (il resto è gemmazione, cioè cloni)
 * - casate con almeno 5 membri vivi; specie vive
 * - attività evolutiva alla Bedau-Packard sulle specie: D = specie vive con attività cumulata sopra soglia,
 *   A_new = specie che superano la soglia nella finestra, Ā = attività media. Senza "ombra" neutrale:
 *   serve per confrontare le varianti fra loro, non come prova assoluta di evoluzione aperta.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { World } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { MEADOW } from '../src/sim/map.js'
import { generateMap } from '../src/sim/worldgen.js'
import { GENE_INDEX as G } from '../src/sim/genome.js'
import { setExperiments, EXP } from '../src/sim/experiments.js'

import { VARIANTS } from './lab-variants.js'
export { VARIANTS }

const [variant = 'base', seedS = '1', hoursS = '1', out = 'lab.json'] = process.argv.slice(2)
// una variante è un nome di lab-variants.ts oppure un JSON di interruttori (usato da lab-sweep.mjs)
const chosen = variant.startsWith('{') ? JSON.parse(variant) : VARIANTS[variant]
if (!chosen) throw new Error(`variante sconosciuta: ${variant}`)
setExperiments(chosen)
const seed = Number(seedS)
const ticks = Math.round(Number(hoursS) * 3600 * CONFIG.TICKS_PER_SECOND)
const SAMPLE = CONFIG.TICKS_PER_SECOND * 60 * 30 // ogni 30 minuti simulati
/** soglia di attività: una specie "conta" dopo questi campioni-individuo (≈ 20 individui per 1 ora) */
const ACT_THRESHOLD = 20 * 2 * 60

const w = new World(seed)
const gm = /^(\d+)x(\d+)$/.exec(EXP.genMap)
w.genesis(gm ? generateMap(Number(seedS), Number(gm[1]), Number(gm[2])) : MEADOW, EXP.foundersFile ? JSON.parse(readFileSync(EXP.foundersFile, 'utf8')) : undefined)
let sexual = 0
let predBirths = 0
let rescues = 0
// LAB_DIAG=1: morti per gruppo/causa e sorte dei nuovi arrivati (*), stampate su stderr a ogni campione
const DIAG = process.env.LAB_DIAG === '1'
// LAB_LIGHTS=1: ogni 10 minuti una luce dal cielo, alternando con cibo e senza (per l'indice di superstizione 8.2)
const LIGHTS = process.env.LAB_LIGHTS === '1'
let lightN = 0
const who = new Map<number, { g: string; nc: boolean }>()
const deaths: Record<string, number> = {}
let clonal = 0
const activity = new Map<number, number>()
const crossed = new Set<number>()
let crossedInWindow = 0
const series: any[] = []
const t0 = performance.now()
let minPop = Infinity
let fires = 0

for (let i = 1; i <= ticks; i++) {
  w.step()
  if (LIGHTS && i % 9000 === 0) {
    const x = 60 + ((i * 7919) % (w.width - 120))
    const y = w.minY + 40 + ((i * 104729) % (w.height - w.minY - 80))
    if (!w.isWater(x, y)) w.intervene({ kind: lightN++ % 2 === 0 ? 'food_rain' : 'light', x, y, by: 'lab' } as never)
  }
  if (DIAG) for (const c of w.creatures) if (!who.has(c.id)) who.set(c.id, { g: c.genome.body[G.diet] > 0.6 ? 'acq' : c.genome.body[G.sweet] > 0.6 ? 'fru' : 'bru', nc: c.newcomer !== undefined })
  for (const e of w.drainEvents().events) {
    if (DIAG && e.t === 'death') {
      const k = who.get(e.id)
      if (k) deaths[`${k.g}${k.nc ? '*' : ''}:${e.cause}`] = (deaths[`${k.g}${k.nc ? '*' : ''}:${e.cause}`] ?? 0) + 1
    }
    if (e.t === 'fire') fires++
    if (e.t === 'predbirth') predBirths++
    if (e.t === 'rescue') rescues++
    if (e.t === 'birth' && e.parents) {
      if (e.parents[0] === e.parents[1]) clonal++
      else sexual++
    }
  }
  // attività: un campione al minuto simulato
  if (i % (CONFIG.TICKS_PER_SECOND * 60) === 0) {
    for (const s of w.speciesList()) {
      if (s.count <= 0) continue
      const a = (activity.get(s.id) ?? 0) + s.count
      activity.set(s.id, a)
      if (a >= ACT_THRESHOLD && !crossed.has(s.id)) crossed.add(s.id), crossedInWindow++
    }
    minPop = Math.min(minPop, w.creatures.length)
  }
  if (i % SAMPLE === 0) {
    const n = w.creatures.length || 1
    let land = 0
    let water = 0
    let grazer = 0
    let fruit = 0
    for (const c of w.creatures) {
      const d = c.genome.body[G.diet]
      if (d < 0.35) {
        land++
        if (c.genome.body[G.sweet] >= 0.5) fruit++
        else grazer++
      } else if (d > 0.65) water++
    }
    // P6: parti del corpo presenti e "forme" (combinazioni di parti) con almeno il 5% della popolazione
    let armor = 0
    let pouch = 0
    let camo = 0
    let spines = 0
    const forms = new Map<string, number>()
    for (const c of w.creatures) {
      const t = c.traits
      if (t.armor > 0) armor++
      if (t.pouch > 0) pouch++
      if (t.camo > 0) camo++
      if (t.spines > 0) spines++
      const key = `${t.legs > 0 ? 'L' : '-'}${t.fins > 0 ? 'F' : '-'}${t.antennae ? 'A' : '-'}${t.armor > 0 ? 'R' : '-'}${t.pouch > 0 ? 'P' : '-'}${t.camo > 0 ? 'C' : '-'}`
      forms.set(key, (forms.get(key) ?? 0) + 1)
    }
    const formsN = [...forms.values()].filter((k) => k / n >= 0.05).length
    // golosità dei terrestri in 5 fasce: se la nicchia delle bacche "sfuma" in generalisti si vede qui
    const sweetHist = [0, 0, 0, 0, 0]
    for (const c of w.creatures) if (c.genome.body[G.diet] < 0.35) sweetHist[Math.min(4, Math.floor(c.genome.body[G.sweet] * 5))]++
    // nicchie occupate: erbivori, mangiatori di bacche, acquatici con almeno il 10% ciascuna
    const niches = [grazer, fruit, water].filter((k) => k / n >= 0.1).length
    const v = w.veg
    let green = 0
    let shrub = 0
    let paths = 0
    let landCells = 0
    if (v) for (let k = 0; k < v.size; k++) if (v.kind[k] === 0) landCells++, (green += v.green[k]), (shrub += v.shrub[k] > 0.2 ? 1 : 0), (paths += v.wear[k] > 0.3 ? 1 : 0)
    const alive = w.speciesList().filter((s) => s.count > 0)
    const active = alive.filter((s) => (activity.get(s.id) ?? 0) >= ACT_THRESHOLD)
    const m = w.collectMetrics()
    if (DIAG) {
      console.error(`h ${Math.round((i / CONFIG.TICKS_PER_SECOND / 3600) * 10) / 10} pop ${n} fru ${fruit} bru ${grazer} acq ${water} pred ${m.predators ?? 0} geni ${JSON.stringify(m.predGenes ?? [])} | ${Object.entries(deaths).sort((a, b) => b[1] - a[1]).map(([a, b]) => `${a} ${b}`).join(', ')}`)
      for (const k in deaths) delete deaths[k]
    }
    series.push({
      h: Math.round((i / CONFIG.TICKS_PER_SECOND / 3600) * 10) / 10,
      pop: w.creatures.length,
      species: alive.length,
      houses5: [...w.houses.values()].filter((h) => h.count >= 5).length,
      landShare: Math.round((land / n) * 100) / 100,
      waterShare: Math.round((water / n) * 100) / 100,
      niches,
      fruitShare: Math.round((fruit / n) * 100) / 100,
      grazerShare: Math.round((grazer / n) * 100) / 100,
      sweetHist,
      armorShare: Math.round((armor / n) * 100) / 100,
      pouchShare: Math.round((pouch / n) * 100) / 100,
      camoShare: Math.round((camo / n) * 100) / 100,
      spinesShare: Math.round((spines / n) * 100) / 100,
      predators: m.predators ?? 0,
      predHits: m.predHits ?? 0,
      predKills: m.predKills ?? 0,
      predBirths,
      predGenes: m.predGenes ?? null,
      rescues,
      superstition: m.superstition?.index ?? null,
      neurons: m.neuronsActive ?? 14,
      leaders: m.leaders ?? 0,
      prestigeMax: m.prestigeMax ?? 0,
      wallStones: m.wallStones ?? 0,
      places: m.places ?? 0,
      plants: m.plants ?? 0,
      plantSpecies: m.plantSpecies ?? 0,
      plantFruitShare: m.plantFruitShare ?? 0,
      plantDefense: m.plantDefense ?? 0,
      plantWaterShare: m.plantWaterShare ?? 0,
      formsGen: m.forms?.n ?? 0,
      formTop: m.forms?.top ?? '',
      memorials: m.memorials ?? 0,
      cults: m.cults ?? 0,
      items: w.items.length,
      // F3: catena alimentare
      meatMean: !EXP.meat ? 0 : Math.round((w.creatures.reduce((k, c) => k + c.genome.body[G.meat], 0) / n) * 1000) / 1000,
      carnShare: !EXP.meat ? 0 : Math.round((w.creatures.filter((c) => c.genome.body[G.meat] > 0.6).length / n) * 100) / 100,
      omniShare: !EXP.meat ? 0 : Math.round((w.creatures.filter((c) => c.genome.body[G.meat] > 0.2 && c.genome.body[G.meat] <= 0.6).length / n) * 100) / 100,
      kills: w.totalKills,
      // F4: cervello aperto
      extNeurons: Math.round((w.creatures.reduce((k, c) => k + (c.genome.ext?.length ?? 0), 0) / n) * 100) / 100,
      extNeuronsMax: w.creatures.reduce((k, c) => Math.max(k, c.genome.ext?.length ?? 0), 0),
      extConns: Math.round((w.creatures.reduce((k, c) => k + (c.genome.ext ? c.genome.ext.reduce((q, x) => q + x.in.length + x.out.length, 0) : 0), 0) / n) * 100) / 100,
      scavenged: w.totalScavenged,
      dialectJS: m.dialectJS ?? 0,
      imitations: m.imitations ?? 0,
      lights: m.superstition?.lights ?? [0, 0],
      forms: formsN,
      vegGreen: landCells ? Math.round((green / landCells) * 100) / 100 : 0,
      vegShrub: landCells ? Math.round((shrub / landCells) * 100) / 100 : 0,
      vegPaths: landCells ? Math.round((paths / landCells) * 100) / 100 : 0,
      fires,
      sexualShare: sexual + clonal ? Math.round((sexual / (sexual + clonal)) * 100) / 100 : 0,
      diversity: m.diversity,
      D: active.length,
      Anew: crossedInWindow,
      Abar: active.length ? Math.round(active.reduce((s, x) => s + (activity.get(x.id) ?? 0), 0) / active.length) : 0,
    })
    crossedInWindow = 0
    // A13: nelle corse lunghe un punto di controllo ogni giorno simulato (file .part), per leggere l'andamento senza aspettare la fine
    if (Number(hoursS) > 48 && i % (CONFIG.TICKS_PER_SECOND * 3600 * 24) === 0) writeFileSync(out + '.part', JSON.stringify({ variant, seed, wallS: Math.round((performance.now() - t0) / 1000), minPop, series }))
  }
}

const last = series.slice(-Math.max(1, Math.floor(series.length / 3))) // ultimo terzo della corsa
const mean = (k: string) => Math.round((last.reduce((s, x) => s + x[k], 0) / last.length) * 100) / 100
const summary = {
  variant,
  exp: { ...EXP },
  seed,
  hours: Number(hoursS),
  meatMean: mean('meatMean'),
  extNeurons: mean('extNeurons'),
  extNeuronsMax: series.reduce((k, x) => Math.max(k, x.extNeuronsMax ?? 0), 0),
  extConns: mean('extConns'),
  carnShare: mean('carnShare'),
  omniShare: mean('omniShare'),
  kills: series.length ? series[series.length - 1].kills : 0,
  scavenged: series.length ? series[series.length - 1].scavenged : 0,
  wallS: Math.round((performance.now() - t0) / 1000),
  msPerTick: Math.round(((performance.now() - t0) / ticks) * 1000) / 1000,
  minPop,
  // medie sull'ultimo terzo: il mondo a regime, non l'avvio
  pop: mean('pop'),
  species: mean('species'),
  houses5: mean('houses5'),
  landShare: mean('landShare'),
  waterShare: mean('waterShare'),
  bimodalShare: Math.round((last.filter((x) => x.landShare >= 0.15 && x.waterShare >= 0.15).length / last.length) * 100) / 100,
  sexualShare: series.at(-1)?.sexualShare ?? 0,
  diversity: mean('diversity'),
  niches: mean('niches'),
  armorShare: mean('armorShare'),
  pouchShare: mean('pouchShare'),
  camoShare: mean('camoShare'),
  spinesShare: mean('spinesShare'),
  predators: mean('predators'),
  predHits: series.reduce((s, x) => s + x.predHits, 0),
  predKills: series.reduce((s, x) => s + x.predKills, 0),
  predBirths: series.at(-1)?.predBirths ?? 0, // cumulativo nella serie
  rescues: series.at(-1)?.rescues ?? 0,
  superstition: series.at(-1)?.superstition ?? null,
  neurons: mean('neurons'),
  leaders: mean('leaders'),
  wallStones: mean('wallStones'),
  places: mean('places'),
  plants: mean('plants'),
  plantSpecies: mean('plantSpecies'),
  plantFruitShare: mean('plantFruitShare'),
  plantDefense: mean('plantDefense'),
  plantWaterShare: mean('plantWaterShare'),
  formsGen: mean('formsGen'),
  formsGenMax: Math.max(...series.map((x) => x.formsGen)),
  formTopLast: series.at(-1)?.formTop ?? '',
  placesMax: Math.max(...series.map((x) => x.places)),
  cults: mean('cults'),
  cultsMax: Math.max(...series.map((x) => x.cults)),
  wallStonesMax: Math.max(...series.map((x) => x.wallStones)),
  items: mean('items'),
  leadersMax: Math.max(...series.map((x) => x.leaders)),
  dialectJS: mean('dialectJS'),
  imitations: series.reduce((s, x) => s + x.imitations, 0),
  forms: mean('forms'),
  formsMax: Math.max(...series.map((x) => x.forms)),
  niches3Share: Math.round((last.filter((x) => x.niches >= 3).length / last.length) * 100) / 100,
  grazerShare: mean('grazerShare'),
  fruitShare: mean('fruitShare'),
  vegGreen: mean('vegGreen'),
  vegShrub: mean('vegShrub'),
  vegPaths: mean('vegPaths'),
  fires,
  D: mean('D'),
  AnewTotal: crossed.size,
  Abar: mean('Abar'),
}
writeFileSync(out, JSON.stringify({ summary, series }, null, 1))
console.log(JSON.stringify(summary))
