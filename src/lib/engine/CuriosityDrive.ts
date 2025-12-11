/**
 * VAEL - CuriosityDrive
 *
 * Sistema di motivazione intrinseca per le Animae.
 * Genera reward INTERNI basati su:
 * - Novità: quanto uno stimolo è nuovo
 * - Sorpresa: quanto uno stimolo è inaspettato
 * - Complessità: quanto uno stimolo è interessante
 * - Learning progress: quanto si sta imparando
 *
 * Questo è fondamentale per l'intelligenza:
 * senza curiosità, un agente non esplora e non impara!
 *
 * ISPIRAZIONE: Schmidhuber's "Compression Progress",
 * Oudeyer's "Intrinsic Motivation", Friston's "Free Energy"
 */

import {
  Anima as AnimaType,
  AnimaId,
  Vector2D,
  ZoneType,
  Memory,
  GlyphMeaning,
} from '../types'
import { generateId, clamp, randomBetween, distance } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Rappresentazione di uno "stimolo" nel mondo.
 * Può essere un luogo, un'altra Anima, un evento, etc.
 */
export interface Stimulus {
  /** Tipo di stimolo */
  type: 'location' | 'entity' | 'event' | 'pattern' | 'concept'
  /** ID univoco dello stimolo */
  id: string
  /** Encoding dello stimolo (vettore numerico per confronti) */
  encoding: number[]
  /** Tick di primo incontro */
  firstEncounter: number
  /** Quante volte è stato incontrato */
  encounterCount: number
  /** Ultimo tick di incontro */
  lastEncounter: number
}

/**
 * Modello predittivo interno: cosa l'Anima si aspetta.
 * La sorpresa = |realtà - aspettativa|
 */
export interface PredictiveModel {
  /** Predizioni per tipo di stimolo */
  predictions: Map<string, {
    expectedEncoding: number[]
    confidence: number
    lastUpdate: number
  }>
  /** Accuratezza media del modello */
  accuracy: number
  /** Errori di predizione recenti (per calcolare learning progress) */
  recentErrors: number[]
}

/**
 * Stato di curiosità di un'Anima.
 */
export interface CuriosityState {
  /** Stimoli conosciuti (memoria episodica compressa) */
  knownStimuli: Map<string, Stimulus>
  /** Modello predittivo interno */
  predictiveModel: PredictiveModel
  /** Livello di curiosità attuale (0-1) */
  curiosityLevel: number
  /** Reward intrinseco accumulato (per learning) */
  intrinsicReward: number
  /** "Noia" - aumenta quando niente è nuovo */
  boredom: number
  /** "Ansia da informazione" - aumenta quando troppe novità */
  informationAnxiety: number
  /** Zone esplorate (per tracking novità spaziale) */
  exploredZones: Set<string>
  /** Pattern appresi (encoding compressi) */
  learnedPatterns: number[][]
  /** Ultimo tick di aggiornamento */
  lastTick: number
}

/**
 * Risultato dell'elaborazione di uno stimolo.
 */
