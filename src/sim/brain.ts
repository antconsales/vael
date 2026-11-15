/**
 * Cervello: rete neurale piccola a topologia fissa, pesi evoluti (neuroevoluzione).
 * Due uscite di "memoria" rientrano come ingressi al tick successivo:
 * una memoria a breve termine minima, abbastanza per comportamenti non reattivi.
 *
 * Volutamente semplice e veloce: ~700 pesi, nessuna allocazione per tick.
 * Le uscite turn/speed non spostano il corpo: lo spingono. Il corpo ha massa e inerzia,
 * e il cervello deve imparare a governarlo (frenare prima del cibo, scansare i massi).
 */
import { EXP } from './experiments.js'

export const INPUTS = [
  'bias',
  'energy',
  'foodSin',
  'foodCos',
  'foodNear',
  'mateSin',
  'mateCos',
  'mateNear',
  'crowdSin',
  'crowdCos',
  'crowdNear',
  'inWater',
  'darkness',
  'heardLoud',
  'heardPitch',
  'heardSin',
  /** valore IMPARATO in vita della nota sentita (-1..1): "questo suono porta cibo?" */
  'heardValue',
  /** luce dal cielo (intervento umano): direzione, vicinanza, valore imparato */
  'skySin',
  'skyNear',
  'skyValue',
  /** antenne/baffi: vicinanza di un ostacolo a sinistra, davanti, a destra (0 = libero, 1 = addosso) */
  'feelL',
  'feelC',
  'feelR',
  /** davanti c'è acqua (+1) o terra (-1): serve a chi non sa nuotare, o a chi vive in acqua */
  'waterAhead',
  /** ha urtato qualcosa nell'ultimo tick */
  'touch',
  /** propriocezione: velocità attuale e rotazione in corso */
  'speedNow',
  'spinNow',
  /** stati interni (come ormoni): salgono con gli eventi, decadono nel tempo */
  'fear',
  'pain',
  'affection',
  /** sta portando un oggetto */
  'carrying',
  /** oggetto libero più vicino (sasso o rametto): direzione e vicinanza */
  'itemSin',
  'itemNear',
  /** frutto grande più vicino */
  'fruitSin',
  'fruitNear',
  /** Ombra (predatore) più vicina */
  'predSin',
  'predNear',
  /** è dentro un nido */
  'inNest',
  'mem0',
  'mem1',
] as const

export const OUTPUTS = ['turn', 'speed', 'mate', 'signal', 'pitch', 'sleep', 'grab', 'bite', 'give', 'mem0', 'mem1'] as const

/**
 * 8.4 (EXP.brainV7): sensi in più e un'uscita in più, 32 neuroni nascosti di cui i primi 14 sempre attivi
 * (così l'istinto di partenza è lo stesso) e 18 attivabili da un gene in coda ai pesi: ogni neurone attivo
 * costa energia, e l'evoluzione decide quanto cervello conviene (come in Polyworld).
 */
export const INPUTS_V7 = [
  ...INPUTS,
  /** chi seguire: il più imitato (leader) o il parente più vicino (8.3) */
  'followSin',
  'followNear',
  /** fertilità del suolo sotto i piedi (P5) */
  'fertility',
  /** vicinanza di un memoriale (fiore di chi è morto) e di un luogo con nome (8.6) */
  'memorialNear',
  'landmarkNear',
] as const
export const OUTPUTS_V7 = [...OUTPUTS, 'build'] as const

export const N_IN = INPUTS.length
export const N_HID = 14
export const N_OUT = OUTPUTS.length
export const BRAIN_WEIGHTS = N_IN * N_HID + N_HID * N_OUT + N_OUT

export const OUT = Object.fromEntries(OUTPUTS.map((o, i) => [o, i])) as Record<(typeof OUTPUTS)[number], number>
export const IN = Object.fromEntries(INPUTS.map((o, i) => [o, i])) as Record<(typeof INPUTS)[number], number>

export const N_IN7 = INPUTS_V7.length
export const N_HID7 = 32
export const N_OUT7 = OUTPUTS_V7.length
export const N_HID_EXTRA = N_HID7 - N_HID
/** inizio dei geni di attivazione dei neuroni extra, in coda ai pesi */
export const ACT_OFFSET = N_IN7 * N_HID7 + N_HID7 * N_OUT7 + N_OUT7
export const BRAIN_WEIGHTS_V7 = ACT_OFFSET + N_HID_EXTRA
export const OUT7 = Object.fromEntries(OUTPUTS_V7.map((o, i) => [o, i])) as Record<(typeof OUTPUTS_V7)[number], number>
export const IN7 = Object.fromEntries(INPUTS_V7.map((o, i) => [o, i])) as Record<(typeof INPUTS_V7)[number], number>

export interface BrainLayout {
  nIn: number
  nHid: number
  nOut: number
  weights: number
  v7: boolean
}
const LAYOUT_V6: BrainLayout = { nIn: N_IN, nHid: N_HID, nOut: N_OUT, weights: BRAIN_WEIGHTS, v7: false }
const LAYOUT_V7: BrainLayout = { nIn: N_IN7, nHid: N_HID7, nOut: N_OUT7, weights: BRAIN_WEIGHTS_V7, v7: true }
export function brainLayout(): BrainLayout {
  return EXP.brainV7 ? LAYOUT_V7 : LAYOUT_V6
}

