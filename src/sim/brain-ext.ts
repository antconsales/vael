/**
 * F4 — Cervello aperto: l'estensione che cresce sopra il nucleo v7 (vedi docs/CERVELLO.md).
 *
 * Il nucleo resta a forma fissa. L'estensione è una lista di neuroni senza numero massimo, con connessioni sparse:
 * leggono i sensi, i neuroni del nucleo e gli altri neuroni dell'estensione (questi al tick precedente, quindi i cicli
 * sono permessi e la rete ha memoria), e scrivono sulle uscite del corpo sommandosi al nucleo. Ogni connessione può
 * essere plastica: cambia in vita secondo una regola a tre fattori (attività insieme, poi premio o dolore).
 *
 * Questo modulo è puro: non conosce il mondo. Il genoma (`ExtGenome`) è dati semplici e si salva com'è.
 */
import type { Rng } from './rng.js'

/** da dove legge una connessione: un senso (0..), un neurone del nucleo (CORE_BASE + h), un neurone dell'estensione (EXT_BASE + id) */
export const CORE_BASE = 1000
export const EXT_BASE = 2000

export interface ExtConn {
  src: number
  w: number
  /** plasticità: 0 = fissa; altrimenti quanto il peso cambia in vita (può essere negativa: anti-hebbiana) */
  eta: number
}
export interface ExtOut {
  /** indice dell'uscita del corpo */
  o: number
  w: number
}
export interface ExtNeuron {
  /** numero di nascita, unico nel mondo: riconosce "lo stesso neurone" in due genitori */
  id: number
  bias: number
  /** inerzia 0..0.98: 0 reagisce subito, vicino a 1 cambia piano (memoria) */
  tau: number
  in: ExtConn[]
  out: ExtOut[]
}
/** ordinato per id crescente */
export type ExtGenome = ExtNeuron[]

/** quanto è grande: neuroni e connessioni (per il costo metabolico e per le misure) */
export function extSize(g: ExtGenome | undefined): { neurons: number; conns: number; recurrent: number; plastic: number } {
  let conns = 0
  let recurrent = 0
  let plastic = 0
  if (g)
    for (const n of g) {
      conns += n.in.length + n.out.length
      for (const c of n.in) {
        if (c.src >= EXT_BASE) recurrent++
        if (c.eta !== 0) plastic++
      }
    }
  return { neurons: g?.length ?? 0, conns, recurrent, plastic }
}

export function cloneExt(g: ExtGenome): ExtGenome {
  return g.map((n) => ({ id: n.id, bias: n.bias, tau: n.tau, in: n.in.map((c) => ({ ...c })), out: n.out.map((c) => ({ ...c })) }))
}

// ------------------------------------------------------------------ stato in vita

/** Lo stato di un cervello vivo: attività, pesi che cambiano con l'esperienza, tracce per l'apprendimento. */
export interface ExtState {
  n: number
  /** attività corrente e del tick precedente */
  act: Float64Array
  prev: Float64Array
  /** connessioni in entrata, appiattite: per il neurone k vanno da inStart[k] a inStart[k+1] */
  inStart: Int32Array
  /** tipo della sorgente (0 senso, 1 nucleo, 2 estensione) e indice dentro quel tipo (per l'estensione: la posizione, -1 se il neurone non c'è) */
  srcKind: Uint8Array
  srcIdx: Int32Array
  w: Float64Array
  /** peso dei geni (il peso vivo non se ne allontana più di PLASTIC_RANGE) */
  w0: Float64Array
  eta: Float64Array
  /** traccia di idoneità: quanto i due capi sono stati attivi insieme di recente */
  trace: Float64Array
  hasPlastic: boolean
  bias: Float64Array
  tau: Float64Array
  outStart: Int32Array
  outIdx: Int32Array
  outW: Float64Array
}

const PLASTIC_RANGE = 2
const TRACE_DECAY = 0.9

