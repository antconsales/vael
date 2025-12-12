/**
 * VAEL - Neural Network Brain
 *
 * Una rete neurale leggera in pure TypeScript per le Animae.
 * Nessuna dipendenza esterna - tutto from scratch.
 *
 * Architettura:
 * - Action Network: Input (8) → Hidden (12, ReLU) → Output (6, Softmax)
 * - Movement Network: Input (15) → Hidden (16, ReLU) → Output (6, Tanh/Sigmoid)
 *
 * I comportamenti emergenti derivano da:
 * 1. Non-linearità (ReLU, Tanh)
 * 2. Interazioni complesse tra neuroni
 * 3. Mutazioni casuali nei pesi durante l'ereditarietà
 * 4. Apprendimento del movimento attraverso appendici
 */

import { Anima as AnimaType, ZoneType, CyclePhase, BiomeType, Vector2D, Vector3D, Body, PhysicsState } from '../types'

// ============================================================================
// TYPES
// ============================================================================

/** Azioni possibili */
export type NeuralAction = 'move' | 'rest' | 'explore' | 'socialize' | 'create' | 'flee'

/** Output del movimento (dalla MovementNetwork) */
export interface MovementOutput {
  thrustX: number        // -1 to 1: forza orizzontale
  thrustY: number        // -1 to 1: forza verticale
  thrustZ: number        // -1 to 1: tentativo cambio profondità
  effort: number         // 0 to 1: intensità dello sforzo (costo energia)
  appendagePreference: number  // 0-1: quale appendice usare (mappato all'indice)
  stabilization: number  // 0-1: quanto stabilizzare vs muoversi
}

/** Input per il movimento */
export interface MovementInput {
  velocityX: number       // -1 to 1
  velocityY: number       // -1 to 1
  biomeWater: number      // 0/1 one-hot
  biomeLand: number       // 0/1
  biomeAir: number        // 0/1
  hasWings: number        // 0/1
  hasLegs: number         // 0/1
  hasFins: number         // 0/1
  hasRoots: number        // 0/1
  nearestResourceAngle: number  // -1 to 1 (angle / PI)
  nearestResourceDist: number   // 0 to 1 (clamped)
  depth: number           // -1, 0, 1
  energy: number          // 0 to 1
  curiosity: number       // 0 to 1
  hunger: number          // 0 to 1
}

/** Struttura della rete neurale (ora include anche movement network opzionale) */
export interface NeuralNetwork {
  // Pesi e bias
  weightsInputHidden: number[][]  // [inputSize][hiddenSize]
  biasHidden: number[]            // [hiddenSize]
  weightsHiddenOutput: number[][] // [hiddenSize][outputSize]
  biasOutput: number[]            // [outputSize]

  // Architettura
  inputSize: number
  hiddenSize: number
  outputSize: number

  // Parametri di apprendimento
  learningRate: number

  // Statistiche
  totalInferences: number
  generation: number  // Quante generazioni di mutazioni

  // === MOVEMENT NETWORK (opzionale, per apprendimento movimento) ===
  movementWeightsInputHidden?: number[][]
  movementBiasHidden?: number[]
  movementWeightsHiddenOutput?: number[][]
  movementBiasOutput?: number[]
  movementInferences?: number
  movementRewardHistory?: number[]  // Ultimi N rewards per tracking
}

// ============================================================================
// CONSTANTS
// ============================================================================

// Action network
const INPUT_SIZE = 8   // energia, zona(5), vicini, bonds
const HIDDEN_SIZE = 12 // neuroni nascosti
const OUTPUT_SIZE = 6  // azioni

// Movement network
const MOVEMENT_INPUT_SIZE = 15   // velocity, biome, appendages, resource, depth, energy, curiosity, hunger
const MOVEMENT_HIDDEN_SIZE = 16  // neuroni nascosti
const MOVEMENT_OUTPUT_SIZE = 6   // thrustX, thrustY, thrustZ, effort, appendagePreference, stabilization

const ACTIONS: NeuralAction[] = ['move', 'rest', 'explore', 'socialize', 'create', 'flee']

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Inizializza pesi con Xavier/Glorot initialization.
 * Aiuta la rete a imparare meglio.
 */
function xavierInit(fanIn: number, fanOut: number): number {
  const std = Math.sqrt(2 / (fanIn + fanOut))
  // Box-Muller per distribuzione normale
  const u1 = Math.random()
  const u2 = Math.random()
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  return z * std
}

