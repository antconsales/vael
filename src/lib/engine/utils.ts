/**
 * VAEL - Utility Functions
 *
 * Funzioni helper per la simulazione.
 */

import { v4 as uuidv4 } from 'uuid'
import {
  Vector2D,
  Personality,
  Brain,
  AnimaState,
  Emotion,
  ZoneType,
  CyclePhase,
  Season,
} from '../types'
import {
  ANIMA_NAME_PARTS,
  ERA_NAME_PARTS,
  LEARNING,
  WORLD,
  TIME,
} from './constants'
import { initializeMovementNetwork, inheritMovementNetwork } from './NeuralBrain'
import { createQBrain, inheritQBrain } from './QLearning'

// ============================================================================
// RANDOM UTILITIES
// ============================================================================

/** Numero casuale tra min e max */
export function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min
}

/** Intero casuale tra min e max (inclusi) */
export function randomInt(min: number, max: number): number {
  return Math.floor(randomBetween(min, max + 1))
}

/** Elemento casuale da un array */
export function randomChoice<T>(arr: readonly T[]): T {
  return arr[randomInt(0, arr.length - 1)]
}

/** Booleano casuale con probabilità data */
export function randomChance(probability: number): boolean {
  return Math.random() < probability
}

/** Gaussian random (approssimazione Box-Muller) */
export function randomGaussian(mean: number = 0, stdDev: number = 1): number {
  const u1 = Math.random()
  const u2 = Math.random()
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2)
  return z0 * stdDev + mean
}

// ============================================================================
// ID E NOMI
// ============================================================================

/** Genera un ID unico */
export function generateId(): string {
  return uuidv4()
}

/** Genera un nome per un'Anima */
export function generateAnimaName(generation: number): string {
  const prefix = randomChoice(ANIMA_NAME_PARTS.prefixes)
  const suffix = randomChoice(ANIMA_NAME_PARTS.suffixes)
  return `${prefix}${suffix}-${generation}`
}

/** Genera un nome per un'era */
export function generateEraName(): string {
  const prefix = randomChoice(ERA_NAME_PARTS.prefixes)
  const noun = randomChoice(ERA_NAME_PARTS.nouns)
  return `${prefix} ${noun}`
}

// ============================================================================
// GEOMETRIA
// ============================================================================

/** Distanza euclidea tra due punti */
export function distance(a: Vector2D, b: Vector2D): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  return Math.sqrt(dx * dx + dy * dy)
}

/** Distanza Manhattan */
export function manhattanDistance(a: Vector2D, b: Vector2D): number {
  return Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
}

/** Normalizza un vettore */
export function normalize(v: Vector2D): Vector2D {
  const len = Math.sqrt(v.x * v.x + v.y * v.y)
  if (len === 0) return { x: 0, y: 0 }
  return { x: v.x / len, y: v.y / len }
}

/** Clamp un valore tra min e max */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Clamp una posizione dentro il mondo */
export function clampPosition(pos: Vector2D): Vector2D {
  return {
    x: clamp(pos.x, 0, WORLD.WIDTH - 1),
    y: clamp(pos.y, 0, WORLD.HEIGHT - 1),
  }
}

// ============================================================================
// PERSONALITÀ E BRAIN
// ============================================================================

/** Genera una personalità casuale */
export function generatePersonality(): Personality {
  return {
    curiosity: randomBetween(0.2, 0.8),
    sociality: randomBetween(0.2, 0.8),
    creativity: randomBetween(0.2, 0.8),
    courage: randomBetween(0.2, 0.8),
  }
}

