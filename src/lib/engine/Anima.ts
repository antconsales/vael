/**
 * VAEL - Anima Class
 *
 * Ogni Anima è un'entità autonoma nel mondo VAEL.
 * Ha una personalità, memoria, relazioni, e impara dalle esperienze.
 *
 * ARCHITETTURA ML:
 * Il comportamento è governato da un sistema di pesi (Brain) che può essere:
 * 1. Tabellare semplice (attuale) - pesi che si aggiornano con rinforzo
 * 2. Q-Learning (futuro) - tabella stato-azione
 * 3. Neural Network (futuro) - rete per policy/value
 *
 * Per integrare ML più avanzato, sostituire il metodo `decideAction()`.
 */

import {
  Anima as AnimaType,
  AnimaId,
  Vector2D,
  Personality,
  Brain,
  Memory,
  MemoryType,
  Bond,
  BondType,
  AnimaState,
  Emotion,
  ZoneType,
  Vocabulary,
  Glyph,
  GlyphMeaning,
  Morphology,
  ShapeType,
  Body,
  BiomeType,
  PhysicsState,
  Voice,
  SoundVocabulary,
  Metabolism,
  Resource,
  MaterialType,
  Waste,
  QBrain,
  FitnessMetrics,
} from '../types'
import { ANIMA, LEARNING, ZONES, METABOLISM } from './constants'
import {
  createQBrain,
  createQState,
  encodeState,
  selectAction as qSelectAction,
  updateQ,
  decayEpsilon,
  calculateReward as qCalculateReward,
  inheritQBrain,
  QAction,
} from './QLearning'
import {
  reinforce as neuralReinforce,
  calculateReward as neuralCalculateReward,
  encodeInput as neuralEncodeInput,
  NeuralAction,
} from './NeuralBrain'
import {
  generatePrimordialBody,
  generateChildBody,
  generatePhysicsState,
  calculateMovementSpeed,
} from './Body'
import {
  generateVoiceFromBrain,
  inheritVoice,
  createSoundEmission,
  getAvailableSoundType,
} from './SoundEngine'
import type { SoundEmission, CognitiveStateRef } from '../types'
import {
  CognitiveState,
  createCognitiveState,
  inheritCognitiveState,
  getCombinedCognitiveModifiers,
} from './CognitiveSystem'
import {
  generateId,
  generateAnimaName,
  generatePersonality,
  generateBrain,
  inheritPersonality,
  inheritBrain,
  inheritHue,
  randomBetween,
  randomChance,
  randomInt,
  clamp,
  clampPosition,
  distance,
  calculateEmotion,
  getZoneAt,
} from './utils'

// ============================================================================
// AZIONI POSSIBILI
// ============================================================================

export type AnimaAction =
  | { type: 'move'; direction: Vector2D }
  | { type: 'rest' }
  | { type: 'explore' }
  | { type: 'socialize'; targetId: AnimaId }
  | { type: 'create' }
  | { type: 'flee'; fromId: AnimaId }

// ============================================================================
// COGNITIVE STATE HELPERS
// ============================================================================

/** Converte CognitiveState completo in CognitiveStateRef per serializzazione */
function toCognitiveStateRef(state: CognitiveState): CognitiveStateRef {
  return {
    consciousness: {
      awarenessLevel: state.consciousness.awarenessLevel,
      currentFocus: state.consciousness.attention ? {
        type: state.consciousness.attention.type,
        intensity: state.consciousness.attention.intensity,
      } : null,
    },
    curiosity: {
      curiosityLevel: state.curiosity.curiosityLevel,
      boredom: state.curiosity.boredom,
      intrinsicReward: state.curiosity.intrinsicReward,
    },
    language: {
      vocabularySize: state.language.glyphRoles.size,
      grammarComplexity: state.language.grammarRules.length / 20, // Normalizzato 0-1
    },
    dreams: {
      sleepPhase: state.dreams.sleepPhase,
      dreamsCount: state.dreams.recentDreams.length,
      insightsGenerated: state.dreams.stats.insightsGenerated,
    },
    theoryOfMind: {
      mentalModelsCount: state.theoryOfMind.mentalModels.size,
      predictionAccuracy: state.theoryOfMind.stats.predictionAccuracy,
    },
    stats: state.stats,
    lastTick: state.lastTick,
  }
}

/** Cache per stati cognitivi completi (Map: animaId → CognitiveState) */
const cognitiveStateCache = new Map<string, CognitiveState>()

/** Ottiene lo stato cognitivo completo dalla cache o lo crea */
export function getCognitiveState(anima: AnimaType, tick: number): CognitiveState {
  const cached = cognitiveStateCache.get(anima.id)
  if (cached) return cached

  // Se non in cache, crea uno nuovo
  const newState = createCognitiveState(anima, tick)
  cognitiveStateCache.set(anima.id, newState)
  return newState
}

/** Aggiorna lo stato cognitivo nella cache e nell'Anima */
export function updateCognitiveState(
  anima: AnimaType,
  state: CognitiveState
): AnimaType {
  cognitiveStateCache.set(anima.id, state)
  return {
    ...anima,
    cognitive: toCognitiveStateRef(state),
  }
}

/** Pulisce la cache per Animae trascese */
export function cleanCognitiveCache(animaId: string): void {
  cognitiveStateCache.delete(animaId)
}

// ============================================================================
// FACTORY FUNCTIONS
// ============================================================================

/** Crea un'Anima primordiale (Generazione 0) */
export function createPrimordialAnima(tick: number): AnimaType {
  const id = generateId()
  const hue = randomBetween(0, 360)

  // Genera corpo con appendici primordiali
  const body = generatePrimordialBody(tick)
  const currentBiome: BiomeType = 'shallows' // Primordiali nascono nelle acque basse

  // Genera stato fisico iniziale
  const physics = generatePhysicsState(body, ANIMA.INITIAL_SIZE, ANIMA.INITIAL_ENERGY, currentBiome)

  // IMPORTANTE: Genera brain PRIMA della morfologia!
  // La rete neurale influenza l'aspetto visivo dell'Anima
  const personality = generatePersonality()
  const brain = generateBrain()

  // Morfologia influenzata dalla rete neurale - ogni Anima ha un aspetto unico!
  const morphology = generatePrimordialMorphology(brain)

  // Crea Anima base (senza cognitive per ora)
  const baseAnima: AnimaType = {
    id,
    name: generateAnimaName(0),
    generation: 0,
    lineage: [],

    position: {
      x: randomInt(5, 75),
      y: randomInt(5, 55), // Distribuite su tutto lo spazio verticale
    },
    energy: ANIMA.INITIAL_ENERGY,
    size: ANIMA.INITIAL_SIZE,
    hue,
    morphology,

    // NUOVO: Corpo fisico con appendici
    body,
    currentBiome,
    physics,

    personality,
    brain,

    memories: [
      {
        id: generateId(),
        tick,
        type: 'birth',
        data: { primordial: true },
        intensity: 1.0,
      },
    ],
    relationships: [],

    vocabulary: createInitialVocabulary(id, tick),

    // NUOVO: Voce unica derivata dalla Neural Network!
    voice: generateVoiceFromBrain(brain),
    // NUOVO: Vocabolario sonoro iniziale
    soundVocabulary: createInitialSoundVocabulary(),

    // NUOVO: Metabolismo iniziale
    metabolism: generateInitialMetabolism(tick),

    // FITNESS: Inizializzazione per selezione naturale
    fitness: generateInitialFitness(tick),
    offspringCount: 0,

    state: 'awake',
    emotion: 'curious',
    age: 0,
    lastActionTick: tick,

    bornAtTick: tick,
    transcendedAtTick: null,
    transcendenceCause: null,
  }

  // COGNIZIONE AVANZATA: Crea stato cognitivo iniziale
  const cognitiveState = createCognitiveState(baseAnima, tick)
  cognitiveStateCache.set(id, cognitiveState)

  return {
    ...baseAnima,
    cognitive: toCognitiveStateRef(cognitiveState),
  }
}