/**
 * Crea una nuova rete neurale con pesi casuali.
 */
export function createNeuralNetwork(learningRate: number = 0.01): NeuralNetwork {
  // Inizializza pesi input→hidden
  const weightsInputHidden: number[][] = []
  for (let i = 0; i < INPUT_SIZE; i++) {
    weightsInputHidden[i] = []
    for (let h = 0; h < HIDDEN_SIZE; h++) {
      weightsInputHidden[i][h] = xavierInit(INPUT_SIZE, HIDDEN_SIZE)
    }
  }

  // Bias hidden (inizialmente zero)
  const biasHidden = new Array(HIDDEN_SIZE).fill(0)

  // Pesi hidden→output
  const weightsHiddenOutput: number[][] = []
  for (let h = 0; h < HIDDEN_SIZE; h++) {
    weightsHiddenOutput[h] = []
    for (let o = 0; o < OUTPUT_SIZE; o++) {
      weightsHiddenOutput[h][o] = xavierInit(HIDDEN_SIZE, OUTPUT_SIZE)
    }
  }

  // Bias output
  const biasOutput = new Array(OUTPUT_SIZE).fill(0)

  return {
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
}

// ============================================================================
// ENCODING
// ============================================================================

/**
 * Codifica lo stato dell'Anima come vettore di input per la rete.
 */
export function encodeInput(
  anima: AnimaType,
  nearbyCount: number,
  zone: ZoneType,
  cycle: CyclePhase
): number[] {
  // Normalizza energia [0, 1]
  const energyNorm = anima.energy / 100

  // Zone one-hot (semplificato: valore continuo per ogni zona)
  const zoneValues = {
    nexus: zone === 'nexus' ? 1 : 0,
    grove: zone === 'grove' ? 1 : 0,
    depths: zone === 'depths' ? 1 : 0,
    peaks: zone === 'peaks' ? 1 : 0,
    void: zone === 'void' ? 1 : 0,
  }

  // Normalizza vicini [0, 1]
  const nearbyNorm = Math.min(1, nearbyCount / 10)

  // Ha legami?
  const hasBonds = anima.relationships.length > 0 ? 1 : 0

  return [
    energyNorm,
    zoneValues.nexus,
    zoneValues.grove,
    zoneValues.depths,
    zoneValues.peaks,
    // void è implicito se tutti sono 0
    nearbyNorm,
    hasBonds,
    // Ciclo come valore continuo [0, 1]
    cycle === 'dawn' ? 0.25 : cycle === 'day' ? 0.5 : cycle === 'dusk' ? 0.75 : 1.0,
  ]
}

// ============================================================================
// ACTIVATION FUNCTIONS
// ============================================================================

/** ReLU - Rectified Linear Unit */
function relu(x: number): number {
  return Math.max(0, x)
}

/** Derivata ReLU (per backprop) */
function reluDerivative(x: number): number {
  return x > 0 ? 1 : 0
}

/** Softmax - converte output in probabilità */
function softmax(values: number[]): number[] {
  // Sottrai max per stabilità numerica
  const max = Math.max(...values)
  const exps = values.map(v => Math.exp(v - max))
  const sum = exps.reduce((a, b) => a + b, 0)
  return exps.map(e => e / sum)
}

// ============================================================================
// FORWARD PASS
// ============================================================================

/**
 * Forward pass della rete.
 * Ritorna probabilità per ogni azione.
 */
export function forward(
  network: NeuralNetwork,
  input: number[]
): { probabilities: number[]; hiddenActivations: number[] } {
  // Input → Hidden
  const hidden: number[] = new Array(network.hiddenSize).fill(0)
  for (let h = 0; h < network.hiddenSize; h++) {
    let sum = network.biasHidden[h]
    for (let i = 0; i < network.inputSize; i++) {
      sum += input[i] * network.weightsInputHidden[i][h]
    }
    hidden[h] = relu(sum)
  }

  // Hidden → Output
  const output: number[] = new Array(network.outputSize).fill(0)
  for (let o = 0; o < network.outputSize; o++) {
    let sum = network.biasOutput[o]
    for (let h = 0; h < network.hiddenSize; h++) {
      sum += hidden[h] * network.weightsHiddenOutput[h][o]
    }
    output[o] = sum
  }

  // Softmax per probabilità
  const probabilities = softmax(output)

  return { probabilities, hiddenActivations: hidden }
}

/**
 * Seleziona un'azione campionando dalle probabilità.
 * Questo dà l'imprevedibilità!
 */
export function selectAction(probabilities: number[]): NeuralAction {
  // Campionamento dalla distribuzione
  const r = Math.random()
  let cumulative = 0

  for (let i = 0; i < probabilities.length; i++) {
    cumulative += probabilities[i]
    if (r < cumulative) {
      return ACTIONS[i]
    }
  }

  // Fallback (non dovrebbe mai arrivare qui)
  return ACTIONS[probabilities.length - 1]
}

/**
 * Decide azione usando la rete neurale.
 */
export function decideWithNeural(
  network: NeuralNetwork,
  anima: AnimaType,
  nearbyCount: number,
  zone: ZoneType,
  cycle: CyclePhase
): { action: NeuralAction; probabilities: number[]; network: NeuralNetwork } {
  const input = encodeInput(anima, nearbyCount, zone, cycle)
  const { probabilities } = forward(network, input)
  const action = selectAction(probabilities)

  return {
    action,
    probabilities,
    network: {
      ...network,
      totalInferences: network.totalInferences + 1,
    },
  }
}

// ============================================================================
// LEARNING (Policy Gradient semplificato)
// ============================================================================

/**
 * Rinforza l'azione che ha portato al reward.
 * Usa REINFORCE (policy gradient) semplificato.
 *
 * Se reward > 0: aumenta probabilità dell'azione
 * Se reward < 0: diminuisci probabilità dell'azione
 */
export function reinforce(
  network: NeuralNetwork,
  input: number[],
  action: NeuralAction,
  reward: number
): NeuralNetwork {
  // Forward pass per ottenere attivazioni
  const { probabilities, hiddenActivations } = forward(network, input)

  // Indice dell'azione
  const actionIndex = ACTIONS.indexOf(action)

  // Policy gradient: ∇log(π) * reward
  // Per softmax cross-entropy, il gradiente è (prob - target)
  // Target è 1 per l'azione scelta, 0 per le altre
  const outputGradient = probabilities.map((p, i) => {
    const target = i === actionIndex ? 1 : 0
    return (p - target) * -reward * network.learningRate
  })

  // Backprop: output → hidden
  const hiddenGradient: number[] = new Array(network.hiddenSize).fill(0)
  for (let h = 0; h < network.hiddenSize; h++) {
    let grad = 0
    for (let o = 0; o < network.outputSize; o++) {
      grad += outputGradient[o] * network.weightsHiddenOutput[h][o]
    }
    // ReLU derivative
    hiddenGradient[h] = grad * reluDerivative(hiddenActivations[h])
  }

  // Aggiorna pesi hidden→output
  const newWeightsHiddenOutput = network.weightsHiddenOutput.map((row, h) =>
    row.map((w, o) => w - outputGradient[o] * hiddenActivations[h])
  )

  // Aggiorna bias output
  const newBiasOutput = network.biasOutput.map((b, o) => b - outputGradient[o])

  // Aggiorna pesi input→hidden
  const newWeightsInputHidden = network.weightsInputHidden.map((row, i) =>
    row.map((w, h) => w - hiddenGradient[h] * input[i])
  )

  // Aggiorna bias hidden
  const newBiasHidden = network.biasHidden.map((b, h) => b - hiddenGradient[h])

  return {
    ...network,
    weightsInputHidden: newWeightsInputHidden,
    biasHidden: newBiasHidden,
    weightsHiddenOutput: newWeightsHiddenOutput,
    biasOutput: newBiasOutput,
  }
}

// ============================================================================
// INHERITANCE (Mutazione dei pesi)
// ============================================================================

/**
 * Eredita rete neurale dal genitore con mutazioni.
 * Questo è dove nasce la diversità!
 */
export function inheritNeuralNetwork(
  parent: NeuralNetwork,
  otherParent?: NeuralNetwork,
  mutationRate: number = 0.1,
  mutationStrength: number = 0.3
): NeuralNetwork {
  // Funzione per mutare un peso
  const mutateWeight = (w1: number, w2?: number): number => {
    // Se c'è altro genitore, fai crossover
    let base = w2 !== undefined ? (w1 + w2) / 2 : w1

    // Probabilità di mutazione
    if (Math.random() < mutationRate) {
      // Box-Muller per rumore gaussiano
      const u1 = Math.random()
      const u2 = Math.random()
      const noise = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      base += noise * mutationStrength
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

  // Eredita action network base
  const baseNetwork: NeuralNetwork = {
    weightsInputHidden: newWeightsInputHidden,
    biasHidden: newBiasHidden,
    weightsHiddenOutput: newWeightsHiddenOutput,
    biasOutput: newBiasOutput,
    inputSize: parent.inputSize,
    hiddenSize: parent.hiddenSize,
    outputSize: parent.outputSize,
    learningRate: parent.learningRate * (0.9 + Math.random() * 0.2), // Leggera variazione
    totalInferences: 0,
    generation: parent.generation + 1,
  }

  // Eredita anche movement network se presente nel genitore
  if (parent.movementWeightsInputHidden) {
    return inheritMovementNetwork(baseNetwork, otherParent, mutationRate, mutationStrength)
  }

  return baseNetwork
}

// ============================================================================
// REWARD CALCULATION
// ============================================================================

/**
 * Calcola il reward per un'azione.
 */
export function calculateReward(
  energyBefore: number,
  energyAfter: number,
  action: NeuralAction,
  bondFormed: boolean,
  personality: { curiosity: number; sociality: number; creativity: number }
): number {
  let reward = 0

  // Delta energia (normalizzato)
  const energyDelta = (energyAfter - energyBefore) / 100
  reward += energyDelta * 2  // Amplificato per signal più forte

  // Penalty per energia critica
  if (energyAfter < 15) {
    reward -= 1.0
  }

  // Bonus per legame formato
  if (bondFormed) {
    reward += 2.0
  }

  // Bonus per azioni allineate alla personalità
  if (action === 'explore' && personality.curiosity > 0.6) {
    reward += 0.3
  }
  if (action === 'socialize' && personality.sociality > 0.6) {
    reward += 0.3
  }
  if (action === 'create' && personality.creativity > 0.6) {
    reward += 0.4
  }

  // Riposo quando serve
  if (action === 'rest' && energyBefore < 30) {
    reward += 0.3
  }

  // Clamp reward per stabilità
  return Math.max(-2, Math.min(2, reward))
}

// ============================================================================
// STATISTICS
// ============================================================================

/**
 * Ottiene statistiche sulla rete per visualizzazione.
 */
export function getNetworkStats(network: NeuralNetwork): {
  totalParams: number
  avgWeight: number
  maxWeight: number
  minWeight: number
  generation: number
  inferences: number
} {
  let totalParams = 0
  let sum = 0
  let max = -Infinity
  let min = Infinity

  // Conta pesi input→hidden
  for (const row of network.weightsInputHidden) {
    for (const w of row) {
      totalParams++
      sum += w
      max = Math.max(max, w)
      min = Math.min(min, w)
    }
  }

  // Conta pesi hidden→output
  for (const row of network.weightsHiddenOutput) {
    for (const w of row) {
      totalParams++
      sum += w
      max = Math.max(max, w)
      min = Math.min(min, w)
    }
  }

  // Conta bias
  totalParams += network.biasHidden.length + network.biasOutput.length

  return {
    totalParams,
    avgWeight: sum / totalParams,
    maxWeight: max,
    minWeight: min,
    generation: network.generation,
    inferences: network.totalInferences,
  }
}

/**
 * Visualizza l'output della rete per un input dato.
 */
export function visualizeDecision(
  network: NeuralNetwork,
  anima: AnimaType,
  nearbyCount: number,
  zone: ZoneType,
  cycle: CyclePhase
): {
  input: number[]
  probabilities: Record<NeuralAction, number>
  selectedAction: NeuralAction
} {
  const input = encodeInput(anima, nearbyCount, zone, cycle)
  const { probabilities } = forward(network, input)
  const action = selectAction(probabilities)

  const probMap: Record<NeuralAction, number> = {} as Record<NeuralAction, number>
  ACTIONS.forEach((a, i) => {
    probMap[a] = probabilities[i]
  })

  return {
    input,
    probabilities: probMap,
    selectedAction: action,
  }
}

// ============================================================================
// MOVEMENT NETWORK - Apprendimento del movimento con appendici
// ============================================================================

/** Tanh activation per output continui [-1, 1] */
function tanh(x: number): number {
  return Math.tanh(x)
}

/** Sigmoid activation per output [0, 1] */
function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x))
}