/** Genera una personalità ereditata con mutazioni */
export function inheritPersonality(
  parent1: Personality,
  parent2?: Personality,
  mutationRate: number = 0.15
): Personality {
  const base = parent2
    ? {
        curiosity: (parent1.curiosity + parent2.curiosity) / 2,
        sociality: (parent1.sociality + parent2.sociality) / 2,
        creativity: (parent1.creativity + parent2.creativity) / 2,
        courage: (parent1.courage + parent2.courage) / 2,
      }
    : { ...parent1 }

  return {
    curiosity: clamp(base.curiosity + randomGaussian(0, mutationRate), 0, 1),
    sociality: clamp(base.sociality + randomGaussian(0, mutationRate), 0, 1),
    creativity: clamp(base.creativity + randomGaussian(0, mutationRate), 0, 1),
    courage: clamp(base.courage + randomGaussian(0, mutationRate), 0, 1),
  }
}

/** Genera un brain iniziale con Neural Network */
export function generateBrain(): Brain {
  const learningRate = LEARNING.BASE_LEARNING_RATE * randomBetween(0.8, 1.2)

  return {
    // Sistema legacy (mantenuto per compatibilità)
    actionWeights: {
      move: LEARNING.INITIAL_WEIGHT,
      rest: LEARNING.INITIAL_WEIGHT,
      explore: LEARNING.INITIAL_WEIGHT,
      socialize: LEARNING.INITIAL_WEIGHT,
      create: LEARNING.INITIAL_WEIGHT,
      flee: LEARNING.INITIAL_WEIGHT,
    },
    optimism: randomBetween(0.3, 0.7),
    learningRate,

    // Neural Network - ogni Anima nasce con una rete unica!
    neuralNetwork: createNeuralNetworkInternal(learningRate),

    // Q-Learning - apprendimento per rinforzo!
    qBrain: createQBrain(learningRate),
  }
}

/** Crea una nuova rete neurale (implementazione interna) */
function createNeuralNetworkInternal(learningRate: number = 0.01) {
  const INPUT_SIZE = 8
  const HIDDEN_SIZE = 12
  const OUTPUT_SIZE = 6

  // Xavier initialization
  const xavierInit = (fanIn: number, fanOut: number): number => {
    const std = Math.sqrt(2 / (fanIn + fanOut))
    const u1 = Math.random()
    const u2 = Math.random()
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
    return z * std
  }

  // Inizializza pesi
  const weightsInputHidden: number[][] = []
  for (let i = 0; i < INPUT_SIZE; i++) {
    weightsInputHidden[i] = []
    for (let h = 0; h < HIDDEN_SIZE; h++) {
      weightsInputHidden[i][h] = xavierInit(INPUT_SIZE, HIDDEN_SIZE)
    }
  }

  const biasHidden = new Array(HIDDEN_SIZE).fill(0)

  const weightsHiddenOutput: number[][] = []
  for (let h = 0; h < HIDDEN_SIZE; h++) {
    weightsHiddenOutput[h] = []
    for (let o = 0; o < OUTPUT_SIZE; o++) {
      weightsHiddenOutput[h][o] = xavierInit(HIDDEN_SIZE, OUTPUT_SIZE)
    }
  }

  const biasOutput = new Array(OUTPUT_SIZE).fill(0)

  // Action network base
  const actionNetwork = {
    weightsInputHidden,
    biasHidden,
    weightsHiddenOutput,
    biasOutput,
    inputSize: INPUT_SIZE,
    hiddenSize: HIDDEN_SIZE,
    outputSize: OUTPUT_SIZE,
    learningRate,
    totalInferences: 0,
    generation: 0,
  }

  // Inizializza anche la movement network
  return initializeMovementNetwork(actionNetwork)
}

