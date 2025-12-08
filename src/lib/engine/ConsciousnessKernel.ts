/**
 * VAEL - ConsciousnessKernel
 *
 * Sistema di meta-cognizione per le Animae.
 * Permette alle creature di avere:
 * - Un modello di sé stesse (self-model)
 * - Attenzione selettiva su stimoli rilevanti
 * - Simulazione interna di scenari futuri
 * - "Pensiero riflessivo" - pensare al proprio pensiero
 *
 * Questo è il PRIMO PASSO verso l'intelligenza emergente:
 * un'entità che non solo agisce, ma è CONSAPEVOLE di agire.
 */

import {
  Anima as AnimaType,
  AnimaId,
  Memory,
  Bond,
  Personality,
  Vector2D,
  ZoneType,
  GlyphMeaning,
} from '../types'
import { generateId, clamp, randomBetween, randomChance, distance } from './utils'

// ============================================================================
// TYPES - Strutture dati per la coscienza
// ============================================================================

/**
 * SelfModel: come l'Anima percepisce sé stessa.
 * Non è necessariamente accurato - può avere distorsioni!
 */
export interface SelfModel {
  /** Stima della propria energia (può essere sbagliata) */
  perceivedEnergy: number
  /** Stima del proprio status sociale (0-1) */
  perceivedSocialStatus: number
  /** Stima della propria competenza in diverse aree */
  perceivedCompetences: {
    exploration: number   // Quanto sono bravo a esplorare
    social: number        // Quanto sono bravo socialmente
    survival: number      // Quanto sono bravo a sopravvivere
    creativity: number    // Quanto sono creativo
  }
  /** Autostima generale (0-1) */
  selfEsteem: number
  /** Ultima volta che il self-model è stato aggiornato */
  lastUpdatedTick: number
  /** Quanto il self-model è accurato (0-1, calcolato da discrepanze) */
  accuracy: number
}

/**
 * AttentionFocus: su cosa l'Anima sta focalizzando l'attenzione.
 */
export interface AttentionFocus {
  /** Tipo di focus attuale */
  type: 'entity' | 'location' | 'internal' | 'memory' | 'concept' | 'none'
  /** ID dell'entità se focus su altra Anima */
  entityId?: AnimaId
  /** Posizione se focus su luogo */
  location?: Vector2D
  /** Ricordo se focus su memoria */
  memoryId?: string
  /** Concetto astratto se focus su idea */
  concept?: GlyphMeaning
  /** Intensità dell'attenzione (0-1) */
  intensity: number
  /** Da quanti tick è focalizzato */
  duration: number
  /** Quanto è stabile il focus (0-1, decrementa se distratto) */
  stability: number
}

/**
 * InternalSimulation: scenario immaginato dall'Anima.
 * Permette di "simulare" azioni prima di farle.
 */
export interface InternalSimulation {
  /** ID della simulazione */
  id: string
  /** Azione immaginata */
  action: string
  /** Esito previsto (positivo/negativo) */
  predictedOutcome: number
  /** Confidenza nella previsione (0-1) */
  confidence: number
  /** Tick di creazione */
  createdAtTick: number
  /** Se l'azione è stata poi eseguita realmente */
  wasExecuted: boolean
  /** Esito reale (se eseguita) */
  actualOutcome?: number
}

/**
 * MetaThought: un pensiero RIGUARDO al proprio pensiero.
 * "Sto pensando che forse dovrei..." - ricorsione cognitiva!
 */
export interface MetaThought {
  /** ID del pensiero */
  id: string
  /** Tipo di meta-pensiero */
  type: 'evaluation' | 'planning' | 'reflection' | 'doubt' | 'insight'
  /** Contenuto (codificato come riferimenti) */
  content: {
    aboutAction?: string      // Azione su cui rifletto
    aboutEntity?: AnimaId     // Entità su cui rifletto
    aboutSelf?: keyof SelfModel['perceivedCompetences']
  }
  /** Valenza emotiva (-1 a 1) */
  valence: number
  /** Tick di generazione */
  tick: number
  /** Impatto sul comportamento (quanto ha influenzato) */
  behavioralImpact: number
}

/**
 * ConsciousnessState: stato completo della coscienza di un'Anima.
 */