export interface StimulusProcessingResult {
  /** Quanto lo stimolo è nuovo (0-1) */
  novelty: number
  /** Quanto lo stimolo è sorprendente (0-1) */
  surprise: number
  /** Quanto lo stimolo è complesso (0-1) */
  complexity: number
  /** Learning progress (miglioramento nella predizione) */
  learningProgress: number
  /** Reward intrinseco totale */
  intrinsicReward: number
  /** Se lo stimolo merita attenzione */
  isInteresting: boolean
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato di curiosità iniziale.
 */
export function createCuriosityState(
  anima: AnimaType,
  tick: number
): CuriosityState {
  return {
    knownStimuli: new Map(),
    predictiveModel: {
      predictions: new Map(),
      accuracy: 0.5, // Inizia con accuratezza media
      recentErrors: [],
    },
    curiosityLevel: anima.personality.curiosity, // Basato su personalità
    intrinsicReward: 0,
    boredom: 0,
    informationAnxiety: 0,
    exploredZones: new Set(),
    learnedPatterns: [],
    lastTick: tick,
  }
}

/**
 * Eredita stato di curiosità dai genitori.
 */
export function inheritCuriosityState(
  parentState: CuriosityState,
  childAnima: AnimaType,
  tick: number,
  otherParentState?: CuriosityState
): CuriosityState {
  // Figli ereditano pattern appresi (compressi) ma non stimoli specifici
  const learnedPatterns = [...parentState.learnedPatterns]
  if (otherParentState) {
    // Merge patterns da entrambi i genitori
    for (const pattern of otherParentState.learnedPatterns) {
      if (Math.random() < 0.5) { // 50% chance di ereditare ogni pattern
        learnedPatterns.push(pattern)
      }
    }
  }

  // Limita a 50 pattern massimo
  const limitedPatterns = learnedPatterns.slice(-50)

  return {
    knownStimuli: new Map(), // Parte da zero
    predictiveModel: {
      predictions: new Map(), // Modello predittivo da costruire
      accuracy: 0.3, // Bassa accuratezza iniziale
      recentErrors: [],
    },
    curiosityLevel: childAnima.personality.curiosity,
    intrinsicReward: 0,
    boredom: 0,
    informationAnxiety: 0,
    exploredZones: new Set(),
    learnedPatterns: limitedPatterns,
    lastTick: tick,
  }
}

// ============================================================================
// STIMULUS ENCODING
// ============================================================================

/**
 * Codifica una posizione in un vettore numerico.
 */
export function encodeLocation(position: Vector2D, zone: ZoneType): number[] {
  const zoneMap: Record<ZoneType, number> = {
    nexus: 0,
    grove: 0.2,
    depths: 0.4,
    peaks: 0.6,
    void: 0.8,
    frontier: 1,  // Frontiera - zona di espansione ai bordi
  }

  return [
    position.x / 100, // Normalizzato
    position.y / 100,
    zoneMap[zone],
    Math.sin(position.x * 0.1), // Features periodiche
    Math.cos(position.y * 0.1),
  ]
}

/**
 * Codifica un'altra Anima in un vettore numerico.
 */
export function encodeEntity(other: AnimaType): number[] {
  return [
    other.energy / 100,
    other.size / 10,
    other.hue / 360,
    other.personality.curiosity,
    other.personality.sociality,
    other.personality.creativity,
    other.personality.courage,
    other.generation / 10,
  ]
}

/**
 * Codifica un evento (nascita, morte, etc.) in vettore.
 */
export function encodeEvent(
  eventType: string,
  intensity: number
): number[] {
  const eventMap: Record<string, number> = {
    birth: 0.1,
    death: 0.9,
    bond_formed: 0.3,
    bond_broken: 0.7,
    glyph_created: 0.4,
    fight: 0.6,
    teach: 0.5,
  }

  return [
    eventMap[eventType] || 0.5,
    intensity,
    Math.sin(eventMap[eventType] || 0.5 * Math.PI),
  ]
}

/**
 * Codifica un pattern/glifo in vettore.
 */
export function encodePattern(pattern: number[]): number[] {
  // Se il pattern è già numerico, usa direttamente
  if (pattern.length <= 16) {
    // Padding a 16 elementi
    const padded = [...pattern]
    while (padded.length < 16) padded.push(0)
    return padded.slice(0, 16)
  }
  // Altrimenti comprimi
  return pattern.slice(0, 16)
}

// ============================================================================
// NOVELTY DETECTION
// ============================================================================

/**
 * Calcola la distanza tra due encoding (similarity).
 */
function encodingDistance(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    // Padding al più corto
    const maxLen = Math.max(a.length, b.length)
    while (a.length < maxLen) a.push(0)
    while (b.length < maxLen) b.push(0)
  }

  let sum = 0
  for (let i = 0; i < a.length; i++) {
    sum += Math.pow(a[i] - b[i], 2)
  }
  return Math.sqrt(sum / a.length)
}

/**
 * Calcola la novità di uno stimolo.
 * Più è diverso da stimoli conosciuti, più è nuovo.
 */