/**
 * Inizializza la movement network su una rete esistente.
 */
export function initializeMovementNetwork(network: NeuralNetwork): NeuralNetwork {
  // Se già inizializzata, ritorna senza modifiche
  if (network.movementWeightsInputHidden) {
    return network
  }

  // Inizializza pesi movement input→hidden
  const movementWeightsInputHidden: number[][] = []
  for (let i = 0; i < MOVEMENT_INPUT_SIZE; i++) {
    movementWeightsInputHidden[i] = []
    for (let h = 0; h < MOVEMENT_HIDDEN_SIZE; h++) {
      movementWeightsInputHidden[i][h] = xavierInit(MOVEMENT_INPUT_SIZE, MOVEMENT_HIDDEN_SIZE)
    }
  }

  // Bias hidden
  const movementBiasHidden = new Array(MOVEMENT_HIDDEN_SIZE).fill(0)

  // Pesi hidden→output
  const movementWeightsHiddenOutput: number[][] = []
  for (let h = 0; h < MOVEMENT_HIDDEN_SIZE; h++) {
    movementWeightsHiddenOutput[h] = []
    for (let o = 0; o < MOVEMENT_OUTPUT_SIZE; o++) {
      movementWeightsHiddenOutput[h][o] = xavierInit(MOVEMENT_HIDDEN_SIZE, MOVEMENT_OUTPUT_SIZE)
    }
  }

  // Bias output
  const movementBiasOutput = new Array(MOVEMENT_OUTPUT_SIZE).fill(0)

  return {
    ...network,
    movementWeightsInputHidden,
    movementBiasHidden,
    movementWeightsHiddenOutput,
    movementBiasOutput,
    movementInferences: 0,
    movementRewardHistory: [],
  }
}

