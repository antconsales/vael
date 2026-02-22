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
  Vector3D,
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
  ShapePoint,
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
import { ANIMA, LEARNING, ZONES, METABOLISM, WORLD, FEATURES } from './constants'
import { calculateEfficiencyBonus } from './AdaptiveEvolution'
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
  createMinimalGenome,
  createEmergentState,
  forwardNEAT,
  decodeNEATOutputs,
  interpretNEATDecision,
  crossover as neatCrossover,
  mutateStructure,
  mutateWeights,
  encodeAnimaForNEAT,
  type NEATGenome,
  type EmergentState,
  type NearbyAnimaInfo,
} from './NEATEvolution'
import {
  sensorySystem,
  getBiomeAtPosition,
  applySensoryModifiers,
  type NearbyAnima,
  type PerceivableResource,
} from './SensorySystem'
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
import {
  createInventory,
  inheritInventory,
  getAvailableRecipes,
  canCraft,
  craftTool,
  useTool,
  type Inventory,
  type Recipe,
} from './ToolSystem'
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
  | { type: 'craft_tool'; recipe: Recipe }
  | { type: 'use_tool'; toolId: string; purpose: 'harvest' | 'defense' | 'perception' | 'rest' }
  | { type: 'share_tool'; targetId: AnimaId; toolId: string }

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
      // TRUE 3D: Initial Z varies based on body type and random chance
      // Some start on surface (0), some in water (-5 to 0), some in air (0 to 10)
      z: randomBetween(-5, 10) * (Math.random() > 0.6 ? 1 : 0.3),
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

    // TOOL SYSTEM: Inventario iniziale
    inventory: FEATURES.TOOL_SYSTEM ? createInventory() : undefined,

    // NEAT: Il cervello che evolve - NESSUN PALETTO!
    // La topologia della rete neurale si modifica di generazione in generazione
    neatGenome: createMinimalGenome(),

    // STATO EMERGENTE: emozioni, memoria, segnali - TUTTO emerge dalla rete!
    emergentState: createEmergentState(),

    // TRATTI GENETICI: DNA comportamentale (4 valori continui [-1,1])
    geneticTraits: [
      Math.random() * 2 - 1,  // Trait 1: aggressività/passività
      Math.random() * 2 - 1,  // Trait 2: socialità/isolamento
      Math.random() * 2 - 1,  // Trait 3: esplorazione/conservazione
      Math.random() * 2 - 1,  // Trait 4: reattività/calma
    ] as [number, number, number, number],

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

  // Eredita colore con mutazione AUMENTATA per generazioni più alte
  // Più la linea è antica, più le mutazioni di colore si accumulano
  const generationColorBonus = Math.min(generation / 10, 3) * 15 // fino a +45 per gen 30+
  const colorMutation = 30 + generationColorBonus
  const hue = otherParent
    ? inheritHue((parent.hue + otherParent.hue) / 2, colorMutation)
    : inheritHue(parent.hue, colorMutation)

  // Eredita morfologia con mutazioni INFLUENZATE dalla Neural Network!
  // La rete neurale del figlio determina quanto "diverge" dai genitori
  const morphology = inheritMorphology(
    parent.morphology,
    generation,
    otherParent?.morphology,
    brain  // NUOVO: passa il brain per influenzare la morfologia!
  )

  // Posizione vicino al genitore
  const position = {
    ...clampPosition({
      x: parent.position.x + randomInt(-3, 3),
      y: parent.position.y + randomInt(-3, 3),
    }),
    z: parent.position.z || 0, // Eredita altitudine dal genitore
  }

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

    // TOOL SYSTEM: Inventario ereditato (parte da vuoto con ricette apprese)
    inventory: FEATURES.TOOL_SYSTEM ? inheritInventory(parent.inventory as Inventory | undefined) : undefined,

    // NEAT: Evoluzione topologica del cervello!
    // Il figlio eredita struttura+pesi dai genitori con crossover e mutazioni
    neatGenome: inheritNEATGenome(parent, otherParent, generation),

    // STATO EMERGENTE: nuovo stato fresco per il figlio
    emergentState: createEmergentState(),

    // TRATTI GENETICI: ereditati dai genitori con mutazioni
    geneticTraits: inheritGeneticTraits(parent, otherParent),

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

  // PRIORITÀ 1: NEAT - Il cervello che evolve senza paletti!
  // Comportamento 100% emergente dalla rete che evolve topologicamente
  if (anima.neatGenome) {
    return maybeOverrideWithToolAction(
      decideWithNEAT(anima, nearbyAnimae, currentZone, currentCycle || 'day', currentTick),
      nearbyAnimae, currentTick
    )
  }

  // PRIORITÀ 2: Neural Network legacy (per Animae vecchie senza NEAT)
  if (brain.neuralNetwork) {
    return maybeOverrideWithToolAction(
      decideWithNeuralNetwork(anima, nearbyAnimae, currentZone, currentCycle || 'day', cognitiveModifiers),
      nearbyAnimae, currentTick
    )
  }

  // Fallback al sistema legacy se non c'è nessuna rete
  const action = decideLegacy(anima, nearbyAnimae, currentZone, personality, brain, energy)
  return maybeOverrideWithToolAction({ action, updatedAnima: anima }, nearbyAnimae, currentTick)
}

// ============================================================================
// TOOL SYSTEM INTEGRATION
// ============================================================================