export function calculateNovelty(
  curiosity: CuriosityState,
  stimulusEncoding: number[]
): number {
  if (curiosity.knownStimuli.size === 0) {
    return 1 // Tutto è nuovo se non conosci niente!
  }

  // Trova lo stimolo più simile conosciuto
  let minDistance = Infinity
  for (const [, known] of curiosity.knownStimuli) {
    const dist = encodingDistance(stimulusEncoding, known.encoding)
    if (dist < minDistance) {
      minDistance = dist
    }
  }

  // Anche controlla pattern appresi
  for (const pattern of curiosity.learnedPatterns) {
    const dist = encodingDistance(stimulusEncoding, pattern)
    if (dist < minDistance) {
      minDistance = dist
    }
  }

  // Novità = distanza dal più simile (normalizzata)
  // 0 = identico a qualcosa di noto, 1 = completamente nuovo
  return clamp(minDistance * 2, 0, 1)
}

// ============================================================================
// SURPRISE CALCULATION
// ============================================================================

/**
 * Calcola la sorpresa: quanto lo stimolo viola le aspettative.
 */
export function calculateSurprise(
  curiosity: CuriosityState,
  stimulusId: string,
  actualEncoding: number[]
): number {
  const prediction = curiosity.predictiveModel.predictions.get(stimulusId)

  if (!prediction) {
    // Nessuna predizione = massima sorpresa (non ci aspettavamo niente)
    return 0.8
  }

  // Sorpresa = distanza tra predetto e reale, pesata per confidenza
  const predictionError = encodingDistance(
    prediction.expectedEncoding,
    actualEncoding
  )

  // Alta confidenza + alto errore = MOLTO sorprendente
  // Bassa confidenza + alto errore = meno sorprendente (non eravamo sicuri)
  return clamp(predictionError * (0.5 + prediction.confidence * 0.5), 0, 1)
}

/**
 * Aggiorna il modello predittivo dopo aver osservato uno stimolo.
 */
export function updatePredictiveModel(
  curiosity: CuriosityState,
  stimulusId: string,
  observedEncoding: number[],
  tick: number
): CuriosityState {
  const predictions = new Map(curiosity.predictiveModel.predictions)
  const existing = predictions.get(stimulusId)

  if (existing) {
    // Aggiorna predizione esistente (media mobile esponenziale)
    const learningRate = 0.3
    const newEncoding = existing.expectedEncoding.map((v, i) =>
      v * (1 - learningRate) + (observedEncoding[i] || 0) * learningRate
    )

    // Aggiorna confidenza basata su errore
    const error = encodingDistance(existing.expectedEncoding, observedEncoding)
    const newConfidence = clamp(
      existing.confidence + (error < 0.3 ? 0.1 : -0.1),
      0.1, 0.95
    )

    predictions.set(stimulusId, {
      expectedEncoding: newEncoding,
      confidence: newConfidence,
      lastUpdate: tick,
    })

    // Traccia errore per learning progress
    const recentErrors = [...curiosity.predictiveModel.recentErrors.slice(-19), error]

    // Calcola accuratezza media
    const accuracy = 1 - (recentErrors.reduce((a, b) => a + b, 0) / recentErrors.length)

    return {
      ...curiosity,
      predictiveModel: {
        predictions,
        accuracy,
        recentErrors,
      },
      lastTick: tick,
    }
  } else {
    // Nuova predizione
    predictions.set(stimulusId, {
      expectedEncoding: [...observedEncoding],
      confidence: 0.3, // Bassa confidenza iniziale
      lastUpdate: tick,
    })

    return {
      ...curiosity,
      predictiveModel: {
        ...curiosity.predictiveModel,
        predictions,
      },
      lastTick: tick,
    }
  }
}

// ============================================================================
// COMPLEXITY ESTIMATION
// ============================================================================

/**
 * Stima la complessità di uno stimolo.
 * Stimoli complessi sono più "interessanti".
 */
export function calculateComplexity(encoding: number[]): number {
  if (encoding.length === 0) return 0

  // Complessità basata su:
  // 1. Varianza (stimoli uniformi = semplici)
  const mean = encoding.reduce((a, b) => a + b, 0) / encoding.length
  const variance = encoding.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / encoding.length

  // 2. Entropia (stimoli prevedibili = semplici)
  const buckets = new Map<number, number>()
  for (const v of encoding) {
    const bucket = Math.round(v * 10) / 10 // Discretizza
    buckets.set(bucket, (buckets.get(bucket) || 0) + 1)
  }
  let entropy = 0
  for (const count of buckets.values()) {
    const p = count / encoding.length
    entropy -= p * Math.log2(p)
  }
  const maxEntropy = Math.log2(encoding.length)
  const normalizedEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0

  // 3. Combinazione pesata
  const complexity = variance * 0.4 + normalizedEntropy * 0.6

  return clamp(complexity, 0, 1)
}

