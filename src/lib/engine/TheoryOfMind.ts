/**
 * VAEL - TheoryOfMind
 *
 * Sistema che permette alle Animae di modellare le altre menti.
 * Ogni Anima mantiene:
 * - Modelli mentali delle altre Animae conosciute
 * - Previsioni dei loro comportamenti
 * - Attribuzioni di stati mentali (credenze, desideri, intenzioni)
 * - Strategie cooperative/competitive basate su questi modelli
 *
 * ISPIRAZIONE:
 * - Theory of Mind (Premack & Woodruff)
 * - Intentional Stance (Dennett)
 * - Simulation Theory vs Theory Theory
 *
 * Questo è fondamentale per:
 * - Cooperazione complessa
 * - Inganno e strategie sociali
 * - Comunicazione efficace
 * - Empatia e comprensione
 */

import {
  Anima as AnimaType,
  AnimaId,
  Personality,
  Bond,
  Memory,
  GlyphMeaning,
  AnimaState,
  Emotion,
} from '../types'
import { generateId, clamp, randomBetween, randomChance, distance } from './utils'
import { PERFORMANCE } from './constants'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Credenza attribuita ad un'altra mente.
 * "Io credo che X creda Y"
 */
export interface AttributedBelief {
  /** ID della credenza */
  id: string
  /** Su cosa è la credenza */
  subject: 'location' | 'energy' | 'relationship' | 'danger' | 'opportunity' | 'self'
  /** Contenuto della credenza */
  content: string
  /** Confidenza che l'altro abbia questa credenza (0-1) */
  confidence: number
  /** Se è una credenza corretta o falsa (secondo il modellante) */
  isAccurate: boolean
  /** Tick di attribuzione */
  attributedAtTick: number
}

/**
 * Desiderio attribuito ad un'altra mente.
 * "Io credo che X voglia Y"
 */
export interface AttributedDesire {
  /** ID del desiderio */
  id: string
  /** Tipo di desiderio */
  type: 'energy' | 'social' | 'safety' | 'exploration' | 'creation' | 'rest'
  /** Intensità stimata (0-1) */
  intensity: number
  /** Confidenza nell'attribuzione (0-1) */
  confidence: number
  /** Tick di attribuzione */
  attributedAtTick: number
}

/**
 * Intenzione attribuita ad un'altra mente.
 * "Io credo che X intenda fare Y"
 */
export interface AttributedIntention {
  /** ID dell'intenzione */
  id: string
  /** Azione prevista */
  action: 'approach' | 'avoid' | 'attack' | 'cooperate' | 'communicate' | 'rest' | 'explore'
  /** Target dell'azione (se presente) */
  targetId?: AnimaId
  /** Confidenza (0-1) */
  confidence: number
  /** Tick di attribuzione */
  attributedAtTick: number
  /** Se l'azione si è poi verificata */
  wasVerified?: boolean
  /** Tick di verifica */
  verifiedAtTick?: number
}

/**
 * Modello mentale di un'altra Anima.
 * Questo è ciò che l'osservatore CREDE riguardo l'osservato.
 */
export interface MentalModel {
  /** ID dell'Anima modellata */
  targetId: AnimaId
  /** Nome (per riferimento) */
  targetName: string
  /** Personalità percepita (può essere sbagliata!) */
  perceivedPersonality: Partial<Personality>
  /** Stato emotivo percepito */
  perceivedEmotion: Emotion | 'unknown'
  /** Energia stimata */
  perceivedEnergy: number
  /** Credenze attribuite */
  attributedBeliefs: AttributedBelief[]
  /** Desideri attribuiti */
  attributedDesires: AttributedDesire[]
  /** Intenzioni attribuite */
  attributedIntentions: AttributedIntention[]
  /** Relazione percepita con sé */
  perceivedRelationshipToSelf: {
    type: 'friendly' | 'hostile' | 'neutral' | 'unknown'
    strength: number // -1 a 1
  }
  /** Quanto è affidabile/prevedibile questo individuo */
  predictability: number
  /** Storico di interazioni */
  interactionHistory: Array<{
    tick: number
    type: 'positive' | 'negative' | 'neutral'
    description: string
  }>
  /** Tick di creazione del modello */
  createdAtTick: number
  /** Tick di ultimo aggiornamento */
  lastUpdatedTick: number
  /** Accuratezza del modello (calcolata da previsioni vs realtà) */
  accuracy: number
}