/**
 * Probabilisticamente sovrascrive una decisione con un'azione tool.
 * Gated dietro FEATURES.TOOL_SYSTEM. Bassa probabilità per non dominare il comportamento.
 */
function maybeOverrideWithToolAction(
  result: { action: AnimaAction; updatedAnima: AnimaType },
  nearbyAnimae: AnimaType[],
  tick: number
): { action: AnimaAction; updatedAnima: AnimaType } {
  if (!FEATURES.TOOL_SYSTEM) return result

  const anima = result.updatedAnima
  const inventory = anima.inventory as Inventory | undefined
  if (!inventory) return result

  // Bassa probabilità di azione tool per tick (5%) — non domina il comportamento
  if (!randomChance(0.05)) return result

  // Prova a craftare se ha ricette disponibili e energia sufficiente
  if (anima.energy > 40 && anima.personality.creativity > 0.4) {
    const recipes = getAvailableRecipes(anima)
    const craftable = recipes.filter(r => r.resultType === 'tool' && canCraft(anima, inventory, r).canCraft)

    if (craftable.length > 0) {
      const recipe = craftable[Math.floor(Math.random() * craftable.length)]
      return {
        action: { type: 'craft_tool', recipe },
        updatedAnima: anima,
      }
    }
  }

  // Prova a usare uno strumento se ne ha
  if (inventory.tools.length > 0) {
    const tool = inventory.tools.find(t => t.durability > 0)
    if (tool) {
      const purpose = tool.type === 'shelter' || tool.type === 'anchor' ? 'rest' as const
        : tool.type === 'weapon' ? 'defense' as const
        : tool.type === 'lens' ? 'perception' as const
        : 'harvest' as const
      return {
        action: { type: 'use_tool', toolId: tool.id, purpose },
        updatedAnima: anima,
      }
    }
  }

  // Prova a condividere uno strumento con un legame forte
  if (inventory.tools.length > 1 && anima.personality.sociality > 0.6) {
    const bondedNearby = nearbyAnimae.filter(other =>
      anima.relationships.some(r => r.targetId === other.id && r.strength > 0.6)
    )
    if (bondedNearby.length > 0) {
      const target = bondedNearby[0]
      const toolToShare = inventory.tools[inventory.tools.length - 1]
      return {
        action: { type: 'share_tool', targetId: target.id, toolId: toolToShare.id },
        updatedAnima: anima,
      }
    }
  }

  return result
}

/**
 * Esegue un'azione craft_tool: consuma materiali, produce strumento, crea memoria.
 */
export function executeCraftTool(
  anima: AnimaType,
  recipe: Recipe,
  tick: number
): AnimaType {
  const inventory = anima.inventory as Inventory | undefined
  if (!inventory) return anima

  const result = craftTool(anima, inventory, recipe, tick)
  if (!result) return anima

  return {
    ...anima,
    inventory: result.inventory,
    energy: Math.max(0, anima.energy - 5), // Costo energetico crafting
    memories: [
      ...anima.memories.slice(-49),
      {
        id: generateId(),
        tick,
        type: 'discovery' as MemoryType,
        data: { toolName: result.tool.name, toolType: result.tool.type },
        intensity: 0.8,
      },
    ],
  }
}

/**
 * Esegue un'azione use_tool: applica bonus, riduce durabilità.
 */
export function executeUseTool(
  anima: AnimaType,
  toolId: string
): AnimaType {
  const inventory = anima.inventory as Inventory | undefined
  if (!inventory) return anima

  const newInventory = useTool(inventory, toolId, 1)
  // Rimuovi strumenti rotti
  const cleanedInventory: Inventory = {
    ...newInventory,
    tools: newInventory.tools.filter(t => t.durability > 0),
  }

  const tool = inventory.tools.find(t => t.id === toolId)
  const energyBonus = tool?.type === 'shelter' || tool?.type === 'anchor' ? 3 : 0

  return {
    ...anima,
    inventory: cleanedInventory,
    energy: Math.min(100, anima.energy + energyBonus),
  }
}

/**
 * Esegue un'azione share_tool: trasferisce strumento a un'Anima legata.
 */
export function executeShareTool(
  anima: AnimaType,
  targetAnima: AnimaType,
  toolId: string,
  tick: number
): { giver: AnimaType; receiver: AnimaType } {
  const giverInv = anima.inventory as Inventory | undefined
  const receiverInv = targetAnima.inventory as Inventory | undefined
  if (!giverInv || !receiverInv) return { giver: anima, receiver: targetAnima }

  const toolIndex = giverInv.tools.findIndex(t => t.id === toolId)
  if (toolIndex === -1) return { giver: anima, receiver: targetAnima }

  const tool = giverInv.tools[toolIndex]
  const newGiverTools = [...giverInv.tools]
  newGiverTools.splice(toolIndex, 1)

  return {
    giver: {
      ...anima,
      inventory: { ...giverInv, tools: newGiverTools },
      memories: [
        ...anima.memories.slice(-49),
        {
          id: generateId(),
          tick,
          type: 'social' as MemoryType,
          data: { shared: tool.name, targetId: targetAnima.id },
          intensity: 0.6,
        },
      ],
    },
    receiver: {
      ...targetAnima,
      inventory: { ...receiverInv, tools: [...receiverInv.tools, tool] },
    },
  }
}

// ============================================================================
// GAME OF LIFE EXPANSION - ATTRAZIONE VERSO LE FRONTIERE
// ============================================================================

