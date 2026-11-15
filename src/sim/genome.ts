import { CONFIG } from './config.js'
import type { Rng } from './rng.js'
import { EXP } from './experiments.js'
import { ACT_OFFSET, BRAIN_WEIGHTS_V7, IN, OUT, brainLayout } from './brain.js'
import { MORPH_GENES, MOD_FIELDS, morphFromClassic, mutateMorph } from './morph.js'
import { N_IN7, N_HID7, N_OUT7, EXT_SENSES } from './brain.js'
import { cloneExt, crossExt, mutateExt, type ExtGenome, type ExtShape } from './brain-ext.js'

/** F4: cosa può leggere e scrivere un neurone dell'estensione */
export const EXT_SHAPE: ExtShape = { senses: N_IN7 + EXT_SENSES, core: N_HID7, outs: N_OUT7 }
/** F4: il contatore dei numeri di nascita dei neuroni (lo tiene il mondo: la storia resta riproducibile) */
export interface ExtIds {
  next: number
}

/**
 * Genoma: geni del corpo (0..1) + pesi del cervello.
 * I geni del corpo sono quelli visibili nello stile grafico di VAEL:
 * corpo tondo, occhi, zampette, pinne/ali, antenne luminose, macchie, colore, voce.
 */
export const BODY_GENES = [
  'size', // taglia: riserva di energia vs metabolismo e lentezza
  'roundness', // 0 allungato (pesce) .. 1 tondo (palla)
  'hue', // tinta principale
  'hueShift', // tinta secondaria per sfumatura e macchie
  'eyes', // 1..3 occhi
  'eyeSize', // occhi grandi = vista lunga, costano energia
  'legs', // 0..8 zampette: velocità a terra
  'fins', // pinne/ali: velocità in acqua
  'antennae', // antenne luminose: olfatto e udito
  'glow', // macchie luminose: visibilità notturna ai partner
  'pattern', // 0 macchie .. 1 strisce
  'voice', // nota base nella scala pentatonica
  'timbre', // timbro della voce
  // dieta: 0 muschio di terra .. 1 loti d'acqua. Gli specialisti rendono di più dei generalisti
  // (resa convessa): due nicchie, e la selezione può dividere una specie in due.
  'diet',
  // P4: golosità, 0 erba .. 1 bacche dei cespugli (conta solo con EXP.ecology; in coda per non spostare gli altri)
  'sweet',
  // P6: parti del corpo modulari (solo con EXP.body). Ognuna esiste sopra 0.5 e cresce con il gene:
  'armor', // corazza: meno danno dalle Ombre; più massa, più lenti, costa energia
  'pouch', // sacca: riserva di energia più grande (inverni e siccità); più massa
  'camo', // mimetismo: le Ombre vedono da più vicino; le luci si vedono meno dai partner
  'spines', // aculei: feriscono i predatori (morsi dati e ricevuti); più massa, costa energia
  // F3 (solo con EXP.meat): 0 erbivoro .. 1 carnivoro. In coda per non spostare gli altri.
  'meat',
] as const

export type BodyGene = (typeof BODY_GENES)[number]
export const BODY_GENE_COUNT = BODY_GENES.length
export const GENE_INDEX: Record<BodyGene, number> = Object.fromEntries(
  BODY_GENES.map((g, i) => [g, i]),
) as Record<BodyGene, number>

/**
 * Geni attivi: con l'ecologia spenta il gene 'sweet' (l'ultimo) resta fermo a 0.5 e non consuma
 * estrazioni casuali né pesa nelle distanze, così il mondo di sempre resta identico.
 */
export function activeGenes(): number {
  return BODY_GENE_COUNT - (EXP.ecology ? 0 : 1) - (EXP.body ? 0 : 4) - (EXP.meat ? 0 : 1)
}

/** Un gene è attivo se il suo interruttore è acceso: 'sweet' con l'ecologia, le parti con EXP.body. */
export function geneActive(i: number): boolean {
  if (i === GENE_INDEX.sweet) return EXP.ecology
  if (i === GENE_INDEX.meat) return EXP.meat
  if (i >= GENE_INDEX.armor) return EXP.body
  return true
}