/**
 * Codifica l'input per la movement network.
 */
export function encodeMovementInput(
  velocity: Vector2D,
  biome: BiomeType,
  body: Body | undefined,
  nearestResource: { angle: number; distance: number } | null,
  depth: number,
  energy: number,
  curiosity: number,
  hunger: number
): number[] {
  // Normalizza velocità [-1, 1] (assumendo max velocity ~5)
  const velX = Math.max(-1, Math.min(1, velocity.x / 5))
  const velY = Math.max(-1, Math.min(1, velocity.y / 5))

  // Biome one-hot (semplificato a 3: water, land, air)
  const biomeWater = biome === 'water' || biome === 'shallows' || biome === 'depths' ? 1 : 0
  const biomeLand = biome === 'land' || biome === 'canopy' ? 1 : 0
  const biomeAir = biome === 'air' ? 1 : 0

  // Appendici disponibili (check body)
  const appendages = body?.appendages || []
  const hasWings = appendages.some(a => a.type === 'wing' || a.type === 'membrane' || a.type === 'jet') ? 1 : 0
  const hasLegs = appendages.some(a => a.type === 'leg' || a.type === 'pseudopod') ? 1 : 0
  const hasFins = appendages.some(a => a.type === 'fin' || a.type === 'cilia') ? 1 : 0
  const hasRoots = appendages.some(a => a.type === 'root') ? 1 : 0

  // Nearest resource (normalizzato)
  const resourceAngle = nearestResource ? nearestResource.angle / Math.PI : 0  // [-1, 1]
  const resourceDist = nearestResource ? Math.min(1, nearestResource.distance / 20) : 1  // 0=vicino, 1=lontano

  // Depth normalizzato
  const depthNorm = depth  // Già -1, 0, 1

  // Altri valori normalizzati [0, 1]
  const energyNorm = Math.max(0, Math.min(1, energy / 100))
  const curiosityNorm = Math.max(0, Math.min(1, curiosity))
  const hungerNorm = Math.max(0, Math.min(1, hunger))

  return [
    velX,
    velY,
    biomeWater,
    biomeLand,
    biomeAir,
    hasWings,
    hasLegs,
    hasFins,
    hasRoots,
    resourceAngle,
    resourceDist,
    depthNorm,
    energyNorm,
    curiosityNorm,
    hungerNorm,
  ]
}