/**
 * Calcola il vettore di attrazione verso la frontiera più vicina.
 * Usato quando la densità locale è alta per incoraggiare l'espansione.
 *
 * Le frontiere sono ai 4 angoli del mondo:
 * - Top-Left: (0, 0)
 * - Top-Right: (W, 0)
 * - Bottom-Left: (0, H)
 * - Bottom-Right: (W, H)
 */
function calculateFrontierAttraction(position: Vector2D, crowdDensity: number): Vector2D {
  const W = WORLD.WIDTH
  const H = WORLD.HEIGHT

  // Centri delle zone frontiera
  const frontiers = [
    { x: W * 0.075, y: H * 0.1 },   // Top-Left center
    { x: W * 0.925, y: H * 0.1 },   // Top-Right center
    { x: W * 0.075, y: H * 0.9 },   // Bottom-Left center
    { x: W * 0.925, y: H * 0.9 },   // Bottom-Right center
  ]

  // Trova la frontiera più vicina
  let closestFrontier = frontiers[0]
  let minDist = Infinity

  for (const frontier of frontiers) {
    const dx = frontier.x - position.x
    const dy = frontier.y - position.y
    const dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < minDist) {
      minDist = dist
      closestFrontier = frontier
    }
  }

  // Calcola il vettore direzione normalizzato
  const dx = closestFrontier.x - position.x
  const dy = closestFrontier.y - position.y
  const len = Math.sqrt(dx * dx + dy * dy)

  if (len < 0.1) {
    // Già nella frontiera, movimento casuale leggero
    return {
      x: (Math.random() - 0.5) * 0.5,
      y: (Math.random() - 0.5) * 0.5,
    }
  }

  // Direzione normalizzata verso la frontiera
  // Più lontano = più forte l'attrazione (incentiva migrazione a lunga distanza)
  const distanceFactor = Math.min(1, minDist / (W * 0.5))

  return {
    x: (dx / len) * distanceFactor,
    y: (dy / len) * distanceFactor,
  }
}

// ============================================================================
// NEAT DECISION MAKING - SISTEMA COMPLETAMENTE EMERGENTE!
// ============================================================================

/**
 * NEAT Decision Making - IL CERVELLO COMPLETAMENTE EMERGENTE!
 *
 * 29 INPUT: stato interno, tratti genetici, ambiente, percezione sociale, memoria
 * 18 OUTPUT: azioni fisiche, azioni sociali, segnali (proto-linguaggio!), stato interno, memoria
 *
 * TUTTO emerge dalla rete che evolve - ZERO hardcoding comportamentale!
 * La selezione naturale farà emergere comportamenti intelligenti.
 *
 * Il comportamento è 100% determinato dalla rete neurale che EVOLVE:
 * - La topologia (struttura) della rete cambia tra generazioni
 * - Nuovi neuroni nascono spontaneamente
 * - Nuove connessioni si formano
 * - I pesi si ottimizzano tramite selezione naturale
 */