// ============================================================================
// LEARNING PROGRESS
// ============================================================================

/**
 * Calcola il learning progress: quanto stiamo migliorando nelle predizioni.
 * Questo è la chiave della "curiosità intrinseca"!
 */
export function calculateLearningProgress(curiosity: CuriosityState): number {
  const errors = curiosity.predictiveModel.recentErrors
  if (errors.length < 2) return 0

  // Confronta errori recenti vs errori passati
  const midPoint = Math.floor(errors.length / 2)
  const oldErrors = errors.slice(0, midPoint)
  const newErrors = errors.slice(midPoint)

  const oldAvg = oldErrors.reduce((a, b) => a + b, 0) / oldErrors.length
  const newAvg = newErrors.reduce((a, b) => a + b, 0) / newErrors.length

  // Learning progress = riduzione dell'errore (positivo = stiamo imparando)
  const progress = oldAvg - newAvg

  // Normalizza: -1 (peggiorando) a +1 (migliorando molto)
  return clamp(progress * 5, -1, 1)
}

// ============================================================================
// INTRINSIC REWARD
// ============================================================================

/**
 * Calcola il reward intrinseco per uno stimolo.
 * Questo è ciò che "motiva" l'Anima a esplorare!
 */
export function calculateIntrinsicReward(
  result: StimulusProcessingResult,
  personalityCuriosity: number
): number {
  // Formula ispirata a Schmidhuber:
  // Reward = novità * sorpresa * learningProgress

  // Ma attenzione: troppa novità può essere negativa (ansia)!

  // Componente di novità (positiva ma saturata)
  const noveltyReward = result.novelty * 0.3

  // Componente di sorpresa (più è alta la sorpresa, più reward se positiva)
  // Ma sorpresa troppo alta = confusione (negativa)
  let surpriseReward = 0
  if (result.surprise < 0.7) {
    surpriseReward = result.surprise * 0.4
  } else {
    surpriseReward = 0.4 - (result.surprise - 0.7) * 0.5 // Diminuisce dopo 0.7
  }

  // Componente di learning progress (la più importante!)
  // Se stiamo imparando = reward alto
  const learningReward = result.learningProgress * 0.5

  // Componente di complessità (stimoli "giusti" = non troppo semplici, non troppo complessi)
  // "Sweet spot" intorno a 0.5
  const optimalComplexity = 0.5
  const complexityDiff = Math.abs(result.complexity - optimalComplexity)
  const complexityReward = (0.5 - complexityDiff) * 0.2

  // Pesa tutto per la curiosità personale dell'Anima
  const totalReward = (noveltyReward + surpriseReward + learningReward + complexityReward) *
    (0.5 + personalityCuriosity * 0.5)

  return clamp(totalReward, -0.5, 1)
}

// ============================================================================
// MAIN PROCESSING
// ============================================================================

/**
 * Processa uno stimolo e ritorna analisi + reward.
 */
