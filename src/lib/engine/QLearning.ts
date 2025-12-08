/**
 * VAEL - Q-Learning System
 *
 * Implementazione di Q-Learning per le Animae.
 * Permette alle creature di imparare associazioni stato-azione
 * attraverso l'esperienza.
 *
 * Q(s,a) = Q(s,a) + α × (reward + γ × max(Q(s',a')) - Q(s,a))
 */

import { Anima as AnimaType, ZoneType, CyclePhase } from '../types'

// ============================================================================
// TYPES
// ============================================================================

/** Azioni possibili per Q-learning */
export type QAction = 'move' | 'rest' | 'explore' | 'socialize' | 'create' | 'flee'

/** Livello energia discretizzato */
export type EnergyLevel = 'critical' | 'low' | 'medium' | 'high' | 'full'

/** Quantità di vicini discretizzata */
export type NearbyLevel = 'none' | 'few' | 'many'

/** Stato discretizzato per Q-learning */
export interface QState {
  energyLevel: EnergyLevel
  zone: ZoneType
  nearbyCount: NearbyLevel
  cycle: CyclePhase
  hasBonds: boolean
}

/** Q-Table: mappa stato-chiave -> valori Q per ogni azione */
export type QTable = Record<string, Record<QAction, number>>

/** Brain esteso con Q-learning */
export interface QBrain {
  // Q-table
  qTable: QTable

  // Parametri Q-learning
  gamma: number       // Discount factor (quanto peso dare ai reward futuri)
  epsilon: number     // Exploration rate (probabilità di azione random)
  minEpsilon: number  // Epsilon minimo (non scende sotto)

  // Tracking per aggiornamento
  lastState: string | null
  lastAction: QAction | null

