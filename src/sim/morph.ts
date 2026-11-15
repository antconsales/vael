/**
 * P6c — Corpo generativo (solo con EXP.bodyGen).
 *
 * Al posto delle manopole, un programma di sviluppo: fino a MAX_MODULES moduli, ognuno con 8 numeri in [0,1]:
 *   active  (>0.5 esiste), type (segmento del tronco, zampa, pinna, antenna, placca, aculeo, sacca, occhio, luce),
 *   parent  (a quale modulo è attaccato; i segmenti del tronco si attaccano in catena), anchor (dove lungo il bordo),
 *   length, width, angle (di riposo), phase (ritmo del passo, per le zampe).
 * La mutazione cambia numeri, duplica moduli (con attacco speculare: la simmetria nasce dal riuso), ne accende
 * e spegne. Il resto del mondo legge il FENOTIPO (Morph) calcolato qui: spinta, sterzo, vista, udito, difese,
 * massa e costi. Nessun modulo è gratis.
 */
import type { Rng } from './rng.js'
import { GENE_INDEX as G } from './genome.js'
import { EXP } from './experiments.js'

export const MOD_TYPES = ['trunk', 'leg', 'fin', 'antenna', 'plate', 'spine', 'pouch', 'eye', 'light'] as const
export type ModType = (typeof MOD_TYPES)[number]
export const MT = Object.fromEntries(MOD_TYPES.map((t, i) => [t, i])) as Record<ModType, number>
export const MOD_FIELDS = 8
export const MAX_MODULES = 12
export const MORPH_GENES = MAX_MODULES * MOD_FIELDS
const F = { active: 0, type: 1, parent: 2, anchor: 3, length: 4, width: 5, angle: 6, phase: 7 }

export interface Module {
  i: number
  type: number
  parent: number
  anchor: number
  length: number
  width: number
  angle: number
  phase: number
}

