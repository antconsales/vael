/**
 * VAEL - CognitiveSystem
 *
 * Sistema cognitivo unificato che integra tutti i moduli avanzati:
 * - ConsciousnessKernel: meta-cognizione e auto-consapevolezza
 * - CuriosityDrive: motivazione intrinseca e ricerca di novità
 * - CompositionalLanguage: linguaggio emergente compositivo
 * - DreamConsolidation: consolidamento memorie durante il sonno
 * - TheoryOfMind: modellazione delle altre menti
 *
 * Questo modulo orchestra tutti i sistemi cognitivi per creare
 * un'intelligenza EMERGENTE nelle Animae.
 */

import { Anima as AnimaType, AnimaId, ZoneType, Memory } from '../types'

// Import dei sistemi cognitivi
import {
  ConsciousnessState,
  createConsciousnessState,
  inheritConsciousnessState,
  processConsciousnessTick,
  updateSelfModel,
  simulateAction,
  evaluateSimulation,
  forceAttention,
  getConsciousnessModifiers,
} from './ConsciousnessKernel'

import {
  CuriosityState,
  createCuriosityState,
  inheritCuriosityState,
  processCuriosityTick,
  processStimulus,
  getCuriosityModifiers,
  encodeEntity,
  encodeLocation,
  learnPattern,
} from './CuriosityDrive'

import {
  LanguageState,
  createLanguageState,
  inheritLanguageState,
  createPhrase,
  understandPhrase,
  generatePhrase,
  exchangePhrases,
  calculateLanguageComplexity,
  createCompositeConcept,
} from './CompositionalLanguage'

import {
  DreamState,
  createDreamState,
  inheritDreamState,
  enterSleep,
  exitSleep,
  processDreamTick,
  createDreamMemory,
  accessSemanticMemory,
  getDreamModifiers,
} from './DreamConsolidation'

import {
  ToMState,
  createToMState,
  inheritToMState,
  updateMentalModel,
  predictBehavior,
  determineStrategy,
  processToMTick,
  getToMModifiers,
} from './TheoryOfMind'

// ============================================================================
// UNIFIED COGNITIVE STATE
// ============================================================================

/**
 * Stato cognitivo completo di un'Anima.
 * Unisce tutti i sistemi in un'unica struttura.
 */