/**
 * Stato del sistema Theory of Mind.
 */
export interface ToMState {
  /** Modelli mentali delle altre Animae */
  mentalModels: Map<AnimaId, MentalModel>
  /** Previsioni in attesa di verifica */
  pendingPredictions: Array<{
    id: string
    targetId: AnimaId
    prediction: AttributedIntention
    madeAtTick: number
    expiresAtTick: number
  }>
  /** Statistiche */
  stats: {
    modelCount: number
    predictionsMade: number
    predictionsCorrect: number
    predictionAccuracy: number
  }
  /** Capacità di mentalizzazione (varia tra individui) */
  mentalizingCapacity: number
  /** Tendenza a simulare vs teorizzare */
  simulationBias: number // 0 = pure theory, 1 = pure simulation
  /** Ultimo tick */
  lastTick: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato Theory of Mind iniziale.
 */
export function createToMState(
  anima: AnimaType,
  tick: number
): ToMState {
  // Capacità di mentalizzazione basata su socialità e curiosità
  const mentalizingCapacity = (anima.personality.sociality + anima.personality.curiosity) / 2

  // Simulation bias basato su personalità
  // Creativi simulano di più, analitici teorizzano di più
  const simulationBias = anima.personality.creativity * 0.7 +
    anima.personality.courage * 0.3

  return {
    mentalModels: new Map(),
    pendingPredictions: [],
    stats: {
      modelCount: 0,
      predictionsMade: 0,
      predictionsCorrect: 0,
      predictionAccuracy: 0.5,
    },
    mentalizingCapacity: clamp(mentalizingCapacity, 0.2, 0.9),
    simulationBias: clamp(simulationBias, 0.3, 0.7),
    lastTick: tick,
  }
}

/**
 * Eredita stato ToM dai genitori.
 */
export function inheritToMState(
  parentState: ToMState,
  childAnima: AnimaType,
  tick: number,
  otherParentState?: ToMState
): ToMState {
  // Eredita capacità (media genitori + mutazione)
  let mentalizingCapacity = parentState.mentalizingCapacity
  let simulationBias = parentState.simulationBias

  if (otherParentState) {
    mentalizingCapacity = (mentalizingCapacity + otherParentState.mentalizingCapacity) / 2
    simulationBias = (simulationBias + otherParentState.simulationBias) / 2
  }

  // Mutazione
  mentalizingCapacity += randomBetween(-0.1, 0.1)
  simulationBias += randomBetween(-0.1, 0.1)

  // Eredita modelli dei familiari
  const mentalModels = new Map<AnimaId, MentalModel>()

  // Il figlio "conosce" i genitori
  for (const [targetId, model] of parentState.mentalModels) {
    // Solo modelli di familiari diretti
    const interaction = model.interactionHistory.find(i => i.type === 'positive')
    if (interaction && model.perceivedRelationshipToSelf.type === 'friendly') {
      mentalModels.set(targetId, {
        ...model,
        // Il figlio ha impressioni vaghe
        perceivedPersonality: {
          sociality: model.perceivedPersonality.sociality,
        },
        attributedBeliefs: [],
        attributedDesires: [],
        attributedIntentions: [],
        interactionHistory: [], // Nessuna interazione diretta ancora
        accuracy: 0.3, // Bassa accuratezza iniziale
        createdAtTick: tick,
        lastUpdatedTick: tick,
      })
    }
  }

  return {
    mentalModels,
    pendingPredictions: [],
    stats: {
      modelCount: mentalModels.size,
      predictionsMade: 0,
      predictionsCorrect: 0,
      predictionAccuracy: 0.5,
    },
    mentalizingCapacity: clamp(mentalizingCapacity, 0.2, 0.95),
    simulationBias: clamp(simulationBias, 0.2, 0.8),
    lastTick: tick,
  }
}

// ============================================================================
// MENTAL MODEL CREATION & UPDATE
// ============================================================================

/**
 * Crea o aggiorna un modello mentale di un'altra Anima.
 */
export function updateMentalModel(
  state: ToMState,
  observer: AnimaType,
  observed: AnimaType,
  interactionType: 'observe' | 'interact' | 'communicate',
  tick: number
): ToMState {
  const existingModel = state.mentalModels.get(observed.id)

  // Inferisci stati mentali dall'osservazione
  const perceivedPersonality = inferPersonality(observed, existingModel)
  const perceivedEmotion = inferEmotion(observed)
  const perceivedEnergy = inferEnergy(observed, state.mentalizingCapacity)

  // Attribuisci credenze, desideri, intenzioni
  const attributedBeliefs = inferBeliefs(observed, observer, tick, existingModel)
  const attributedDesires = inferDesires(observed, tick, existingModel)
  const attributedIntentions = inferIntentions(observed, observer, tick, existingModel)

  // Determina relazione percepita
  const existingBond = observer.relationships.find(r => r.targetId === observed.id)
  const perceivedRelationshipToSelf = inferRelationship(observed, observer, existingBond)

  // Calcola predictability
  let predictability = 0.5
  if (existingModel) {
    // Basato su quanto le previsioni passate erano corrette
    const verifiedIntentions = existingModel.attributedIntentions.filter(i => i.wasVerified !== undefined)
    if (verifiedIntentions.length > 0) {
      const correct = verifiedIntentions.filter(i => i.wasVerified).length
      predictability = correct / verifiedIntentions.length
    }
  }

  // Aggiorna storico interazioni
  let interactionHistory = existingModel?.interactionHistory || []
  const interactionEntry = {
    tick,
    type: categorizeInteraction(interactionType, perceivedRelationshipToSelf.strength),
    description: `${interactionType} at tick ${tick}`,
  }
  interactionHistory = [...interactionHistory.slice(-19), interactionEntry]

  // Calcola accuratezza modello
  let accuracy = existingModel?.accuracy || 0.5
  // L'accuratezza migliora con più interazioni
  accuracy = clamp(accuracy + 0.02 * (interactionType === 'interact' ? 1 : 0.5), 0.1, 0.95)

  const newModel: MentalModel = {
    targetId: observed.id,
    targetName: observed.name,
    perceivedPersonality,
    perceivedEmotion,
    perceivedEnergy,
    attributedBeliefs,
    attributedDesires,
    attributedIntentions,
    perceivedRelationshipToSelf,
    predictability,
    interactionHistory,
    createdAtTick: existingModel?.createdAtTick || tick,
    lastUpdatedTick: tick,
    accuracy,
  }

  const mentalModels = new Map(state.mentalModels)
  mentalModels.set(observed.id, newModel)

  // Limita numero di modelli (ottimizzato)
  const maxModels = PERFORMANCE.TOM_SETTINGS.MAX_MENTAL_MODELS
  if (mentalModels.size > maxModels) {
    // Rimuovi i modelli più vecchi non interagiti
    const sortedByAge = Array.from(mentalModels.entries())
      .sort((a, b) => a[1].lastUpdatedTick - b[1].lastUpdatedTick)

    // Rimuovi modelli finché non siamo sotto il limite
    while (mentalModels.size > maxModels && sortedByAge.length > 0) {
      const oldest = sortedByAge.shift()
      if (oldest) mentalModels.delete(oldest[0])
    }
  }

  return {
    ...state,
    mentalModels,
    stats: {
      ...state.stats,
      modelCount: mentalModels.size,
    },
    lastTick: tick,
  }
}

/**
 * Inferisce la personalità di un'altra Anima dall'osservazione.
 */
function inferPersonality(
  observed: AnimaType,
  existingModel?: MentalModel
): Partial<Personality> {
  // Inferenza imperfetta: osservi comportamento → inferisci tratti

  const inferred: Partial<Personality> = {}

  // Socialità: basata su numero di relazioni visibili e stato
  if (observed.relationships.length > 3) {
    inferred.sociality = 0.7 + randomBetween(-0.1, 0.1)
  } else if (observed.relationships.length > 0) {
    inferred.sociality = 0.5 + randomBetween(-0.1, 0.1)
  } else {
    inferred.sociality = 0.3 + randomBetween(-0.1, 0.1)
  }

  // Curiosità: basata su stato (exploring, creating)
  if (observed.state === 'wandering' || observed.state === 'creating') {
    inferred.curiosity = 0.7 + randomBetween(-0.1, 0.1)
  } else {
    inferred.curiosity = 0.5 + randomBetween(-0.15, 0.15)
  }

  // Coraggio: basata su emozione e stato
  if (observed.emotion === 'anxious') {
    inferred.courage = 0.3 + randomBetween(-0.1, 0.1)
  } else if (observed.state === 'fighting') {
    inferred.courage = 0.8 + randomBetween(-0.1, 0.1)
  } else {
    inferred.courage = 0.5 + randomBetween(-0.1, 0.1)
  }

  // Creatività: basata su glifi creati
  if (observed.vocabulary.created.length > 3) {
    inferred.creativity = 0.7 + randomBetween(-0.1, 0.1)
  } else {
    inferred.creativity = 0.4 + randomBetween(-0.15, 0.15)
  }

  // Media con modello esistente (persistenza delle credenze)
  if (existingModel?.perceivedPersonality) {
    for (const key of Object.keys(inferred) as Array<keyof Personality>) {
      if (existingModel.perceivedPersonality[key] !== undefined) {
        inferred[key] = (inferred[key]! + existingModel.perceivedPersonality[key]!) / 2
      }
    }
  }

  return inferred
}

/**
 * Inferisce l'emozione di un'altra Anima.
 */
function inferEmotion(observed: AnimaType): Emotion | 'unknown' {
  // Osservazione diretta (con rumore)
  if (randomChance(0.8)) {
    return observed.emotion
  }
  return 'unknown'
}

/**
 * Inferisce l'energia di un'altra Anima (stima imprecisa).
 */
function inferEnergy(observed: AnimaType, mentalizingCapacity: number): number {
  // Più alta la capacità, più precisa la stima
  const noise = (1 - mentalizingCapacity) * 30
  return clamp(observed.energy + randomBetween(-noise, noise), 0, 100)
}

/**
 * Inferisce credenze di un'altra Anima.
 */
function inferBeliefs(
  observed: AnimaType,
  observer: AnimaType,
  tick: number,
  existingModel?: MentalModel
): AttributedBelief[] {
  const beliefs: AttributedBelief[] = []

  // Credenza sulla propria posizione (quasi sempre corretta)
  beliefs.push({
    id: generateId(),
    subject: 'location',
    content: `at position ${Math.round(observed.position.x)},${Math.round(observed.position.y)}`,
    confidence: 0.9,
    isAccurate: true, // L'osservato sa dove si trova
    attributedAtTick: tick,
  })

  // Credenza sulla propria energia
  beliefs.push({
    id: generateId(),
    subject: 'energy',
    content: observed.energy < 30 ? 'low energy' : observed.energy > 70 ? 'high energy' : 'moderate energy',
    confidence: 0.7,
    isAccurate: true,
    attributedAtTick: tick,
  })

  // Credenza sulla relazione con l'osservatore
  const bond = observed.relationships.find(r => r.targetId === observer.id)
  if (bond) {
    beliefs.push({
      id: generateId(),
      subject: 'relationship',
      content: `${bond.type} with observer`,
      confidence: 0.8,
      isAccurate: true,
      attributedAtTick: tick,
    })
  }

  // Mantieni alcune credenze dal modello precedente
  if (existingModel) {
    for (const oldBelief of existingModel.attributedBeliefs.slice(-3)) {
      if (!beliefs.find(b => b.subject === oldBelief.subject)) {
        beliefs.push({
          ...oldBelief,
          confidence: oldBelief.confidence * 0.9, // Decade nel tempo
        })
      }
    }
  }

  return beliefs.slice(0, 5) // Max 5 credenze
}

/**
 * Inferisce desideri di un'altra Anima.
 */
function inferDesires(
  observed: AnimaType,
  tick: number,
  existingModel?: MentalModel
): AttributedDesire[] {
  const desires: AttributedDesire[] = []

  // Desiderio energia (forte se bassa)
  desires.push({
    id: generateId(),
    type: 'energy',
    intensity: Math.max(0, 1 - observed.energy / 100),
    confidence: 0.8,
    attributedAtTick: tick,
  })

  // Desiderio sociale (basato su personalità percepita e stato)
  const socialDesire = observed.state === 'bonding' || observed.state === 'socializing' ? 0.8 :
    observed.relationships.length < 2 ? 0.6 : 0.3
  desires.push({
    id: generateId(),
    type: 'social',
    intensity: socialDesire,
    confidence: 0.6,
    attributedAtTick: tick,
  })

  // Desiderio sicurezza (alto se ansioso o energia bassa)
  if (observed.emotion === 'anxious' || observed.energy < 20) {
    desires.push({
      id: generateId(),
      type: 'safety',
      intensity: 0.8,
      confidence: 0.7,
      attributedAtTick: tick,
    })
  }

  // Desiderio esplorazione (basato su stato)
  if (observed.state === 'wandering') {
    desires.push({
      id: generateId(),
      type: 'exploration',
      intensity: 0.7,
      confidence: 0.6,
      attributedAtTick: tick,
    })
  }

  // Desiderio riposo
  if (observed.state === 'resting' || observed.state === 'dreaming') {
    desires.push({
      id: generateId(),
      type: 'rest',
      intensity: 0.8,
      confidence: 0.9,
      attributedAtTick: tick,
    })
  }

  return desires.slice(0, 4) // Max 4 desideri
}

/**
 * Inferisce intenzioni di un'altra Anima.
 */
function inferIntentions(
  observed: AnimaType,
  observer: AnimaType,
  tick: number,
  existingModel?: MentalModel
): AttributedIntention[] {
  const intentions: AttributedIntention[] = []

  // Inferisci intenzione primaria dallo stato
  switch (observed.state) {
    case 'awake':
    case 'wandering':
      intentions.push({
        id: generateId(),
        action: 'explore',
        confidence: 0.6,
        attributedAtTick: tick,
      })
      break

    case 'bonding':
    case 'socializing':
    case 'teaching':
    case 'learning':
      intentions.push({
        id: generateId(),
        action: 'cooperate',
        confidence: 0.7,
        attributedAtTick: tick,
      })
      break

    case 'fighting':
      intentions.push({
        id: generateId(),
        action: 'attack',
        confidence: 0.9,
        attributedAtTick: tick,
      })
      break

    case 'resting':
    case 'dreaming':
      intentions.push({
        id: generateId(),
        action: 'rest',
        confidence: 0.9,
        attributedAtTick: tick,
      })
      break

    case 'creating':
      // Creazione = cooperare con il mondo
      intentions.push({
        id: generateId(),
        action: 'cooperate',
        confidence: 0.5,
        attributedAtTick: tick,
      })
      break
  }

  // Se l'osservato si sta muovendo verso l'osservatore
  const dist = distance(observed.position, observer.position)
  if (dist < 5) {
    // Vicino - potrebbe voler interagire
    const bond = observed.relationships.find(r => r.targetId === observer.id)
    if (bond?.type === 'rival') {
      intentions.push({
        id: generateId(),
        action: 'attack',
        targetId: observer.id,
        confidence: 0.6,
        attributedAtTick: tick,
      })
    } else if (bond) {
      intentions.push({
        id: generateId(),
        action: 'approach',
        targetId: observer.id,
        confidence: 0.5,
        attributedAtTick: tick,
      })
    }
  }

  return intentions.slice(0, 3) // Max 3 intenzioni
}

/**
 * Inferisce la relazione percepita.
 */
function inferRelationship(
  observed: AnimaType,
  observer: AnimaType,
  existingBond?: Bond
): MentalModel['perceivedRelationshipToSelf'] {
  if (!existingBond) {
    return { type: 'unknown', strength: 0 }
  }

  switch (existingBond.type) {
    case 'friend':
      return { type: 'friendly', strength: existingBond.strength }
    case 'family':
      return { type: 'friendly', strength: existingBond.strength * 1.2 }
    case 'rival':
      return { type: 'hostile', strength: -existingBond.strength }
    case 'mentor':
      return { type: 'friendly', strength: existingBond.strength * 0.8 }
    case 'stranger':
      return { type: 'neutral', strength: 0.1 }
    default:
      return { type: 'neutral', strength: 0 }
  }
}

/**
 * Categorizza un'interazione.
 */
function categorizeInteraction(
  type: string,
  relationshipStrength: number
): 'positive' | 'negative' | 'neutral' {
  if (type === 'interact' && relationshipStrength > 0.3) return 'positive'
  if (type === 'interact' && relationshipStrength < -0.3) return 'negative'
  return 'neutral'
}

// ============================================================================
// PREDICTION
// ============================================================================

/**
 * Fa una previsione sul comportamento futuro di un'altra Anima.
 */
export function predictBehavior(
  state: ToMState,
  observer: AnimaType,
  targetId: AnimaId,
  tick: number
): {
  state: ToMState
  prediction: AttributedIntention | null
  confidence: number
} {
  const model = state.mentalModels.get(targetId)
  if (!model) {
    return { state, prediction: null, confidence: 0 }
  }

  // Usa le intenzioni attribuite per prevedere
  const intentions = model.attributedIntentions
  if (intentions.length === 0) {
    return { state, prediction: null, confidence: 0 }
  }

  // Seleziona l'intenzione più probabile
  const mostLikely = intentions.reduce((a, b) =>
    a.confidence > b.confidence ? a : b
  )

  // Crea predizione
  const prediction: AttributedIntention = {
    ...mostLikely,
    id: generateId(),
    attributedAtTick: tick,
  }

  // Aggiungi a previsioni in attesa
  const pendingPredictions = [
    ...state.pendingPredictions.filter(p => p.expiresAtTick > tick), // Rimuovi scadute
    {
      id: generateId(),
      targetId,
      prediction,
      madeAtTick: tick,
      expiresAtTick: tick + 50, // Scade dopo 50 ticks
    },
  ].slice(-20) // Max 20 previsioni pendenti

  // Confidenza basata su accuracy del modello e predictability del target
  const confidence = (model.accuracy + model.predictability) / 2 * mostLikely.confidence

  return {
    state: {
      ...state,
      pendingPredictions,
      stats: {
        ...state.stats,
        predictionsMade: state.stats.predictionsMade + 1,
      },
      lastTick: tick,
    },
    prediction,
    confidence,
  }
}

/**
 * Verifica una previsione contro il comportamento reale.
 */
export function verifyPrediction(
  state: ToMState,
  targetId: AnimaId,
  actualAction: string,
  tick: number
): ToMState {
  // Trova previsioni per questo target
  const relevantPredictions = state.pendingPredictions.filter(
    p => p.targetId === targetId && p.expiresAtTick >= tick
  )

  let correctCount = 0
  let totalVerified = 0

  for (const pred of relevantPredictions) {
    const wasCorrect = pred.prediction.action === actualAction ||
      (pred.prediction.action === 'cooperate' && ['socialize', 'communicate'].includes(actualAction)) ||
      (pred.prediction.action === 'avoid' && ['flee', 'rest'].includes(actualAction))

    if (wasCorrect) correctCount++
    totalVerified++

    // Aggiorna il modello mentale con il risultato
    const model = state.mentalModels.get(targetId)
    if (model) {
      const intentionIndex = model.attributedIntentions.findIndex(i => i.id === pred.prediction.id)
      if (intentionIndex >= 0) {
        model.attributedIntentions[intentionIndex] = {
          ...model.attributedIntentions[intentionIndex],
          wasVerified: wasCorrect,
          verifiedAtTick: tick,
        }
      }
    }
  }

  // Rimuovi previsioni verificate
  const pendingPredictions = state.pendingPredictions.filter(
    p => !relevantPredictions.includes(p)
  )

  // Aggiorna statistiche
  const newCorrect = state.stats.predictionsCorrect + correctCount
  const newTotal = state.stats.predictionsMade > 0 ? state.stats.predictionsMade : 1
  const newAccuracy = newCorrect / newTotal

  return {
    ...state,
    pendingPredictions,
    stats: {
      ...state.stats,
      predictionsCorrect: newCorrect,
      predictionAccuracy: newAccuracy,
    },
    lastTick: tick,
  }
}

// ============================================================================
// STRATEGIC REASONING
// ============================================================================

/**
 * Determina la migliore strategia di interazione basata sul modello mentale.
 */
export function determineStrategy(
  state: ToMState,
  observer: AnimaType,
  targetId: AnimaId
): {
  strategy: 'cooperate' | 'compete' | 'avoid' | 'neutral'
  reasoning: string
  confidence: number
} {
  const model = state.mentalModels.get(targetId)

  if (!model) {
    return {
      strategy: 'neutral',
      reasoning: 'no mental model available',
      confidence: 0.3,
    }
  }

  // Analizza relazione percepita
  const relationship = model.perceivedRelationshipToSelf

  // Analizza desideri del target
  const targetDesires = model.attributedDesires

  // Determina strategia
  if (relationship.type === 'hostile' || relationship.strength < -0.5) {
    return {
      strategy: 'avoid',
      reasoning: 'target appears hostile',
      confidence: 0.7 * model.accuracy,
    }
  }

  if (relationship.type === 'friendly' || relationship.strength > 0.5) {
    // Controlla se possiamo aiutarci a vicenda
    const targetWantsEnergy = targetDesires.find(d => d.type === 'energy' && d.intensity > 0.6)
    const targetWantsSocial = targetDesires.find(d => d.type === 'social' && d.intensity > 0.5)

    if (targetWantsEnergy && observer.energy > 50) {
      return {
        strategy: 'cooperate',
        reasoning: 'target needs energy, we can help',
        confidence: 0.8 * model.accuracy,
      }
    }

    if (targetWantsSocial) {
      return {
        strategy: 'cooperate',
        reasoning: 'target wants social interaction',
        confidence: 0.7 * model.accuracy,
      }
    }

    return {
      strategy: 'cooperate',
      reasoning: 'positive relationship',
      confidence: 0.6 * model.accuracy,
    }
  }

  // Predittabilità bassa = cautela
  if (model.predictability < 0.3) {
    return {
      strategy: 'avoid',
      reasoning: 'target is unpredictable',
      confidence: 0.5,
    }
  }

  return {
    strategy: 'neutral',
    reasoning: 'no strong signals',
    confidence: 0.4,
  }
}

// ============================================================================
// BEHAVIOR MODIFIERS
// ============================================================================

/**
 * Ottiene modificatori comportamentali dal sistema ToM.
 */
export function getToMModifiers(
  state: ToMState,
  nearbyTargetIds: AnimaId[]
): {
  approachBonus: number
  avoidBonus: number
  cooperateBonus: number
  competeBonus: number
  cautionBonus: number
} {
  let approachBonus = 0
  let avoidBonus = 0
  let cooperateBonus = 0
  let competeBonus = 0
  let cautionBonus = 0

  for (const targetId of nearbyTargetIds) {
    const model = state.mentalModels.get(targetId)
    if (!model) continue

    const rel = model.perceivedRelationshipToSelf

    if (rel.type === 'friendly') {
      approachBonus += 0.1 * rel.strength
      cooperateBonus += 0.15 * rel.strength
    } else if (rel.type === 'hostile') {
      avoidBonus += 0.2 * Math.abs(rel.strength)
      competeBonus += 0.1 * Math.abs(rel.strength)
    }

    // Bassa predictability = cautela
    if (model.predictability < 0.4) {
      cautionBonus += 0.1
    }

    // Intenzioni di attacco = fuga
    const attackIntention = model.attributedIntentions.find(i => i.action === 'attack')
    if (attackIntention) {
      avoidBonus += 0.3 * attackIntention.confidence
    }
  }

  return {
    approachBonus: clamp(approachBonus, 0, 0.5),
    avoidBonus: clamp(avoidBonus, 0, 0.5),
    cooperateBonus: clamp(cooperateBonus, 0, 0.5),
    competeBonus: clamp(competeBonus, 0, 0.3),
    cautionBonus: clamp(cautionBonus, 0, 0.4),
  }
}

// ============================================================================
// TICK PROCESSING
// ============================================================================

/**
 * Processa un tick del sistema Theory of Mind.
 * OTTIMIZZATO: Ridotto il numero di aggiornamenti per tick.
 */
export function processToMTick(
  state: ToMState,
  observer: AnimaType,
  nearbyAnimae: AnimaType[],
  tick: number
): ToMState {
  let updated = state

  // Aggiorna modelli mentali per Animae vicine (OTTIMIZZATO: ridotto da 5)
  const maxUpdates = PERFORMANCE.TOM_SETTINGS.MAX_UPDATES_PER_TICK
  for (const other of nearbyAnimae.slice(0, maxUpdates)) {
    const interactionType = observer.state === 'bonding' || observer.state === 'socializing'
      ? 'interact'
      : 'observe'

    updated = updateMentalModel(updated, observer, other, interactionType, tick)
  }

  // Verifica previsioni (OTTIMIZZATO: limitato invece di tutti)
  const maxVerifications = PERFORMANCE.TOM_SETTINGS.MAX_VERIFICATIONS_PER_TICK
  const actionMap: Record<AnimaState, string> = {
    awake: 'explore',
    resting: 'rest',
    dreaming: 'rest',
    creating: 'cooperate',
    bonding: 'cooperate',
    wandering: 'explore',
    dying: 'avoid',
    fighting: 'attack',
    teaching: 'cooperate',
    learning: 'cooperate',
    nurturing: 'cooperate',
    socializing: 'cooperate',
    eating: 'explore',
  }

  for (const other of nearbyAnimae.slice(0, maxVerifications)) {
    const actualAction = actionMap[other.state] || 'neutral'
    updated = verifyPrediction(updated, other.id, actualAction, tick)
  }

  // Rimuovi previsioni scadute
  updated = {
    ...updated,
    pendingPredictions: updated.pendingPredictions.filter(p => p.expiresAtTick > tick),
    lastTick: tick,
  }

  return updated
}

/**
 * Ottiene un sommario del modello mentale di un target.
 */
export function getMentalModelSummary(
  state: ToMState,
  targetId: AnimaId
): string | null {
  const model = state.mentalModels.get(targetId)
  if (!model) return null

  const desires = model.attributedDesires
    .filter(d => d.intensity > 0.5)
    .map(d => d.type)
    .join(', ')

  const intentions = model.attributedIntentions
    .filter(i => i.confidence > 0.5)
    .map(i => i.action)
    .join(', ')

  return `${model.targetName}: ${model.perceivedRelationshipToSelf.type} (${model.accuracy.toFixed(2)} accuracy), wants: ${desires || 'unknown'}, intends: ${intentions || 'unknown'}`
}