export interface Genome {
  body: Float64Array // BODY_GENE_COUNT valori in [0,1]
  brain: Float64Array // BRAIN_WEIGHTS pesi
  /** P6c (EXP.bodyGen): programma di sviluppo del corpo, MORPH_GENES valori in [0,1] */
  morph?: Float64Array
  /** F4 (EXP.brainExt): l'estensione del cervello, senza numero massimo di neuroni */
  ext?: ExtGenome
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

export function randomGenome(rng: Rng): Genome {
  const body = new Float64Array(BODY_GENE_COUNT).fill(0.5)
  for (let i = 0; i < BODY_GENE_COUNT; i++) if (geneActive(i)) body[i] = rng.next()
  // F3: si nasce erbivori; la carne, se arriva, arriva per mutazione
  if (EXP.meat) body[GENE_INDEX.meat] *= 0.1
  const L = brainLayout()
  const brain = new Float64Array(L.weights)
  for (let i = 0; i < L.weights; i++) brain[i] = rng.gauss() * 0.3
  // v7: i neuroni extra partono quasi tutti spenti (gene 0..0.4); l'evoluzione li accende se conviene
  if (L.v7) for (let i = ACT_OFFSET; i < BRAIN_WEIGHTS_V7; i++) brain[i] = rng.next() * 0.4
  addInstinct(brain, rng)
  const g: Genome = { body, brain }
  if (EXP.bodyGen) g.morph = morphFromClassic(body)
  return g
}

/**
 * Istinto rudimentale della prima generazione: qualche collegamento predisposto
 * (girarsi verso il cibo, avanzare, cercare partner se sazi, dormire al buio),
 * con intensità variabile. L'evoluzione può rafforzarlo, cambiarlo o cancellarlo.
 * I SEGNALI restano volutamente casuali: il loro significato deve emergere.
 */
function addInstinct(w: Float64Array, rng: Rng): void {
  const L = brainLayout()
  const hid = (h: number, input: number) => h * L.nIn + input
  const out = (o: number, h: number) => L.nIn * L.nHid + o * L.nHid + h
  const bias = (o: number) => L.nIn * L.nHid + L.nHid * L.nOut + o
  const k = () => 0.6 + rng.next() * 0.8
  // h0: direzione del cibo -> sterzata
  w[hid(0, IN.foodSin)] += 2 * k()
  w[out(OUT.turn, 0)] += 1.5 * k()
  // h1: spinta in avanti costante
  w[hid(1, IN.bias)] += 1.5 * k()
  w[out(OUT.speed, 1)] += 1.2 * k()
  // h2: direzione del partner -> sterzata
  w[hid(2, IN.mateSin)] += 2 * k()
  w[out(OUT.turn, 2)] += 0.8 * k()
  // h3: voglia di accoppiarsi quando l'energia è alta
  w[hid(3, IN.energy)] += 2.5 * k()
  w[hid(3, IN.bias)] -= 1.2 * k()
  w[out(OUT.mate, 3)] += 1.5 * k()
  // h4: sonno al buio, se l'energia non è troppo bassa
  w[hid(4, IN.darkness)] += 2.4 * k()
  w[hid(4, IN.bias)] -= 1.6 * k()
  w[out(OUT.sleep, 4)] += 1.4 * k()
  w[bias(OUT.sleep)] -= 0.6
  // h5: baffi laterali -> sterza dalla parte libera (angolo positivo = verso destra)
  w[hid(5, IN.feelL)] += 2 * k()
  w[hid(5, IN.feelR)] -= 2 * k()
  w[hid(5, IN.touch)] += 0.8 * k()
  w[out(OUT.turn, 5)] += 1.6 * k()
  // h6: ostacolo davanti -> rallenta
  w[hid(6, IN.feelC)] += 2.2 * k()
  w[out(OUT.speed, 6)] -= 1.2 * k()
  // h7: Ombra vicina -> gira dall'altra parte e corri; la paura tiene svegli
  w[hid(7, IN.predSin)] -= 2.2 * k()
  w[out(OUT.turn, 7)] += 1.4 * k()
  w[hid(8, IN.predNear)] += 2 * k()
  w[hid(8, IN.fear)] += 1.2 * k()
  w[out(OUT.speed, 8)] += 1.2 * k()
  w[out(OUT.sleep, 8)] -= 1.4 * k()
  // h9: regola delle termiti, debole: se porti qualcosa e vicino c'è altro materiale, posa;
  // se non porti niente e c'è materiale a portata, raccogli. L'evoluzione può tenerla o no.
  w[hid(9, IN.carrying)] += 1.2 * k()
  w[hid(9, IN.itemNear)] += 1.2 * k()
  w[hid(9, IN.bias)] -= 1.4 * k()
  w[out(OUT.grab, 9)] -= 1.6 * k()
  w[hid(10, IN.itemNear)] += 1.5 * k()
  w[hid(10, IN.carrying)] -= 2 * k()
  w[hid(10, IN.bias)] -= 0.6 * k()
  w[out(OUT.grab, 10)] += 1.2 * k()
  // h11: frutto grande vicino -> avvicinati e colpiscilo (aprirlo da soli non basta)
  w[hid(11, IN.fruitSin)] += 1.8 * k()
  w[out(OUT.turn, 11)] += 1 * k()
  w[hid(12, IN.fruitNear)] += 2 * k()
  w[hid(12, IN.bias)] -= 0.8 * k()
  w[out(OUT.bite, 12)] += 1.2 * k()
  // morsi e doni partono spenti: devono convenire per diffondersi
  w[bias(OUT.bite)] -= 0.8
  w[bias(OUT.give)] -= 1
}

/** Incrocio uniforme per i geni del corpo, a blocchi per il cervello, poi mutazione. */
export function crossover(rng: Rng, a: Genome, b: Genome, ids?: ExtIds): Genome {
  const body = new Float64Array(BODY_GENE_COUNT).fill(0.5)
  for (let i = 0; i < BODY_GENE_COUNT; i++) if (geneActive(i)) body[i] = rng.chance(0.5) ? a.body[i] : b.body[i]
  const brain = new Float64Array(a.brain.length)
  let src = rng.chance(0.5) ? a.brain : b.brain
  for (let i = 0; i < brain.length; i++) {
    if (rng.chance(0.06)) src = src === a.brain ? b.brain : a.brain
    brain[i] = src[i]
  }
  const g: Genome = { body, brain }
  if (EXP.bodyGen) {
    // P6c: i moduli passano a blocchi interi da uno dei due genitori
    const ma = a.morph ?? morphFromClassic(a.body)
    const mb = b.morph ?? morphFromClassic(b.body)
    const morph = new Float64Array(MORPH_GENES)
    for (let m = 0; m < MORPH_GENES / MOD_FIELDS; m++) {
      const from = rng.chance(0.5) ? ma : mb
      for (let k = 0; k < MOD_FIELDS; k++) morph[m * MOD_FIELDS + k] = from[m * MOD_FIELDS + k]
    }
    g.morph = morph
  }
  if (EXP.brainExt) g.ext = crossExt(rng, a.ext ?? [], b.ext ?? [])
  return mutate(rng, g, ids)
}

export function mutate(rng: Rng, g: Genome, ids?: ExtIds): Genome {
  const { MUTATION_RATE, MUTATION_SIGMA } = CONFIG
  for (let i = 0; i < BODY_GENE_COUNT; i++) {
    if (!geneActive(i) || !rng.chance(MUTATION_RATE)) continue
    if (i === GENE_INDEX.hue || i === GENE_INDEX.hueShift) {
      // colori: tratti neutri, derivano più in fretta e girano in tondo (le stirpi si distinguono a vista)
      const v = g.body[i] + rng.gauss() * MUTATION_SIGMA * 2.5
      g.body[i] = v - Math.floor(v)
    } else g.body[i] = clamp01(g.body[i] + rng.gauss() * MUTATION_SIGMA)
  }
  const act = g.brain.length === BRAIN_WEIGHTS_V7 ? ACT_OFFSET : g.brain.length
  for (let i = 0; i < g.brain.length; i++) {
    if (!rng.chance(MUTATION_RATE)) continue
    g.brain[i] += rng.gauss() * MUTATION_SIGMA * 2
    // v7: i geni di attivazione dei neuroni restano in [0,1]
    if (i >= act) g.brain[i] = clamp01(g.brain[i])
  }
  if (EXP.bodyGen) {
    g.morph ??= morphFromClassic(g.body)
    mutateMorph(rng, g.morph, MUTATION_RATE, MUTATION_SIGMA)
  }
  if (EXP.brainExt && ids) g.ext = mutateExt(rng, g.ext ?? [], EXT_SHAPE, () => ids.next++)
  return g
}

/** La dieta pesa di più nella distanza: due nicchie diverse sono due specie, anche se si somigliano. */
const DIET_WEIGHT = 2.5

/** Distanza genetica del corpo (0..1), usata per le specie. Tinta circolare. */
/**
 * Normalizzazione della distanza: sempre sui geni "classici" (senza sweet e parti), così accendere
 * un interruttore non avvicina le specie; le parti e la golosità possono solo allontanarle.
 */
const DIST_NORM = BODY_GENE_COUNT - 6

export function bodyDistance(a: Float64Array, b: Float64Array): number {
  let sum = 0
  const n = DIST_NORM
  for (let i = 0; i < BODY_GENE_COUNT; i++) {
    if (!geneActive(i)) continue
    let d = Math.abs(a[i] - b[i])
    if (i === GENE_INDEX.hue || i === GENE_INDEX.hueShift) d = Math.min(d, 1 - d) * 2
    else if (i === GENE_INDEX.diet) d *= DIET_WEIGHT
    sum += d * d
  }
  return Math.sqrt(sum / n)
}

/** Come bodyDistance, ma contro un vettore qualsiasi (es. l'immagine di ricerca delle Ombre). */
export function bodyDistanceArr(a: Float64Array, b: ArrayLike<number>): number {
  let sum = 0
  const n = DIST_NORM
  for (let i = 0; i < BODY_GENE_COUNT; i++) {
    if (!geneActive(i) || i >= b.length) continue
    let d = Math.abs(a[i] - b[i])
    if (i === GENE_INDEX.hue || i === GENE_INDEX.hueShift) d = Math.min(d, 1 - d) * 2
    else if (i === GENE_INDEX.diet) d *= DIET_WEIGHT
    sum += d * d
  }
  return Math.sqrt(sum / n)
}

export function cloneGenome(g: Genome): Genome {
  const c: Genome = { body: new Float64Array(g.body), brain: new Float64Array(g.brain) }
  if (g.morph) c.morph = new Float64Array(g.morph)
  if (g.ext) c.ext = cloneExt(g.ext)
  return c
}