/** Eredita un brain con mutazioni (inclusa Neural Network) */
export function inheritBrain(parentBrain: Brain, otherParentBrain?: Brain): Brain {
  const mutate = (v: number) =>
    clamp(v + randomGaussian(0, 0.05), LEARNING.MIN_WEIGHT, LEARNING.MAX_WEIGHT)

  // Eredita Neural Network con mutazioni
  const inheritedNetwork = inheritNeuralNetworkInternal(
    parentBrain.neuralNetwork,
    otherParentBrain?.neuralNetwork
  )

  // Eredita Q-Brain con mutazioni (se presente)
  const inheritedQBrain = parentBrain.qBrain
    ? inheritQBrain(parentBrain.qBrain, otherParentBrain?.qBrain)
    : createQBrain(parentBrain.learningRate)

  return {
    // Sistema legacy
    actionWeights: {
      move: mutate(parentBrain.actionWeights.move),
      rest: mutate(parentBrain.actionWeights.rest),
      explore: mutate(parentBrain.actionWeights.explore),
      socialize: mutate(parentBrain.actionWeights.socialize),
      create: mutate(parentBrain.actionWeights.create),
      flee: mutate(parentBrain.actionWeights.flee),
    },
    optimism: clamp(parentBrain.optimism + randomGaussian(0, 0.1), 0, 1),
    learningRate: parentBrain.learningRate * randomBetween(0.9, 1.1),

    // Neural Network ereditata con mutazioni
    neuralNetwork: inheritedNetwork,

    // Q-Learning ereditato con mutazioni!
    qBrain: inheritedQBrain,
  }
}

/** Eredita rete neurale dal genitore con mutazioni */
function inheritNeuralNetworkInternal(
  parent?: {
    weightsInputHidden: number[][]
    biasHidden: number[]
    weightsHiddenOutput: number[][]
    biasOutput: number[]
    inputSize: number
    hiddenSize: number
    outputSize: number
    learningRate: number
    generation: number
  },
  otherParent?: {
    weightsInputHidden: number[][]
    biasHidden: number[]
    weightsHiddenOutput: number[][]
    biasOutput: number[]
  }
) {
  // Se non c'è genitore, crea nuova rete
  if (!parent) {
    return createNeuralNetworkInternal(LEARNING.BASE_LEARNING_RATE)
  }

  const MUTATION_RATE = 0.1
  const MUTATION_STRENGTH = 0.3

  // Funzione per mutare un peso
  const mutateWeight = (w1: number, w2?: number): number => {
    let base = w2 !== undefined ? (w1 + w2) / 2 : w1

    // Probabilità di mutazione
    if (Math.random() < MUTATION_RATE) {
      const u1 = Math.random()
      const u2 = Math.random()
      const noise = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      base += noise * MUTATION_STRENGTH
    }

    return base
  }

  // Muta pesi input→hidden
  const newWeightsInputHidden = parent.weightsInputHidden.map((row, i) =>
    row.map((w, h) => mutateWeight(w, otherParent?.weightsInputHidden[i]?.[h]))
  )

  // Muta bias hidden
  const newBiasHidden = parent.biasHidden.map((b, h) =>
    mutateWeight(b, otherParent?.biasHidden[h])
  )

  // Muta pesi hidden→output
  const newWeightsHiddenOutput = parent.weightsHiddenOutput.map((row, h) =>
    row.map((w, o) => mutateWeight(w, otherParent?.weightsHiddenOutput[h]?.[o]))
  )

  // Muta bias output
  const newBiasOutput = parent.biasOutput.map((b, o) =>
    mutateWeight(b, otherParent?.biasOutput[o])
  )

  // Action network ereditata
  const actionNetwork = {
    weightsInputHidden: newWeightsInputHidden,
    biasHidden: newBiasHidden,
    weightsHiddenOutput: newWeightsHiddenOutput,
    biasOutput: newBiasOutput,
    inputSize: parent.inputSize,
    hiddenSize: parent.hiddenSize,
    outputSize: parent.outputSize,
    learningRate: parent.learningRate * (0.9 + Math.random() * 0.2),
    totalInferences: 0,
    generation: parent.generation + 1,
  }

  // Eredita anche la movement network (se presente) o inizializza nuova
  return inheritMovementNetwork(actionNetwork, otherParent as Parameters<typeof inheritMovementNetwork>[1])
}

// ============================================================================
// TEMPO
// ============================================================================