/** fenotipo: ciò che fisica, costi e disegno leggono */
export interface Morph {
  modules: Module[]
  segments: number
  legs: Module[]
  fins: Module[]
  eyes: Module[]
  antennae: number
  armor: number
  spines: number
  pouch: number
  glow: number
  /** per le vecchie manopole (disegno e distanza): numero di zampe, pinne 0..1, occhi 1..3 */
  legCount: number
  finAmount: number
  eyeCount: number
  eyeSize: number
  /** valori assoluti letti dal fenotipo (senza BASE_POWER) */
  massMul: number
  landPower: number
  waterPower: number
  landTurn: number
  waterTurn: number
  vision: number
  hearing: number
  /** costo basale aggiunto dai moduli */
  basalAdd: number
  /** firma della forma, per contare le forme distinte */
  signature: string
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const typeOf = (v: number) => Math.min(MOD_TYPES.length - 1, Math.floor(v * MOD_TYPES.length))

export function decodeMorph(g: ArrayLike<number>): Morph {
  const modules: Module[] = []
  for (let i = 0; i < MAX_MODULES; i++) {
    const o = i * MOD_FIELDS
    if (g[o + F.active] <= 0.5) continue
    modules.push({ i, type: typeOf(g[o + F.type]), parent: Math.floor(g[o + F.parent] * MAX_MODULES) % MAX_MODULES, anchor: g[o + F.anchor], length: g[o + F.length], width: g[o + F.width], angle: g[o + F.angle], phase: g[o + F.phase] })
  }
  const of = (t: number) => modules.filter((m) => m.type === t)
  const trunks = of(MT.trunk)
  const legs = of(MT.leg)
  const fins = of(MT.fin)
  const eyes = of(MT.eye)
  const segments = 1 + Math.min(3, trunks.length)
  const sum = (ms: Module[], f: (m: Module) => number) => ms.reduce((a, m) => a + f(m), 0)
  // tronco più lungo: più massa, più scia in acqua ma più attrito a terra
  const bodyLen = 1 + 0.35 * (segments - 1)
  // zampe: la spinta cresce con numero e lunghezza, la stabilità con il numero; poche zampe lunghe = passo lungo e sterzo lento
  const legLen = legs.length ? sum(legs, (m) => m.length) / legs.length : 0
  const stability = legs.length ? Math.min(1, 0.5 + 0.12 * legs.length) : 0.6
  const landPower = (0.32 + sum(legs, (m) => 0.06 + 0.14 * m.length * (0.6 + 0.8 * m.width))) * stability
  // zampe più lunghe della media (0.45) sterzano peggio, più corte meglio
  const landTurn = (0.1 + Math.min(legs.length, 6) * 0.025) * (1 - 0.35 * (legLen - 0.45)) * (1 - 0.15 * (segments - 1))
  // pinne e code: superficie in acqua; impacciano a terra
  const finArea = sum(fins, (m) => 0.05 + 0.95 * m.length * m.width)
  const waterPower = (0.06 + 0.5 * Math.min(2.2, finArea)) * (1 + 0.15 * (segments - 1)) * (1 - 0.02 * legs.length)
  const waterTurn = 0.06 + 0.15 * Math.min(2.5, finArea)
  // occhi: numero e taglia; davanti (anchor < 0.3) vedono più lontano, ai lati più largo (udito del movimento)
  const eyeCount = Math.max(1, Math.min(3, eyes.length || 1))
  const eyeSize = eyes.length ? sum(eyes, (m) => m.width) / eyes.length : 0.4
  const front = eyes.filter((m) => m.anchor < 0.12).length
  const vision = (50 + eyeCount * 22 + eyeSize * 70) * (1 + 0.05 * front)
  const antennae = of(MT.antenna).length
  const hearing = antennae ? 190 + 40 * Math.min(1, sum(of(MT.antenna), (m) => m.length) / 2) : 80
  const armor = Math.min(1, sum(of(MT.plate), (m) => 0.35 * m.width + 0.15 * m.length))
  const spines = Math.min(1, sum(of(MT.spine), (m) => 0.3 * m.length + 0.1 * m.width))
  const pouch = Math.min(1, sum(of(MT.pouch), (m) => 0.5 * m.width + 0.2 * m.length))
  const glow = Math.min(1, sum(of(MT.light), (m) => 0.35 + 0.3 * m.width))
  // massa e costi: ogni modulo pesa e consuma secondo lunghezza × spessore
  const massMul = bodyLen * (1 + sum(modules, (m) => 0.008 + 0.03 * m.length * m.width)) + armor * 0.5 + pouch * 0.4 + spines * 0.3
  const basalAdd = (sum(modules, (m) => 0.0015 + 0.004 * m.length * m.width) + eyeCount * 0.003 + armor * 0.012 + pouch * 0.014 + spines * 0.01 + glow * 0.006) * EXP.morphCost
  const sig = `S${segments}L${legs.length}${legLen > 0.6 ? 'l' : legLen < 0.3 && legs.length ? 's' : ''}F${fins.length}A${antennae}E${eyeCount}${armor > 0.2 ? 'P' : ''}${spines > 0.2 ? 'Q' : ''}${pouch > 0.2 ? 'B' : ''}${glow > 0.2 ? 'G' : ''}`
  return {
    modules,
    segments,
    legs,
    fins,
    eyes,
    antennae,
    armor,
    spines,
    pouch,
    glow,
    legCount: legs.length,
    finAmount: Math.min(1, finArea / 1.5),
    eyeCount,
    eyeSize,
    massMul,
    landPower: landPower * (1 - 0.15 * Math.min(1, finArea)) * (1 - 0.2 * armor),
    waterPower: waterPower * (1 - 0.2 * armor),
    landTurn,
    waterTurn,
    vision,
    hearing,
    basalAdd,
    signature: sig,
  }
}

/** Un modulo scritto nel genoma (geni grezzi in [0,1]). */
function setModule(g: Float64Array, i: number, type: number, parent: number, anchor: number, length: number, width: number, angle: number, phase: number): void {
  const o = i * MOD_FIELDS
  g[o + F.active] = 0.9
  g[o + F.type] = (type + 0.5) / MOD_TYPES.length
  g[o + F.parent] = (parent + 0.5) / MAX_MODULES
  g[o + F.anchor] = anchor
  g[o + F.length] = length
  g[o + F.width] = width
  g[o + F.angle] = angle
  g[o + F.phase] = phase
}

/**
 * Traduzione del corpo a manopole di oggi in un programma di sviluppo: zampe a coppie speculari, pinne,
 * antenne, occhi, parti. Così i fondatori e i salvataggi iniziano da un corpo noto, e da lì tutto può cambiare.
 */
export function morphFromClassic(body: ArrayLike<number>): Float64Array {
  const g = new Float64Array(MORPH_GENES)
  for (let i = 0; i < MORPH_GENES; i++) g[i] = (i % MOD_FIELDS === F.active ? 0.15 : 0.5) // slot spenti, campi neutri
  let slot = 0
  const legs = Math.min(8, Math.floor(body[G.legs] * 9))
  const pairs = Math.ceil(legs / 2)
  for (let k = 0; k < pairs && slot < MAX_MODULES - 3; k++) {
    const t = pairs === 1 ? 0.5 : 0.25 + (k / (pairs - 1)) * 0.5
    setModule(g, slot++, MT.leg, 0, t, 0.45, 0.4, 0.75, (k % 2) * 0.5)
    if (slot < MAX_MODULES - 3 && (k * 2 + 1 < legs)) setModule(g, slot++, MT.leg, 0, 1 - t, 0.45, 0.4, 0.25, ((k + 1) % 2) * 0.5)
  }
  const fins = body[G.fins] < 0.25 ? 0 : (body[G.fins] - 0.25) / 0.75
  if (fins > 0 && slot < MAX_MODULES - 2) setModule(g, slot++, MT.fin, 0, 0.9, 0.25 + 0.7 * fins, 0.35 + 0.6 * fins, 0.5, 0)
  if (body[G.antennae] > 0.5 && slot < MAX_MODULES - 2) setModule(g, slot++, MT.antenna, 0, 0.12, 0.6, 0.2, 0.3, 0)
  const eyes = 1 + Math.min(2, Math.floor(body[G.eyes] * 3))
  for (let k = 0; k < eyes && slot < MAX_MODULES - 1; k++) setModule(g, slot++, MT.eye, 0, 0.15 + 0.1 * k, 0.3, body[G.eyeSize], 0.5, 0)
  const part = (v: number) => (v > 0.5 ? (v - 0.5) * 2 : 0)
  if (part(body[G.armor]) > 0 && slot < MAX_MODULES) setModule(g, slot++, MT.plate, 0, 0.5, 0.5, Math.min(1, part(body[G.armor]) * 1.5), 0.5, 0)
  if (part(body[G.spines]) > 0 && slot < MAX_MODULES) setModule(g, slot++, MT.spine, 0, 0.5, Math.min(1, part(body[G.spines]) * 2), 0.3, 0.5, 0)
  if (part(body[G.pouch]) > 0 && slot < MAX_MODULES) setModule(g, slot++, MT.pouch, 0, 0.7, 0.4, Math.min(1, part(body[G.pouch]) * 1.5), 0.5, 0)
  if (body[G.glow] > 0.3 && slot < MAX_MODULES) setModule(g, slot++, MT.light, 0, 0.4, 0.3, body[G.glow], 0.5, 0)
  return g
}

/**
 * Mutazione strutturale: quasi sempre un numero cambia un po'; di rado un modulo si duplica in uno slot
 * libero con attacco speculare, oppure si accende o si spegne, oppure cambia attacco. Tutto dall'RNG del mondo.
 */
export function mutateMorph(rng: Rng, g: Float64Array, rate: number, sigma: number): void {
  for (let i = 0; i < MORPH_GENES; i++) {
    if (!rng.chance(rate)) continue
    const f = i % MOD_FIELDS
    if (f === F.active) {
      // accendere o spegnere è raro e netto
      if (rng.chance(0.15 * EXP.morphStruct)) g[i] = g[i] > 0.5 ? 0.2 : 0.8
    } else if (f === F.type || f === F.parent) {
      if (rng.chance(0.1 * EXP.morphStruct)) g[i] = rng.next()
    } else g[i] = clamp01(g[i] + rng.gauss() * sigma)
  }
  // duplicazione con simmetria: un modulo attivo copiato in uno slot spento, specchiato sull'attacco
  if (rng.chance(rate * 1.5 * EXP.morphStruct)) {
    const active: number[] = []
    const free: number[] = []
    for (let i = 0; i < MAX_MODULES; i++) (g[i * MOD_FIELDS + F.active] > 0.5 ? active : free).push(i)
    if (active.length && free.length) {
      const src = active[rng.int(0, active.length - 1)] * MOD_FIELDS
      const dst = free[rng.int(0, free.length - 1)] * MOD_FIELDS
      for (let k = 0; k < MOD_FIELDS; k++) g[dst + k] = g[src + k]
      g[dst + F.anchor] = 1 - g[src + F.anchor]
      g[dst + F.angle] = 1 - g[src + F.angle]
      g[dst + F.phase] = clamp01(g[src + F.phase] + 0.5) % 1
    }
  }
}

/** Distanza fra due programmi di sviluppo (0..1): moduli presenti in uno e non nell'altro pesano di più. */
export function morphDistance(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < MAX_MODULES; i++) {
    const o = i * MOD_FIELDS
    const aa = a[o + F.active] > 0.5
    const ba = b[o + F.active] > 0.5
    if (aa !== ba) sum += 1
    else if (aa) {
      let d = 0
      for (let k = 1; k < MOD_FIELDS; k++) d += Math.abs(a[o + k] - b[o + k])
      sum += d / (MOD_FIELDS - 1)
    }
  }
  return sum / MAX_MODULES
}