/** quanti neuroni nascosti sono attivi (v6: sempre 14) */
export function activeNeurons(w: ArrayLike<number>): number {
  if (w.length !== BRAIN_WEIGHTS_V7) return N_HID
  let n = N_HID
  for (let j = 0; j < N_HID_EXTRA; j++) if (w[ACT_OFFSET + j] > 0.5) n++
  return n
}

/**
 * Da un cervello v6 a uno v7, per righe: ogni neurone legge gli stessi ingressi (i nuovi a zero), le uscite
 * leggono gli stessi 14 neuroni (gli altri 18 spenti), l'uscita nuova parte a zero. Il comportamento è identico
 * finché i neuroni e i sensi nuovi restano spenti. Un cervello già v7 (o v6 con EXP.brainV7 spento) passa com'è.
 */
export function padBrain(src: ArrayLike<number>): Float64Array {
  if (!EXP.brainV7 || src.length === BRAIN_WEIGHTS_V7) return Float64Array.from(src)
  const w = new Float64Array(BRAIN_WEIGHTS_V7)
  let k = 0
  for (let h = 0; h < N_HID; h++) for (let i = 0; i < N_IN; i++) w[h * N_IN7 + i] = src[k++]
  for (let o = 0; o < N_OUT; o++) for (let h = 0; h < N_HID; h++) w[N_IN7 * N_HID7 + o * N_HID7 + h] = src[k++]
  for (let o = 0; o < N_OUT; o++) w[N_IN7 * N_HID7 + N_HID7 * N_OUT7 + o] = src[k++]
  return w
}

const hidden = new Float64Array(N_HID7)

/** Calcola le uscite (in [-1,1]) scrivendo in `out`. */
export function think(w: Float64Array, input: Float64Array, out: Float64Array): void {
  let k = 0
  for (let h = 0; h < N_HID; h++) {
    let s = 0
    for (let i = 0; i < N_IN; i++) s += input[i] * w[k++]
    hidden[h] = Math.tanh(s)
  }
  for (let o = 0; o < N_OUT; o++) {
    let s = 0
    for (let h = 0; h < N_HID; h++) s += hidden[h] * w[k++]
    out[o] = s
  }
  for (let o = 0; o < N_OUT; o++) out[o] = Math.tanh(out[o] + w[k++])
}

/**
 * F4: quanti canali in più legge solo l'estensione (carne, vicino, età, stagione; da F6 anche il clima del posto:
 * suolo, temperatura, vento, fulmine recente); vedi World.fillExtSenses. I canali nuovi si aggiungono in fondo:
 * gli indici dei vecchi non cambiano.
 */
export const EXT_SENSES = 12

/**
 * F4: thinkV7 in due tempi, per chi ha un'estensione: prima il nucleo calcola i suoi neuroni (e li restituisce,
 * perché l'estensione li legge), poi le uscite sommano il contributo dell'estensione (`extra`) prima della soglia.
 */
export function thinkV7Hidden(w: Float64Array, input: Float64Array): Float64Array {
  let k = 0
  for (let h = 0; h < N_HID7; h++) {
    if (h >= N_HID && w[ACT_OFFSET + h - N_HID] <= 0.5) {
      hidden[h] = 0
      k += N_IN7
      continue
    }
    let s = 0
    for (let i = 0; i < N_IN7; i++) s += input[i] * w[k++]
    hidden[h] = Math.tanh(s)
  }
  return hidden
}
export function thinkV7Out(w: Float64Array, out: Float64Array, extra: Float64Array): void {
  let k = N_IN7 * N_HID7
  for (let o = 0; o < N_OUT7; o++) {
    let s = 0
    for (let h = 0; h < N_HID7; h++) s += hidden[h] * w[k++]
    out[o] = s
  }
  for (let o = 0; o < N_OUT7; o++) out[o] = Math.tanh(out[o] + w[k++] + extra[o])
}

/** Come think(), con il layout v7: i neuroni extra spenti non calcolano e non pesano. */
export function thinkV7(w: Float64Array, input: Float64Array, out: Float64Array): void {
  let k = 0
  for (let h = 0; h < N_HID7; h++) {
    if (h >= N_HID && w[ACT_OFFSET + h - N_HID] <= 0.5) {
      hidden[h] = 0
      k += N_IN7
      continue
    }
    let s = 0
    for (let i = 0; i < N_IN7; i++) s += input[i] * w[k++]
    hidden[h] = Math.tanh(s)
  }
  for (let o = 0; o < N_OUT7; o++) {
    let s = 0
    for (let h = 0; h < N_HID7; h++) s += hidden[h] * w[k++]
    out[o] = s
  }
  for (let o = 0; o < N_OUT7; o++) out[o] = Math.tanh(out[o] + w[k++])
}