/**
 * Forward pass della movement network.
 */
export function forwardMovement(
  network: NeuralNetwork,
  input: number[]
): { output: MovementOutput; hiddenActivations: number[] } {
  if (!network.movementWeightsInputHidden) {
    // Network non inizializzata, ritorna valori default
    return {
      output: {
        thrustX: 0,
        thrustY: 0,
        thrustZ: 0,
        effort: 0.5,
        appendagePreference: 0.5,
        stabilization: 0.5,
      },
      hiddenActivations: [],
    }
  }

  // Input → Hidden (ReLU)
  const hidden: number[] = new Array(MOVEMENT_HIDDEN_SIZE).fill(0)
  for (let h = 0; h < MOVEMENT_HIDDEN_SIZE; h++) {
    let sum = network.movementBiasHidden![h]
    for (let i = 0; i < MOVEMENT_INPUT_SIZE; i++) {
      sum += input[i] * network.movementWeightsInputHidden![i][h]
    }
    hidden[h] = relu(sum)
  }

  // Hidden → Output (tanh per thrust, sigmoid per effort/preference/stabilization)
  const rawOutput: number[] = new Array(MOVEMENT_OUTPUT_SIZE).fill(0)
  for (let o = 0; o < MOVEMENT_OUTPUT_SIZE; o++) {
    let sum = network.movementBiasOutput![o]
    for (let h = 0; h < MOVEMENT_HIDDEN_SIZE; h++) {
      sum += hidden[h] * network.movementWeightsHiddenOutput![h][o]
    }
    rawOutput[o] = sum
  }

  // Applica activations appropriate
  const output: MovementOutput = {
    thrustX: tanh(rawOutput[0]),            // [-1, 1]
    thrustY: tanh(rawOutput[1]),            // [-1, 1]
    thrustZ: tanh(rawOutput[2]),            // [-1, 1]
    effort: sigmoid(rawOutput[3]),           // [0, 1]
    appendagePreference: sigmoid(rawOutput[4]), // [0, 1]
    stabilization: sigmoid(rawOutput[5]),    // [0, 1]
  }

  return { output, hiddenActivations: hidden }
}