export interface ConsciousnessState {
  /** Modello di sé */
  selfModel: SelfModel
  /** Focus attentivo attuale */
  attention: AttentionFocus
  /** Ultime simulazioni interne */
  simulations: InternalSimulation[]
  /** Meta-pensieri recenti */
  metaThoughts: MetaThought[]
  /** Livello generale di coscienza (0-1, basso durante sogno/riposo) */
  awarenessLevel: number
  /** "Stream of consciousness" - flusso di ids recenti processati */
  consciousnessStream: string[]
  /** Quanto spesso l'Anima fa meta-cognizione */
  metacognitionRate: number
  /** Tick dell'ultimo aggiornamento */
  lastTick: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea uno stato di coscienza iniziale per un'Anima.
 * Le Animae nascono con coscienza "primitiva" che evolve.
 */
export function createConsciousnessState(
  anima: AnimaType,
  tick: number
): ConsciousnessState {
  // Self-model iniziale basato sulla realtà (ma con rumore)
  const selfModel: SelfModel = {
    perceivedEnergy: anima.energy * randomBetween(0.8, 1.2), // Percezione imprecisa
    perceivedSocialStatus: anima.relationships.length / 5, // Stima basica
    perceivedCompetences: {
      exploration: anima.personality.curiosity * randomBetween(0.7, 1.3),
      social: anima.personality.sociality * randomBetween(0.7, 1.3),
      survival: (anima.energy / 100) * randomBetween(0.8, 1.2),
      creativity: anima.personality.creativity * randomBetween(0.7, 1.3),
    },
    selfEsteem: 0.5, // Autostima neutrale iniziale
    lastUpdatedTick: tick,
    accuracy: 0.5, // Precisione iniziale media
  }

  // Attenzione iniziale: focus interno (auto-esplorazione)
  const attention: AttentionFocus = {
    type: 'internal',
    intensity: 0.3,
    duration: 0,
    stability: 0.5,
  }

  return {
    selfModel,
    attention,
    simulations: [],
    metaThoughts: [],
    awarenessLevel: anima.state === 'awake' ? 0.7 : 0.2,
    consciousnessStream: [],
    metacognitionRate: 0.1 + anima.personality.curiosity * 0.2, // Più curiosi = più meta-cognizione
    lastTick: tick,
  }
}

/**
 * Eredita stato di coscienza dai genitori.
 * I figli non ereditano i ricordi ma la STRUTTURA cognitiva.
 */
export function inheritConsciousnessState(
  parentConsciousness: ConsciousnessState,
  childAnima: AnimaType,
  tick: number,
  otherParentConsciousness?: ConsciousnessState
): ConsciousnessState {
  // Eredita tendenze metacognitive con mutazione
  let metacognitionRate = parentConsciousness.metacognitionRate
  if (otherParentConsciousness) {
    metacognitionRate = (metacognitionRate + otherParentConsciousness.metacognitionRate) / 2
  }
  metacognitionRate *= randomBetween(0.9, 1.1) // Mutazione ±10%
  metacognitionRate = clamp(metacognitionRate, 0.05, 0.5)

  // Self-model fresco basato sul nuovo individuo
  const selfModel: SelfModel = {
    perceivedEnergy: childAnima.energy,
    perceivedSocialStatus: 0.1, // Neonato = basso status
    perceivedCompetences: {
      exploration: childAnima.personality.curiosity,
      social: childAnima.personality.sociality,
      survival: 0.3, // Bassa fiducia iniziale
      creativity: childAnima.personality.creativity,
    },
    selfEsteem: 0.4 + parentConsciousness.selfModel.selfEsteem * 0.2, // Un po' ereditata
    lastUpdatedTick: tick,
    accuracy: 0.3, // Bassa accuratezza iniziale - deve imparare
  }

  return {
    selfModel,
    attention: {
      type: 'internal',
      intensity: 0.5,
      duration: 0,
      stability: 0.5,
    },
    simulations: [],
    metaThoughts: [],
    awarenessLevel: 0.5,
    consciousnessStream: [],
    metacognitionRate,
    lastTick: tick,
  }
}

// ============================================================================
// ATTENTION SYSTEM
// ============================================================================

/**
 * Aggiorna il focus attentivo basandosi su stimoli esterni e interni.
 * L'attenzione è una risorsa limitata!
 */
export function updateAttention(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  tick: number
): ConsciousnessState {
  let attention = { ...consciousness.attention }

  // Decrementa stabilità col tempo (attenzione si disperde)
  attention.stability = Math.max(0, attention.stability - 0.02)
  attention.duration++

  // Calcola "salienza" di stimoli esterni
  const stimuliSalience: Array<{
    type: AttentionFocus['type']
    target: Partial<AttentionFocus>
    salience: number
  }> = []

  // Stimoli da Animae vicine
  for (const other of nearbyAnimae) {
    const dist = distance(anima.position, other.position)
    const relationship = anima.relationships.find(r => r.targetId === other.id)

    let salience = 0
    // Familiari attirano più attenzione
    if (relationship?.type === 'family') salience += 0.4
    // Rivali attirano attenzione (minaccia)
    if (relationship?.type === 'rival') salience += 0.5
    // Vicinanza aumenta salienza
    salience += Math.max(0, (10 - dist) / 10) * 0.3
    // Animae in movimento attirano attenzione
    if (other.state === 'fighting' || other.state === 'bonding') salience += 0.3

    if (salience > 0.2) {
      stimuliSalience.push({
        type: 'entity',
        target: { entityId: other.id },
        salience,
      })
    }
  }

  // Stimoli interni (bisogni)
  if (anima.energy < 30) {
    // Fame attira attenzione interna
    stimuliSalience.push({
      type: 'internal',
      target: {},
      salience: (30 - anima.energy) / 30,
    })
  }

  // Memorie recenti intense possono catturare attenzione
  const recentMemories = anima.memories.slice(-5)
  for (const memory of recentMemories) {
    if (memory.intensity > 0.7) {
      stimuliSalience.push({
        type: 'memory',
        target: { memoryId: memory.id },
        salience: memory.intensity * 0.5,
      })
    }
  }

  // Se stabilità bassa e c'è stimolo più saliente, shift attenzione
  if (attention.stability < 0.3 && stimuliSalience.length > 0) {
    // Trova stimolo più saliente
    const mostSalient = stimuliSalience.reduce((max, s) =>
      s.salience > max.salience ? s : max
    )

    // Shift solo se molto più saliente del focus attuale
    if (mostSalient.salience > attention.intensity * 1.5) {
      attention = {
        type: mostSalient.type,
        ...mostSalient.target,
        intensity: mostSalient.salience,
        duration: 0,
        stability: 0.7, // Nuovo focus = alta stabilità iniziale
      }
    }
  }

  // Attenzione sostenuta aumenta gradualmente intensità
  if (attention.stability > 0.5) {
    attention.intensity = Math.min(1, attention.intensity + 0.01)
  }

  return {
    ...consciousness,
    attention,
    lastTick: tick,
  }
}

/**
 * Forza il focus su un target specifico.
 * Usato quando eventi importanti accadono.
 */
export function forceAttention(
  consciousness: ConsciousnessState,
  focus: Partial<AttentionFocus>,
  tick: number
): ConsciousnessState {
  return {
    ...consciousness,
    attention: {
      type: focus.type || 'none',
      entityId: focus.entityId,
      location: focus.location,
      memoryId: focus.memoryId,
      concept: focus.concept,
      intensity: focus.intensity || 0.8,
      duration: 0,
      stability: 0.9, // Attenzione forzata = molto stabile inizialmente
    },
    lastTick: tick,
  }
}

// ============================================================================
// SELF-MODEL UPDATES
// ============================================================================

/**
 * Aggiorna il modello di sé basandosi su feedback reali.
 * Questo è APPRENDIMENTO su sé stessi!
 */
export function updateSelfModel(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  actionTaken: string,
  outcome: number, // Positivo = successo, negativo = fallimento
  tick: number
): ConsciousnessState {
  const selfModel = { ...consciousness.selfModel }

  // Aggiorna percezione energia (tende verso realtà)
  selfModel.perceivedEnergy = selfModel.perceivedEnergy * 0.8 + anima.energy * 0.2

  // Aggiorna competenze basate su outcome
  const learningRate = 0.1

  switch (actionTaken) {
    case 'explore':
    case 'move':
      // Feedback su esplorazione
      selfModel.perceivedCompetences.exploration = clamp(
        selfModel.perceivedCompetences.exploration + outcome * learningRate,
        0, 1
      )
      break

    case 'socialize':
      // Feedback su socialità
      selfModel.perceivedCompetences.social = clamp(
        selfModel.perceivedCompetences.social + outcome * learningRate,
        0, 1
      )
      break

    case 'rest':
      // Feedback su sopravvivenza
      if (anima.energy > selfModel.perceivedEnergy) {
        selfModel.perceivedCompetences.survival = clamp(
          selfModel.perceivedCompetences.survival + 0.05,
          0, 1
        )
      }
      break

    case 'create':
      // Feedback su creatività
      selfModel.perceivedCompetences.creativity = clamp(
        selfModel.perceivedCompetences.creativity + outcome * learningRate,
        0, 1
      )
      break
  }

  // Aggiorna autostima basata su outcome generale
  selfModel.selfEsteem = clamp(
    selfModel.selfEsteem + outcome * 0.03,
    0.1, 0.9 // Mai completamente 0 o 1
  )

  // Calcola accuratezza (quanto self-model corrisponde a realtà)
  const realCompetences = {
    exploration: anima.personality.curiosity,
    social: anima.personality.sociality,
    survival: anima.energy / 100,
    creativity: anima.personality.creativity,
  }
  const errors = Object.keys(realCompetences).map(k => {
    const key = k as keyof typeof realCompetences
    return Math.abs(selfModel.perceivedCompetences[key] - realCompetences[key])
  })
  const avgError = errors.reduce((a, b) => a + b, 0) / errors.length
  selfModel.accuracy = 1 - avgError

  selfModel.lastUpdatedTick = tick

  return {
    ...consciousness,
    selfModel,
    lastTick: tick,
  }
}

// ============================================================================
// INTERNAL SIMULATION (Immaginazione)
// ============================================================================

/**
 * Simula internamente un'azione prima di eseguirla.
 * Questa è la capacità di "immaginare" scenari!
 */
export function simulateAction(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  action: string,
  context: {
    nearbyCount: number
    energy: number
    zone: ZoneType
  },
  tick: number
): { consciousness: ConsciousnessState; simulation: InternalSimulation } {
  // Usa il self-model per prevedere outcome
  const selfModel = consciousness.selfModel
  let predictedOutcome = 0
  let confidence = 0.5

  switch (action) {
    case 'explore':
      // Prevede successo basato su competenza percepita
      predictedOutcome = selfModel.perceivedCompetences.exploration * 0.5 +
        (context.energy > 50 ? 0.3 : -0.2)
      confidence = selfModel.accuracy * 0.8
      break

    case 'socialize':
      // Prevede successo sociale
      predictedOutcome = selfModel.perceivedCompetences.social * 0.5 +
        (context.nearbyCount > 0 ? 0.3 : -0.5)
      confidence = selfModel.accuracy * 0.7
      break

    case 'rest':
      // Riposo quasi sempre ok se energia bassa
      predictedOutcome = context.energy < 50 ? 0.6 : 0.2
      confidence = 0.8 // Alta confidenza su riposo
      break

    case 'create':
      // Creatività imprevedibile
      predictedOutcome = selfModel.perceivedCompetences.creativity * 0.4 +
        selfModel.selfEsteem * 0.3
      confidence = selfModel.accuracy * 0.5
      break

    case 'flee':
      // Fuga quasi sempre "successo" ma negativo emotivamente
      predictedOutcome = 0.3 // Sopravvivi ma non è positivo
      confidence = 0.7
      break

    default:
      predictedOutcome = 0.1
      confidence = 0.3
  }

  // Aggiungi rumore alla previsione (simulazione imperfetta)
  predictedOutcome += randomBetween(-0.2, 0.2) * (1 - confidence)

  const simulation: InternalSimulation = {
    id: generateId(),
    action,
    predictedOutcome: clamp(predictedOutcome, -1, 1),
    confidence,
    createdAtTick: tick,
    wasExecuted: false,
  }

  // Mantieni solo ultime 10 simulazioni
  const simulations = [...consciousness.simulations.slice(-9), simulation]

  return {
    consciousness: {
      ...consciousness,
      simulations,
      lastTick: tick,
    },
    simulation,
  }
}

/**
 * Confronta simulazione con realtà dopo esecuzione.
 * Questo migliora la capacità predittiva!
 */
export function evaluateSimulation(
  consciousness: ConsciousnessState,
  simulationId: string,
  actualOutcome: number,
  tick: number
): ConsciousnessState {
  const simulations = consciousness.simulations.map(s => {
    if (s.id === simulationId) {
      return {
        ...s,
        wasExecuted: true,
        actualOutcome,
      }
    }
    return s
  })

  // Trova la simulazione
  const sim = simulations.find(s => s.id === simulationId)
  if (!sim || sim.actualOutcome === undefined) {
    return { ...consciousness, simulations }
  }

  // Calcola errore di previsione
  const predictionError = Math.abs(sim.predictedOutcome - actualOutcome)

  // Genera meta-pensiero sulla previsione
  let metaThought: MetaThought | null = null

  if (predictionError > 0.5) {
    // Grande errore = dubbio/insight
    metaThought = {
      id: generateId(),
      type: predictionError > 0.7 ? 'insight' : 'doubt',
      content: { aboutAction: sim.action },
      valence: actualOutcome > sim.predictedOutcome ? 0.3 : -0.3,
      tick,
      behavioralImpact: 0.3,
    }
  } else if (predictionError < 0.2 && sim.confidence > 0.6) {
    // Previsione accurata + alta confidenza = rinforzo positivo
    metaThought = {
      id: generateId(),
      type: 'evaluation',
      content: { aboutAction: sim.action },
      valence: 0.4,
      tick,
      behavioralImpact: 0.1,
    }
  }

  const metaThoughts = metaThought
    ? [...consciousness.metaThoughts.slice(-19), metaThought]
    : consciousness.metaThoughts

  return {
    ...consciousness,
    simulations,
    metaThoughts,
    lastTick: tick,
  }
}

// ============================================================================
// META-COGNITION (Thinking about thinking)
// ============================================================================

/**
 * Processo di meta-cognizione: l'Anima riflette su sé stessa.
 * Viene chiamato periodicamente (rate dipende da metacognitionRate).
 */
export function performMetacognition(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  tick: number
): ConsciousnessState {
  // Solo se passa il rate check
  if (!randomChance(consciousness.metacognitionRate)) {
    return consciousness
  }

  // Incrementa awareness durante meta-cognizione
  let awarenessLevel = Math.min(1, consciousness.awarenessLevel + 0.05)

  // Genera un meta-pensiero
  const metaThought = generateMetaThought(consciousness, anima, tick)

  // Aggiorna consciousness stream
  const consciousnessStream = [
    ...consciousness.consciousnessStream.slice(-49),
    metaThought.id,
  ]

  const metaThoughts = [...consciousness.metaThoughts.slice(-19), metaThought]

  return {
    ...consciousness,
    awarenessLevel,
    metaThoughts,
    consciousnessStream,
    lastTick: tick,
  }
}

/**
 * Genera un meta-pensiero basato su stato attuale.
 */
function generateMetaThought(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  tick: number
): MetaThought {
  const selfModel = consciousness.selfModel
  const recentSims = consciousness.simulations.slice(-5)

  // Determina tipo di meta-pensiero basato su contesto

  // Se tante previsioni sbagliate recentemente → dubbio
  const wrongPredictions = recentSims.filter(s =>
    s.wasExecuted &&
    s.actualOutcome !== undefined &&
    Math.abs(s.predictedOutcome - s.actualOutcome) > 0.5
  )

  if (wrongPredictions.length >= 2) {
    return {
      id: generateId(),
      type: 'doubt',
      content: { aboutSelf: 'exploration' }, // Dubbio sulle proprie capacità
      valence: -0.3,
      tick,
      behavioralImpact: 0.2,
    }
  }

  // Se autostima bassa → riflessione
  if (selfModel.selfEsteem < 0.3) {
    return {
      id: generateId(),
      type: 'reflection',
      content: { aboutSelf: 'survival' },
      valence: -0.2,
      tick,
      behavioralImpact: 0.15,
    }
  }

  // Se autostima alta e tanti legami → valutazione positiva
  if (selfModel.selfEsteem > 0.7 && anima.relationships.length > 2) {
    return {
      id: generateId(),
      type: 'evaluation',
      content: { aboutSelf: 'social' },
      valence: 0.4,
      tick,
      behavioralImpact: 0.1,
    }
  }

  // Se focus su altra entità a lungo → riflessione su di essa
  if (consciousness.attention.type === 'entity' &&
      consciousness.attention.duration > 10 &&
      consciousness.attention.entityId) {
    return {
      id: generateId(),
      type: 'reflection',
      content: { aboutEntity: consciousness.attention.entityId },
      valence: 0,
      tick,
      behavioralImpact: 0.1,
    }
  }

  // Default: pianificazione
  return {
    id: generateId(),
    type: 'planning',
    content: { aboutAction: anima.energy < 50 ? 'rest' : 'explore' },
    valence: 0.1,
    tick,
    behavioralImpact: 0.05,
  }
}

// ============================================================================
// AWARENESS LEVEL MANAGEMENT
// ============================================================================

/**
 * Aggiorna il livello di coscienza basato su stato Anima.
 */
export function updateAwarenessLevel(
  consciousness: ConsciousnessState,
  animaState: string,
  tick: number
): ConsciousnessState {
  let awarenessLevel = consciousness.awarenessLevel

  switch (animaState) {
    case 'awake':
    case 'eating':
    case 'fighting':
      // Alta coscienza quando attivi
      awarenessLevel = clamp(awarenessLevel + 0.05, 0, 1)
      break

    case 'bonding':
    case 'socializing':
    case 'teaching':
    case 'learning':
      // Coscienza moderata durante interazioni
      awarenessLevel = clamp(awarenessLevel, 0.4, 0.9)
      break

    case 'resting':
      // Coscienza cala durante riposo
      awarenessLevel = clamp(awarenessLevel - 0.1, 0.2, 0.6)
      break

    case 'dreaming':
      // Coscienza bassa ma non zero (sogni lucidi possibili!)
      awarenessLevel = clamp(awarenessLevel - 0.15, 0.1, 0.4)
      break

    case 'dying':
      // Coscienza si spegne
      awarenessLevel = clamp(awarenessLevel - 0.2, 0, 0.3)
      break

    case 'creating':
      // Stato di "flow" - alta coscienza focalizzata
      awarenessLevel = clamp(awarenessLevel + 0.1, 0.6, 1)
      break
  }

  return {
    ...consciousness,
    awarenessLevel,
    lastTick: tick,
  }
}

// ============================================================================
// INTEGRATION HELPERS
// ============================================================================

/**
 * Processa un tick completo di coscienza.
 * Da chiamare ogni tick nel loop principale.
 */
export function processConsciousnessTick(
  consciousness: ConsciousnessState,
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  tick: number
): ConsciousnessState {
  // 1. Aggiorna livello di awareness
  let updated = updateAwarenessLevel(consciousness, anima.state, tick)

  // 2. Aggiorna attenzione (se cosciente abbastanza)
  if (updated.awarenessLevel > 0.3) {
    updated = updateAttention(updated, anima, nearbyAnimae, zone, tick)
  }

  // 3. Esegui meta-cognizione (se cosciente abbastanza)
  if (updated.awarenessLevel > 0.5) {
    updated = performMetacognition(updated, anima, tick)
  }

  return updated
}

/**
 * Ottiene un bonus/malus al decision making basato sulla coscienza.
 * Usato per influenzare il comportamento.
 */
export function getConsciousnessModifiers(consciousness: ConsciousnessState): {
  explorationBonus: number
  socialBonus: number
  restBonus: number
  createBonus: number
  fleeBonus: number
} {
  const selfModel = consciousness.selfModel
  const metaThoughts = consciousness.metaThoughts.slice(-5)

  // Calcola bonus basati su self-model e meta-thoughts
  let explorationBonus = selfModel.perceivedCompetences.exploration - 0.5
  let socialBonus = selfModel.perceivedCompetences.social - 0.5
  let restBonus = selfModel.selfEsteem < 0.3 ? 0.2 : 0
  let createBonus = selfModel.perceivedCompetences.creativity - 0.5
  let fleeBonus = selfModel.selfEsteem < 0.2 ? 0.3 : 0

  // Meta-thoughts recenti influenzano comportamento
  for (const thought of metaThoughts) {
    if (thought.type === 'doubt') {
      // Dubbio riduce azioni rischiose
      explorationBonus -= 0.1
      fleeBonus += 0.1
    } else if (thought.type === 'insight') {
      // Insight aumenta curiosità
      explorationBonus += 0.15
      createBonus += 0.1
    } else if (thought.type === 'evaluation' && thought.valence > 0) {
      // Valutazione positiva aumenta fiducia
      socialBonus += 0.1
      createBonus += 0.05
    }
  }

  // Attenuazione basata su awareness (meno coscienti = meno influenza)
  const attenuation = consciousness.awarenessLevel

  return {
    explorationBonus: explorationBonus * attenuation,
    socialBonus: socialBonus * attenuation,
    restBonus: restBonus * attenuation,
    createBonus: createBonus * attenuation,
    fleeBonus: fleeBonus * attenuation,
  }
}