/** Crea un'Anima figlia */
export function createChildAnima(
  parent: AnimaType,
  tick: number,
  otherParent?: AnimaType
): AnimaType {
  const id = generateId()
  const generation = parent.generation + 1

  // Costruisci lineage
  const lineage = [parent.id, ...parent.lineage].slice(0, 3)

  // Eredita personalità
  const personality = inheritPersonality(
    parent.personality,
    otherParent?.personality
  )

  // Eredita brain (PRIMA della morfologia - la NN influenza l'aspetto!)
  const brain = inheritBrain(parent.brain, otherParent?.brain)

  // Eredita colore con mutazione
  const hue = otherParent
    ? inheritHue((parent.hue + otherParent.hue) / 2)
    : inheritHue(parent.hue)

  // Eredita morfologia con mutazioni INFLUENZATE dalla Neural Network!
  // La rete neurale del figlio determina quanto "diverge" dai genitori
  const morphology = inheritMorphology(
    parent.morphology,
    generation,
    otherParent?.morphology,
    brain  // NUOVO: passa il brain per influenzare la morfologia!
  )

  // Posizione vicino al genitore
  const position = clampPosition({
    x: parent.position.x + randomInt(-3, 3),
    y: parent.position.y + randomInt(-3, 3),
  })

  // NUOVO: Eredita corpo con appendici e possibili mutazioni
  const currentBiome: BiomeType = parent.currentBiome || 'shallows'
  const parentBody = parent.body || generatePrimordialBody(tick)
  const otherParentBody = otherParent?.body

  const body = generateChildBody(
    parentBody,
    generation,
    tick,
    currentBiome,
    otherParentBody
  )

  // NUOVO: Genera stato fisico
  const childEnergy = ANIMA.INITIAL_ENERGY * 0.7
  const childSize = ANIMA.INITIAL_SIZE * 0.8
  const physics = generatePhysicsState(body, childSize, childEnergy, currentBiome)

  // Crea Anima base (senza cognitive per ora)
  const baseChild: AnimaType = {
    id,
    name: generateAnimaName(generation),
    generation,
    lineage,

    position,
    energy: childEnergy,
    size: childSize,
    hue,
    morphology,

    // NUOVO: Corpo fisico ereditato con mutazioni
    body,
    currentBiome,
    physics,

    personality,
    brain,

    memories: [
      {
        id: generateId(),
        tick,
        type: 'birth',
        data: {
          parentId: parent.id,
          parentName: parent.name,
          otherParentId: otherParent?.id,
          appendagesCount: body.appendages.length,
        },
        intensity: 1.0,
      },
    ],
    relationships: [
      {
        targetId: parent.id,
        type: 'family',
        strength: 0.8,
        formedAtTick: tick,
        lastInteractionTick: tick,
      },
    ],

    vocabulary: inheritVocabulary(id, tick, parent.vocabulary, otherParent?.vocabulary),

    // NUOVO: Voce ereditata con mutazioni (mix dei genitori + rete neurale del figlio)
    voice: inheritVoice(parent.voice, otherParent?.voice),
    // NUOVO: Vocabolario sonoro ereditato
    soundVocabulary: inheritSoundVocabulary(parent.soundVocabulary, otherParent?.soundVocabulary),

    // NUOVO: Metabolismo ereditato con mutazioni
    metabolism: inheritMetabolism(
      parent.metabolism || generateInitialMetabolism(tick),
      tick,
      otherParent?.metabolism
    ),

    // FITNESS: Iniziale per selezione naturale
    fitness: generateInitialFitness(tick),
    offspringCount: 0,

    state: 'awake',
    emotion: 'curious',
    age: 0,
    lastActionTick: tick,

    bornAtTick: tick,
    transcendedAtTick: null,
    transcendenceCause: null,
  }

  // COGNIZIONE AVANZATA: Eredita stato cognitivo dai genitori
  const parentCognitive = cognitiveStateCache.get(parent.id)
  const otherParentCognitive = otherParent ? cognitiveStateCache.get(otherParent.id) : undefined

  let childCognitive: CognitiveState
  if (parentCognitive) {
    // Eredita dai genitori
    childCognitive = inheritCognitiveState(parentCognitive, baseChild, tick, otherParentCognitive)
  } else {
    // Se il genitore non ha cognitive, crea uno nuovo
    childCognitive = createCognitiveState(baseChild, tick)
  }
  cognitiveStateCache.set(id, childCognitive)

  return {
    ...baseChild,
    cognitive: toCognitiveStateRef(childCognitive),
  }
}

// ============================================================================
// DECISION MAKING
// ============================================================================

/**
 * Modificatori cognitivi che influenzano le decisioni.
 * Prodotti dai 5 sistemi cognitivi avanzati.
 */
export interface CognitiveModifiers {
  exploreBonus: number
  socialBonus: number
  restBonus: number
  createBonus: number
  fleeBonus: number
  cautionBonus: number
  cooperateBonus: number
}

/**
 * Decide l'azione da compiere usando la Neural Network + Q-Learning + Memorie + COGNIZIONE.
 *
 * IMPLEMENTAZIONE ML COMPLETA:
 * - Neural Network per probabilità base
 * - Q-Learning per esperienza passata
 * - Memorie per evitare errori
 * - COGNIZIONE AVANZATA per consapevolezza, curiosità, ToM, sogni
 *
 * Ritorna sia l'azione che l'Anima aggiornata (con stato salvato per learning).
 */
export function decideAction(
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  currentZone: ZoneType,
  currentTick: number,
  currentCycle?: 'dawn' | 'day' | 'dusk' | 'night',
  cognitiveModifiers?: CognitiveModifiers
): { action: AnimaAction; updatedAnima: AnimaType } {
  const { personality, brain, energy, state } = anima

  // Se sta morendo, non fa nulla
  if (state === 'dying') {
    return { action: { type: 'rest' }, updatedAnima: anima }
  }

  // Se ha rete neurale, usala per decisioni emergenti con learning!
  if (brain.neuralNetwork) {
    return decideWithNeuralNetwork(anima, nearbyAnimae, currentZone, currentCycle || 'day', cognitiveModifiers)
  }

  // Fallback al sistema legacy se non c'è rete neurale
  const action = decideLegacy(anima, nearbyAnimae, currentZone, personality, brain, energy)
  return { action, updatedAnima: anima }
}

/**
 * Decisione usando Neural Network + Q-Learning + Memorie + COGNIZIONE - APPRENDIMENTO REALE!
 *
 * Il sistema combina:
 * 1. Neural Network per probabilità base (pattern recognition)
 * 2. Q-Learning per esperienza passata (cosa ha funzionato?)
 * 3. Memorie per evitare errori ripetuti
 * 4. COGNIZIONE AVANZATA: consapevolezza, curiosità, ToM, sogni
 *
 * Salva lo stato corrente per il learning differito (reward dopo azione).
 */
function decideWithNeuralNetwork(
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  cycle: 'dawn' | 'day' | 'dusk' | 'night',
  cognitiveModifiers?: CognitiveModifiers
): { action: AnimaAction; updatedAnima: AnimaType } {
  const network = anima.brain.neuralNetwork!
  const nearbyCount = nearbyAnimae.length

  // === 1. ENCODE INPUT PER NEURAL NETWORK ===
  const input = neuralEncodeInput(anima, nearbyCount, zone, cycle)

  // Forward pass: Input → Hidden (ReLU)
  const hidden: number[] = new Array(network.hiddenSize).fill(0)
  for (let h = 0; h < network.hiddenSize; h++) {
    let sum = network.biasHidden[h]
    for (let i = 0; i < network.inputSize; i++) {
      sum += input[i] * network.weightsInputHidden[i][h]
    }
    hidden[h] = Math.max(0, sum) // ReLU
  }

  // Hidden → Output (probabilità grezze)
  const output: number[] = new Array(network.outputSize).fill(0)
  for (let o = 0; o < network.outputSize; o++) {
    let sum = network.biasOutput[o]
    for (let h = 0; h < network.hiddenSize; h++) {
      sum += hidden[h] * network.weightsHiddenOutput[h][o]
    }
    output[o] = sum
  }

  // === 2. MODIFICA PROBABILITÀ CON Q-LEARNING (se presente) ===
  let qBrain = anima.brain.qBrain
  let qBonus = [0, 0, 0, 0, 0, 0] // Bonus per ogni azione da Q-table

  if (qBrain) {
    const qState = createQState(anima, nearbyCount, zone, cycle)
    const stateKey = encodeState(qState)

    // Ottieni Q-values per questo stato
    const qValues = qBrain.qTable[stateKey]
    if (qValues) {
      const actions = ['move', 'rest', 'explore', 'socialize', 'create', 'flee']
      actions.forEach((action, i) => {
        qBonus[i] = (qValues[action] || 0) * 0.5 // Peso del Q-learning
      })
    }
  }

  // === 3. MODIFICA CON MEMORIE (evita errori passati) ===
  const memoryBonus = [0, 0, 0, 0, 0, 0]
  const recentMemories = anima.memories.slice(-20) // Ultime 20 memorie

  for (const memory of recentMemories) {
    // Memorie negative riducono probabilità di certe azioni
    if (memory.type === 'near_death' || memory.type === 'witnessed_death') {
      memoryBonus[5] += 0.2 * memory.intensity // Bonus a flee
      memoryBonus[3] -= 0.1 * memory.intensity // Penalità a socialize
    }
    // Memorie positive aumentano socialità
    if (memory.type === 'bond_formed' || memory.type === 'received_gift') {
      memoryBonus[3] += 0.15 * memory.intensity // Bonus a socialize
    }
    // Ricordi di creazione aumentano creatività
    if (memory.type === 'creation') {
      memoryBonus[4] += 0.1 * memory.intensity // Bonus a create
    }
    // Scoperta aumenta esplorazione
    if (memory.type === 'discovery') {
      memoryBonus[2] += 0.15 * memory.intensity // Bonus a explore
    }
  }

  // === 3.5 GLIFI FUNZIONALI: i glifi influenzano il comportamento! ===
  const glyphMods = getGlyphBehaviorModifiers(anima)
  const glyphBonus = [
    0,                          // move
    glyphMods.restBonus,        // rest
    glyphMods.exploreBonus,     // explore
    glyphMods.socializeBonus,   // socialize
    glyphMods.createBonus,      // create
    glyphMods.fleeBonus,        // flee
  ]

  // === 3.6 COGNIZIONE AVANZATA: i 5 sistemi cognitivi influenzano il comportamento! ===
  // ConsciousnessKernel, CuriosityDrive, CompositionalLanguage, DreamConsolidation, TheoryOfMind
  const cognitiveBonus = cognitiveModifiers ? [
    0,                                          // move - neutro
    cognitiveModifiers.restBonus * 0.5,         // rest - più riposo se awareness bassa
    cognitiveModifiers.exploreBonus * 0.5,      // explore - curiosità alta = esplora!
    (cognitiveModifiers.socialBonus + cognitiveModifiers.cooperateBonus) * 0.3, // socialize - ToM
    cognitiveModifiers.createBonus * 0.5,       // create - creatività da consciousness
    (cognitiveModifiers.fleeBonus + cognitiveModifiers.cautionBonus) * 0.3, // flee - cautela ToM
  ] : [0, 0, 0, 0, 0, 0]

  // === 4. COMBINA TUTTO E CALCOLA PROBABILITÀ FINALI ===
  const combinedOutput = output.map((o, i) => o + qBonus[i] + memoryBonus[i] + glyphBonus[i] + cognitiveBonus[i])

  // Softmax per probabilità
  const max = Math.max(...combinedOutput)
  const exps = combinedOutput.map(v => Math.exp(v - max))
  const sumExp = exps.reduce((a, b) => a + b, 0)
  const probabilities = exps.map(e => e / sumExp)

  // Campiona azione (epsilon-greedy se Q-Learning attivo)
  const actions: Array<AnimaAction['type']> = ['move', 'rest', 'explore', 'socialize', 'create', 'flee']
  let selectedAction: AnimaAction['type'] = 'rest'

  if (qBrain && Math.random() < qBrain.epsilon) {
    // Exploration: azione random
    selectedAction = actions[Math.floor(Math.random() * actions.length)]
    qBrain = { ...qBrain, explorationCount: qBrain.explorationCount + 1 }
  } else {
    // Exploitation: campiona da distribuzione
    const r = Math.random()
    let cumulative = 0
    for (let i = 0; i < probabilities.length; i++) {
      cumulative += probabilities[i]
      if (r < cumulative) {
        selectedAction = actions[i]
        break
      }
    }
    if (qBrain) {
      qBrain = { ...qBrain, exploitationCount: qBrain.exploitationCount + 1 }
    }
  }

  // === 5. SALVA STATO PER LEARNING DIFFERITO ===
  const updatedBrain: Brain = {
    ...anima.brain,
    lastState: {
      energy: anima.energy,
      zone,
      nearbyCount,
      cycle,
      hasBonds: anima.relationships.length > 0,
    },
    lastAction: selectedAction,
    lastNeuralInput: input,
    qBrain: qBrain ? decayEpsilon(qBrain) : undefined,
    neuralNetwork: {
      ...network,
      totalInferences: network.totalInferences + 1,
    },
  }

  // Converti in azione concreta
  const action = convertToAnimaAction(selectedAction, anima, nearbyAnimae)

  return {
    action,
    updatedAnima: { ...anima, brain: updatedBrain },
  }
}