/**
 * Decide movimento usando la movement network.
 */
export function decideMovement(
  network: NeuralNetwork,
  velocity: Vector2D,
  biome: BiomeType,
  body: Body | undefined,
  nearestResource: { angle: number; distance: number } | null,
  depth: number,
  energy: number,
  curiosity: number,
  hunger: number
): { movement: MovementOutput; network: NeuralNetwork } {
  const input = encodeMovementInput(velocity, biome, body, nearestResource, depth, energy, curiosity, hunger)
  const { output } = forwardMovement(network, input)

  // Aggiorna contatore inferenze
  const updatedNetwork = {
    ...network,
    movementInferences: (network.movementInferences || 0) + 1,
  }

  return { movement: output, network: updatedNetwork }
}

/**
 * Rinforza la movement network basato sul reward.
 */
export function reinforceMovement(
  network: NeuralNetwork,
  input: number[],
  output: MovementOutput,
  reward: number
): NeuralNetwork {
  if (!network.movementWeightsInputHidden) {
    return network
  }

  const { hiddenActivations } = forwardMovement(network, input)
  const lr = network.learningRate * 0.5  // Learning rate ridotto per movimento

  // Policy gradient semplificato per output continui
  // Gradiente proporzionale al reward
  const outputValues = [
    output.thrustX,
    output.thrustY,
    output.thrustZ,
    output.effort,
    output.appendagePreference,
    output.stabilization,
  ]

  // Calcola gradienti output (reward shaping)
  const outputGradient = outputValues.map((v, i) => {
    // Per tanh: gradient = (1 - v^2) per i primi 3
    // Per sigmoid: gradient = v * (1 - v) per gli ultimi 3
    const activation = i < 3 ? (1 - v * v) : (v * (1 - v))
    return -reward * lr * activation
  })

  // Backprop: output → hidden
  const hiddenGradient: number[] = new Array(MOVEMENT_HIDDEN_SIZE).fill(0)
  for (let h = 0; h < MOVEMENT_HIDDEN_SIZE; h++) {
    let grad = 0
    for (let o = 0; o < MOVEMENT_OUTPUT_SIZE; o++) {
      grad += outputGradient[o] * network.movementWeightsHiddenOutput![h][o]
    }
    hiddenGradient[h] = grad * reluDerivative(hiddenActivations[h])
  }

  // Aggiorna pesi hidden→output
  const newMovementWeightsHiddenOutput = network.movementWeightsHiddenOutput!.map((row, h) =>
    row.map((w, o) => w - outputGradient[o] * hiddenActivations[h])
  )

  // Aggiorna bias output
  const newMovementBiasOutput = network.movementBiasOutput!.map((b, o) => b - outputGradient[o])

  // Aggiorna pesi input→hidden
  const newMovementWeightsInputHidden = network.movementWeightsInputHidden!.map((row, i) =>
    row.map((w, h) => w - hiddenGradient[h] * input[i])
  )

  // Aggiorna bias hidden
  const newMovementBiasHidden = network.movementBiasHidden!.map((b, h) => b - hiddenGradient[h])

  // Aggiorna reward history (ultimi 100)
  const rewardHistory = [...(network.movementRewardHistory || []), reward].slice(-100)

  return {
    ...network,
    movementWeightsInputHidden: newMovementWeightsInputHidden,
    movementBiasHidden: newMovementBiasHidden,
    movementWeightsHiddenOutput: newMovementWeightsHiddenOutput,
    movementBiasOutput: newMovementBiasOutput,
    movementRewardHistory: rewardHistory,
  }
}