function decideWithNEAT(
  anima: AnimaType,
  nearbyAnimae: AnimaType[],
  zone: ZoneType,
  cycle: 'dawn' | 'day' | 'dusk' | 'night',
  tick: number
): { action: AnimaAction; updatedAnima: AnimaType } {
  const genome = anima.neatGenome!

  // Inizializza emergentState se non esiste
  const emergentState: EmergentState = anima.emergentState || createEmergentState()
  const geneticTraits = anima.geneticTraits || [0, 0, 0, 0] as [number, number, number, number]

  // === PERCEZIONE SOCIALE: trova l'Anima più vicina ===
  let nearestInfo: NearbyAnimaInfo | null = null
  let crowdDensity = 0
  let avgCrowdSignal = 0

  if (nearbyAnimae.length > 0) {
    // Ordina per distanza
    const sortedNearby = nearbyAnimae
      .map(other => {
        const dx = other.position.x - anima.position.x
        const dy = other.position.y - anima.position.y
        return { anima: other, distance: Math.sqrt(dx * dx + dy * dy) }
      })
      .sort((a, b) => a.distance - b.distance)

    const nearest = sortedNearby[0]
    const otherEmergent = nearest.anima.emergentState || createEmergentState()

    // Controlla parentela (condividono un antenato tramite lineage?)
    // lineage è un array di AnimaId (fino a 3 generazioni di antenati)
    const animaLineage = anima.lineage || []
    const otherLineage = nearest.anima.lineage || []
    const isKin = animaLineage.includes(nearest.anima.id) ||
                  otherLineage.includes(anima.id) ||
                  animaLineage.some((p: string) => otherLineage.includes(p))

    nearestInfo = {
      distance: nearest.distance,
      energy: nearest.anima.energy,
      signals: otherEmergent.signals,
      isKin: isKin
    }

    // Crowd metrics
    crowdDensity = Math.min(1, nearbyAnimae.length / 10)
    avgCrowdSignal = nearbyAnimae.reduce((sum, other) => {
      const otherSignals = other.emergentState?.signals || [0, 0, 0, 0]
      return sum + otherSignals.reduce((s, v) => s + Math.abs(v), 0) / 4
    }, 0) / nearbyAnimae.length
  }

  // === ENCODE 29 INPUT per la rete NEAT ===
  const hunger = anima.metabolism?.hunger ?? 0.5

  // Converti zone (stringa) e cycle in valori numerici
  // ZoneType è: 'nexus' | 'grove' | 'depths' | 'peaks' | 'void' | 'frontier'
  const zoneMap: Record<string, { type: number; resource: number; danger: number }> = {
    nexus: { type: 1.0, resource: 0.8, danger: 0.1 },      // Centro spirituale, ricco, sicuro
    grove: { type: 0.8, resource: 0.7, danger: 0.2 },      // Fertile, rigoglioso
    depths: { type: 0.3, resource: 0.3, danger: 0.7 },     // Profondità, pericoloso
    peaks: { type: 0.6, resource: 0.4, danger: 0.5 },      // Vette, risorse moderate
    void: { type: 0.1, resource: 0.1, danger: 0.9 },       // Vuoto, pochissime risorse
    frontier: { type: 0.7, resource: 0.6, danger: 0.3 },   // Frontiera - opportunità, risorse, basso rischio
  }
  const zoneInfo = zoneMap[zone] || { type: 0.5, resource: 0.5, danger: 0.5 }
  const zoneTypeNum = zoneInfo.type
  const resourceNearby = zoneInfo.resource
  const dangerLevel = zoneInfo.danger
  const cycleNum = cycle === 'dawn' ? 0.25 : cycle === 'day' ? 0.5 : cycle === 'dusk' ? 0.75 : 0.0

  // === SENSI EVOLUTI: Calcola percezioni tattili e olfattive ===
  // Converti nearbyAnimae nel formato richiesto da SensorySystem
  const nearbyForSensory: NearbyAnima[] = nearbyAnimae.map(a => ({
    id: a.id,
    position: a.position,
    velocity: a.physics?.velocity || { x: 0, y: 0 },
    generation: a.generation,
    parentId: a.lineage?.[0],
    energy: a.energy,
  }))

  // Per ora risorse vuote (in futuro passarle dal World)
  const nearbyResourcesForSensory: PerceivableResource[] = []

  // Determina bioma dalla posizione
  const biome = getBiomeAtPosition(anima.position.x, anima.position.y)

  // Calcola tutti i sensi
  const senses = sensorySystem.calculateSenses(
    anima.id,
    anima.position,
    anima.physics?.velocity || { x: 0, y: 0 },
    anima.generation,
    anima.lineage?.[0],
    nearbyForSensory,
    nearbyResourcesForSensory,
    biome
  )

  const inputs = encodeAnimaForNEAT(
    anima.energy,                          // energy
    hunger,                                 // hunger
    anima.age,                             // age
    ANIMA.MAX_AGE,                         // maxAge
    geneticTraits,                         // traits
    zoneTypeNum,                           // zoneType
    resourceNearby,                        // resourceNearby
    dangerLevel,                           // dangerLevel
    cycleNum,                              // cyclePhase
    nearestInfo,                           // nearestAnima
    crowdDensity,                          // crowdDensity
    avgCrowdSignal,                        // avgCrowdSignal
    emergentState,                         // emergentState
    false,                                 // observerPresent
    tick % 100 / 100,                      // tickMod (normalized 0-1)
    senses                                 // sensi evoluti (tatto, olfatto)
  )

  // === FORWARD PASS attraverso la rete evoluta ===
  const { outputs } = forwardNEAT(genome, inputs)

  // === DECODE 25 OUTPUT in decisioni emergenti (inclusi sensi evoluti) ===
  const decision = decodeNEATOutputs(outputs)

  // === PROCESSA OUTPUT SENSORIALI: Emetti feromoni ===
  sensorySystem.processOutput(
    anima.id,
    anima.generation,
    anima.position,
    decision
  )

  // === APPLICA MODIFICATORI SENSORIALI al movimento ===
  // I sensi evoluti modificano il comportamento (seguire odori, ritrarsi, etc.)
  const sensoryMove = applySensoryModifiers(decision, senses)

  // === INTERPRETA la decisione (winner-take-all + thresholds) ===
  const interpretation = interpretNEATDecision(decision, emergentState)

  // === CONVERTI in AnimaAction ===
  let action: AnimaAction

  switch (interpretation.action) {
    case 'move':
      // Usa movimento modificato dai sensi
      let moveX = sensoryMove.moveX
      let moveY = sensoryMove.moveY

      // === GAME OF LIFE EXPANSION: Quando la densità è alta, attrai verso le frontiere ===
      if (crowdDensity > 0.4) {
        // Calcola direzione verso la frontiera più vicina
        const frontierAttraction = calculateFrontierAttraction(anima.position, crowdDensity)
        // Blend: più alta la densità, più forte l'attrazione verso la frontiera
        const attractionStrength = Math.min(0.7, (crowdDensity - 0.4) * 2)
        moveX = moveX * (1 - attractionStrength) + frontierAttraction.x * attractionStrength
        moveY = moveY * (1 - attractionStrength) + frontierAttraction.y * attractionStrength
      }

      action = {
        type: 'move',
        direction: { x: moveX, y: moveY }
      }
      break

    case 'rest':
    case 'idle':
      action = { type: 'rest' }
      break

    case 'eat':
      // "eat" diventa "explore" per cercare risorse (senza direction)
      action = { type: 'explore' }
      break

    case 'reproduce':
      action = { type: 'create' }
      break

    case 'approach':
      if (nearbyAnimae.length > 0) {
        // Avvicinati al più vicino
        const target = nearbyAnimae[0]
        action = { type: 'socialize', targetId: target.id }
      } else {
        // Nessuno da avvicinare, muoviti
        action = { type: 'move', direction: { x: decision.moveX, y: decision.moveY } }
      }
      break

    case 'avoid':
      if (nearbyAnimae.length > 0) {
        action = { type: 'flee', fromId: nearbyAnimae[0].id }
      } else {
        action = { type: 'rest' }
      }
      break

    case 'share':
      if (nearbyAnimae.length > 0) {
        // Condividi = socializza con interazione positiva
        action = { type: 'socialize', targetId: nearbyAnimae[0].id }
      } else {
        action = { type: 'rest' }
      }
      break

    case 'attack':
      if (nearbyAnimae.length > 0) {
        // L'attacco per ora è flee (scappa come comportamento aggressivo inverso)
        // In futuro potrebbe essere un'azione separata
        action = { type: 'flee', fromId: nearbyAnimae[0].id }
      } else {
        action = { type: 'rest' }
      }
      break

    default:
      action = { type: 'rest' }
  }

  // === AGGIORNA STATO EMERGENTE (feedback loop!) ===
  const newEmergentState: EmergentState = {
    internalState: decision.newInternalState,
    memory: decision.newMemory,
    signals: decision.signals,
    lastActionSuccess: emergentState.lastActionSuccess, // Sarà aggiornato dopo l'esecuzione
    lastReward: emergentState.lastReward
  }

  // === AGGIORNA IL GENOMA ===
  const updatedGenome: NEATGenome = {
    ...genome,
    totalActivations: genome.totalActivations + 1,
  }

  // === RITORNA L'ANIMA AGGIORNATA ===
  const updatedAnima: AnimaType = {
    ...anima,
    neatGenome: updatedGenome,
    emergentState: newEmergentState,
  }

  return { action, updatedAnima }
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
  const newPos = {
    ...clampPosition({
      x: anima.position.x + direction.x * speed,
      y: anima.position.y + direction.y * speed,
    }),
    z: anima.position.z, // Preserve altitude during movement
  }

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

// @deprecated - Non più usato, forme ora sono emergenti
const SHAPE_TYPES: ShapeType[] = ['circle', 'blob', 'star', 'polygon', 'flower', 'crystal']

/**
 * Genera punti forma emergenti basati sulla rete neurale.
 * Ogni anima ha una forma UNICA che emerge dalla sua identità neurale!
 */
function generateEmergentShapePoints(
  numPoints: number,
  chaos: number,
  asymmetry: number,
  seed?: number[]
): ShapePoint[] {
  const points: ShapePoint[] = []
  const baseAngleStep = (Math.PI * 2) / numPoints

  for (let i = 0; i < numPoints; i++) {
    const baseAngle = i * baseAngleStep

    // Seed influenza la forma se presente (ereditarietà)
    const seedOffset = seed ? (seed[i % seed.length] || 0) : 0

    // Variazione angolare basata su caos
    const angleVariation = (randomBetween(-0.3, 0.3) * chaos) + (seedOffset * 0.1)

    // Raggio varia con asimmetria - forme organiche!
    const radiusBase = 0.7 + randomBetween(0, 0.6)
    const radiusVariation = (randomBetween(-0.4, 0.4) * asymmetry) + (seedOffset * 0.2)

    // Curvatura locale per bordi più interessanti
    const curvature = randomBetween(-0.5, 0.5) * (1 + chaos)

    points.push({
      angle: baseAngle + angleVariation,
      radius: clamp(radiusBase + radiusVariation, 0.3, 1.7),
      curvature: clamp(curvature, -1, 1),
    })
  }

  // Ordina per angolo per rendering corretto
  points.sort((a, b) => a.angle - b.angle)

  return points
}

/**
 * Muta i punti forma (per ereditarietà)
 */
function mutateShapePoints(
  parentPoints: ShapePoint[],
  mutationIntensity: number,
  chaos: number
): ShapePoint[] {
  return parentPoints.map(point => ({
    angle: point.angle + randomBetween(-0.2, 0.2) * mutationIntensity,
    radius: clamp(
      point.radius + randomBetween(-0.3, 0.3) * mutationIntensity * chaos,
      0.3, 1.7
    ),
    curvature: clamp(
      point.curvature + randomBetween(-0.3, 0.3) * mutationIntensity,
      -1, 1
    ),
  }))
}

/**
 * Combina punti forma da due genitori con crossover
 */
function crossoverShapePoints(
  parent1Points: ShapePoint[],
  parent2Points: ShapePoint[],
  bias: number = 0.5
): ShapePoint[] {
  const maxLen = Math.max(parent1Points.length, parent2Points.length)
  const minLen = Math.min(parent1Points.length, parent2Points.length)
  const resultLen = Math.round(minLen + (maxLen - minLen) * randomBetween(0, 1))

  const result: ShapePoint[] = []

  for (let i = 0; i < resultLen; i++) {
    const p1 = parent1Points[i % parent1Points.length]
    const p2 = parent2Points[i % parent2Points.length]

    // Interpolazione con bias casuale
    const t = randomChance(bias) ? randomBetween(0.3, 0.7) : randomBetween(0, 1)

    result.push({
      angle: p1.angle * t + p2.angle * (1 - t),
      radius: p1.radius * t + p2.radius * (1 - t),
      curvature: p1.curvature * t + p2.curvature * (1 - t),
    })
  }

  // Ordina per angolo
  result.sort((a, b) => a.angle - b.angle)

  return result
}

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
 * Genera morfologia per Anima primordiale - FORMA COMPLETAMENTE EMERGENTE!
 *
 * Nessuna forma predefinita: la forma emerge dalla rete neurale.
 * Ogni anima primordiale è unica fin dalla nascita.
 */
function generatePrimordialMorphology(brain?: Brain): Morphology {
  // Estrai tratti dalla rete neurale (se presente)
  const nnTraits = extractVisualTraitsFromNN(brain?.neuralNetwork)

  // Numero di punti basato su complessità neurale (5-12)
  const numPoints = Math.round(5 + nnTraits.complexity * 7)

  // Asimmetria dalla varianza dei pesi
  const asymmetry = clamp(0.3 + nnTraits.chaos * 0.5, 0.2, 0.8)

  // Genera forma emergente unica!
  const shapePoints = generateEmergentShapePoints(
    numPoints,
    nnTraits.chaos,
    asymmetry
  )

  return {
    // Tutte le forme sono ora 'emergent'
    shapeType: 'emergent',
    vertices: numPoints,
    irregularity: clamp(0.15 + nnTraits.chaos * 0.35, 0.1, 0.5),
    pulseIntensity: clamp(0.3 + nnTraits.pulse * 0.3, 0.2, 0.6),
    rotationOffset: randomBetween(0, Math.PI * 2),
    glowRadius: clamp(0.9 + nnTraits.glow * 0.5, 0.7, 1.6),
    coreOpacity: 0.75 + nnTraits.glow * 0.15,
    colorShift: nnTraits.shift * 25,
    // NUOVI CAMPI EMERGENTI
    shapePoints,
    fluidity: clamp(0.3 + nnTraits.chaos * 0.5, 0.1, 0.9),
    asymmetry,
    fractalDepth: clamp(nnTraits.complexity * 0.5, 0, 0.5),
  }
}

/**
 * Eredita morfologia EMERGENTE dai genitori con mutazioni!
 *
 * I punti forma vengono combinati (crossover) e mutati.
 * La rete neurale del figlio influenza le mutazioni.
 */
function inheritMorphology(
  parentMorph: Morphology,
  generation: number,
  otherParentMorph?: Morphology,
  childBrain?: Brain
): Morphology {
  // Estrai tratti dalla rete neurale del figlio
  const nnTraits = extractVisualTraitsFromNN(childBrain?.neuralNetwork)

  // Intensità delle mutazioni basata sul "caos" della rete + GENERAZIONE
  // Più generazioni = più divergenza visiva dalla forma originale
  // Gen 0: base, Gen 15+: fino a 2x bonus
  const generationBonus = Math.min(generation / 15, 1) * 2.0
  const mutationIntensity = 0.3 + nnTraits.chaos * 2.5 + generationBonus // 0.3x - 4.8x (max per gen 15+)

  // === EREDITA PUNTI FORMA ===
  let shapePoints: ShapePoint[]

  const parent1Points = parentMorph.shapePoints
  const parent2Points = otherParentMorph?.shapePoints

  if (parent1Points && parent2Points) {
    // Crossover da entrambi i genitori
    shapePoints = crossoverShapePoints(parent1Points, parent2Points)
    // Muta il risultato
    shapePoints = mutateShapePoints(shapePoints, mutationIntensity, nnTraits.chaos)
  } else if (parent1Points) {
    // Solo un genitore con punti - muta
    shapePoints = mutateShapePoints(parent1Points, mutationIntensity, nnTraits.chaos)
  } else {
    // Nessun genitore ha punti (retrocompatibilità) - genera nuovi
    const numPoints = Math.round(5 + nnTraits.complexity * 7)
    const asymmetry = clamp(0.3 + nnTraits.chaos * 0.5, 0.2, 0.8)
    shapePoints = generateEmergentShapePoints(numPoints, nnTraits.chaos, asymmetry)
  }

  // Possibile aggiunta/rimozione di punti (mutazione strutturale)
  if (randomChance(0.1 * mutationIntensity)) {
    // Aggiungi un punto
    const newPoint = {
      angle: randomBetween(0, Math.PI * 2),
      radius: randomBetween(0.5, 1.3),
      curvature: randomBetween(-0.5, 0.5),
    }
    shapePoints.push(newPoint)
    shapePoints.sort((a, b) => a.angle - b.angle)
  } else if (shapePoints.length > 4 && randomChance(0.08 * mutationIntensity)) {
    // Rimuovi un punto casuale
    const idx = randomInt(0, shapePoints.length - 1)
    shapePoints.splice(idx, 1)
  }

  // Interpola altri tratti
  const otherIrr = otherParentMorph?.irregularity ?? parentMorph.irregularity
  const otherPulse = otherParentMorph?.pulseIntensity ?? parentMorph.pulseIntensity
  const otherGlow = otherParentMorph?.glowRadius ?? parentMorph.glowRadius
  const otherCore = otherParentMorph?.coreOpacity ?? parentMorph.coreOpacity
  const otherShift = otherParentMorph?.colorShift ?? parentMorph.colorShift
  const otherFluidity = otherParentMorph?.fluidity ?? parentMorph.fluidity ?? 0.5
  const otherAsymmetry = otherParentMorph?.asymmetry ?? parentMorph.asymmetry ?? 0.5
  const otherFractal = otherParentMorph?.fractalDepth ?? parentMorph.fractalDepth ?? 0.2

  // Mutazioni
  const irrMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const pulseMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const glowMutation = randomBetween(-0.3, 0.3) * mutationIntensity
  const coreMutation = randomBetween(-0.15, 0.15) * mutationIntensity
  const shiftMutation = randomBetween(-15, 15) * mutationIntensity

  return {
    shapeType: 'emergent', // Sempre emergent ora!
    vertices: shapePoints.length,
    irregularity: clamp(
      ((parentMorph.irregularity + otherIrr) / 2) + irrMutation + nnTraits.chaos * 0.15,
      0, 1
    ),
    pulseIntensity: clamp(
      ((parentMorph.pulseIntensity + otherPulse) / 2) + pulseMutation + nnTraits.pulse * 0.1,
      0.1, 0.9
    ),
    rotationOffset: randomBetween(0, Math.PI * 2),
    glowRadius: clamp(
      ((parentMorph.glowRadius + otherGlow) / 2) + glowMutation + nnTraits.glow * 0.2,
      0.3, 2.5
    ),
    coreOpacity: clamp(
      ((parentMorph.coreOpacity + otherCore) / 2) + coreMutation,
      0.2, 1.0
    ),
    colorShift: clamp(
      ((parentMorph.colorShift + otherShift) / 2) + shiftMutation + nnTraits.shift * 35,
      -180, 180  // Full spectrum traversal for dramatic color evolution
    ),
    // CAMPI EMERGENTI
    shapePoints,
    fluidity: clamp(
      ((parentMorph.fluidity ?? 0.5) + otherFluidity) / 2 + randomBetween(-0.1, 0.1) * mutationIntensity,
      0.1, 0.9
    ),
    asymmetry: clamp(
      ((parentMorph.asymmetry ?? 0.5) + otherAsymmetry) / 2 + randomBetween(-0.1, 0.1) * mutationIntensity,
      0.1, 0.9
    ),
    fractalDepth: clamp(
      ((parentMorph.fractalDepth ?? 0.2) + otherFractal) / 2 + randomBetween(-0.05, 0.05) * mutationIntensity,
      0, 0.8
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

// ============================================================================
// NEAT INHERITANCE - EVOLUZIONE TOPOLOGICA
// ============================================================================

/**
 * Eredita genoma NEAT dai genitori con crossover e mutazioni.
 * QUESTO È IL CUORE DELL'EVOLUZIONE EMERGENTE!
 *
 * - Se entrambi i genitori hanno NEAT: crossover + mutazioni
 * - Se solo un genitore: copia + mutazioni più aggressive
 * - I figli possono sviluppare NUOVI neuroni e connessioni!
 */
function inheritNEATGenome(
  parent: AnimaType,
  otherParent: AnimaType | undefined,
  generation: number
): NEATGenome {
  const parentGenome = parent.neatGenome
  const otherParentGenome = otherParent?.neatGenome

  let childGenome: NEATGenome

  // CASO 1: Entrambi i genitori hanno genoma NEAT
  if (parentGenome && otherParentGenome) {
    // Crossover: il genitore più fit domina (più geni dal migliore)
    const parent1 = parentGenome.fitness >= otherParentGenome.fitness
      ? parentGenome
      : otherParentGenome
    const parent2 = parentGenome.fitness >= otherParentGenome.fitness
      ? otherParentGenome
      : parentGenome

    childGenome = neatCrossover(parent1, parent2)
  }
  // CASO 2: Solo un genitore ha genoma NEAT
  else if (parentGenome) {
    // Deep copy del genoma del genitore
    childGenome = {
      ...parentGenome,
      id: generateId(),
      nodes: parentGenome.nodes.map(n => ({ ...n })),
      connections: parentGenome.connections.map(c => ({ ...c })),
      fitness: 0,
      adjustedFitness: 0,
      generation,
      totalActivations: 0,
      avgReward: 0,
    }
  }
  // CASO 3: Nessun genitore ha genoma NEAT (backward compatibility)
  else {
    childGenome = createMinimalGenome()
  }

  // MUTAZIONI STRUTTURALI!
  // Le generazioni più alte hanno più opportunità di sviluppare topologie complesse
  const mutationBoost = Math.min(generation * 0.02, 0.3) // Max +30% mutazioni

  // 10-40% chance di mutazione strutturale (aggiungere nodo o connessione)
  if (Math.random() < 0.10 + mutationBoost) {
    childGenome = mutateStructure(childGenome)
  }

  // 80% chance di mutazione pesi (sempre presente per diversità)
  if (Math.random() < 0.80) {
    childGenome = mutateWeights(childGenome)
  }

  // Seconda chance di mutazione strutturale per generazioni avanzate
  if (generation > 5 && Math.random() < 0.05 + mutationBoost) {
    childGenome = mutateStructure(childGenome)
  }

  // Aggiorna metadata
  childGenome.id = generateId()
  childGenome.generation = generation
  childGenome.complexity = childGenome.nodes.length + childGenome.connections.length

  return childGenome
}

/**
 * Eredita tratti genetici dai genitori con crossover e mutazioni
 * I tratti influenzano come la rete NEAT interpreta il comportamento
 */
function inheritGeneticTraits(
  parent: AnimaType,
  otherParent: AnimaType | undefined
): [number, number, number, number] {
  const parentTraits = parent.geneticTraits || [0, 0, 0, 0]
  const otherTraits = otherParent?.geneticTraits || parentTraits

  // Crossover: media pesata random tra i genitori
  const childTraits: [number, number, number, number] = [0, 0, 0, 0]

  for (let i = 0; i < 4; i++) {
    // Crossover: scegli casualmente da quale genitore ereditare
    const inheritFromParent1 = Math.random() < 0.5
    const baseValue = inheritFromParent1 ? parentTraits[i] : (otherTraits[i] ?? parentTraits[i])

    // Mutazione: piccola perturbazione gaussiana
    const mutation = (Math.random() + Math.random() + Math.random() - 1.5) * 0.3
    childTraits[i] = Math.max(-1, Math.min(1, baseValue + mutation))
  }

  return childTraits
}

/** Eredita vocabolario dai genitori con possibili mutazioni e PEDIGREE TRACKING */
function inheritVocabulary(
  animaId: AnimaId,
  tick: number,
  parentVocab: Vocabulary,
  otherParentVocab?: Vocabulary,
  parentId?: string,
  generation?: number
): Vocabulary {
  // Eredita alcuni glifi dal genitore principale CON PEDIGREE TRACKING
  const inheritedGlyphs: Glyph[] = parentVocab.known
    .filter(() => randomChance(0.7)) // 70% chance di ereditare ogni glifo
    .slice(0, 5) // Max 5 glifi ereditati
    .map(glyph => ({
      ...glyph,
      // Traccia il pedigree: chi ha creato originalmente questo glifo
      originalCreatorId: glyph.originalCreatorId || glyph.creatorId,
      generationOrigin: glyph.generationOrigin ?? 0,
      // Aggiungi il parent alla catena di eredità
      inheritanceChain: [
        ...(glyph.inheritanceChain || []),
        ...(parentId ? [parentId] : []),
      ].slice(-10), // Mantieni solo ultimi 10 antenati
    }))

  // Se c'è secondo genitore, eredita anche da lì con pedigree
  if (otherParentVocab) {
    const otherGlyphs = otherParentVocab.known
      .filter(() => randomChance(0.5))
      .slice(0, 3)
      .map(glyph => ({
        ...glyph,
        originalCreatorId: glyph.originalCreatorId || glyph.creatorId,
        generationOrigin: glyph.generationOrigin ?? 0,
        inheritanceChain: [
          ...(glyph.inheritanceChain || []),
        ].slice(-10),
      }))
    inheritedGlyphs.push(...otherGlyphs)
  }

  // Crea un nuovo glifo "self" unico con pedigree iniziale
  const selfGlyph: Glyph = {
    id: generateId(),
    pattern: generateGlyphPattern(),
    meaning: 'self',
    frequency: generateGlyphFrequency('self'),
    createdAtTick: tick,
    creatorId: animaId,
    shareCount: 0,
    // Pedigree: questo glifo è stato creato da questa Anima
    originalCreatorId: animaId,
    generationOrigin: generation ?? 0,
    inheritanceChain: [],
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
  let energyDrain = ANIMA.BASE_ENERGY_DRAIN * zoneModifier

  // Tool bonus: shelter/anchor riducono energy drain
  if (FEATURES.TOOL_SYSTEM && anima.inventory) {
    const inv = anima.inventory as Inventory
    const hasShelter = inv.tools.some(t => (t.type === 'shelter' || t.type === 'anchor') && t.durability > 0)
    if (hasShelter) {
      energyDrain *= 0.85 // 15% riduzione
    }
  }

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

  // 7. EFFICIENZA COMPUTAZIONALE: Reti neurali compatte = più Animae nel mondo
  // Questo permette al sistema di supportare più creature se le reti sono efficienti
  let computationalEfficiency = 0.5 // Default per Animae senza NEAT
  if (anima.neatGenome) {
    // Bonus per reti neurali compatte ed efficienti
    computationalEfficiency = 0.5 + calculateEfficiencyBonus(anima.neatGenome)
  }

  // 8. TOOL MASTERY: possesso e uso di strumenti
  let toolMastery = 0
  if (FEATURES.TOOL_SYSTEM && anima.inventory) {
    const inv = anima.inventory as Inventory
    toolMastery = Math.min(1, inv.tools.length * 0.25 + (inv.materials.size > 0 ? 0.1 : 0))
  }

  // === CALCOLA FITNESS TOTALE ===
  // Pesi per ogni componente (devono sommare a 1)
  // ADAPTIVE: L'efficienza computazionale permette più popolazione
  const weights = {
    survival: 0.20,           // 20% - Sopravvivenza è importante
    energyEfficiency: 0.17,   // 17% - Gestione energia
    socialSuccess: 0.12,      // 12% - Relazioni sociali
    reproductiveSuccess: 0.17,// 17% - Riproduzione è fondamentale
    culturalContribution: 0.08,// 8% - Cultura e linguaggio
    environmentalAdaptation: 0.09, // 9% - Adattamento ambiente
    computationalEfficiency: 0.09, // 9% - META: Efficienza rete neurale
    toolMastery: 0.08,        // 8% - Uso strumenti
  }

  const total = clamp(
    survival * weights.survival +
    energyEfficiency * weights.energyEfficiency +
    socialSuccess * weights.socialSuccess +
    reproductiveSuccess * weights.reproductiveSuccess +
    culturalContribution * weights.culturalContribution +
    environmentalAdaptation * weights.environmentalAdaptation +
    computationalEfficiency * weights.computationalEfficiency +
    toolMastery * weights.toolMastery,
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
      computationalEfficiency,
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
      depth: anima.position.z,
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
