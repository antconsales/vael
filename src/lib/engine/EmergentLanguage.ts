/**
 * VAEL - Emergent Language System
 *
 * Animae develop their own communication through signals that evolve over generations.
 * Signals that correlate with successful outcomes get reinforced and spread.
 *
 * ARCHITECTURE:
 * - Signals: Abstract symbols (colors, patterns, frequencies)
 * - Meanings: What the signal represents (danger, food, mate, follow)
 * - Learning: Animae learn signal-meaning associations through experience
 * - Evolution: Successful signals spread through populations
 * - Dialects: Different regions may develop different "languages"
 */

import { generateId } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/** Signal types that can be emitted */
export type SignalType =
  | 'visual_pulse'      // Color flash
  | 'visual_pattern'    // Shape/pattern display
  | 'movement_gesture'  // Body movement
  | 'trail_mark'        // Leave a mark on ground
  | 'proximity_field'   // Emit an aura

/** Semantic categories signals can represent */
export type SignalMeaning =
  | 'danger'
  | 'food_here'
  | 'follow_me'
  | 'mate_ready'
  | 'territory'
  | 'greeting'
  | 'distress'
  | 'abundance'
  | 'gather'
  | 'flee'
  | 'curiosity'
  | 'submission'
  | 'dominance'
  | 'play'
  | 'unknown'

/** A signal that can be emitted */
export interface Signal {
  id: string
  type: SignalType
  // Signal characteristics (the "word")
  frequency: number      // 0-1, how fast it pulses
  amplitude: number      // 0-1, intensity
  hue: number           // 0-360, color
  pattern: number       // 0-1, pattern complexity
  duration: number      // How long it lasts (ticks)
}

/** Association between signal and meaning for one Anima */
export interface SignalAssociation {
  signalId: string
  meaning: SignalMeaning
  confidence: number    // 0-1, how sure they are
  timesObserved: number
  timesReinforced: number
  lastUsedTick: number
}

/** An active signal in the world */
export interface ActiveSignal {
  id: string
  signal: Signal
  emitterId: string
  emitterName: string
  position: { x: number; y: number }
  intendedMeaning: SignalMeaning
  startTick: number
  endTick: number
  strength: number      // Decays over distance
  receivedBy: string[]  // IDs of Animae who perceived it
}

/** Language knowledge of one Anima */
export interface LanguageKnowledge {
  knownSignals: Map<string, Signal>
  associations: SignalAssociation[]
  inventedSignals: string[]
  vocabularySize: number
  communicationSuccess: number  // 0-1, how often understood
  dialectId: string             // Regional dialect
}

/** Regional dialect that emerges */
export interface Dialect {
  id: string
  regionCenter: { x: number; y: number }
  regionRadius: number
  commonSignals: Map<string, SignalMeaning>  // Shared meanings
  speakers: number
  age: number  // Ticks since emergence
  parentDialectId: string | null
}