/**
 * Calcola il reward per il movimento.
 */
export function calculateMovementReward(
  positionBefore: Vector2D,
  positionAfter: Vector2D,
  targetResource: Vector2D | null,
  energySpent: number,
  biome: BiomeType,
  body: Body | undefined,
  depthChanged: boolean,
  depthChangeSuccess: boolean
): number {
  let reward = 0

  // Reward per avvicinamento alla risorsa
  if (targetResource) {
    const distBefore = Math.sqrt(
      (positionBefore.x - targetResource.x) ** 2 +
      (positionBefore.y - targetResource.y) ** 2
    )
    const distAfter = Math.sqrt(
      (positionAfter.x - targetResource.x) ** 2 +
      (positionAfter.y - targetResource.y) ** 2
    )
    const distDelta = distBefore - distAfter  // Positivo se ci siamo avvicinati

    if (distDelta > 0) {
      reward += Math.min(0.5, distDelta * 0.1)  // Reward per avvicinamento
    }

    // Bonus per raggiungere la risorsa
    if (distAfter < 2) {
      reward += 1.0
    }
  }

  // Penalità per energia spesa (efficienza)
  reward -= energySpent * 0.05

  // Check uso appendice corretta per bioma
  const appendages = body?.appendages || []
  const hasWings = appendages.some(a => a.type === 'wing' || a.type === 'membrane')
  const hasFins = appendages.some(a => a.type === 'fin' || a.type === 'cilia')
  const hasLegs = appendages.some(a => a.type === 'leg' || a.type === 'pseudopod')

  // Penalità per uso appendice sbagliata
  const inWater = biome === 'water' || biome === 'shallows' || biome === 'depths'
  const inAir = biome === 'air'
  const onLand = biome === 'land'

  if (inWater && !hasFins) {
    reward -= 0.2  // Difficoltà a nuotare senza pinne
  }
  if (inAir && !hasWings) {
    reward -= 0.3  // Difficoltà a volare senza ali
  }
  if (onLand && !hasLegs) {
    reward -= 0.1  // Difficoltà a camminare senza gambe
  }

  // Bonus per cambio profondità riuscito
  if (depthChanged) {
    if (depthChangeSuccess) {
      reward += 0.3  // Successo!
    } else {
      reward -= 0.2  // Tentativo fallito
    }
  }

  // Piccolo reward per movimento (esplorazione)
  const distance = Math.sqrt(
    (positionAfter.x - positionBefore.x) ** 2 +
    (positionAfter.y - positionBefore.y) ** 2
  )
  if (distance > 0.5) {
    reward += 0.05  // Incentivo leggero a muoversi
  }

  // Clamp reward
  return Math.max(-1, Math.min(1, reward))
}

/**
 * Eredita movement network dal genitore con mutazioni.
 */