export function processStimulus(
  curiosity: CuriosityState,
  stimulusType: Stimulus['type'],
  stimulusId: string,
  encoding: number[],
  personalityCuriosity: number,
  tick: number
): { curiosity: CuriosityState; result: StimulusProcessingResult } {
  // 1. Calcola novità
  const novelty = calculateNovelty(curiosity, encoding)

  // 2. Calcola sorpresa
  const surprise = calculateSurprise(curiosity, stimulusId, encoding)

  // 3. Calcola complessità
  const complexity = calculateComplexity(encoding)

  // 4. Calcola learning progress
  const learningProgress = calculateLearningProgress(curiosity)

  // 5. Costruisci risultato parziale per calcolare reward
  const partialResult: StimulusProcessingResult = {
    novelty,
    surprise,
    complexity,
    learningProgress,
    intrinsicReward: 0,
    isInteresting: false,
  }

  // 6. Calcola reward intrinseco
  const intrinsicReward = calculateIntrinsicReward(partialResult, personalityCuriosity)

  // 7. Determina se è interessante (merita attenzione)
  const isInteresting = novelty > 0.4 ||
    surprise > 0.5 ||
    (learningProgress > 0.2 && complexity > 0.3)

  const result: StimulusProcessingResult = {
    novelty,
    surprise,
    complexity,
    learningProgress,
    intrinsicReward,
    isInteresting,
  }

  // 8. Aggiorna stato curiosità

  // Registra stimolo
  const knownStimuli = new Map(curiosity.knownStimuli)
  const existingStimulus = knownStimuli.get(stimulusId)

  if (existingStimulus) {
    knownStimuli.set(stimulusId, {
      ...existingStimulus,
      encounterCount: existingStimulus.encounterCount + 1,
      lastEncounter: tick,
    })
  } else {
    knownStimuli.set(stimulusId, {
      type: stimulusType,
      id: stimulusId,
      encoding: [...encoding],
      firstEncounter: tick,
      encounterCount: 1,
      lastEncounter: tick,
    })
  }

  // Limita memoria a 200 stimoli (rimuovi i più vecchi)
  if (knownStimuli.size > 200) {
    let oldestKey = ''
    let oldestTick = Infinity
    for (const [key, stim] of knownStimuli) {
      if (stim.lastEncounter < oldestTick) {
        oldestTick = stim.lastEncounter
        oldestKey = key
      }
    }
    if (oldestKey) knownStimuli.delete(oldestKey)
  }

  // Aggiorna modello predittivo
  let updatedCuriosity = updatePredictiveModel(
    { ...curiosity, knownStimuli },
    stimulusId,
    encoding,
    tick
  )

  // Aggiorna boredom e information anxiety
  if (novelty < 0.2 && surprise < 0.2) {
    updatedCuriosity.boredom = Math.min(1, updatedCuriosity.boredom + 0.05)
  } else {
    updatedCuriosity.boredom = Math.max(0, updatedCuriosity.boredom - 0.02)
  }

  if (novelty > 0.8 && surprise > 0.7) {
    updatedCuriosity.informationAnxiety = Math.min(1, updatedCuriosity.informationAnxiety + 0.1)
  } else {
    updatedCuriosity.informationAnxiety = Math.max(0, updatedCuriosity.informationAnxiety - 0.03)
  }

  // Accumula reward intrinseco
  updatedCuriosity.intrinsicReward += intrinsicReward

  // Aggiorna livello curiosità basato su boredom e anxiety
  // Alta noia = più curiosità (cerco novità)
  // Alta ansia = meno curiosità (cerco familiarità)
  updatedCuriosity.curiosityLevel = clamp(
    personalityCuriosity +
    updatedCuriosity.boredom * 0.3 -
    updatedCuriosity.informationAnxiety * 0.4,
    0, 1
  )

  return { curiosity: updatedCuriosity, result }
}

// ============================================================================
// PATTERN LEARNING
// ============================================================================

/**
 * Apprende un nuovo pattern se abbastanza interessante.
 * I pattern appresi vengono ereditati dai figli.
 */
export function learnPattern(
  curiosity: CuriosityState,
  encoding: number[],
  interestingness: number,
  tick: number
): CuriosityState {
  // Solo pattern abbastanza interessanti vengono memorizzati
  if (interestingness < 0.5) return curiosity

  // Controlla se pattern già simile esiste
  for (const existing of curiosity.learnedPatterns) {
    if (encodingDistance(existing, encoding) < 0.2) {
      return curiosity // Pattern troppo simile
    }
  }

  // Aggiungi pattern (comprimi a 16 elementi)
  const compressedPattern = encoding.slice(0, 16)
  while (compressedPattern.length < 16) compressedPattern.push(0)

  const learnedPatterns = [...curiosity.learnedPatterns, compressedPattern]

  // Limita a 50 pattern
  if (learnedPatterns.length > 50) {
    learnedPatterns.shift()
  }

  return {
    ...curiosity,
    learnedPatterns,
    lastTick: tick,
  }
}

// ============================================================================
// EXPLORATION TRACKING
// ============================================================================

/**
 * Registra esplorazione di una zona.
 */