/**
 * Converte il tipo di azione in AnimaAction concreta
 */
function convertToAnimaAction(
  actionType: AnimaAction['type'],
  anima: AnimaType,
  nearbyAnimae: AnimaType[]
): AnimaAction {
  switch (actionType) {
    case 'rest':
      return { type: 'rest' }

    case 'explore':
    case 'move': {
      const dx = randomBetween(-1, 1) * anima.personality.curiosity
      const dy = randomBetween(-1, 1) * anima.personality.curiosity
      return { type: 'move', direction: { x: dx, y: dy } }
    }

    case 'socialize': {
      if (nearbyAnimae.length > 0) {
        const target = nearbyAnimae[randomInt(0, nearbyAnimae.length - 1)]
        return { type: 'socialize', targetId: target.id }
      }
      return { type: 'move', direction: { x: randomBetween(-1, 1), y: randomBetween(-1, 1) } }
    }

    case 'create':
      return { type: 'create' }

    case 'flee': {
      if (nearbyAnimae.length > 0) {
        const threat = nearbyAnimae[0]
        return { type: 'flee', fromId: threat.id }
      }
      return { type: 'rest' }
    }

    default:
      return { type: 'rest' }
  }
}

/**
 * Sistema legacy (fallback se non c'è Neural Network)
 */
function decideLegacy(
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  currentZone: ZoneType,
  personality: AnimaType['personality'],
  brain: AnimaType['brain'],
  energy: number
): AnimaAction {
  // Se energia bassa, riposa
  if (energy < 20) {
    return { type: 'rest' }
  }

  // Calcola punteggi per ogni azione
  const scores: Record<string, number> = {
    move: brain.actionWeights.move * personality.curiosity,
    rest: brain.actionWeights.rest * (1 - energy / 100),
    explore: brain.actionWeights.explore * personality.curiosity * personality.courage,
    socialize: brain.actionWeights.socialize * personality.sociality * (nearbyAnimae.length > 0 ? 2 : 0.1),
    create: brain.actionWeights.create * personality.creativity * ZONES[currentZone].modifiers.creativityBonus,
    flee: brain.actionWeights.flee * (1 - personality.courage) * 0.1,
  }

  // Bonus zona
  if (currentZone === 'nexus') scores.socialize *= 1.5
  else if (currentZone === 'grove') scores.rest *= 1.3
  else if (currentZone === 'depths') scores.explore *= 1.4
  else if (currentZone === 'peaks') scores.create *= 1.5

  // Trova azione migliore
  let bestAction = 'move'
  let bestScore = -Infinity
  for (const [action, score] of Object.entries(scores)) {
    const noisyScore = score * randomBetween(0.8, 1.2)
    if (noisyScore > bestScore) {
      bestScore = noisyScore
      bestAction = action
    }
  }

  return convertToAnimaAction(bestAction as AnimaAction['type'], anima, nearbyAnimae)
}

// ============================================================================
// ACTION EXECUTION
// ============================================================================

/** Esegue un movimento */
export function executeMove(
  anima: AnimaType,
  direction: Vector2D,
  tick: number
): AnimaType {
  const speed = Math.min(ANIMA.MAX_SPEED, 1 + anima.personality.curiosity)
  const newPos = clampPosition({
    x: anima.position.x + direction.x * speed,
    y: anima.position.y + direction.y * speed,
  })

  return {
    ...anima,
    position: newPos,
    energy: anima.energy - ANIMA.MOVE_ENERGY_COST,
    lastActionTick: tick,
  }
}

/** Esegue riposo */
export function executeRest(anima: AnimaType, tick: number): AnimaType {
  const zone = getZoneAt(anima.position)
  const energyGain = ANIMA.REST_ENERGY_GAIN / ZONES[zone].modifiers.energyDrain

  return {
    ...anima,
    energy: Math.min(ANIMA.MAX_ENERGY, anima.energy + energyGain),
    state: randomChance(0.3) ? 'dreaming' : 'resting',
    lastActionTick: tick,
  }
}