/** Calcola la fase del ciclo dal tick */
export function getCyclePhase(tick: number): CyclePhase {
  const cyclePosition = (tick % TIME.TICKS_PER_CYCLE) / TIME.TICKS_PER_CYCLE
  if (cyclePosition < 0.25) return 'dawn'
  if (cyclePosition < 0.5) return 'day'
  if (cyclePosition < 0.75) return 'dusk'
  return 'night'
}

/** Calcola la stagione dal tick */
export function getSeason(tick: number): Season {
  const ticksPerSeason = TIME.TICKS_PER_CYCLE * TIME.CYCLES_PER_SEASON
  const seasonIndex = Math.floor(tick / ticksPerSeason) % 4
  const seasons: Season[] = ['growth', 'peak', 'harvest', 'dormant']
  return seasons[seasonIndex]
}

// ============================================================================
// ZONE
// ============================================================================

/** Determina in quale zona si trova una posizione */
export function getZoneAt(pos: Vector2D): ZoneType {
  const { x, y } = pos
  const w = WORLD.WIDTH
  const h = WORLD.HEIGHT

  // Nexus: centro-sinistra
  if (x >= w * 0.1 && x <= w * 0.35 && y >= h * 0.35 && y <= h * 0.65) {
    return 'nexus'
  }

  // Grove: centro-destra
  if (x >= w * 0.55 && x <= w * 0.85 && y >= h * 0.3 && y <= h * 0.55) {
    return 'grove'
  }

  // Depths: basso
  if (x >= w * 0.25 && x <= w * 0.75 && y >= h * 0.65 && y <= h * 0.9) {
    return 'depths'
  }

  // Peaks: alto
  if (x >= w * 0.3 && x <= w * 0.7 && y >= h * 0.05 && y <= h * 0.3) {
    return 'peaks'
  }

  // Default: void
  return 'void'
}

// ============================================================================
// EMOZIONI E STATI
// ============================================================================

/** Calcola l'emozione basata sullo stato interno */
export function calculateEmotion(
  energy: number,
  recentBonds: number,
  timeSinceInteraction: number,
  isCreating: boolean
): Emotion {
  if (energy < 20) return 'anxious'
  if (isCreating) return 'creative'
  if (recentBonds > 0) return 'joyful'
  if (timeSinceInteraction > 100) return 'lonely'
  if (energy > 80) return 'hopeful'
  return 'peaceful'
}

/** Determina lo stato appropriato per un'Anima */
export function determineState(
  energy: number,
  personality: Personality,
  currentCycle: CyclePhase,
  nearbyAnimae: number
): AnimaState {
  // Se energia critica
  if (energy < 5) return 'dying'

  // Se notte e bassa energia, riposa
  if (currentCycle === 'night' && energy < 50) {
    return randomChance(0.7) ? 'resting' : 'dreaming'
  }

  // Alta socialità + altri vicini = bonding
  if (personality.sociality > 0.6 && nearbyAnimae > 0) {
    return randomChance(personality.sociality) ? 'bonding' : 'awake'
  }

  // Alta creatività = creating
  if (personality.creativity > 0.7 && randomChance(0.1)) {
    return 'creating'
  }

  // Alta curiosità = wandering
  if (personality.curiosity > 0.6 && randomChance(personality.curiosity * 0.3)) {
    return 'wandering'
  }

  // Default
  return 'awake'
}

// ============================================================================
// COLORI
// ============================================================================

/** Converte hue in colore HSL string */
export function hueToColor(hue: number, saturation: number = 70, lightness: number = 60): string {
  return `hsl(${hue}, ${saturation}%, ${lightness}%)`
}

/** Eredita hue con mutazione */
export function inheritHue(parentHue: number, mutation: number = 30): number {
  const newHue = parentHue + randomGaussian(0, mutation)
  return ((newHue % 360) + 360) % 360 // Normalizza a 0-360
}