  // Statistiche
  totalUpdates: number
  explorationCount: number
  exploitationCount: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Tutte le azioni possibili */
export const ALL_ACTIONS: QAction[] = ['move', 'rest', 'explore', 'socialize', 'create', 'flee']

/** Valore Q iniziale per nuovi stati */
const INITIAL_Q_VALUE = 0.5

/** Parametri di default */
export const Q_DEFAULTS = {
  gamma: 0.9,          // Discount factor
  epsilon: 0.3,        // Exploration iniziale (30%)
  minEpsilon: 0.05,    // Minimo 5% exploration
  epsilonDecay: 0.9999, // Decay per tick
}

// ============================================================================
// STATE ENCODING
// ============================================================================

/**
 * Discretizza il livello di energia
 */
export function discretizeEnergy(energy: number): EnergyLevel {
  if (energy < 15) return 'critical'
  if (energy < 35) return 'low'
  if (energy < 60) return 'medium'
  if (energy < 85) return 'high'
  return 'full'
}

/**
 * Discretizza il numero di vicini
 */
export function discretizeNearby(count: number): NearbyLevel {
  if (count === 0) return 'none'
  if (count <= 3) return 'few'
  return 'many'
}

/**
 * Crea lo stato Q dall'Anima e dal contesto
 */
export function createQState(
  anima: AnimaType,
  nearbyCount: number,
  zone: ZoneType,
  cycle: CyclePhase
): QState {
  return {
    energyLevel: discretizeEnergy(anima.energy),
    zone,
    nearbyCount: discretizeNearby(nearbyCount),
    cycle,
    hasBonds: anima.relationships.length > 0,
  }
}

/**
 * Codifica lo stato in una stringa chiave per la Q-table
 */
export function encodeState(state: QState): string {
  return `${state.energyLevel}|${state.zone}|${state.nearbyCount}|${state.cycle}|${state.hasBonds ? '1' : '0'}`
}

/**
 * Decodifica una chiave stato (per debug/visualizzazione)
 */
export function decodeState(key: string): QState {
  const [energyLevel, zone, nearbyCount, cycle, hasBonds] = key.split('|')
  return {
    energyLevel: energyLevel as EnergyLevel,
    zone: zone as ZoneType,
    nearbyCount: nearbyCount as NearbyLevel,
    cycle: cycle as CyclePhase,
    hasBonds: hasBonds === '1',
  }
}

// ============================================================================
// Q-TABLE OPERATIONS
// ============================================================================

/**
 * Inizializza una Q-table vuota
 */
export function initQTable(): QTable {
  return {}
}

/**
 * Ottiene i valori Q per uno stato.
 * Se lo stato non esiste, lo crea con valori iniziali.
 */
export function getQValues(qTable: QTable, stateKey: string): Record<QAction, number> {
  if (!qTable[stateKey]) {
    // Inizializza con valori di default
    qTable[stateKey] = {
      move: INITIAL_Q_VALUE,
      rest: INITIAL_Q_VALUE,
      explore: INITIAL_Q_VALUE,
      socialize: INITIAL_Q_VALUE,
      create: INITIAL_Q_VALUE,
      flee: INITIAL_Q_VALUE,
    }
  }
  return qTable[stateKey]
}

/**
 * Ottiene il valore Q massimo per uno stato
 */
export function getMaxQ(qTable: QTable, stateKey: string): number {
  const qValues = getQValues(qTable, stateKey)
  return Math.max(...Object.values(qValues))
}

/**
 * Ottiene l'azione con il valore Q più alto
 */
export function getBestAction(qTable: QTable, stateKey: string): QAction {
  const qValues = getQValues(qTable, stateKey)
  let bestAction: QAction = 'rest'
  let bestValue = -Infinity

  for (const [action, value] of Object.entries(qValues)) {
    if (value > bestValue) {
      bestValue = value
      bestAction = action as QAction
    }
  }

  return bestAction
}

// ============================================================================
// Q-BRAIN OPERATIONS
// ============================================================================

/**
 * Crea un nuovo QBrain
 */
export function createQBrain(learningRate: number = 0.05): QBrain {
  return {
    qTable: initQTable(),
    gamma: Q_DEFAULTS.gamma,
    epsilon: Q_DEFAULTS.epsilon,
    minEpsilon: Q_DEFAULTS.minEpsilon,
    lastState: null,
    lastAction: null,
    totalUpdates: 0,
    explorationCount: 0,
    exploitationCount: 0,
  }
}

/**
 * Seleziona un'azione usando epsilon-greedy.
 * Con probabilità epsilon, sceglie random (exploration).
 * Altrimenti, sceglie la migliore (exploitation).
 */
export function selectAction(
  qBrain: QBrain,
  stateKey: string,
  validActions?: QAction[]
): { action: QAction; isExploration: boolean } {
  const actions = validActions || ALL_ACTIONS

  // Exploration: azione random
  if (Math.random() < qBrain.epsilon) {
    const randomAction = actions[Math.floor(Math.random() * actions.length)]
    return { action: randomAction, isExploration: true }
  }

  // Exploitation: azione migliore
  const qValues = getQValues(qBrain.qTable, stateKey)
  let bestAction = actions[0]
  let bestValue = -Infinity

  for (const action of actions) {
    const value = qValues[action] ?? INITIAL_Q_VALUE
    // Aggiungi piccolo rumore per rompere tie
    const noisyValue = value + (Math.random() - 0.5) * 0.01
    if (noisyValue > bestValue) {
      bestValue = noisyValue
      bestAction = action
    }
  }

  return { action: bestAction, isExploration: false }
}

/**
 * Aggiorna Q-value usando la formula Q-learning:
 * Q(s,a) = Q(s,a) + α × (reward + γ × max(Q(s',a')) - Q(s,a))
 */
export function updateQ(
  qBrain: QBrain,
  learningRate: number,
  stateKey: string,
  action: QAction,
  reward: number,
  nextStateKey: string
): QBrain {
  // Ottieni Q-values correnti
  const qValues = getQValues(qBrain.qTable, stateKey)
  const currentQ = qValues[action]

  // Calcola il target: reward + gamma * max(Q(s', a'))
  const maxNextQ = getMaxQ(qBrain.qTable, nextStateKey)
  const target = reward + qBrain.gamma * maxNextQ

  // Aggiorna Q-value
  const newQ = currentQ + learningRate * (target - currentQ)

  // Crea nuova Q-table
  const newQTable = {
    ...qBrain.qTable,
    [stateKey]: {
      ...qValues,
      [action]: newQ,
    },
  }

  return {
    ...qBrain,
    qTable: newQTable,
    lastState: stateKey,
    lastAction: action,
    totalUpdates: qBrain.totalUpdates + 1,
  }
}

/**
 * Decadimento di epsilon (exploration diminuisce con il tempo)
 */
export function decayEpsilon(qBrain: QBrain): QBrain {
  const newEpsilon = Math.max(
    qBrain.minEpsilon,
    qBrain.epsilon * Q_DEFAULTS.epsilonDecay
  )

  return {
    ...qBrain,
    epsilon: newEpsilon,
  }
}

/**
 * Incrementa contatori di exploration/exploitation
 */
export function recordSelection(qBrain: QBrain, isExploration: boolean): QBrain {
  return {
    ...qBrain,
    explorationCount: qBrain.explorationCount + (isExploration ? 1 : 0),
    exploitationCount: qBrain.exploitationCount + (isExploration ? 0 : 1),
  }
}

// ============================================================================
// REWARD CALCULATION
// ============================================================================

/**
 * Calcola il reward per una transizione stato-azione.
 * Reward positivi rinforzano l'azione, negativi la penalizzano.
 */
export function calculateReward(
  energyBefore: number,
  energyAfter: number,
  action: QAction,
  bondFormed: boolean,
  animaPersonality: { curiosity: number; sociality: number; creativity: number }
): number {
  let reward = 0

  // === ENERGIA ===
  const energyDelta = energyAfter - energyBefore

  // Bonus/penalty proporzionale al cambio energia
  reward += energyDelta * 0.02

  // Penalty forte per energia critica
  if (energyAfter < 15) {
    reward -= 0.5
  }
  // Bonus per energia alta
  else if (energyAfter > 80) {
    reward += 0.1
  }

  // === AZIONI SPECIFICHE ===

  // Legame formato = grande bonus
  if (bondFormed) {
    reward += 1.0
  }

  // Bonus per azioni allineate alla personalità
  if (action === 'explore' && animaPersonality.curiosity > 0.6) {
    reward += 0.15
  }
  if (action === 'socialize' && animaPersonality.sociality > 0.6) {
    reward += 0.15
  }
  if (action === 'create' && animaPersonality.creativity > 0.6) {
    reward += 0.2
  }

  // Piccolo bonus per riposo quando energia bassa
  if (action === 'rest' && energyBefore < 40) {
    reward += 0.1
  }

  // Penalty per azioni costose con poca energia
  if (energyBefore < 25 && (action === 'explore' || action === 'create')) {
    reward -= 0.2
  }

  return reward
}

// ============================================================================
// INHERITANCE
// ============================================================================

/**
 * Eredita Q-table dal genitore con mutazioni.
 * Il figlio parte avvantaggiato ma non identico.
 */
export function inheritQTable(
  parentQTable: QTable,
  inheritanceProbability: number = 0.7,
  mutationStrength: number = 0.1,
  otherParentQTable?: QTable
): QTable {
  const childTable: QTable = {}

  // Itera sugli stati del genitore
  for (const [stateKey, actionValues] of Object.entries(parentQTable)) {
    // Probabilità di ereditare questo stato
    if (Math.random() > inheritanceProbability) continue

    // Copia i valori
    childTable[stateKey] = { ...actionValues }

    // Se c'è secondo genitore, fai media
    if (otherParentQTable?.[stateKey]) {
      for (const action of ALL_ACTIONS) {
        const p1Value = actionValues[action] ?? INITIAL_Q_VALUE
        const p2Value = otherParentQTable[stateKey]?.[action] ?? INITIAL_Q_VALUE
        childTable[stateKey][action] = (p1Value + p2Value) / 2
      }
    }

    // Applica mutazione (rumore gaussiano approssimato)
    for (const action of ALL_ACTIONS) {
      const noise = (Math.random() - 0.5) * 2 * mutationStrength
      childTable[stateKey][action] = Math.max(0, Math.min(1,
        childTable[stateKey][action] + noise
      ))
    }
  }

  return childTable
}

/**
 * Eredita QBrain completo dai genitori
 */
export function inheritQBrain(
  parentQBrain: QBrain,
  otherParentQBrain?: QBrain
): QBrain {
  return {
    qTable: inheritQTable(
      parentQBrain.qTable,
      0.7,
      0.1,
      otherParentQBrain?.qTable
    ),
    gamma: parentQBrain.gamma,
    // Figlio inizia con più exploration
    epsilon: Math.min(0.4, parentQBrain.epsilon * 1.5),
    minEpsilon: parentQBrain.minEpsilon,
    lastState: null,
    lastAction: null,
    totalUpdates: 0,
    explorationCount: 0,
    exploitationCount: 0,
  }
}

// ============================================================================
// STATISTICS & DEBUG
// ============================================================================

/**
 * Ottiene statistiche sulla Q-table
 */
export function getQTableStats(qTable: QTable): {
  statesLearned: number
  averageQValue: number
  actionDistribution: Record<QAction, number>
} {
  const states = Object.keys(qTable)
  const statesLearned = states.length

  if (statesLearned === 0) {
    return {
      statesLearned: 0,
      averageQValue: INITIAL_Q_VALUE,
      actionDistribution: {
        move: 0, rest: 0, explore: 0, socialize: 0, create: 0, flee: 0
      },
    }
  }

  // Calcola media Q-values
  let totalQ = 0
  let count = 0
  const actionCounts: Record<QAction, number> = {
    move: 0, rest: 0, explore: 0, socialize: 0, create: 0, flee: 0
  }

  for (const stateKey of states) {
    const qValues = qTable[stateKey]
    const bestAction = getBestAction(qTable, stateKey)
    actionCounts[bestAction]++

    for (const value of Object.values(qValues)) {
      totalQ += value
      count++
    }
  }

  return {
    statesLearned,
    averageQValue: totalQ / count,
    actionDistribution: actionCounts,
  }
}

/**
 * Ottiene i top N stati con i Q-values più alti
 */
export function getTopStates(qTable: QTable, n: number = 5): Array<{
  state: QState
  bestAction: QAction
  qValue: number
}> {
  const entries = Object.entries(qTable)
    .map(([key, values]) => {
      const bestAction = getBestAction(qTable, key)
      return {
        state: decodeState(key),
        bestAction,
        qValue: values[bestAction],
      }
    })
    .sort((a, b) => b.qValue - a.qValue)
    .slice(0, n)

  return entries
}