/** Result of attempting communication */
export interface CommunicationResult {
  success: boolean
  signalEmitted: ActiveSignal | null
  understoodBy: string[]
  misunderstoodBy: string[]
  newAssociationsFormed: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const LANGUAGE_CONFIG = {
  // Signal parameters
  SIGNAL_RANGE: 15,              // How far signals travel
  SIGNAL_DECAY_RATE: 0.1,        // How fast strength decays with distance
  MAX_ACTIVE_SIGNALS: 200,       // Prevent memory bloat

  // Learning parameters
  LEARNING_RATE: 0.15,           // How fast associations form
  REINFORCEMENT_BOOST: 0.25,     // Boost when signal leads to good outcome
  DECAY_RATE: 0.005,             // Confidence decay per tick unused
  MIN_CONFIDENCE_TO_USE: 0.3,    // Minimum confidence to emit signal

  // Invention parameters
  INVENTION_CHANCE: 0.001,       // Chance to invent new signal per tick
  MUTATION_RATE: 0.05,           // Signal mutation when transmitted

  // Dialect parameters
  DIALECT_FORMATION_THRESHOLD: 0.7,  // Agreement needed to form dialect
  DIALECT_MERGE_DISTANCE: 30,    // Distance to consider merging dialects
}

// ============================================================================
// STATE
// ============================================================================

let activeSignals: ActiveSignal[] = []
let dialects: Map<string, Dialect> = new Map()
let globalSignalLibrary: Map<string, Signal> = new Map()
let communicationHistory: { tick: number; success: boolean; meaning: SignalMeaning }[] = []

// ============================================================================
// SIGNAL CREATION
// ============================================================================

/**
 * Generate a new random signal (invention)
 */
export function inventSignal(inventorHue: number): Signal {
  const id = generateId()
  const signal: Signal = {
    id,
    type: randomSignalType(),
    frequency: Math.random(),
    amplitude: 0.5 + Math.random() * 0.5,
    hue: (inventorHue + (Math.random() - 0.5) * 60 + 360) % 360,
    pattern: Math.random(),
    duration: 10 + Math.floor(Math.random() * 20),
  }

  globalSignalLibrary.set(id, signal)
  return signal
}

/**
 * Mutate an existing signal slightly (transmission error / evolution)
 */
export function mutateSignal(signal: Signal): Signal {
  const mutated: Signal = {
    ...signal,
    id: generateId(),
    frequency: clamp(signal.frequency + (Math.random() - 0.5) * LANGUAGE_CONFIG.MUTATION_RATE * 2),
    amplitude: clamp(signal.amplitude + (Math.random() - 0.5) * LANGUAGE_CONFIG.MUTATION_RATE * 2),
    hue: (signal.hue + (Math.random() - 0.5) * 20 + 360) % 360,
    pattern: clamp(signal.pattern + (Math.random() - 0.5) * LANGUAGE_CONFIG.MUTATION_RATE * 2),
  }

  globalSignalLibrary.set(mutated.id, mutated)
  return mutated
}

function randomSignalType(): SignalType {
  const types: SignalType[] = ['visual_pulse', 'visual_pattern', 'movement_gesture', 'trail_mark', 'proximity_field']
  return types[Math.floor(Math.random() * types.length)]
}

// ============================================================================
// LANGUAGE KNOWLEDGE MANAGEMENT
// ============================================================================

/**
 * Create initial language knowledge for a new Anima
 */
export function createLanguageKnowledge(
  parentKnowledge?: LanguageKnowledge,
  position?: { x: number; y: number }
): LanguageKnowledge {
  const knowledge: LanguageKnowledge = {
    knownSignals: new Map(),
    associations: [],
    inventedSignals: [],
    vocabularySize: 0,
    communicationSuccess: 0.5,
    dialectId: '',
  }

  // Inherit some knowledge from parent (with mutation)
  if (parentKnowledge) {
    // Inherit ~70% of parent's vocabulary
    for (const [id, signal] of parentKnowledge.knownSignals) {
      if (Math.random() < 0.7) {
        // Slight mutation during transmission
        const inherited = Math.random() < LANGUAGE_CONFIG.MUTATION_RATE
          ? mutateSignal(signal)
          : signal
        knowledge.knownSignals.set(inherited.id, inherited)
      }
    }

    // Inherit associations with reduced confidence
    for (const assoc of parentKnowledge.associations) {
      if (Math.random() < 0.6 && knowledge.knownSignals.has(assoc.signalId)) {
        knowledge.associations.push({
          ...assoc,
          confidence: assoc.confidence * 0.7,
          timesObserved: 0,
          timesReinforced: 0,
        })
      }
    }

    knowledge.dialectId = parentKnowledge.dialectId
  }

  // Assign to nearest dialect if position provided
  if (position) {
    const nearestDialect = findNearestDialect(position)
    if (nearestDialect) {
      knowledge.dialectId = nearestDialect.id
    }
  }

  knowledge.vocabularySize = knowledge.knownSignals.size
  return knowledge
}

/**
 * Learn a new signal-meaning association from observation
 */
export function learnAssociation(
  knowledge: LanguageKnowledge,
  signal: Signal,
  observedMeaning: SignalMeaning,
  tick: number
): void {
  // Add signal to known signals
  if (!knowledge.knownSignals.has(signal.id)) {
    knowledge.knownSignals.set(signal.id, signal)
    knowledge.vocabularySize++
  }

  // Find or create association
  let assoc = knowledge.associations.find(a => a.signalId === signal.id)

  if (!assoc) {
    assoc = {
      signalId: signal.id,
      meaning: observedMeaning,
      confidence: LANGUAGE_CONFIG.LEARNING_RATE,
      timesObserved: 1,
      timesReinforced: 0,
      lastUsedTick: tick,
    }
    knowledge.associations.push(assoc)
  } else {
    assoc.timesObserved++

    if (assoc.meaning === observedMeaning) {
      // Reinforcement
      assoc.confidence = Math.min(1, assoc.confidence + LANGUAGE_CONFIG.LEARNING_RATE)
      assoc.timesReinforced++
    } else {
      // Conflict - reduce confidence or switch meaning
      assoc.confidence -= LANGUAGE_CONFIG.LEARNING_RATE * 0.5
      if (assoc.confidence < 0.2) {
        assoc.meaning = observedMeaning
        assoc.confidence = LANGUAGE_CONFIG.LEARNING_RATE
      }
    }
    assoc.lastUsedTick = tick
  }
}

/**
 * Reinforce an association when signal leads to good outcome
 */
export function reinforceAssociation(
  knowledge: LanguageKnowledge,
  signalId: string,
  success: boolean,
  tick: number
): void {
  const assoc = knowledge.associations.find(a => a.signalId === signalId)
  if (assoc) {
    if (success) {
      assoc.confidence = Math.min(1, assoc.confidence + LANGUAGE_CONFIG.REINFORCEMENT_BOOST)
      assoc.timesReinforced++
      knowledge.communicationSuccess = knowledge.communicationSuccess * 0.9 + 0.1
    } else {
      assoc.confidence *= 0.9
      knowledge.communicationSuccess = knowledge.communicationSuccess * 0.9
    }
    assoc.lastUsedTick = tick
  }
}

/**
 * Decay unused associations over time
 */
export function decayAssociations(knowledge: LanguageKnowledge, currentTick: number): void {
  for (const assoc of knowledge.associations) {
    const ticksSinceUse = currentTick - assoc.lastUsedTick
    if (ticksSinceUse > 100) {
      assoc.confidence -= LANGUAGE_CONFIG.DECAY_RATE * (ticksSinceUse / 100)
    }
  }

  // Remove very low confidence associations
  knowledge.associations = knowledge.associations.filter(a => a.confidence > 0.05)
}

// ============================================================================
// SIGNAL EMISSION & PERCEPTION
// ============================================================================

/**
 * Emit a signal to communicate a meaning
 */
export function emitSignal(
  knowledge: LanguageKnowledge,
  intendedMeaning: SignalMeaning,
  emitterId: string,
  emitterName: string,
  position: { x: number; y: number },
  tick: number
): ActiveSignal | null {
  // Find best signal for this meaning
  const bestAssoc = knowledge.associations
    .filter(a => a.meaning === intendedMeaning && a.confidence >= LANGUAGE_CONFIG.MIN_CONFIDENCE_TO_USE)
    .sort((a, b) => b.confidence - a.confidence)[0]

  let signal: Signal

  if (bestAssoc && knowledge.knownSignals.has(bestAssoc.signalId)) {
    signal = knowledge.knownSignals.get(bestAssoc.signalId)!
  } else {
    // No known signal - invent one!
    signal = inventSignal(position.x % 360)  // Use position for hue variation
    knowledge.knownSignals.set(signal.id, signal)
    knowledge.inventedSignals.push(signal.id)
    knowledge.vocabularySize++

    // Create initial association
    knowledge.associations.push({
      signalId: signal.id,
      meaning: intendedMeaning,
      confidence: 0.5,
      timesObserved: 1,
      timesReinforced: 0,
      lastUsedTick: tick,
    })
  }

  // Create active signal
  const activeSignal: ActiveSignal = {
    id: generateId(),
    signal,
    emitterId,
    emitterName,
    position: { ...position },
    intendedMeaning,
    startTick: tick,
    endTick: tick + signal.duration,
    strength: signal.amplitude,
    receivedBy: [],
  }

  // Add to active signals (with limit)
  activeSignals.push(activeSignal)
  if (activeSignals.length > LANGUAGE_CONFIG.MAX_ACTIVE_SIGNALS) {
    activeSignals = activeSignals.slice(-LANGUAGE_CONFIG.MAX_ACTIVE_SIGNALS)
  }

  return activeSignal
}

/**
 * Perceive signals in range and learn from them
 */
export function perceiveSignals(
  knowledge: LanguageKnowledge,
  receiverId: string,
  position: { x: number; y: number },
  tick: number
): { signal: ActiveSignal; interpretedMeaning: SignalMeaning; confidence: number }[] {
  const perceived: { signal: ActiveSignal; interpretedMeaning: SignalMeaning; confidence: number }[] = []

  for (const activeSignal of activeSignals) {
    // Skip own signals
    if (activeSignal.emitterId === receiverId) continue

    // Skip expired signals
    if (tick > activeSignal.endTick) continue

    // Check distance
    const dx = position.x - activeSignal.position.x
    const dy = position.y - activeSignal.position.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance > LANGUAGE_CONFIG.SIGNAL_RANGE) continue

    // Already received?
    if (activeSignal.receivedBy.includes(receiverId)) continue

    // Calculate perceived strength
    const strengthAtDistance = activeSignal.strength * Math.exp(-distance * LANGUAGE_CONFIG.SIGNAL_DECAY_RATE)
    if (strengthAtDistance < 0.1) continue

    // Mark as received
    activeSignal.receivedBy.push(receiverId)

    // Try to interpret the signal
    const assoc = knowledge.associations.find(a => a.signalId === activeSignal.signal.id)

    if (assoc) {
      // Known signal
      perceived.push({
        signal: activeSignal,
        interpretedMeaning: assoc.meaning,
        confidence: assoc.confidence,
      })
    } else {
      // Unknown signal - learn it!
      // Initial guess based on context (simplified)
      const guessedMeaning = guessSignalMeaning(activeSignal)
      learnAssociation(knowledge, activeSignal.signal, guessedMeaning, tick)

      perceived.push({
        signal: activeSignal,
        interpretedMeaning: guessedMeaning,
        confidence: LANGUAGE_CONFIG.LEARNING_RATE,
      })
    }
  }