export function inheritMovementNetwork(
  parent: NeuralNetwork,
  otherParent?: NeuralNetwork,
  mutationRate: number = 0.1,
  mutationStrength: number = 0.3
): NeuralNetwork {
  if (!parent.movementWeightsInputHidden) {
    // Genitore non ha movement network, inizializza nuova
    return initializeMovementNetwork(parent)
  }

  const mutateWeight = (w1: number, w2?: number): number => {
    let base = w2 !== undefined ? (w1 + w2) / 2 : w1
    if (Math.random() < mutationRate) {
      const u1 = Math.random()
      const u2 = Math.random()
      const noise = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
      base += noise * mutationStrength
    }
    return base
  }

  // Muta pesi movement input→hidden
  const newMovementWeightsInputHidden = parent.movementWeightsInputHidden.map((row, i) =>
    row.map((w, h) => mutateWeight(w, otherParent?.movementWeightsInputHidden?.[i]?.[h]))
  )

  // Muta bias hidden
  const newMovementBiasHidden = parent.movementBiasHidden!.map((b, h) =>
    mutateWeight(b, otherParent?.movementBiasHidden?.[h])
  )

  // Muta pesi hidden→output
  const newMovementWeightsHiddenOutput = parent.movementWeightsHiddenOutput!.map((row, h) =>
    row.map((w, o) => mutateWeight(w, otherParent?.movementWeightsHiddenOutput?.[h]?.[o]))
  )

  // Muta bias output
  const newMovementBiasOutput = parent.movementBiasOutput!.map((b, o) =>
    mutateWeight(b, otherParent?.movementBiasOutput?.[o])
  )

  return {
    ...parent,
    movementWeightsInputHidden: newMovementWeightsInputHidden,
    movementBiasHidden: newMovementBiasHidden,
    movementWeightsHiddenOutput: newMovementWeightsHiddenOutput,
    movementBiasOutput: newMovementBiasOutput,
    movementInferences: 0,
    movementRewardHistory: [],
  }
}

/**
 * Seleziona quale appendice usare basato sulla preferenza della rete.
 */
export function selectAppendageFromPreference(
  preference: number,
  body: Body | undefined
): { type: string; index: number } | null {
  if (!body?.appendages.length) {
    return null
  }

  // Filtra appendici di movimento
  const movementAppendages = body.appendages.filter(a =>
    ['wing', 'membrane', 'jet', 'fin', 'paddle', 'tentacle', 'leg', 'pseudopod'].includes(a.type)
  )

  if (movementAppendages.length === 0) {
    return null
  }

  // Usa preference [0,1] per selezionare appendice
  const index = Math.min(
    movementAppendages.length - 1,
    Math.floor(preference * movementAppendages.length)
  )

  return {
    type: movementAppendages[index].type,
    index,
  }
}

/**
 * Applica l'output del movimento alla fisica dell'Anima.
 */
export function applyMovementToPhysics(
  physics: PhysicsState,
  movement: MovementOutput,
  body: Body | undefined,
  biome: BiomeType
): { physics: PhysicsState; energyCost: number } {
  // Seleziona appendice
  const selectedAppendage = selectAppendageFromPreference(movement.appendagePreference, body)

  // Calcola moltiplicatore efficienza basato su appendice+biome
  let efficiency = 0.5  // Base senza appendice

  if (selectedAppendage) {
    const inWater = biome === 'water' || biome === 'shallows' || biome === 'depths'
    const inAir = biome === 'air'
    const onLand = biome === 'land'

    // Efficienza appendice per bioma
    if (inWater && ['fin', 'paddle', 'tentacle'].includes(selectedAppendage.type)) {
      efficiency = 1.0
    } else if (inAir && ['wing', 'membrane', 'jet'].includes(selectedAppendage.type)) {
      efficiency = 1.0
    } else if (onLand && ['leg', 'pseudopod'].includes(selectedAppendage.type)) {
      efficiency = 1.0
    } else {
      efficiency = 0.3  // Appendice sbagliata per bioma
    }
  }

  // Calcola thrust effettivo
  const thrustStrength = movement.effort * efficiency * 2  // Max thrust = 2
  const thrustX = movement.thrustX * thrustStrength * (1 - movement.stabilization)
  const thrustY = movement.thrustY * thrustStrength * (1 - movement.stabilization)

  // Applica alla velocità
  const newVelocity: Vector3D = {
    x: physics.velocity.x + thrustX,
    y: physics.velocity.y + thrustY,
    z: physics.velocity.z, // Preserve z velocity
  }

  // Stabilizzazione (riduce velocità)
  if (movement.stabilization > 0.5) {
    const stabilFactor = 1 - (movement.stabilization - 0.5)
    newVelocity.x *= stabilFactor
    newVelocity.y *= stabilFactor
  }

  // Costo energia basato su effort
  const energyCost = movement.effort * 0.5 * (2 - efficiency)  // Meno efficiente = più costoso

  return {
    physics: {
      ...physics,
      velocity: newVelocity,
      acceleration: {
        x: thrustX,
        y: thrustY,
        z: physics.acceleration.z, // Preserve z acceleration
      },
    },
    energyCost,
  }
}
