import { readFileSync } from 'node:fs'
import type { Experiments } from '../src/sim/experiments.js'

/** A12: l'insieme congelato del lancio, letto dal file versionato (la stessa fonte che userà la genesi) */
const LAUNCH = JSON.parse(readFileSync(new URL('./launch.exp.json', import.meta.url), 'utf8')) as Partial<Experiments>

/** Varianti degli esperimenti per il laboratorio */
const W31 = { budding: 'fallback', mating: 'estrus', freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, assortEco: true, foundersFile: process.env.VAEL_FOUNDERS ?? '', yield: 'convex', dietBase: 0.15, tasteMin: 0.7, dietMate: 0.2, berryEnergy: 2.2, vegWarm: 60 } as const

export const VARIANTS: Record<string, Partial<Experiments>> = {
  base: {},
  /** A12/A13: esattamente launch.exp.json; VAEL_FOUNDERS, se presente, sostituisce il file dei fondatori */
  launch: { ...LAUNCH, ...(process.env.VAEL_FOUNDERS ? { foundersFile: process.env.VAEL_FOUNDERS } : {}) },
  e1off: { budding: 'off' },
  e1costly: { budding: 'costly' },
  e2islands: { islands: 4 },
  e3linear: { yield: 'linear' },
  e4water: { waterCost: 0.03 },
  e5freq: { freqDep: 1.5 },
  combo: { budding: 'costly', islands: 4, yield: 'linear', freqDep: 1.5 },
  // P1: accoppiamento riparato
  estrus: { mating: 'estrus' },
  estrusOff: { mating: 'estrus', budding: 'off' },
  comboEstrus: { budding: 'costly', islands: 4, yield: 'linear', freqDep: 1.5, mating: 'estrus' },
  fallbackOnly: { budding: 'fallback', mating: 'estrus' },
  comboFallback: { budding: 'fallback', islands: 4, yield: 'linear', freqDep: 1.5, mating: 'estrus' },
  comboFallbackLong: { budding: 'fallback', islands: 4, yield: 'linear', freqDep: 1.5, mating: 'estrus', lonelyTicks: 1200 },
  // P1b: con il sesso servono selezione divergente (resa convessa) e isolamento riproduttivo più forte
  sexConvex: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5 },
  sexConvexAssort: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, dietMate: 0.15 },
  sexLinearAssort: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, yield: 'linear', dietMate: 0.15 },
  // base del lancio fino a P4 (combo + P1), e la stessa con l'accoppiamento meno caro
  launchBase: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5 },
  launchBaseCheap: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, mateCost: 0.18 },
  // P4+P5: ecologia viva sopra la base del lancio
  eco: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true },
  ecoConvex: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true },
  ecoCheap: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18 },
  ecoCheapConvex: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18 },
  ecoSharp: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, dietBase: 0.1, berryMild: true },
  ecoSharpLin: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18, dietBase: 0.05, berryMild: true },
  ecoTaste: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true },
  ecoTasteConvex: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true },
  ecoTasteSharp: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, dietBase: 0.15 },
  ecoD: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true },
  ecoDConvex: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true },
  ecoDSharp: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, dietBase: 0.15 },
  ecoA: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, assortEco: true },
  ecoALin: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, assortEco: true },
  ecoATight: { budding: 'fallback', mating: 'estrus', islands: 4, freqDep: 1.5, ecology: true, mateCost: 0.18, taste: true, berryMild: true, densityBud: true, assortEco: true, dietMate: 0.2 },
  eco300: { budding: 'fallback', mating: 'estrus', islands: 4, yield: 'linear', freqDep: 1.5, ecology: true, mateCost: 0.18, popMax: 300 },
  comboEstrusLong: { budding: 'costly', islands: 4, yield: 'linear', freqDep: 1.5, mating: 'estrus', estrusTicks: 240, courtReach: 40 },
  // dopo sweep1: la migliore (#31) + vegetazione matura alla genesi, e varianti contro l'effetto Allee dei frugivori
  w31: { ...W31 },
  w31nd: { ...W31, densityBud: false },
  w31nm: { ...W31, dietMate: 0, assortEco: false },
  w31b3: { ...W31, berryEnergy: 3 },
  w31all: { ...W31, densityBud: false, dietMate: 0, assortEco: false, berryEnergy: 3 },
  // 9/11: nicchia delle bacche esclusiva (bacche indigeste per i non golosi), boschetti, scorta, fame che abbassa il gusto
  nicheA: { ...W31, berryShare: 0.4, berryToxic: 0.6, hungerTaste: true, berryLife: 3, berryGrove: true },
  nicheA35: { ...W31, berryShare: 0.35, berryToxic: 0.6, hungerTaste: true, berryLife: 3, berryGrove: true },
  nicheAtox4: { ...W31, berryShare: 0.4, berryToxic: 0.4, hungerTaste: true, berryLife: 3, berryGrove: true },
  nicheAplain: { ...W31, berryShare: 0.4, berryToxic: 0.6 },
  nicheAplain35: { ...W31, berryShare: 0.35, berryToxic: 0.6 },
  nicheAplain45: { ...W31, berryShare: 0.45, berryToxic: 0.6 },
  // 9/11 sera: inverno meno duro per le bacche e siccità più miti e distanziate (contro i crolli di tutta la terra)
  nicheW: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75 },
  nicheC: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3 },
  // base candidata del lancio per P4-P5, e la stessa con popolazione fino a 300
  nicheC300: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, popMax: 300 },
  // P6: corpo modulare sopra la base nicheC
  bodyC: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true },
  // P6b: predatori che evolvono e prede che si difendono, sopra bodyC
  predC: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true },
  predR: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true },
  bodyR: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, shrubRefuge: true },
  // bacche più numerose e meno ricche: pasti dei frugivori più frequenti, meno varianza (contro la fragilità della nicchia)
  bodyV: { ...W31, berryShare: 0.5, berryEnergy: 1.6, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true },
  // candidata finale di P6+P6b: parti, predatori che evolvono, rifugio nei cespugli, ricolonizzazione
  finalA: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, nicheRescue: 4 },
  finalB: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, nicheRescue: 8 },
  finalC: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, nicheRescue: 8 },
  // cespugli come copertura vera (ogni macchia nasconde) e meno Ombre
  finalD: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8 },
  finalD300: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, popMax: 300 },
  // 8.4: finalD con il cervello v7
  finalE: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true },
  // 8.6a: muri e usura degli oggetti sopra finalE
  finalF: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02 },
  // 8.6b: memoria e luoghi sopra finalF
  finalG: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true },
  // P5b: piante vive sopra finalG
  finalH: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true },
  // P6c: corpo generativo sopra finalH
  finalI: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, bodyGen: true },
  // stagioni meno estreme: contro i crolli 140 -> 13 della settimana
  finalJ: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5 },
  // A9: isolare la fragilità delle nicchie con il corpo generativo (tutte con stagioni dimezzate)
  genK: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true },
  genKnostruct: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true, morphStruct: 0 },
  genKcheap: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true, morphCost: 0.4 },
  /** usura degli oggetti più forte (0.02 era troppo debole): da provare con il corpo generativo */
  genKwear: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.06, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true },
  /** mutazioni strutturali ridotte: il mezzo fra forme che emergono (genK) e nicchie stabili (genKnostruct) */
  genKs25: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true, morphStruct: 0.25 },
  genKs50: { ...W31, berryShare: 0.4, berryToxic: 0.6, berryWinter: 0.75, droughtFood: 0.7, eventGapDays: 3, body: true, predEvo: true, shrubRefuge: true, refugeMin: 0.25, predCap: 6, nicheRescue: 8, brainV7: true, walls: true, itemWear: 0.02, memory: true, plants: true, seasonAmp: 0.5, bodyGen: true, morphStruct: 0.5 },
  nicheAplain38: { ...W31, berryShare: 0.38, berryToxic: 0.6 },
  nicheAplain42: { ...W31, berryShare: 0.42, berryToxic: 0.6 },
}