  return perceived
}

/**
 * Guess meaning of unknown signal based on context
 */
function guessSignalMeaning(signal: ActiveSignal): SignalMeaning {
  // Use signal characteristics to make educated guess
  const s = signal.signal

  // High frequency + high amplitude = urgent (danger/distress)
  if (s.frequency > 0.7 && s.amplitude > 0.7) {
    return Math.random() < 0.5 ? 'danger' : 'distress'
  }

  // Low frequency + low amplitude = calm (greeting/submission)
  if (s.frequency < 0.3 && s.amplitude < 0.5) {
    return Math.random() < 0.5 ? 'greeting' : 'submission'
  }

  // Medium everything = informational
  const meanings: SignalMeaning[] = ['food_here', 'follow_me', 'gather', 'curiosity']
  return meanings[Math.floor(Math.random() * meanings.length)]
}

// ============================================================================
// DIALECT MANAGEMENT
// ============================================================================

/**
 * Find nearest dialect to a position
 */
function findNearestDialect(position: { x: number; y: number }): Dialect | null {
  let nearest: Dialect | null = null
  let nearestDist = Infinity

  for (const dialect of dialects.values()) {
    const dx = position.x - dialect.regionCenter.x
    const dy = position.y - dialect.regionCenter.y
    const dist = Math.sqrt(dx * dx + dy * dy)

    if (dist < dialect.regionRadius && dist < nearestDist) {
      nearest = dialect
      nearestDist = dist
    }
  }

  return nearest
}