/** Esegue socializzazione con interazioni fisiche diverse per tipo di legame */
export function executeSocialize(
  anima: AnimaType,
  target: AnimaType,
  tick: number
): { anima: AnimaType; target: AnimaType; bondFormed: boolean; interactionType?: string; glyphShared?: Glyph | null } {
  // Cerca legame esistente
  const existingBond = anima.relationships.find(b => b.targetId === target.id)

  if (existingBond) {
    // Interazioni diverse in base al tipo di legame!
    switch (existingBond.type) {
      case 'rival': {
        // COMBATTIMENTO: Entrambi perdono energia, ma il più coraggioso perde meno
        const animaCourage = anima.personality.courage
        const targetCourage = target.personality.courage
        const fightIntensity = (animaCourage + targetCourage) / 2 * 3 // 0-3 energia

        // Chi è più coraggioso subisce meno danno
        const animaDamage = fightIntensity * (1 - animaCourage * 0.3)
        const targetDamage = fightIntensity * (1 - targetCourage * 0.3)

        return {
          anima: {
            ...anima,
            energy: Math.max(0, anima.energy - animaDamage),
            state: 'fighting',
            emotion: 'angry',
            lastActionTick: tick,
          },
          target: {
            ...target,
            energy: Math.max(0, target.energy - targetDamage),
            state: 'fighting',
            emotion: 'angry',
          },
          bondFormed: false,
          interactionType: 'fight',
        }
      }

      case 'friend':
      case 'family': {
        // TOCCO GENTILE: Condividono un po' di energia
        const shareAmount = 2 // Energia condivisa
        const avgEnergy = (anima.energy + target.energy) / 2

        // Tendono verso l'energia media (chi ha di più dà, chi ha di meno riceve)
        const animaGain = (avgEnergy - anima.energy) * 0.1
        const targetGain = (avgEnergy - target.energy) * 0.1

        // Rafforza anche il legame
        const updatedBonds = anima.relationships.map(b =>
          b.targetId === target.id
            ? { ...b, strength: Math.min(1, b.strength + 0.08), lastInteractionTick: tick }
            : b
        )
        const targetUpdatedBonds = target.relationships.map(b =>
          b.targetId === anima.id
            ? { ...b, strength: Math.min(1, b.strength + 0.08), lastInteractionTick: tick }
            : b
        )

        return {
          anima: {
            ...anima,
            relationships: updatedBonds,
            energy: Math.min(ANIMA.MAX_ENERGY, Math.max(0, anima.energy + animaGain)),
            state: existingBond.type === 'family' ? 'nurturing' : 'bonding',
            emotion: 'affectionate',
            lastActionTick: tick,
          },
          target: {
            ...target,
            relationships: targetUpdatedBonds,
            energy: Math.min(ANIMA.MAX_ENERGY, Math.max(0, target.energy + targetGain)),
            emotion: 'affectionate',
          },
          bondFormed: false,
          interactionType: 'touch',
        }
      }

      case 'mentor': {
        // INSEGNAMENTO: Il mentor trasferisce esperienza (energia) all'altro
        const teachEnergy = 3
        const isAnimaMentor = anima.age > target.age

        const mentorUpdate = isAnimaMentor
          ? { anima: { ...anima, energy: anima.energy - teachEnergy }, target: { ...target, energy: Math.min(ANIMA.MAX_ENERGY, target.energy + teachEnergy * 0.8) } }
          : { anima: { ...anima, energy: Math.min(ANIMA.MAX_ENERGY, anima.energy + teachEnergy * 0.8) }, target: { ...target, energy: target.energy - teachEnergy } }

        // Rafforza legame
        const updatedBonds = anima.relationships.map(b =>
          b.targetId === target.id
            ? { ...b, strength: Math.min(1, b.strength + 0.06), lastInteractionTick: tick }
            : b
        )

        return {
          anima: {
            ...mentorUpdate.anima,
            relationships: updatedBonds,
            state: isAnimaMentor ? 'teaching' : 'learning',
            emotion: 'curious',
            lastActionTick: tick,
          },
          target: {
            ...mentorUpdate.target,
            state: isAnimaMentor ? 'learning' : 'teaching',
          },
          bondFormed: false,
          interactionType: 'teach',
        }
      }

      default: {
        // Rafforza legame esistente generico
        const updatedBonds = anima.relationships.map(b =>
          b.targetId === target.id
            ? { ...b, strength: Math.min(1, b.strength + 0.05), lastInteractionTick: tick }
            : b
        )

        return {
          anima: {
            ...anima,
            relationships: updatedBonds,
            energy: anima.energy - 0.2,
            state: 'bonding',
            lastActionTick: tick,
          },
          target,
          bondFormed: false,
        }
      }
    }
  }

  // === CONDIVISIONE GLIFI DURANTE SOCIALIZZAZIONE ===
  // Quando due Animae si incontrano per la prima volta, scambiano glifi!
  const glyphResult = shareGlyph(anima, target, tick)
  let updatedAnima = glyphResult.giver
  let updatedTarget = glyphResult.receiver
  const glyphShared = glyphResult.sharedGlyph

  // Probabilità di formare nuovo legame basata su compatibilità
  const compatibility = calculateCompatibility(updatedAnima.personality, updatedTarget.personality)
  const bondChance = compatibility * updatedAnima.personality.sociality * updatedTarget.personality.sociality

  if (randomChance(bondChance)) {
    // Nuovo legame formato!
    const bondType: BondType = determineBondType(updatedAnima, updatedTarget)
    const newBond: Bond = {
      targetId: updatedTarget.id,
      type: bondType,
      strength: 0.3 + compatibility * 0.3,
      formedAtTick: tick,
      lastInteractionTick: tick,
    }

    const memory: Memory = {
      id: generateId(),
      tick,
      type: 'bond_formed',
      data: {
        targetId: updatedTarget.id,
        targetName: updatedTarget.name,
        bondType,
        glyphShared: glyphShared?.id || null, // Traccia glifo condiviso
      },
      intensity: 0.8,
    }

    return {
      anima: {
        ...updatedAnima,
        relationships: [...updatedAnima.relationships.slice(-ANIMA.MAX_BONDS + 1), newBond],
        memories: [...updatedAnima.memories.slice(-ANIMA.MAX_MEMORIES + 1), memory],
        energy: updatedAnima.energy - 1,
        state: 'bonding',
        emotion: 'joyful',
        lastActionTick: tick,
      },
      target: {
        ...updatedTarget,
        relationships: [
          ...updatedTarget.relationships.slice(-ANIMA.MAX_BONDS + 1),
          { ...newBond, targetId: updatedAnima.id },
        ],
        memories: [
          ...updatedTarget.memories.slice(-ANIMA.MAX_MEMORIES + 1),
          { ...memory, data: { ...memory.data, targetId: updatedAnima.id, targetName: updatedAnima.name } },
        ],
      },
      bondFormed: true,
      glyphShared,
    }
  }

  // Interazione senza legame (ma con possibile scambio glifo!)
  return {
    anima: {
      ...updatedAnima,
      energy: updatedAnima.energy - 0.1,
      lastActionTick: tick,
    },
    target: updatedTarget,
    bondFormed: false,
    glyphShared,
  }
}

/** Esegue creazione - ORA CREA GLIFI VERI! */
export function executeCreate(anima: AnimaType, tick: number): { anima: AnimaType; glyph: Glyph | null } {
  // ATTIVATO: Crea un glifo vero con significato!
  const { anima: animaWithGlyph, glyph } = createGlyph(anima, tick)

  const memory: Memory = {
    id: generateId(),
    tick,
    type: 'creation',
    data: {
      glyphId: glyph.id,
      glyphMeaning: glyph.meaning,
      pattern: glyph.pattern,
    },
    intensity: 0.7,
  }

  return {
    anima: {
      ...animaWithGlyph,
      memories: [...animaWithGlyph.memories.slice(-ANIMA.MAX_MEMORIES + 1), memory],
      energy: animaWithGlyph.energy - 2, // Costa energia creare
      state: 'creating',
      emotion: 'creative',
      lastActionTick: tick,
    },
    glyph,
  }
}

// ============================================================================
// LEARNING - APPRENDIMENTO REALE
// ============================================================================

/**
 * Applica il learning dopo un'azione.
 * Questo è il cuore dell'apprendimento: Neural Network + Q-Learning + Legacy weights.
 *
 * Viene chiamato DOPO che l'azione è stata eseguita, quando conosciamo l'outcome.
 */
export function applyLearning(
  anima: AnimaType,
  energyBefore: number,
  bondFormed: boolean,
  zone: ZoneType,
  nearbyCount: number,
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
): AnimaType {
  const { brain } = anima
  const lastAction = brain.lastAction as NeuralAction | undefined
  const lastInput = brain.lastNeuralInput
  const lastState = brain.lastState

  // Se non abbiamo stato precedente, non possiamo fare learning
  if (!lastAction || !lastState) {
    return anima
  }

  // === 1. CALCOLA REWARD ===
  const reward = neuralCalculateReward(
    energyBefore,
    anima.energy,
    lastAction,
    bondFormed,
    anima.personality
  )

  let updatedBrain = { ...brain }

  // === 2. NEURAL NETWORK LEARNING (Backpropagation) ===
  if (brain.neuralNetwork && lastInput) {
    updatedBrain.neuralNetwork = neuralReinforce(
      brain.neuralNetwork,
      lastInput,
      lastAction,
      reward
    )
  }

  // === 3. Q-LEARNING UPDATE ===
  if (brain.qBrain && lastState) {
    // Codifica stati
    const prevStateKey = `${lastState.energy < 15 ? 'critical' : lastState.energy < 35 ? 'low' : lastState.energy < 60 ? 'medium' : lastState.energy < 85 ? 'high' : 'full'}|${lastState.zone}|${lastState.nearbyCount === 0 ? 'none' : lastState.nearbyCount <= 3 ? 'few' : 'many'}|${lastState.cycle}|${lastState.hasBonds ? '1' : '0'}`

    const currentEnergy = anima.energy
    const currentStateKey = `${currentEnergy < 15 ? 'critical' : currentEnergy < 35 ? 'low' : currentEnergy < 60 ? 'medium' : currentEnergy < 85 ? 'high' : 'full'}|${zone}|${nearbyCount === 0 ? 'none' : nearbyCount <= 3 ? 'few' : 'many'}|${cycle}|${anima.relationships.length > 0 ? '1' : '0'}`

    updatedBrain.qBrain = updateQ(
      brain.qBrain,
      brain.learningRate,
      prevStateKey,
      lastAction as QAction,
      reward,
      currentStateKey
    )
  }

  // === 4. LEGACY WEIGHTS UPDATE ===
  const actionKey = lastAction as keyof Brain['actionWeights']
  if (actionKey in brain.actionWeights) {
    const currentWeight = brain.actionWeights[actionKey]
    const newWeight = clamp(
      currentWeight + brain.learningRate * reward,
      LEARNING.MIN_WEIGHT,
      LEARNING.MAX_WEIGHT
    )
    updatedBrain.actionWeights = {
      ...brain.actionWeights,
      [actionKey]: newWeight,
    }
  }

  // === 5. CLEAR LAST STATE (già applicato) ===
  updatedBrain.lastState = undefined
  updatedBrain.lastAction = undefined
  updatedBrain.lastNeuralInput = undefined

  return { ...anima, brain: updatedBrain }
}