export interface CognitiveState {
  /** Meta-cognizione e consapevolezza */
  consciousness: ConsciousnessState
  /** Motivazione intrinseca e curiosità */
  curiosity: CuriosityState
  /** Linguaggio compositivo */
  language: LanguageState
  /** Consolidamento onirico */
  dreams: DreamState
  /** Theory of Mind */
  theoryOfMind: ToMState
  /** Statistiche aggregate */
  stats: {
    cognitiveComplexity: number  // 0-1, misura complessiva
    learningRate: number         // Velocità di apprendimento
    adaptability: number         // Capacità di adattamento
    socialIntelligence: number   // Intelligenza sociale
    creativity: number           // Creatività emergente
  }
  /** Ultimo tick di aggiornamento */
  lastTick: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato cognitivo iniziale per un'Anima.
 */
export function createCognitiveState(
  anima: AnimaType,
  tick: number
): CognitiveState {
  return {
    consciousness: createConsciousnessState(anima, tick),
    curiosity: createCuriosityState(anima, tick),
    language: createLanguageState(anima, tick),
    dreams: createDreamState(anima, tick),
    theoryOfMind: createToMState(anima, tick),
    stats: calculateCognitiveStats(anima),
    lastTick: tick,
  }
}

/**
 * Eredita stato cognitivo dai genitori.
 */
export function inheritCognitiveState(
  parentState: CognitiveState,
  childAnima: AnimaType,
  tick: number,
  otherParentState?: CognitiveState
): CognitiveState {
  return {
    consciousness: inheritConsciousnessState(
      parentState.consciousness,
      childAnima,
      tick,
      otherParentState?.consciousness
    ),
    curiosity: inheritCuriosityState(
      parentState.curiosity,
      childAnima,
      tick,
      otherParentState?.curiosity
    ),
    language: inheritLanguageState(
      parentState.language,
      childAnima,
      tick,
      otherParentState?.language
    ),
    dreams: inheritDreamState(
      parentState.dreams,
      childAnima,
      tick,
      otherParentState?.dreams
    ),
    theoryOfMind: inheritToMState(
      parentState.theoryOfMind,
      childAnima,
      tick,
      otherParentState?.theoryOfMind
    ),
    stats: calculateCognitiveStats(childAnima),
    lastTick: tick,
  }
}

/**
 * Calcola statistiche cognitive aggregate.
 */
function calculateCognitiveStats(anima: AnimaType): CognitiveState['stats'] {
  const personality = anima.personality

  return {
    cognitiveComplexity: (personality.curiosity + personality.creativity + personality.sociality) / 3,
    learningRate: 0.5 + personality.curiosity * 0.3,
    adaptability: personality.courage * 0.4 + personality.creativity * 0.3 + personality.curiosity * 0.3,
    socialIntelligence: personality.sociality * 0.6 + personality.creativity * 0.2 + personality.curiosity * 0.2,
    creativity: personality.creativity * 0.5 + personality.curiosity * 0.3 + personality.courage * 0.2,
  }
}

// ============================================================================
// UNIFIED TICK PROCESSING
// ============================================================================

/**
 * Processa un tick cognitivo completo.
 * Questo è il "cervello" dell'Anima che pensa.
 */
export function processCognitiveTick(
  cognitiveState: CognitiveState,
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  tick: number
): CognitiveState {
  let state = { ...cognitiveState }

  // 1. CONSCIOUSNESS: Aggiorna consapevolezza e attenzione
  state.consciousness = processConsciousnessTick(
    state.consciousness,
    anima,
    nearbyAnimae,
    zone,
    tick
  )

  // 2. CURIOSITY: Processa stimoli e genera reward intrinseco
  state.curiosity = processCuriosityTick(
    state.curiosity,
    anima,
    nearbyAnimae,
    zone,
    tick
  )

  // 3. THEORY OF MIND: Aggiorna modelli mentali degli altri
  state.theoryOfMind = processToMTick(
    state.theoryOfMind,
    anima,
    nearbyAnimae,
    tick
  )

  // 4. DREAMS: Se dorme, processa consolidamento
  if (anima.state === 'dreaming' || anima.state === 'resting') {
    // Entra nel sonno se non ci sei già
    if (state.dreams.sleepPhase === 'awake') {
      state.dreams = enterSleep(state.dreams, anima, tick)
    }
    state.dreams = processDreamTick(state.dreams, anima, tick)
  } else {
    // Esci dal sonno se eri dentro
    if (state.dreams.sleepPhase !== 'awake') {
      state.dreams = exitSleep(state.dreams, tick)
    }
  }

  // 5. LANGUAGE: Non ha tick processing continuo, viene usato on-demand

  // Aggiorna timestamp
  state.lastTick = tick

  return state
}

// ============================================================================
// BEHAVIORAL INTEGRATION
// ============================================================================

/**
 * Combina tutti i modificatori cognitivi per influenzare il comportamento.
 */
export function getCombinedCognitiveModifiers(
  state: CognitiveState,
  nearbyAnimaeIds: AnimaId[]
): {
  exploreBonus: number
  socialBonus: number
  restBonus: number
  createBonus: number
  fleeBonus: number
  cautionBonus: number
  cooperateBonus: number
} {
  // Raccoglie modificatori da ogni sistema
  const consciousnessModifiers = getConsciousnessModifiers(state.consciousness)
  const curiosityModifiers = getCuriosityModifiers(state.curiosity)
  const dreamModifiers = getDreamModifiers(state.dreams)
  const tomModifiers = getToMModifiers(state.theoryOfMind, nearbyAnimaeIds)

  // Combina i modificatori
  return {
    exploreBonus: (
      consciousnessModifiers.explorationBonus +
      curiosityModifiers.exploreBonus +
      dreamModifiers.explorationBonus
    ) / 3,

    socialBonus: (
      consciousnessModifiers.socialBonus +
      curiosityModifiers.socialBonus +
      dreamModifiers.socialBonus +
      tomModifiers.cooperateBonus
    ) / 4,

    restBonus: (
      consciousnessModifiers.restBonus +
      curiosityModifiers.restBonus +
      dreamModifiers.restBonus
    ) / 3,

    createBonus: (
      consciousnessModifiers.createBonus +
      curiosityModifiers.createBonus +
      dreamModifiers.creativityBonus
    ) / 3,

    fleeBonus: (
      consciousnessModifiers.fleeBonus +
      tomModifiers.avoidBonus +
      dreamModifiers.cautionBonus
    ) / 3,

    cautionBonus: (
      tomModifiers.cautionBonus +
      dreamModifiers.cautionBonus
    ) / 2,

    cooperateBonus: tomModifiers.cooperateBonus,
  }
}

/**
 * Decide se comunicare e cosa comunicare.
 */
export function decideCommunication(
  state: CognitiveState,
  anima: AnimaType,
  targetId: AnimaId,
  tick: number
): {
  shouldCommunicate: boolean
  intention?: Parameters<typeof generatePhrase>[2]
} {
  const model = state.theoryOfMind.mentalModels.get(targetId)

  if (!model) {
    // Non conosce l'altro, potrebbe voler salutare
    return {
      shouldCommunicate: true,
      intention: { type: 'greet' },
    }
  }

  // Analizza la relazione
  const relationship = model.perceivedRelationshipToSelf

  if (relationship.type === 'hostile') {
    // Non comunicare con ostili (o avvertire del pericolo)
    return {
      shouldCommunicate: relationship.strength < -0.3,
      intention: { type: 'warn' },
    }
  }

  if (relationship.type === 'friendly') {
    // Comunicazione amichevole
    const emotion = anima.emotion
    if (emotion === 'joyful' || emotion === 'peaceful') {
      return {
        shouldCommunicate: true,
        intention: { type: 'express_emotion', emotion },
      }
    }
    return {
      shouldCommunicate: true,
      intention: { type: 'greet' },
    }
  }

  // Con sconosciuti, 50% chance di salutare
  return {
    shouldCommunicate: Math.random() < 0.5,
    intention: { type: 'greet' },
  }
}

// ============================================================================
// LEARNING INTEGRATION
// ============================================================================

/**
 * Applica l'apprendimento cognitivo dopo un'azione.
 */
export function applyCognitiveLearning(
  state: CognitiveState,
  anima: AnimaType,
  action: string,
  outcome: number,
  tick: number
): CognitiveState {
  let updated = { ...state }

  // 1. Aggiorna self-model basato sull'outcome
  updated.consciousness = updateSelfModel(
    updated.consciousness,
    anima,
    action,
    outcome,
    tick
  )

  // 2. Verifica simulazioni passate
  const recentSimulations = updated.consciousness.simulations.filter(
    s => !s.wasExecuted && s.action === action
  )
  for (const sim of recentSimulations) {
    updated.consciousness = evaluateSimulation(
      updated.consciousness,
      sim.id,
      outcome,
      tick
    )
  }

  // 3. Se outcome interessante, apprendi pattern
  if (Math.abs(outcome) > 0.5) {
    const encoding = encodeEntity(anima)
    updated.curiosity = learnPattern(
      updated.curiosity,
      encoding,
      Math.abs(outcome),
      tick
    )
  }

  return updated
}

// ============================================================================
// SIMULATION FOR DECISION MAKING
// ============================================================================

/**
 * Simula mentalmente un'azione prima di eseguirla.
 * Usa il sistema di coscienza per "immaginare" il risultato.
 */
export function simulateActionMentally(
  state: CognitiveState,
  anima: AnimaType,
  action: string,
  context: {
    nearbyCount: number
    zone: ZoneType
  },
  tick: number
): {
  state: CognitiveState
  predictedOutcome: number
  confidence: number
} {
  const result = simulateAction(
    state.consciousness,
    anima,
    action,
    {
      nearbyCount: context.nearbyCount,
      energy: anima.energy,
      zone: context.zone,
    },
    tick
  )

  return {
    state: {
      ...state,
      consciousness: result.consciousness,
    },
    predictedOutcome: result.simulation.predictedOutcome,
    confidence: result.simulation.confidence,
  }
}

// ============================================================================
// SOCIAL INTELLIGENCE
// ============================================================================

/**
 * Valuta la strategia migliore con un altro individuo.
 */
export function evaluateSocialStrategy(
  state: CognitiveState,
  anima: AnimaType,
  targetId: AnimaId
): {
  strategy: 'cooperate' | 'compete' | 'avoid' | 'neutral'
  reasoning: string
  confidence: number
} {
  return determineStrategy(state.theoryOfMind, anima, targetId)
}

/**
 * Predice il comportamento futuro di un altro individuo.
 */
export function predictOtherBehavior(
  state: CognitiveState,
  observer: AnimaType,
  targetId: AnimaId,
  tick: number
): {
  state: CognitiveState
  predictedAction: string | null
  confidence: number
} {
  const result = predictBehavior(state.theoryOfMind, observer, targetId, tick)

  return {
    state: {
      ...state,
      theoryOfMind: result.state,
    },
    predictedAction: result.prediction?.action || null,
    confidence: result.confidence,
  }
}

// ============================================================================
// MEMORY & DREAMS
// ============================================================================

/**
 * Accede alla conoscenza semantica (memorie consolidate).
 */
export function recallKnowledge(
  state: CognitiveState,
  key: string,
  tick: number
): {
  state: CognitiveState
  knowledge: string | null
  confidence: number
} {
  const result = accessSemanticMemory(state.dreams, key, tick)

  if (!result.memory) {
    return {
      state: { ...state, dreams: result.state },
      knowledge: null,
      confidence: 0,
    }
  }

  return {
    state: { ...state, dreams: result.state },
    knowledge: result.memory.content.value,
    confidence: result.memory.content.confidence,
  }
}

/**
 * Crea una memoria del sogno se l'Anima ha appena sognato.
 */
export function getRecentDreamMemory(
  state: CognitiveState,
  tick: number
): Memory | null {
  const recentDreams = state.dreams.recentDreams.filter(
    d => tick - (d.startTick + d.duration) < 10 // Sognato negli ultimi 10 ticks
  )

  if (recentDreams.length === 0) return null

  const mostRecentDream = recentDreams[recentDreams.length - 1]
  return createDreamMemory(mostRecentDream, tick)
}

// ============================================================================
// LANGUAGE & COMMUNICATION
// ============================================================================

/**
 * Genera una frase per comunicare.
 */
export function generateCommunication(
  state: CognitiveState,
  anima: AnimaType,
  intention: Parameters<typeof generatePhrase>[2],
  tick: number
): {
  state: CognitiveState
  phrase: ReturnType<typeof generatePhrase>['phrase']
} {
  const result = generatePhrase(state.language, anima, intention, tick)

  return {
    state: {
      ...state,
      language: result.state,
    },
    phrase: result.phrase,
  }
}

/**
 * Processa una comunicazione ricevuta.
 */
export function receiveCommunication(
  state: CognitiveState,
  listener: AnimaType,
  phrase: NonNullable<ReturnType<typeof generatePhrase>['phrase']>,
  tick: number
): {
  state: CognitiveState
  understanding: number
  interpretation: string
  emotionalResponse: string
} {
  const result = understandPhrase(state.language, listener, phrase, tick)

  return {
    state: {
      ...state,
      language: result.state,
    },
    understanding: result.understanding,
    interpretation: result.interpretation,
    emotionalResponse: result.emotionalResponse,
  }
}

// ============================================================================
// STATISTICS & METRICS
// ============================================================================

/**
 * Calcola la complessità cognitiva totale di un'Anima.
 */
export function calculateCognitiveComplexity(state: CognitiveState): number {
  // Awareness level
  const awarenessScore = state.consciousness.awarenessLevel

  // Curiosity (exploration progress)
  const curiosityScore = state.curiosity.curiosityLevel *
    (1 - state.curiosity.boredom) *
    (1 - state.curiosity.informationAnxiety)

  // Language complexity
  const languageStats = calculateLanguageComplexity(state.language)
  const languageScore = languageStats.total

  // Dream consolidation (semantic memories)
  const dreamScore = Math.min(1, state.dreams.semanticMemories.length / 30)

  // Theory of Mind (mental models)
  const tomScore = Math.min(1, state.theoryOfMind.mentalModels.size / 20) *
    state.theoryOfMind.stats.predictionAccuracy

  // Media pesata
  return (
    awarenessScore * 0.2 +
    curiosityScore * 0.2 +
    languageScore * 0.2 +
    dreamScore * 0.2 +
    tomScore * 0.2
  )
}

/**
 * Ottiene un rapporto sullo stato cognitivo.
 */
export function getCognitiveReport(state: CognitiveState): string {
  const complexity = calculateCognitiveComplexity(state)
  const languageStats = calculateLanguageComplexity(state.language)

  return `
Cognitive Report:
- Complexity: ${(complexity * 100).toFixed(1)}%
- Awareness: ${(state.consciousness.awarenessLevel * 100).toFixed(1)}%
- Curiosity: ${(state.curiosity.curiosityLevel * 100).toFixed(1)}%
- Language: ${(languageStats.total * 100).toFixed(1)}%
- Semantic Memories: ${state.dreams.semanticMemories.length}
- Mental Models: ${state.theoryOfMind.mentalModels.size}
- Prediction Accuracy: ${(state.theoryOfMind.stats.predictionAccuracy * 100).toFixed(1)}%
- Dreams: ${state.dreams.recentDreams.length}
- Insights: ${state.dreams.stats.insightsGenerated}
`.trim()
}

// ============================================================================
// EXPORTS
// ============================================================================

// Re-export dei tipi per comodità
export type {
  ConsciousnessState,
  CuriosityState,
  LanguageState,
  DreamState,
  ToMState,
}