/**
 * Update dialects based on current language usage
 */
export function updateDialects(
  allKnowledge: LanguageKnowledge[],
  allPositions: { x: number; y: number }[],
  tick: number
): void {
  // Group by region and analyze common signals
  // This is called periodically (every ~1000 ticks)

  if (allKnowledge.length < 10) return  // Need population

  // Find clusters of similar language use
  const clusters = clusterByLanguage(allKnowledge, allPositions)

  for (const cluster of clusters) {
    if (cluster.members.length < 5) continue

    // Find common signal-meaning pairs
    const commonSignals = findCommonSignals(cluster.members)

    if (commonSignals.size >= 3) {
      // This cluster has developed a dialect
      const existingDialect = dialects.get(cluster.dialectId)

      if (existingDialect) {
        // Update existing dialect
        existingDialect.commonSignals = commonSignals
        existingDialect.speakers = cluster.members.length
        existingDialect.regionCenter = cluster.center
      } else {
        // Create new dialect
        const newDialect: Dialect = {
          id: generateId(),
          regionCenter: cluster.center,
          regionRadius: cluster.radius,
          commonSignals,
          speakers: cluster.members.length,
          age: 0,
          parentDialectId: null,
        }
        dialects.set(newDialect.id, newDialect)

        // Assign members to this dialect
        for (const knowledge of cluster.members) {
          knowledge.dialectId = newDialect.id
        }
      }
    }
  }

  // Age dialects and remove dead ones
  for (const [id, dialect] of dialects) {
    dialect.age++
    if (dialect.speakers === 0 && dialect.age > 100) {
      dialects.delete(id)
    }
  }
}