/**
 * Aggiorna i pesi del brain basandosi sul feedback.
 * (Legacy function, mantenuta per backward compatibility)
 */
export function updateBrain(
  brain: Brain,
  action: keyof Brain['actionWeights'],
  reward: number
): Brain {
  const learningRate = brain.learningRate
  const currentWeight = brain.actionWeights[action]
  const newWeight = clamp(
    currentWeight + learningRate * reward,
    LEARNING.MIN_WEIGHT,
    LEARNING.MAX_WEIGHT
  )

  return {
    ...brain,
    actionWeights: {
      ...brain.actionWeights,
      [action]: newWeight,
    },
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/** Calcola compatibilità tra due personalità */
function calculateCompatibility(p1: Personality, p2: Personality): number {
  // Personalità simili sono più compatibili, ma opposti possono attrarsi
  const similarity =
    1 -
    (Math.abs(p1.curiosity - p2.curiosity) +
      Math.abs(p1.sociality - p2.sociality) +
      Math.abs(p1.creativity - p2.creativity) +
      Math.abs(p1.courage - p2.courage)) /
      4

  // Complementarietà (opposti)
  const complementarity = (
    Math.abs(p1.curiosity - p2.curiosity) +
    Math.abs(p1.courage - p2.courage)
  ) / 2

  return similarity * 0.7 + complementarity * 0.3
}

/** Determina il tipo di legame basato sulle caratteristiche */
function determineBondType(a1: AnimaType, a2: AnimaType): BondType {
  // Famiglia se stesso lignaggio
  if (a1.lineage.includes(a2.id) || a2.lineage.includes(a1.id)) {
    return 'family'
  }

  // Mentor se grande differenza di età
  if (Math.abs(a1.age - a2.age) > 1000) {
    return 'mentor'
  }

  // Rival se personalità molto diverse in courage
  if (Math.abs(a1.personality.courage - a2.personality.courage) > 0.5) {
    return randomChance(0.3) ? 'rival' : 'friend'
  }

  return 'friend'
}

// ============================================================================
// MORFOLOGIA - DNA visivo delle Animae
// ============================================================================

const SHAPE_TYPES: ShapeType[] = ['circle', 'blob', 'star', 'polygon', 'flower', 'crystal']

/**
 * Estrae "tratti visivi" dalla Neural Network.
 * Questa funzione crea un collegamento tra l'identità neurale e l'aspetto visivo!
 *
 * L'idea: statistiche dei pesi della rete → caratteristiche morfologiche
 * Così ogni rete neurale ha una "firma visiva" unica!
 */
function extractVisualTraitsFromNN(network?: Brain['neuralNetwork']): {
  chaos: number      // Quanto caotica/organica è la forma (0-1)
  pulse: number      // Intensità pulsazione (0-1)
  glow: number       // Raggio glow (0-1)
  shift: number      // Shift colore (-1 to 1)
  complexity: number // Complessità forma (0-1)
} {
  if (!network) {
    // Senza rete neurale, usa valori casuali
    return {
      chaos: randomBetween(0.1, 0.3),
      pulse: randomBetween(0.2, 0.4),
      glow: randomBetween(0.4, 0.6),
      shift: randomBetween(-0.3, 0.3),
      complexity: 0.1,
    }
  }

  // Estrai statistiche dai pesi della rete
  const allWeights: number[] = []

  // Raccogli tutti i pesi input→hidden
  for (const row of network.weightsInputHidden) {
    allWeights.push(...row)
  }
  // Raccogli pesi hidden→output
  for (const row of network.weightsHiddenOutput) {
    allWeights.push(...row)
  }

  // Calcola statistiche
  const mean = allWeights.reduce((a, b) => a + b, 0) / allWeights.length
  const variance = allWeights.reduce((sum, w) => sum + Math.pow(w - mean, 2), 0) / allWeights.length
  const stdDev = Math.sqrt(variance)

  // Somma assoluta dei pesi di output (indicatore di "espressività")
  const outputSum = network.weightsHiddenOutput.flat().reduce((a, b) => a + Math.abs(b), 0)
  const normalizedOutputSum = outputSum / (network.hiddenSize * network.outputSize)

  // Somma dei bias (indicatore di "bias comportamentale")
  const biasSum = [...network.biasHidden, ...network.biasOutput].reduce((a, b) => a + b, 0)

  return {
    // Alta varianza nei pesi = forma più caotica/organica
    chaos: clamp(stdDev * 2, 0, 1),
    // Media dei pesi di output influenza pulsazione
    pulse: clamp(0.3 + normalizedOutputSum * 0.5, 0.1, 0.8),
    // Somma assoluta dei pesi influenza glow
    glow: clamp(0.5 + mean * 0.5, 0.3, 1.0),
    // Bias sum influenza shift colore
    shift: clamp(biasSum * 0.1, -1, 1),
    // Generazione della rete influenza complessità
    complexity: clamp(network.generation * 0.15, 0, 1),
  }
}

/**
 * Genera morfologia per Anima primordiale (Gen 0 = CELLULA FLUIDA!)
 *
 * Le primordiali sono BLOB organici, non cerchi rigidi.
 * Questo le fa sembrare cellule viventi che pulsano e si muovono.
 * La rete neurale influenza la loro "fluidità" e imprevedibilità!
 */
function generatePrimordialMorphology(brain?: Brain): Morphology {
  // Estrai tratti dalla rete neurale (se presente)
  const nnTraits = extractVisualTraitsFromNN(brain?.neuralNetwork)

  return {
    // BLOB invece di circle! Le primordiali sono cellule fluide organiche
    shapeType: 'blob',
    // Più punti = più organico/fluido (8-12 basato su NN)
    vertices: Math.round(8 + nnTraits.complexity * 4),
    // Irregolarità alta per sembrare una cellula che "respira"
    // La rete neurale rende alcune più caotiche di altre!
    irregularity: clamp(0.15 + nnTraits.chaos * 0.35, 0.1, 0.5),
    // Pulsazione forte - le cellule "respirano"
    pulseIntensity: clamp(0.3 + nnTraits.pulse * 0.3, 0.2, 0.6),
    rotationOffset: randomBetween(0, Math.PI * 2),
    // Glow organico basato sui tratti NN
    glowRadius: clamp(0.9 + nnTraits.glow * 0.5, 0.7, 1.6),
    // Nucleo leggermente più trasparente per effetto "cellula"
    coreOpacity: 0.75 + nnTraits.glow * 0.15,
    // Shift colore basato sul bias della rete
    colorShift: nnTraits.shift * 25,
  }
}

/**
 * Eredita morfologia dai genitori con mutazioni INFLUENZATE dalla Neural Network!
 *
 * La rete neurale del figlio determina quanto "diverge" visivamente dai genitori.
 * Reti più "caotiche" producono mutazioni più drammatiche!
 */
function inheritMorphology(
  parentMorph: Morphology,
  generation: number,
  otherParentMorph?: Morphology,
  childBrain?: Brain  // NUOVO: brain del figlio influenza morfologia!
): Morphology {
  // Estrai tratti dalla rete neurale del figlio
  const nnTraits = extractVisualTraitsFromNN(childBrain?.neuralNetwork)

  // Probabilità di mutazione AUMENTATA dalla "complessità" della rete
  const baseMutationChance = Math.min(0.3, generation * 0.08)
  const mutationChance = Math.min(0.6, baseMutationChance + nnTraits.complexity * 0.3)

  // Intensità delle mutazioni basata sul "caos" della rete
  const mutationIntensity = 1 + nnTraits.chaos * 2 // 1x - 3x

  // Determina forma base
  let shapeType = parentMorph.shapeType

  // Possibile evoluzione della forma (più probabile con reti caotiche!)
  if (randomChance(mutationChance)) {
    // Evoluzione progressiva: le forme più complesse emergono con le generazioni
    const availableShapes = getAvailableShapes(generation)
    shapeType = availableShapes[randomInt(0, availableShapes.length - 1)]
  } else if (otherParentMorph && randomChance(0.3)) {
    // 30% chance di prendere la forma dell'altro genitore
    shapeType = otherParentMorph.shapeType
  }

  // Calcola vertici (per forme che li usano)
  let vertices = parentMorph.vertices
  if (shapeType !== 'circle') {
    vertices = calculateVertices(shapeType, generation, parentMorph.vertices, otherParentMorph?.vertices)
  }

  // Interpola e muta altri tratti
  const otherIrr = otherParentMorph?.irregularity ?? parentMorph.irregularity
  const otherPulse = otherParentMorph?.pulseIntensity ?? parentMorph.pulseIntensity
  const otherGlow = otherParentMorph?.glowRadius ?? parentMorph.glowRadius
  const otherCore = otherParentMorph?.coreOpacity ?? parentMorph.coreOpacity
  const otherShift = otherParentMorph?.colorShift ?? parentMorph.colorShift

  // Mutazioni amplificate dalla rete neurale!
  const irrMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const pulseMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const glowMutation = randomBetween(-0.3, 0.3) * mutationIntensity
  const coreMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const shiftMutation = randomBetween(-15, 15) * mutationIntensity

  return {
    shapeType,
    vertices,
    // Irregolarità influenzata dal "caos" della NN + eredità
    irregularity: clamp(
      ((parentMorph.irregularity + otherIrr) / 2) + irrMutation + nnTraits.chaos * 0.15,
      0, 1
    ),
    // Pulsazione influenzata dalla NN
    pulseIntensity: clamp(
      ((parentMorph.pulseIntensity + otherPulse) / 2) + pulseMutation + nnTraits.pulse * 0.1,
      0.1, 0.9
    ),
    rotationOffset: randomBetween(0, Math.PI * 2),
    // Glow influenzato dalla NN
    glowRadius: clamp(
      ((parentMorph.glowRadius + otherGlow) / 2) + glowMutation + nnTraits.glow * 0.2,
      0.3, 2.5
    ),
    coreOpacity: clamp(
      ((parentMorph.coreOpacity + otherCore) / 2) + coreMutation,
      0.2, 1.0
    ),
    // Color shift MOLTO influenzato dalla NN
    colorShift: clamp(
      ((parentMorph.colorShift + otherShift) / 2) + shiftMutation + nnTraits.shift * 25,
      -80, 80
    ),
  }
}

/**
 * Restituisce le forme disponibili per una data generazione.
 *
 * EVOLUZIONE MORFOLOGICA:
 * - Gen 0: Blob (cellula fluida primordiale)
 * - Gen 1: Blob, Circle (forme base)
 * - Gen 2: + Polygon (strutture geometriche emergono)
 * - Gen 3: + Star (forme più complesse)
 * - Gen 4+: + Flower, Crystal (forme avanzate/cristalline)
 *
 * L'evoluzione va dal fluido/organico al geometrico/cristallino!
 */
function getAvailableShapes(generation: number): ShapeType[] {
  if (generation === 0) return ['blob'] // Primordiali: solo cellule fluide!
  if (generation === 1) return ['blob', 'circle'] // Primi discendenti: forme base
  if (generation === 2) return ['blob', 'circle', 'polygon'] // Geometrie emergono
  if (generation === 3) return ['blob', 'circle', 'polygon', 'star'] // Strutture complesse
  if (generation >= 4) return SHAPE_TYPES // Tutte le forme disponibili!
  return SHAPE_TYPES
}

/** Calcola numero di vertici per la forma */
function calculateVertices(
  shape: ShapeType,
  generation: number,
  parentVerts: number,
  otherParentVerts?: number
): number {
  const baseVerts = parentVerts || 4
  const otherVerts = otherParentVerts || baseVerts

  switch (shape) {
    case 'polygon':
      // Poligoni: 3-8 lati, ereditati con mutazione
      return clamp(
        Math.round(((baseVerts + otherVerts) / 2) + randomInt(-1, 1)),
        3, 8
      )
    case 'star':
      // Stelle: 4-8 punte
      return clamp(
        Math.round(((baseVerts + otherVerts) / 2) + randomInt(-1, 1)),
        4, 8
      )
    case 'flower':
      // Fiori: 5-10 petali
      return clamp(
        Math.round(((baseVerts + otherVerts) / 2) + randomInt(-1, 1)),
        5, 10
      )
    case 'crystal':
      // Cristalli: 4-6 facce
      return clamp(
        Math.round(((baseVerts + otherVerts) / 2) + randomInt(-1, 1)),
        4, 6
      )
    case 'blob':
      // Blob: 6-12 punti di controllo
      return clamp(
        Math.round(((baseVerts || 8) + (otherVerts || 8)) / 2) + randomInt(-2, 2),
        6, 12
      )
    default:
      return 0
  }
}

// ============================================================================
// LINGUAGGIO EMERGENTE
// ============================================================================

/** Genera un pattern per glifo (griglia 3x3 di valori 0-1) */
function generateGlyphPattern(): number[] {
  return Array.from({ length: 9 }, () => Math.random() > 0.5 ? 1 : 0)
}

/** Genera una frequenza audio per glifo (basata sul significato) */
function generateGlyphFrequency(meaning: GlyphMeaning): number {
  const baseFreqs: Record<GlyphMeaning, number> = {
    self: 220,      // A3
    other: 247,     // B3
    place: 262,     // C4
    energy: 294,    // D4
    danger: 330,    // E4
    friend: 349,    // F4
    joy: 392,       // G4
    sadness: 196,   // G3 (lower)
    question: 440,  // A4
    greeting: 523,  // C5
    abstract: 587,  // D5
  }
  // Aggiungi variazione casuale ±10%
  const base = baseFreqs[meaning]
  return base * randomBetween(0.9, 1.1)
}

/** Crea vocabolario iniziale per Anima primordiale */
function createInitialVocabulary(animaId: AnimaId, tick: number): Vocabulary {
  // Ogni Anima primordiale nasce con un glifo "self" unico
  const selfGlyph: Glyph = {
    id: generateId(),
    pattern: generateGlyphPattern(),
    meaning: 'self',
    frequency: generateGlyphFrequency('self'),
    createdAtTick: tick,
    creatorId: animaId,
    shareCount: 0,
  }

  return {
    known: [selfGlyph],
    created: [selfGlyph.id],
    lastUsedGlyphId: null,
    lastExchangeTick: 0,
  }
}

/** Eredita vocabolario dai genitori con possibili mutazioni */
function inheritVocabulary(
  animaId: AnimaId,
  tick: number,
  parentVocab: Vocabulary,
  otherParentVocab?: Vocabulary
): Vocabulary {
  // Eredita alcuni glifi dal genitore principale
  const inheritedGlyphs = parentVocab.known
    .filter(() => randomChance(0.7)) // 70% chance di ereditare ogni glifo
    .slice(0, 5) // Max 5 glifi ereditati

  // Se c'è secondo genitore, eredita anche da lì
  if (otherParentVocab) {
    const otherGlyphs = otherParentVocab.known
      .filter(() => randomChance(0.5))
      .slice(0, 3)
    inheritedGlyphs.push(...otherGlyphs)
  }

  // Crea un nuovo glifo "self" unico
  const selfGlyph: Glyph = {
    id: generateId(),
    pattern: generateGlyphPattern(),
    meaning: 'self',
    frequency: generateGlyphFrequency('self'),
    createdAtTick: tick,
    creatorId: animaId,
    shareCount: 0,
  }

  return {
    known: [...inheritedGlyphs, selfGlyph],
    created: [selfGlyph.id],
    lastUsedGlyphId: null,
    lastExchangeTick: 0,
  }
}

/** Crea un nuovo glifo durante l'azione "create" */
export function createGlyph(anima: AnimaType, tick: number): { anima: AnimaType; glyph: Glyph } {
  // Scegli un significato casuale (influenzato dalla personalità)
  const meanings: GlyphMeaning[] = ['joy', 'sadness', 'friend', 'place', 'energy', 'danger', 'greeting', 'question']

  let meaning: GlyphMeaning
  if (anima.personality.sociality > 0.6) {
    meaning = randomChance(0.5) ? 'friend' : 'greeting'
  } else if (anima.personality.creativity > 0.6) {
    meaning = 'abstract'
  } else if (anima.personality.courage < 0.4) {
    meaning = randomChance(0.5) ? 'danger' : 'sadness'
  } else {
    meaning = meanings[randomInt(0, meanings.length - 1)]
  }

  const glyph: Glyph = {
    id: generateId(),
    pattern: generateGlyphPattern(),
    meaning,
    frequency: generateGlyphFrequency(meaning),
    createdAtTick: tick,
    creatorId: anima.id,
    shareCount: 0,
  }

  const updatedVocab: Vocabulary = {
    ...anima.vocabulary,
    known: [...anima.vocabulary.known.slice(-10), glyph], // Max 10 glifi
    created: [...anima.vocabulary.created, glyph.id],
    lastUsedGlyphId: glyph.id,
  }

  return {
    anima: { ...anima, vocabulary: updatedVocab },
    glyph,
  }
}

/** Condivide un glifo durante socializzazione */
export function shareGlyph(
  giver: AnimaType,
  receiver: AnimaType,
  tick: number
): { giver: AnimaType; receiver: AnimaType; sharedGlyph: Glyph | null } {
  // Scegli un glifo da condividere (preferenza per quelli creati)
  const glyphsToShare = giver.vocabulary.known.filter(
    g => !receiver.vocabulary.known.some(rg => rg.id === g.id)
  )

  if (glyphsToShare.length === 0) {
    return { giver, receiver, sharedGlyph: null }
  }

  const glyphToShare = glyphsToShare[randomInt(0, glyphsToShare.length - 1)]

  // Aggiorna giver
  const updatedGiverVocab: Vocabulary = {
    ...giver.vocabulary,
    lastUsedGlyphId: glyphToShare.id,
    lastExchangeTick: tick,
  }
  const updatedGiverKnown = giver.vocabulary.known.map(g =>
    g.id === glyphToShare.id ? { ...g, shareCount: g.shareCount + 1 } : g
  )
  updatedGiverVocab.known = updatedGiverKnown

  // Aggiorna receiver
  const updatedReceiverVocab: Vocabulary = {
    ...receiver.vocabulary,
    known: [...receiver.vocabulary.known.slice(-10), glyphToShare],
    lastExchangeTick: tick,
  }

  return {
    giver: { ...giver, vocabulary: updatedGiverVocab },
    receiver: { ...receiver, vocabulary: updatedReceiverVocab },
    sharedGlyph: glyphToShare,
  }
}

// ============================================================================
// LIFECYCLE
// ============================================================================

/** Tick di aging per un'Anima */
export function ageAnima(anima: AnimaType, tick: number, zone: ZoneType): AnimaType {
  const zoneModifier = ZONES[zone].modifiers.energyDrain
  const energyDrain = ANIMA.BASE_ENERGY_DRAIN * zoneModifier

  const newEnergy = Math.max(0, anima.energy - energyDrain)
  const newAge = anima.age + 1
  const newSize = Math.min(ANIMA.MAX_SIZE, anima.size + ANIMA.SIZE_GROWTH_RATE)

  // Determina se sta per trascendere
  let newState = anima.state
  let transcendenceCause: AnimaType['transcendenceCause'] = null

  if (newEnergy <= 0) {
    newState = 'dying'
    transcendenceCause = 'starvation'
  } else if (newAge > ANIMA.MAX_AGE && randomChance(0.001 * (newAge - ANIMA.MAX_AGE) / 1000)) {
    newState = 'dying'
    transcendenceCause = 'age'
  }

  return {
    ...anima,
    energy: newEnergy,
    age: newAge,
    size: newSize,
    state: newState,
    transcendenceCause,
  }
}

/** Controlla se l'Anima deve trascendere */
export function shouldTranscend(anima: AnimaType): boolean {
  return anima.state === 'dying' && anima.energy <= 0
}

/** Marca l'Anima come trascesa */
export function transcend(anima: AnimaType, tick: number): AnimaType {
  return {
    ...anima,
    transcendedAtTick: tick,
    state: 'dying',
  }
}

/** Aggiunge una memoria */
export function addMemory(
  anima: AnimaType,
  tick: number,
  type: MemoryType,
  data: Record<string, unknown>,
  intensity: number = 0.5
): AnimaType {
  const memory: Memory = {
    id: generateId(),
    tick,
    type,
    data,
    intensity,
  }

  return {
    ...anima,
    memories: [...anima.memories.slice(-ANIMA.MAX_MEMORIES + 1), memory],
  }
}

// ============================================================================
// VOCABOLARIO SONORO - Sistema di comunicazione vocale emergente
// ============================================================================

/** Crea vocabolario sonoro iniziale per Anima primordiale */
function createInitialSoundVocabulary(): SoundVocabulary {
  return {
    knownPhonemes: [],
    knownWords: [],
    createdWordIds: [],
    lastEmission: null,
    lastReceived: null,
    totalEmissions: 0,
  }
}

/** Eredita vocabolario sonoro dai genitori con possibili trasferimenti */
function inheritSoundVocabulary(
  parentVocab: SoundVocabulary,
  otherParentVocab?: SoundVocabulary
): SoundVocabulary {
  // Eredita alcuni fonemi dal genitore
  const inheritedPhonemes = parentVocab.knownPhonemes
    .filter(() => randomChance(0.6)) // 60% chance di ereditare ogni fonema
    .slice(0, 5) // Max 5 fonemi ereditati

  // Se c'è secondo genitore, eredita anche da lì
  if (otherParentVocab) {
    const otherPhonemes = otherParentVocab.knownPhonemes
      .filter(() => randomChance(0.4))
      .slice(0, 3)
    inheritedPhonemes.push(...otherPhonemes)
  }

  // Eredita parole conosciute
  const inheritedWords = parentVocab.knownWords
    .filter(() => randomChance(0.5)) // 50% chance di ereditare ogni parola
    .slice(0, 3)

  if (otherParentVocab) {
    const otherWords = otherParentVocab.knownWords
      .filter(() => randomChance(0.3))
      .slice(0, 2)
    inheritedWords.push(...otherWords)
  }

  return {
    knownPhonemes: inheritedPhonemes,
    knownWords: inheritedWords,
    createdWordIds: [],
    lastEmission: null,
    lastReceived: null,
    totalEmissions: 0,
  }
}

// ============================================================================
// METABOLISMO
// ============================================================================

/**
 * Genera il metabolismo iniziale per un'Anima.
 */
export function generateInitialMetabolism(tick: number): Metabolism {
  // Cibi preferiti iniziali basati sul caso
  const allFood: MaterialType[] = ['organic', 'dreamEssence', 'crystalEnergy', 'liquid']
  const preferredFood = allFood
    .filter(() => randomChance(0.4))
    .slice(0, 2)

  // Se nessuno selezionato, almeno organic
  if (preferredFood.length === 0) {
    preferredFood.push('organic')
  }

  return {
    lastAte: tick,
    digesting: null,
    digestionProgress: 0,
    wasteAccumulated: 0,
    preferredFood,
    hunger: 0,
  }
}

/**
 * Eredita metabolismo dai genitori con mutazioni.
 */
export function inheritMetabolism(
  parentMetabolism: Metabolism,
  tick: number,
  otherParentMetabolism?: Metabolism
): Metabolism {
  // Eredita cibi preferiti con possibili mutazioni
  const preferredFood = [...parentMetabolism.preferredFood]

  if (otherParentMetabolism) {
    // 50% chance di ereditare cibi preferiti dall'altro genitore
    for (const food of otherParentMetabolism.preferredFood) {
      if (!preferredFood.includes(food) && randomChance(0.5)) {
        preferredFood.push(food)
      }
    }
  }

  // 20% chance di mutazione: nuovo cibo preferito
  if (randomChance(0.2)) {
    const allFood: MaterialType[] = ['organic', 'dreamEssence', 'crystalEnergy', 'liquid', 'quantumFlux']
    const newFood = allFood[Math.floor(Math.random() * allFood.length)]
    if (!preferredFood.includes(newFood)) {
      preferredFood.push(newFood)
    }
  }

  // 10% chance di perdere un cibo preferito
  if (preferredFood.length > 1 && randomChance(0.1)) {
    preferredFood.splice(Math.floor(Math.random() * preferredFood.length), 1)
  }

  // Limita a max 4 cibi preferiti
  const limitedFood = preferredFood.slice(0, 4)

  return {
    lastAte: tick,
    digesting: null,
    digestionProgress: 0,
    wasteAccumulated: 0,
    preferredFood: limitedFood,
    hunger: 0,
  }
}

/**
 * Verifica se l'Anima può mangiare (ha appendici di feeding).
 */
export function canEat(anima: AnimaType): boolean {
  const feedingAppendages = ['mouth', 'filter', 'absorber', 'root']
  return anima.body.appendages.some(a => feedingAppendages.includes(a.type))
}

/**
 * Tenta di far mangiare una risorsa all'Anima.
 * Ritorna l'Anima aggiornata e la risorsa consumata.
 */
export function tryEat(
  anima: AnimaType,
  resource: Resource,
  tick: number
): {
  anima: AnimaType
  resource: Resource
  success: boolean
  energyGained: number
} {
  // Verifica se può mangiare
  if (!canEat(anima)) {
    return { anima, resource, success: false, energyGained: 0 }
  }

  // Verifica se ha già qualcosa in digestione
  if (anima.metabolism?.digesting) {
    return { anima, resource, success: false, energyGained: 0 }
  }

  // Verifica che la risorsa abbia quantità
  if (resource.quantity <= 0) {
    return { anima, resource, success: false, energyGained: 0 }
  }

  // Calcola quanto mangiare (max 10 unità)
  const amountToEat = Math.min(10, resource.quantity)

  // Aggiorna risorsa
  const updatedResource: Resource = {
    ...resource,
    quantity: resource.quantity - amountToEat,
  }

  // Calcola energia guadagnata (immediata + bonus se preferito)
  let energyGained = amountToEat * 2 // Base energy
  const isPreferred = anima.metabolism?.preferredFood.includes(resource.type)
  if (isPreferred) {
    energyGained *= METABOLISM.PREFERRED_FOOD_BONUS
  }

  // Materiali speciali
  if (resource.type === 'crystalEnergy') {
    energyGained *= 2 // Cristalli danno molta energia
  } else if (resource.type === 'dreamEssence') {
    energyGained *= 1.5 // Essenza dei sogni è nutriente
  } else if (resource.type === 'mineral') {
    energyGained = -5 // Mangiare rocce fa male!
  } else if (resource.type === 'voidMatter') {
    energyGained = -10 // Materia del vuoto è pericolosa
  }

  // Crea metabolismo se non esiste
  const currentMetabolism = anima.metabolism || generateInitialMetabolism(tick)

  // Aggiorna metabolismo
  const updatedMetabolism: Metabolism = {
    ...currentMetabolism,
    lastAte: tick,
    digesting: resource.type,
    digestionProgress: 0,
    hunger: Math.max(0, currentMetabolism.hunger - 0.5), // Riduce fame
  }

  // Aggiorna Anima
  const updatedAnima: AnimaType = {
    ...anima,
    energy: Math.min(ANIMA.MAX_ENERGY, anima.energy + energyGained),
    metabolism: updatedMetabolism,
    state: 'eating',
  }

  return {
    anima: updatedAnima,
    resource: updatedResource,
    success: true,
    energyGained,
  }
}

// ============================================================================
// FITNESS - SELEZIONE NATURALE
// ============================================================================

/**
 * Genera fitness iniziale per un'Anima nuova.
 */
export function generateInitialFitness(tick: number): FitnessMetrics {
  return {
    total: 0.5, // Fitness neutro iniziale
    components: {
      survival: 0.5,
      energyEfficiency: 0.5,
      socialSuccess: 0,
      reproductiveSuccess: 0,
      culturalContribution: 0,
      environmentalAdaptation: 0.5,
    },
    lastCalculatedTick: tick,
    history: [0.5],
  }
}

/**
 * Calcola il fitness di un'Anima basato su tutte le sue caratteristiche.
 * Il fitness determina:
 * - Probabilità di riproduzione (alto fitness = più figli)
 * - Probabilità di sopravvivenza (basso fitness = morte più probabile)
 *
 * IMPORTANTE: Questa è la funzione chiave per la selezione naturale!
 */
export function calculateFitness(
  anima: AnimaType,
  tick: number,
  averagePopulationOffspring: number = 1
): AnimaType {
  const maxAge = ANIMA.MAX_AGE
  const maxBonds = ANIMA.MAX_BONDS
  const maxEnergy = ANIMA.MAX_ENERGY

  // === COMPONENTI FITNESS ===

  // 1. SOPRAVVIVENZA: quanto a lungo è vissuta
  // Bonus progressivo per sopravvivenza prolungata
  const survivalRatio = Math.min(1, anima.age / (maxAge * 0.5))
  const survival = survivalRatio * 0.8 + (anima.energy > 20 ? 0.2 : 0)

  // 2. EFFICIENZA ENERGETICA: energia media mantenuta
  // Se ha energia alta, è efficiente
  const energyEfficiency = anima.energy / maxEnergy

  // 3. SUCCESSO SOCIALE: legami formati
  const socialSuccess = Math.min(1, anima.relationships.length / maxBonds)

  // 4. SUCCESSO RIPRODUTTIVO: numero di figli rispetto alla media
  const reproductiveSuccess = averagePopulationOffspring > 0
    ? Math.min(1, anima.offspringCount / (averagePopulationOffspring * 2))
    : 0

  // 5. CONTRIBUTO CULTURALE: glifi creati e condivisi
  const glyphsCreated = anima.vocabulary.created.length
  const totalShareCount = anima.vocabulary.known.reduce((sum, g) => sum + g.shareCount, 0)
  const culturalContribution = Math.min(1, (glyphsCreated * 0.3 + totalShareCount * 0.1))

  // 6. ADATTAMENTO AMBIENTALE: appendici adatte all'ambiente attuale
  let environmentalAdaptation = 0.5
  const biome = anima.currentBiome
  if (biome === 'water' || biome === 'depths') {
    // In acqua: pinne, ciglia sono utili
    const aquaticAppendages = anima.body.appendages.filter(a =>
      ['fin', 'cilia', 'membrane', 'jet'].includes(a.type)
    )
    environmentalAdaptation = 0.3 + Math.min(0.7, aquaticAppendages.length * 0.2)
  } else if (biome === 'land') {
    // Sulla terra: zampe sono utili
    const terrestrialAppendages = anima.body.appendages.filter(a =>
      ['leg', 'claw', 'root'].includes(a.type)
    )
    environmentalAdaptation = 0.3 + Math.min(0.7, terrestrialAppendages.length * 0.2)
  } else if (biome === 'air' || biome === 'canopy') {
    // In aria: ali sono utili
    const aerialAppendages = anima.body.appendages.filter(a =>
      ['wing', 'membrane'].includes(a.type)
    )
    environmentalAdaptation = 0.3 + Math.min(0.7, aerialAppendages.length * 0.3)
  }

  // === CALCOLA FITNESS TOTALE ===
  // Pesi per ogni componente (devono sommare a 1)
  const weights = {
    survival: 0.25,           // 25% - Sopravvivenza è importante
    energyEfficiency: 0.20,   // 20% - Gestione energia
    socialSuccess: 0.15,      // 15% - Relazioni sociali
    reproductiveSuccess: 0.20,// 20% - Riproduzione è fondamentale
    culturalContribution: 0.10,// 10% - Cultura e linguaggio
    environmentalAdaptation: 0.10, // 10% - Adattamento ambiente
  }

  const total = clamp(
    survival * weights.survival +
    energyEfficiency * weights.energyEfficiency +
    socialSuccess * weights.socialSuccess +
    reproductiveSuccess * weights.reproductiveSuccess +
    culturalContribution * weights.culturalContribution +
    environmentalAdaptation * weights.environmentalAdaptation,
    0,
    1
  )

  // Aggiorna storico (mantieni ultimi 10 valori)
  const prevFitness = anima.fitness || generateInitialFitness(tick)
  const history = [...prevFitness.history.slice(-9), total]

  const newFitness: FitnessMetrics = {
    total,
    components: {
      survival,
      energyEfficiency,
      socialSuccess,
      reproductiveSuccess,
      culturalContribution,
      environmentalAdaptation,
    },
    lastCalculatedTick: tick,
    history,
  }

  return { ...anima, fitness: newFitness }
}

/**
 * Ottiene i modificatori di comportamento basati sui glifi conosciuti.
 *
 * GLIFI FUNZIONALI: i glifi influenzano il comportamento!
 * - Glifo "danger" conosciuto → aumenta flee
 * - Glifo "friend" conosciuto → aumenta socialize
 * - Glifo "energy" conosciuto → migliora ricerca cibo
 */
export function getGlyphBehaviorModifiers(anima: AnimaType): {
  fleeBonus: number
  socializeBonus: number
  exploreBonus: number
  createBonus: number
  restBonus: number
} {
  const modifiers = {
    fleeBonus: 0,
    socializeBonus: 0,
    exploreBonus: 0,
    createBonus: 0,
    restBonus: 0,
  }

  for (const glyph of anima.vocabulary.known) {
    // Glifi con più condivisioni hanno più peso (sono "più veri")
    const weight = Math.min(1, 0.3 + glyph.shareCount * 0.1)

    switch (glyph.meaning) {
      case 'danger':
        modifiers.fleeBonus += 0.15 * weight
        break
      case 'friend':
      case 'greeting':
        modifiers.socializeBonus += 0.12 * weight
        break
      case 'joy':
        modifiers.socializeBonus += 0.08 * weight
        modifiers.createBonus += 0.05 * weight
        break
      case 'sadness':
        modifiers.restBonus += 0.1 * weight
        modifiers.fleeBonus += 0.05 * weight
        break
      case 'energy':
      case 'place':
        modifiers.exploreBonus += 0.1 * weight
        break
      case 'abstract':
        modifiers.createBonus += 0.15 * weight
        break
      case 'question':
        modifiers.exploreBonus += 0.08 * weight
        break
    }
  }

  return modifiers
}

/**
 * Processa il metabolismo per un tick.
 * Ritorna l'Anima aggiornata e eventuale scarto prodotto.
 */
export function processMetabolism(
  anima: AnimaType,
  tick: number
): {
  anima: AnimaType
  waste: Waste | null
} {
  // Se non ha metabolismo, skip
  if (!anima.metabolism) {
    return { anima, waste: null }
  }

  let metabolism = { ...anima.metabolism }
  let waste: Waste | null = null

  // Aumenta fame nel tempo
  const ticksSinceAte = tick - metabolism.lastAte
  metabolism.hunger = Math.min(1, metabolism.hunger + METABOLISM.HUNGER_RATE)

  // Se ha fame alta, perde energia extra
  if (metabolism.hunger > 0.8) {
    const hungerDamage = (metabolism.hunger - 0.8) * 0.5
    anima = {
      ...anima,
      energy: Math.max(0, anima.energy - hungerDamage),
    }
  }

  // Processa digestione
  if (metabolism.digesting) {
    metabolism.digestionProgress += 1 / METABOLISM.DIGESTION_TIME

    if (metabolism.digestionProgress >= 1) {
      // Digestione completata
      // Accumula scarto
      metabolism.wasteAccumulated += METABOLISM.WASTE_RATIO

      // Bonus energia dalla digestione
      const isPreferred = metabolism.preferredFood.includes(metabolism.digesting)
      const digestionBonus = isPreferred ? 5 : 2
      anima = {
        ...anima,
        energy: Math.min(ANIMA.MAX_ENERGY, anima.energy + digestionBonus),
      }

      // Reset digestione
      metabolism.digesting = null
      metabolism.digestionProgress = 0
    }
  }

  // Produce scarto se accumulato abbastanza
  if (metabolism.wasteAccumulated >= METABOLISM.WASTE_THRESHOLD) {
    waste = {
      id: generateId(),
      position: {
        x: anima.position.x + randomBetween(-1, 1),
        y: anima.position.y + randomBetween(-1, 1),
      },
      depth: anima.physics.depth,
      quantity: Math.floor(metabolism.wasteAccumulated * 10),
      sourceMaterial: metabolism.digesting || 'organic',
      createdAtTick: tick,
      decompositionProgress: 0,
    }

    metabolism.wasteAccumulated = 0
  }

  return {
    anima: { ...anima, metabolism },
    waste,
  }
}