/** Prepara lo stato in vita da un genoma (alla nascita, o al caricamento di un salvataggio). */
export function buildExt(g: ExtGenome): ExtState {
  const n = g.length
  const pos = new Map<number, number>()
  g.forEach((x, i) => pos.set(x.id, i))
  let ni = 0
  let no = 0
  for (const x of g) {
    ni += x.in.length
    no += x.out.length
  }
  const s: ExtState = {
    n,
    act: new Float64Array(n),
    prev: new Float64Array(n),
    inStart: new Int32Array(n + 1),
    srcKind: new Uint8Array(ni),
    srcIdx: new Int32Array(ni),
    w: new Float64Array(ni),
    w0: new Float64Array(ni),
    eta: new Float64Array(ni),
    trace: new Float64Array(ni),
    hasPlastic: false,
    bias: new Float64Array(n),
    tau: new Float64Array(n),
    outStart: new Int32Array(n + 1),
    outIdx: new Int32Array(no),
    outW: new Float64Array(no),
  }
  let ki = 0
  let ko = 0
  for (let k = 0; k < n; k++) {
    const x = g[k]
    s.bias[k] = x.bias
    s.tau[k] = x.tau
    s.inStart[k] = ki
    for (const c of x.in) {
      if (c.src >= EXT_BASE) {
        s.srcKind[ki] = 2
        s.srcIdx[ki] = pos.get(c.src - EXT_BASE) ?? -1
      } else if (c.src >= CORE_BASE) {
        s.srcKind[ki] = 1
        s.srcIdx[ki] = c.src - CORE_BASE
      } else {
        s.srcKind[ki] = 0
        s.srcIdx[ki] = c.src
      }
      s.w[ki] = s.w0[ki] = c.w
      s.eta[ki] = c.eta
      if (c.eta !== 0) s.hasPlastic = true
      ki++
    }
    s.outStart[k] = ko
    for (const c of x.out) {
      s.outIdx[ko] = c.o
      s.outW[ko] = c.w
      ko++
    }
  }
  s.inStart[n] = ki
  s.outStart[n] = ko
  return s
}

/**
 * Un tick dell'estensione. `senses` sono gli ingressi (nucleo + canali in più), `core` l'attività dei neuroni del nucleo.
 * Aggiunge il proprio contributo a `extra` (una cella per uscita del corpo; chi chiama la azzera prima).
 */
export function extThink(s: ExtState, senses: ArrayLike<number>, core: ArrayLike<number>, extra: Float64Array): void {
  const n = s.n
  if (!n) return
  const { act, prev, inStart, srcKind, srcIdx, w, bias, tau, outStart, outIdx, outW, trace, hasPlastic } = s
  prev.set(act)
  for (let k = 0; k < n; k++) {
    let sum = bias[k]
    const end = inStart[k + 1]
    for (let c = inStart[k]; c < end; c++) {
      const i = srcIdx[c]
      const kind = srcKind[c]
      const v = kind === 0 ? (senses[i] ?? 0) : kind === 1 ? (core[i] ?? 0) : i >= 0 ? prev[i] : 0
      sum += v * w[c]
    }
    const a = tau[k] * prev[k] + (1 - tau[k]) * Math.tanh(sum)
    act[k] = a
    if (hasPlastic)
      for (let c = inStart[k]; c < end; c++) {
        if (s.eta[c] === 0) continue
        const i = srcIdx[c]
        const kind = srcKind[c]
        const v = kind === 0 ? (senses[i] ?? 0) : kind === 1 ? (core[i] ?? 0) : i >= 0 ? prev[i] : 0
        trace[c] = trace[c] * TRACE_DECAY + v * a
      }
    const oEnd = outStart[k + 1]
    for (let c = outStart[k]; c < oEnd; c++) extra[outIdx[c]] += a * outW[c]
  }
}

/**
 * Apprendimento in vita, regola a tre fattori: quando arriva un premio (>0) o una pena (<0), ogni connessione plastica
 * cambia in proporzione alla sua traccia recente. I pesi non si allontanano troppo da quelli dei geni.
 */
export function extLearn(s: ExtState, reward: number): void {
  if (!s.hasPlastic || reward === 0) return
  const { w, w0, eta, trace } = s
  for (let c = 0; c < w.length; c++) {
    if (eta[c] === 0) continue
    let v = w[c] + eta[c] * reward * trace[c]
    if (v > w0[c] + PLASTIC_RANGE) v = w0[c] + PLASTIC_RANGE
    else if (v < w0[c] - PLASTIC_RANGE) v = w0[c] - PLASTIC_RANGE
    w[c] = v
  }
}

// ------------------------------------------------------------------ evoluzione

export interface ExtRates {
  /** probabilità, a ogni nascita, che nasca / muoia un neurone e una connessione */
  addNeuron: number
  delNeuron: number
  addConn: number
  delConn: number
  /** probabilità per parametro di una piccola variazione, e la sua ampiezza */
  rate: number
  sigma: number
  /** probabilità che una connessione nuova nasca plastica */
  plastic: number
}
export const EXT_RATES: ExtRates = { addNeuron: 0.03, delNeuron: 0.02, addConn: 0.08, delConn: 0.05, rate: 0.08, sigma: 0.25, plastic: 0.25 }

export interface ExtShape {
  /** quanti sensi può leggere, quanti neuroni ha il nucleo, quante uscite ha il corpo */
  senses: number
  core: number
  outs: number
}