interface LanguageCluster {
  dialectId: string
  center: { x: number; y: number }
  radius: number
  members: LanguageKnowledge[]
}

function clusterByLanguage(
  allKnowledge: LanguageKnowledge[],
  allPositions: { x: number; y: number }[]
): LanguageCluster[] {
  // Simple clustering by existing dialect assignment and position
  const clusters: Map<string, LanguageCluster> = new Map()

  for (let i = 0; i < allKnowledge.length; i++) {
    const knowledge = allKnowledge[i]
    const position = allPositions[i]
    const dialectId = knowledge.dialectId || 'unassigned'

    if (!clusters.has(dialectId)) {
      clusters.set(dialectId, {
        dialectId,
        center: { x: 0, y: 0 },
        radius: 0,
        members: [],
      })
    }

    const cluster = clusters.get(dialectId)!
    cluster.members.push(knowledge)
    cluster.center.x += position.x
    cluster.center.y += position.y
  }

  // Finalize cluster centers
  for (const cluster of clusters.values()) {
    if (cluster.members.length > 0) {
      cluster.center.x /= cluster.members.length
      cluster.center.y /= cluster.members.length
      cluster.radius = 30  // Default radius
    }
  }

  return Array.from(clusters.values())
}

function findCommonSignals(members: LanguageKnowledge[]): Map<string, SignalMeaning> {
  const signalVotes: Map<string, Map<SignalMeaning, number>> = new Map()

  // Count votes for each signal-meaning pair
  for (const knowledge of members) {
    for (const assoc of knowledge.associations) {
      if (assoc.confidence < 0.5) continue

      if (!signalVotes.has(assoc.signalId)) {
        signalVotes.set(assoc.signalId, new Map())
      }

      const votes = signalVotes.get(assoc.signalId)!
      const current = votes.get(assoc.meaning) || 0
      votes.set(assoc.meaning, current + assoc.confidence)
    }
  }

  // Find signals with consensus
  const common: Map<string, SignalMeaning> = new Map()
  const threshold = members.length * LANGUAGE_CONFIG.DIALECT_FORMATION_THRESHOLD

  for (const [signalId, votes] of signalVotes) {
    let bestMeaning: SignalMeaning = 'unknown'
    let bestVotes = 0

    for (const [meaning, voteCount] of votes) {
      if (voteCount > bestVotes) {
        bestVotes = voteCount
        bestMeaning = meaning
      }
    }

    if (bestVotes >= threshold * 0.3) {  // At least 30% agreement
      common.set(signalId, bestMeaning)
    }
  }

  return common
}

