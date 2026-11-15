import { CONFIG } from './config.js'
import { EXP } from './experiments.js'
import { GENE_INDEX as G } from './genome.js'
import { decodeMorph } from './morph.js'

/**
 * Dal genoma al corpo: ogni tratto ha un vantaggio e un costo.
 * È qui che nasce la pressione selettiva: nessun tratto è gratis.
 */
export interface Traits {
  radius: number
  maxEnergy: number
  eyes: number // 1..3
  legs: number // 0..8
  fins: number // 0..1
  antennae: boolean
  glow: number // 0..1
  /** massa: più grossi = più inerzia, più lenti ad accelerare e a girare */
  mass: number
  /** spinta massima a terra (zampe) e in acqua (pinne), per tick */
  landPower: number
  waterPower: number
  /** capacità di sterzare (zampe a terra, pinne in acqua) */
  landTurn: number
  waterTurn: number
  vision: number
  hearing: number
  /** energia consumata per tick da fermi */
  basalCost: number
  /** P6 (EXP.body): parti modulari, 0 = assente */
  armor: number
  pouch: number
  camo: number
  spines: number
  /** P6c: firma della forma (moduli attivi), solo con EXP.bodyGen */
  form?: string
}

/** una parte esiste sopra 0.5 e cresce fino a 1 */
const part = (v: number) => (EXP.body && v > 0.5 ? (v - 0.5) * 2 : 0)

export function deriveTraits(body: Float64Array, morph?: Float64Array): Traits {
  if (EXP.bodyGen && morph) return deriveTraitsGen(body, morph)
  const size = body[G.size]
  const eyes = 1 + Math.min(2, Math.floor(body[G.eyes] * 3))
  const legs = Math.min(8, Math.floor(body[G.legs] * 9))
  const fins = body[G.fins] < 0.25 ? 0 : (body[G.fins] - 0.25) / 0.75
  const antennae = body[G.antennae] > 0.5
  const glow = body[G.glow]
  const eyeSize = body[G.eyeSize]
  const armor = part(body[G.armor])
  const pouch = part(body[G.pouch])
  const camo = part(body[G.camo])
  const spines = part(body[G.spines])

  const radius = 7 + size * 9
  const bulk = 1 + size * 0.8 // i grossi sono più lenti

  // P6: corazza e sacca pesano; la corazza frena
  const mass = bulk + armor * 0.5 + pouch * 0.4 + spines * 0.3
  // senza zampe si rotola/striscia; le pinne grandi impacciano a terra
  const landPower = (0.32 + legs * 0.12) * (1 - fins * 0.3) * (1 - armor * 0.2) * CONFIG.BASE_POWER
  // senza pinne si galleggia e si annaspa
  const waterPower = (0.06 + fins * 0.42) * (1 - armor * 0.2) * CONFIG.BASE_POWER
  const landTurn = 0.1 + Math.min(legs, 6) * 0.025
  const waterTurn = 0.06 + fins * 0.16
  const vision = 50 + eyes * 22 + eyeSize * 70
  const hearing = antennae ? 190 : 80

  const basalCost =
    0.012 +
    size * 0.018 +
    legs * 0.0028 +
    fins * 0.01 +
    eyes * 0.004 +
    eyeSize * 0.006 +
    (antennae ? 0.007 : 0) +
    glow * 0.006 +
    armor * 0.012 +
    pouch * 0.014 +
    camo * 0.004 +
    spines * 0.01

  return {
    radius,
    maxEnergy: (60 + size * 90) * (1 + pouch * 0.45),
    eyes,
    legs,
    fins,
    antennae,
    glow,
    mass,
    landPower,
    waterPower,
    landTurn,
    waterTurn,
    vision,
    hearing,
    basalCost,
    armor,
    pouch,
    camo,
    spines,
  }
}


/** P6c: tratti dal programma di sviluppo. Taglia, colore e mimetismo restano geni classici. */
function deriveTraitsGen(body: Float64Array, morph: Float64Array): Traits {
  const size = body[G.size]
  const M = decodeMorph(morph)
  const camo = part(body[G.camo])
  const radius = 7 + size * 9
  const bulk = 1 + size * 0.8
  const mass = bulk * M.massMul
  return {
    radius,
    maxEnergy: (60 + size * 90) * (1 + M.pouch * 0.45),
    eyes: M.eyeCount,
    legs: M.legCount,
    fins: M.finAmount,
    antennae: M.antennae > 0,
    glow: M.glow,
    mass,
    landPower: M.landPower * CONFIG.BASE_POWER,
    waterPower: M.waterPower * CONFIG.BASE_POWER,
    landTurn: M.landTurn,
    waterTurn: M.waterTurn,
    vision: M.vision,
    hearing: M.hearing,
    basalCost: 0.012 + size * 0.018 + M.basalAdd + camo * 0.004,
    armor: M.armor,
    pouch: M.pouch,
    camo,
    spines: M.spines,
    form: M.signature,
  }
}