export function markZoneExplored(
  curiosity: CuriosityState,
  zone: ZoneType,
  position: Vector2D,
  tick: number
): { curiosity: CuriosityState; isNew: boolean } {
  // Crea chiave per zona specifica (zona + griglia grossolana)
  const gridX = Math.floor(position.x / 10)
  const gridY = Math.floor(position.y / 10)
  const zoneKey = `${zone}:${gridX},${gridY}`

  const isNew = !curiosity.exploredZones.has(zoneKey)

  const exploredZones = new Set(curiosity.exploredZones)
  exploredZones.add(zoneKey)

  return {
    curiosity: {
      ...curiosity,
      exploredZones,
      lastTick: tick,
    },
    isNew,
  }
}

/**
 * Calcola percentuale di esplorazione.
 */
export function getExplorationProgress(curiosity: CuriosityState): number {
  // Stima: mondo ~100x100, griglia 10x10 = ~100 celle, 5 zone = 500 zone totali
  const estimatedTotalZones = 500
  return Math.min(1, curiosity.exploredZones.size / estimatedTotalZones)
}

// ============================================================================
// BEHAVIOR MODIFIERS
// ============================================================================

/**
 * Ottiene modificatori comportamentali dalla curiosità.
 * Usati per influenzare le decisioni dell'Anima.
 */
export function getCuriosityModifiers(curiosity: CuriosityState): {
  exploreBonus: number
  socialBonus: number
  restBonus: number
  createBonus: number
  noveltySeekingBonus: number
} {
  // Alta curiosità = più esplorazione
  const exploreBonus = curiosity.curiosityLevel * 0.3 +
    curiosity.boredom * 0.2

  // Alta information anxiety = preferisce sociale (familiare)
  const socialBonus = curiosity.informationAnxiety * 0.2

  // Alta ansia = più riposo
  const restBonus = curiosity.informationAnxiety * 0.15

  // Alto learning progress = più creatività
  const learningProgress = calculateLearningProgress(curiosity)
  const createBonus = Math.max(0, learningProgress) * 0.2 +
    (1 - curiosity.predictiveModel.accuracy) * 0.1

  // Bonus generale per cercare novità
  const noveltySeekingBonus = curiosity.curiosityLevel * (1 + curiosity.boredom)

  return {
    exploreBonus,
    socialBonus,
    restBonus,
    createBonus,
    noveltySeekingBonus,
  }
}

// ============================================================================
// TICK PROCESSING
// ============================================================================

/**
 * Processa un tick di curiosità (chiamato ogni tick principale).
 */
export function processCuriosityTick(
  curiosity: CuriosityState,
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  tick: number
): CuriosityState {
  let updated = { ...curiosity }

  // 1. Processa posizione come stimolo location
  const locationEncoding = encodeLocation(anima.position, zone)
  const locationResult = processStimulus(
    updated,
    'location',
    `loc:${zone}:${Math.floor(anima.position.x / 5)},${Math.floor(anima.position.y / 5)}`,
    locationEncoding,
    anima.personality.curiosity,
    tick
  )
  updated = locationResult.curiosity

  // 2. Processa Animae vicine come stimoli entity
  for (const other of nearbyAnimae.slice(0, 5)) { // Max 5 per tick
    const entityEncoding = encodeEntity(other)
    const entityResult = processStimulus(
      updated,
      'entity',
      `entity:${other.id}`,
      entityEncoding,
      anima.personality.curiosity,
      tick
    )
    updated = entityResult.curiosity

    // Se molto interessante, potrebbe imparare pattern
    if (entityResult.result.isInteresting) {
      updated = learnPattern(
        updated,
        entityEncoding,
        entityResult.result.intrinsicReward,
        tick
      )
    }
  }

  // 3. Marca zona come esplorata
  const zoneResult = markZoneExplored(updated, zone, anima.position, tick)
  updated = zoneResult.curiosity

  // Se zona nuova = bonus extra a intrinsicReward
  if (zoneResult.isNew) {
    updated.intrinsicReward += 0.3
  }

  // 4. Decay graduale di boredom e anxiety
  updated.boredom = Math.max(0, updated.boredom - 0.01)
  updated.informationAnxiety = Math.max(0, updated.informationAnxiety - 0.02)

  // 5. Reset intrinsic reward accumulato (già usato per learning)
  // Il reward viene passato al sistema di apprendimento e poi resettato
  // updated.intrinsicReward = 0 // Uncomment se vuoi reset ogni tick

  return updated
}