// ============================================================================
// COMMUNICATION EVENTS
// ============================================================================

/**
 * Attempt communication between Animae
 */
export function attemptCommunication(
  senderKnowledge: LanguageKnowledge,
  senderId: string,
  senderName: string,
  senderPosition: { x: number; y: number },
  intendedMeaning: SignalMeaning,
  nearbyAnimae: { id: string; knowledge: LanguageKnowledge; position: { x: number; y: number } }[],
  tick: number
): CommunicationResult {
  // Emit the signal
  const signal = emitSignal(senderKnowledge, intendedMeaning, senderId, senderName, senderPosition, tick)

  if (!signal) {
    return {
      success: false,
      signalEmitted: null,
      understoodBy: [],
      misunderstoodBy: [],
      newAssociationsFormed: 0,
    }
  }

  const understoodBy: string[] = []
  const misunderstoodBy: string[] = []
  let newAssociations = 0

  // Check who understands
  for (const receiver of nearbyAnimae) {
    const dx = receiver.position.x - senderPosition.x
    const dy = receiver.position.y - senderPosition.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance > LANGUAGE_CONFIG.SIGNAL_RANGE) continue

    const assoc = receiver.knowledge.associations.find(a => a.signalId === signal.signal.id)

    if (assoc && assoc.meaning === intendedMeaning && assoc.confidence > 0.4) {
      understoodBy.push(receiver.id)
      reinforceAssociation(receiver.knowledge, signal.signal.id, true, tick)
    } else if (assoc) {
      misunderstoodBy.push(receiver.id)
      // They interpreted it differently - learning opportunity
      if (Math.random() < 0.3) {
        learnAssociation(receiver.knowledge, signal.signal, intendedMeaning, tick)
        newAssociations++
      }
    } else {
      // New signal for receiver
      learnAssociation(receiver.knowledge, signal.signal, intendedMeaning, tick)
      newAssociations++
    }
  }

  const success = understoodBy.length > 0
  reinforceAssociation(senderKnowledge, signal.signal.id, success, tick)

  // Track for analytics
  communicationHistory.push({ tick, success, meaning: intendedMeaning })
  if (communicationHistory.length > 1000) {
    communicationHistory = communicationHistory.slice(-1000)
  }

  return {
    success,
    signalEmitted: signal,
    understoodBy,
    misunderstoodBy,
    newAssociationsFormed: newAssociations,
  }
}

// ============================================================================
// TICK & CLEANUP
// ============================================================================

/**
 * Process language system each tick
 */
export function tickLanguageSystem(tick: number): void {
  // Remove expired signals
  activeSignals = activeSignals.filter(s => tick <= s.endTick)
}

/**
 * Get active signals for rendering
 */
export function getActiveSignals(): ActiveSignal[] {
  return [...activeSignals]
}

/**
 * Get dialect info for rendering/stats
 */
export function getDialects(): Dialect[] {
  return Array.from(dialects.values())
}

/**
 * Get language statistics
 */
export function getLanguageStats(): {
  activeSignals: number
  totalDialects: number
  globalVocabularySize: number
  recentCommunicationSuccess: number
} {
  const recentComms = communicationHistory.slice(-100)
  const successRate = recentComms.length > 0
    ? recentComms.filter(c => c.success).length / recentComms.length
    : 0

  return {
    activeSignals: activeSignals.length,
    totalDialects: dialects.size,
    globalVocabularySize: globalSignalLibrary.size,
    recentCommunicationSuccess: successRate,
  }
}

/**
 * Reset language system
 */
export function resetLanguageSystem(): void {
  activeSignals = []
  dialects.clear()
  globalSignalLibrary.clear()
  communicationHistory = []
}

// ============================================================================
// UTILITIES
// ============================================================================

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value))
}