function randomSrc(rng: Rng, g: ExtGenome, shape: ExtShape): number {
  const r = rng.next()
  if (g.length && r < 0.25) return EXT_BASE + g[Math.floor(rng.next() * g.length)].id
  if (r < 0.5) return CORE_BASE + Math.floor(rng.next() * shape.core)
  return Math.floor(rng.next() * shape.senses)
}

/** Muta sul posto. `nextId` dà un numero di nascita nuovo (lo tiene il mondo, così la storia è riproducibile). */
export function mutateExt(rng: Rng, g: ExtGenome, shape: ExtShape, nextId: () => number, rates: ExtRates = EXT_RATES): ExtGenome {
  // variazioni piccole
  for (const n of g) {
    if (rng.chance(rates.rate)) n.bias += rng.gauss() * rates.sigma
    if (rng.chance(rates.rate)) n.tau = Math.min(0.98, Math.max(0, n.tau + rng.gauss() * rates.sigma * 0.5))
    for (const c of n.in) {
      if (rng.chance(rates.rate)) c.w += rng.gauss() * rates.sigma
      if (c.eta !== 0 && rng.chance(rates.rate)) c.eta += rng.gauss() * rates.sigma * 0.2
    }
    for (const c of n.out) if (rng.chance(rates.rate)) c.w += rng.gauss() * rates.sigma
  }
  // muore una connessione
  if (g.length && rng.chance(rates.delConn)) {
    const n = g[Math.floor(rng.next() * g.length)]
    const total = n.in.length + n.out.length
    if (total > 0) {
      const k = Math.floor(rng.next() * total)
      if (k < n.in.length) n.in.splice(k, 1)
      else n.out.splice(k - n.in.length, 1)
    }
  }
  // nasce una connessione
  if (g.length && rng.chance(rates.addConn)) {
    const n = g[Math.floor(rng.next() * g.length)]
    if (rng.chance(0.65)) n.in.push({ src: randomSrc(rng, g, shape), w: rng.gauss() * 0.6, eta: rng.chance(rates.plastic) ? rng.gauss() * 0.05 : 0 })
    else n.out.push({ o: Math.floor(rng.next() * shape.outs), w: rng.gauss() * 0.4 })
  }
  // muore un neurone (le connessioni che lo leggevano restano mute: buildExt le tratta come zero, e prima o poi vengono tolte)
  if (g.length && rng.chance(rates.delNeuron)) {
    const k = Math.floor(rng.next() * g.length)
    const dead = EXT_BASE + g[k].id
    g.splice(k, 1)
    for (const n of g) n.in = n.in.filter((c) => c.src !== dead)
  }
  // nasce un neurone: due ingressi e un'uscita debole, così all'inizio disturba poco
  if (rng.chance(rates.addNeuron)) {
    const n: ExtNeuron = { id: nextId(), bias: rng.gauss() * 0.3, tau: rng.chance(0.5) ? 0 : rng.next() * 0.9, in: [], out: [] }
    for (let i = 0; i < 2; i++) n.in.push({ src: randomSrc(rng, g, shape), w: rng.gauss() * 0.6, eta: rng.chance(rates.plastic) ? rng.gauss() * 0.05 : 0 })
    n.out.push({ o: Math.floor(rng.next() * shape.outs), w: rng.gauss() * 0.2 })
    g.push(n) // gli id crescono sempre: resta ordinato
  }
  return g
}

/** Incrocio: i neuroni con lo stesso id si mescolano per intero da uno dei due; quelli di un solo genitore passano una volta su due. */
export function crossExt(rng: Rng, a: ExtGenome, b: ExtGenome): ExtGenome {
  const out: ExtGenome = []
  let i = 0
  let j = 0
  const copy = (n: ExtNeuron): ExtNeuron => ({ id: n.id, bias: n.bias, tau: n.tau, in: n.in.map((c) => ({ ...c })), out: n.out.map((c) => ({ ...c })) })
  while (i < a.length || j < b.length) {
    const x = a[i]
    const y = b[j]
    if (x && y && x.id === y.id) {
      out.push(copy(rng.chance(0.5) ? x : y))
      i++
      j++
    } else if (!y || (x && x.id < y.id)) {
      if (rng.chance(0.5)) out.push(copy(x))
      i++
    } else {
      if (rng.chance(0.5)) out.push(copy(y))
      j++
    }
  }
  // connessioni verso neuroni che non sono passati: via
  const alive = new Set(out.map((n) => EXT_BASE + n.id))
  for (const n of out) n.in = n.in.filter((c) => c.src < EXT_BASE || alive.has(c.src))
  return out
}
