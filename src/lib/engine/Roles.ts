/**
 * VAEL - Emergent Roles System
 *
 * I ruoli NON sono assegnati, ma EMERGONO dal comportamento.
 * Questo modulo osserva le Animae e deduce pattern comportamentali.
 *
 * PRINCIPIO: Il ruolo è una label descrittiva, non prescrive comportamenti.
 * L'Anima non "sa" di avere un ruolo - noi osservatori lo deduciamo.
 */

import { Anima, Personality, Bond, Memory } from '../types'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Ruoli emergenti possibili.
 * Derivati da combinazioni di personalità + comportamento storico.
 */
export type EmergentRole =
  | 'EXPLORER'      // Alta curiosità, molto movimento, poche relazioni stabili
  | 'CONNECTOR'     // Alta socialità, molte relazioni, crea ponti tra gruppi
  | 'GATHERER'      // Movimento moderato, cerca risorse, energia stabile
  | 'HERMIT'        // Bassa socialità, isolato, spesso ai bordi
  | 'SENTINEL'      // Poco movimento, osserva, stazionario
  | 'NURTURER'      // Molti legami familiari, protettivo
  | 'WANDERER'      // Movimento costante senza meta, curiosità media
  | 'ELDER'         // Età avanzata, molti ricordi, saggezza
  | 'NASCENT'       // Appena nato, ruolo non ancora definito
  | 'UNKNOWN'       // Pattern non riconosciuto

/**
 * Dati derivati per il calcolo del ruolo.
 * Questi vengono calcolati analizzando la storia dell'Anima.
 */
export interface RoleAnalysis {
  role: EmergentRole
  confidence: number           // 0-1, quanto siamo sicuri del ruolo
  traits: RoleTraits
  history: BehaviorHistory
  lastAnalyzedTick: number
}

export interface RoleTraits {
  mobilityIndex: number        // 0-1, quanto si muove
  socialIndex: number          // 0-1, quanto interagisce
  stabilityIndex: number       // 0-1, quanto è stabile (posizione/energia)
  creativityIndex: number      // 0-1, quanto crea (glifi, etc)
  isolationIndex: number       // 0-1, quanto è isolato
  nurturingIndex: number       // 0-1, quanto è protettivo/familiare
}

export interface BehaviorHistory {
  averageMovementPerTick: number
  totalDistanceTraveled: number
  uniqueZonesVisited: Set<string>
  socialInteractions: number
  bondStrengthAverage: number
  glyphsCreated: number
  glyphsShared: number
  timeAlone: number            // Tick senza interazioni vicine
  timeInGroups: number         // Tick con >2 Animae vicine
}

// ============================================================================
// ROLE COMPUTATION
// ============================================================================

/**
 * Calcola il ruolo emergente di un'Anima.
 * PURA OSSERVAZIONE - non modifica l'Anima.
 *
 * @param anima - L'Anima da analizzare
 * @param nearbyCount - Numero di Animae vicine (per contesto)
 * @param worldTick - Tick corrente
 */
export function computeRole(
  anima: Anima,
  nearbyCount: number = 0,
  worldTick: number = 0
): RoleAnalysis {
  // Animae giovani non hanno ancora un ruolo definito
  if (anima.age < 100) {
    return {
      role: 'NASCENT',
      confidence: 1.0,
      traits: computeTraits(anima, nearbyCount),
      history: extractHistory(anima),
      lastAnalyzedTick: worldTick,
    }
  }

  const traits = computeTraits(anima, nearbyCount)
  const history = extractHistory(anima)
  const personality = anima.personality

  // Calcola scores per ogni ruolo
  const scores: Record<EmergentRole, number> = {
    EXPLORER: computeExplorerScore(traits, personality, history),
    CONNECTOR: computeConnectorScore(traits, personality, anima),
    GATHERER: computeGathererScore(traits, personality, anima),
    HERMIT: computeHermitScore(traits, personality, history),
    SENTINEL: computeSentinelScore(traits, personality, history),
    NURTURER: computeNurturerScore(traits, personality, anima),
    WANDERER: computeWandererScore(traits, personality, history),
    ELDER: computeElderScore(anima),
    NASCENT: 0,
    UNKNOWN: 0.1, // Soglia minima
  }

  // Trova il ruolo con score più alto
  let bestRole: EmergentRole = 'UNKNOWN'
  let bestScore = 0

  for (const [role, score] of Object.entries(scores)) {
    if (score > bestScore) {
      bestScore = score
      bestRole = role as EmergentRole
    }
  }

  // Confidence basata su quanto il ruolo domina sugli altri
  const sortedScores = Object.values(scores).sort((a, b) => b - a)
  const confidence = sortedScores[0] > 0
    ? Math.min(1, (sortedScores[0] - sortedScores[1]) / sortedScores[0] + 0.3)
    : 0

  return {
    role: bestRole,
    confidence: Math.min(1, Math.max(0, confidence)),
    traits,
    history,
    lastAnalyzedTick: worldTick,
  }
}

// ============================================================================
// TRAIT COMPUTATION
// ============================================================================

function computeTraits(anima: Anima, nearbyCount: number): RoleTraits {
  const { personality, relationships, memories, vocabulary } = anima

  // Mobility: basato su curiosità e pattern di movimento nei ricordi
  // Use 'discovery' as proxy for exploration/zone movement
  const movementMemories = memories.filter(m =>
    m.type === 'discovery'
  ).length
  const mobilityIndex = Math.min(1,
    personality.curiosity * 0.5 +
    (movementMemories / Math.max(1, memories.length)) * 0.5
  )

  // Social: basato su socialità, relazioni, interazioni
  const strongBonds = relationships.filter(r => r.strength > 0.5).length
  const socialIndex = Math.min(1,
    personality.sociality * 0.4 +
    (strongBonds / 5) * 0.3 +
    (nearbyCount > 0 ? 0.3 : 0)
  )

  // Stability: energia stabile, poca variazione
  const stabilityIndex = Math.min(1,
    (anima.energy / 100) * 0.5 +
    (1 - personality.curiosity) * 0.3 +
    (anima.state === 'resting' ? 0.2 : 0)
  )

  // Creativity: glifi creati, creazioni
  const creationMemories = memories.filter(m => m.type === 'creation').length
  const creativityIndex = Math.min(1,
    personality.creativity * 0.5 +
    (vocabulary.created.length / 5) * 0.3 +
    (creationMemories / Math.max(1, memories.length)) * 0.2
  )

  // Isolation: poche relazioni, lontano dagli altri
  const isolationIndex = Math.min(1,
    (1 - personality.sociality) * 0.4 +
    (relationships.length < 2 ? 0.3 : 0) +
    (nearbyCount === 0 ? 0.3 : 0)
  )

  // Nurturing: legami familiari, protettivo
  const familyBonds = relationships.filter(r => r.type === 'family').length
  const nurturingIndex = Math.min(1,
    (familyBonds / 3) * 0.5 +
    (1 - personality.courage) * 0.2 +
    personality.sociality * 0.3
  )

  return {
    mobilityIndex,
    socialIndex,
    stabilityIndex,
    creativityIndex,
    isolationIndex,
    nurturingIndex,
  }
}

function extractHistory(anima: Anima): BehaviorHistory {
  const memories = anima.memories

  // Estrai zone visitate dai ricordi
  const uniqueZones = new Set<string>()
  let socialInteractions = 0
  let glyphsCreated = 0
  let glyphsShared = 0

  for (const mem of memories) {
    // Use discovery as proxy for zone exploration
    if (mem.type === 'discovery' && mem.data.zone) {
      uniqueZones.add(mem.data.zone as string)
    }
    // Use bond_formed and encounter for social interactions
    if (mem.type === 'bond_formed' || mem.type === 'encounter') {
      socialInteractions++
    }
    if (mem.type === 'creation') {
      glyphsCreated++
      // Also count as shared if there's a target
      if (mem.data.targetId) {
        glyphsShared++
      }
    }
  }

  // Calcola forza media dei legami
  const bondStrengths = anima.relationships.map(r => r.strength)
  const bondStrengthAverage = bondStrengths.length > 0
    ? bondStrengths.reduce((a, b) => a + b, 0) / bondStrengths.length
    : 0

  return {
    averageMovementPerTick: anima.personality.curiosity * 0.5, // Stima
    totalDistanceTraveled: anima.age * anima.personality.curiosity * 0.3,
    uniqueZonesVisited: uniqueZones,
    socialInteractions,
    bondStrengthAverage,
    glyphsCreated,
    glyphsShared,
    timeAlone: Math.floor(anima.age * (1 - anima.personality.sociality) * 0.5),
    timeInGroups: Math.floor(anima.age * anima.personality.sociality * 0.5),
  }
}

// ============================================================================
// ROLE SCORING FUNCTIONS
// ============================================================================

function computeExplorerScore(
  traits: RoleTraits,
  personality: Personality,
  history: BehaviorHistory
): number {
  // Explorer: alta mobilità, curiosità, visita molte zone
  return (
    traits.mobilityIndex * 0.35 +
    personality.curiosity * 0.3 +
    personality.courage * 0.15 +
    Math.min(1, history.uniqueZonesVisited.size / 4) * 0.2
  )
}

function computeConnectorScore(
  traits: RoleTraits,
  personality: Personality,
  anima: Anima
): number {
  // Connector: alta socialità, molte relazioni diverse
  const diverseBonds = new Set(anima.relationships.map(r => r.type)).size
  return (
    traits.socialIndex * 0.35 +
    personality.sociality * 0.3 +
    (anima.relationships.length / 5) * 0.2 +
    (diverseBonds / 4) * 0.15
  )
}

function computeGathererScore(
  traits: RoleTraits,
  personality: Personality,
  anima: Anima
): number {
  // Gatherer: energia stabile alta, movimento moderato
  const energyStability = anima.energy > 60 ? 0.4 : anima.energy / 150
  return (
    traits.stabilityIndex * 0.3 +
    energyStability * 0.35 +
    (1 - personality.curiosity) * 0.2 +
    (traits.mobilityIndex > 0.3 && traits.mobilityIndex < 0.7 ? 0.15 : 0)
  )
}

function computeHermitScore(
  traits: RoleTraits,
  personality: Personality,
  history: BehaviorHistory
): number {
  // Hermit: isolato, poche interazioni, ai margini
  return (
    traits.isolationIndex * 0.4 +
    (1 - personality.sociality) * 0.3 +
    (history.socialInteractions < 5 ? 0.2 : 0) +
    (1 - traits.socialIndex) * 0.1
  )
}

function computeSentinelScore(
  traits: RoleTraits,
  personality: Personality,
  history: BehaviorHistory
): number {
  // Sentinel: poco movimento, stazionario, osserva
  const lowMobility = 1 - traits.mobilityIndex
  return (
    lowMobility * 0.4 +
    traits.stabilityIndex * 0.3 +
    (1 - personality.curiosity) * 0.2 +
    (history.uniqueZonesVisited.size <= 2 ? 0.1 : 0)
  )
}

function computeNurturerScore(
  traits: RoleTraits,
  personality: Personality,
  anima: Anima
): number {
  // Nurturer: molti legami familiari, protettivo
  const familyBonds = anima.relationships.filter(r => r.type === 'family').length
  return (
    traits.nurturingIndex * 0.35 +
    (familyBonds / 3) * 0.35 +
    personality.sociality * 0.2 +
    (anima.generation > 0 ? 0.1 : 0) // Ha genitori
  )
}

function computeWandererScore(
  traits: RoleTraits,
  personality: Personality,
  history: BehaviorHistory
): number {
  // Wanderer: movimento costante ma senza scopo specifico
  const midCuriosity = 1 - Math.abs(personality.curiosity - 0.5) * 2
  return (
    traits.mobilityIndex * 0.3 +
    midCuriosity * 0.25 +
    (1 - traits.stabilityIndex) * 0.25 +
    (history.uniqueZonesVisited.size >= 2 ? 0.2 : 0)
  )
}

function computeElderScore(anima: Anima): number {
  // Elder: età avanzata, molti ricordi, sopravvissuto a lungo
  const ageScore = Math.min(1, anima.age / 5000)
  const memoryScore = Math.min(1, anima.memories.length / 20)
  const bondScore = Math.min(1, anima.relationships.length / 5)

  // Solo se ha vissuto abbastanza
  if (anima.age < 2000) return 0

  return (
    ageScore * 0.5 +
    memoryScore * 0.3 +
    bondScore * 0.2
  )
}

// ============================================================================
// ROLE DESCRIPTIONS (per UI/narrativa)
// ============================================================================

export const ROLE_DESCRIPTIONS: Record<EmergentRole, {
  name: string
  nameIt: string
  description: string
  descriptionIt: string
  color: string
}> = {
  EXPLORER: {
    name: 'Explorer',
    nameIt: 'Esploratore',
    description: 'Driven by curiosity, always seeking new horizons',
    descriptionIt: 'Guidato dalla curiosità, sempre alla ricerca di nuovi orizzonti',
    color: '#4ECDC4',
  },
  CONNECTOR: {
    name: 'Connector',
    nameIt: 'Connettore',
    description: 'A social bridge, weaving relationships across the world',
    descriptionIt: 'Un ponte sociale, tesse relazioni attraverso il mondo',
    color: '#FF6B9D',
  },
  GATHERER: {
    name: 'Gatherer',
    nameIt: 'Raccoglitore',
    description: 'Efficient and stable, maintains energy reserves',
    descriptionIt: 'Efficiente e stabile, mantiene riserve di energia',
    color: '#95E084',
  },
  HERMIT: {
    name: 'Hermit',
    nameIt: 'Eremita',
    description: 'Prefers solitude, finds peace in isolation',
    descriptionIt: 'Preferisce la solitudine, trova pace nell\'isolamento',
    color: '#9B7EBD',
  },
  SENTINEL: {
    name: 'Sentinel',
    nameIt: 'Sentinella',
    description: 'Stationary observer, watches over a territory',
    descriptionIt: 'Osservatore stazionario, veglia su un territorio',
    color: '#5DADE2',
  },
  NURTURER: {
    name: 'Nurturer',
    nameIt: 'Custode',
    description: 'Family-oriented, protective of bonds',
    descriptionIt: 'Orientato alla famiglia, protettivo dei legami',
    color: '#F9C74F',
  },
  WANDERER: {
    name: 'Wanderer',
    nameIt: 'Vagabondo',
    description: 'Moves constantly without clear purpose',
    descriptionIt: 'Si muove costantemente senza uno scopo chiaro',
    color: '#A8DADC',
  },
  ELDER: {
    name: 'Elder',
    nameIt: 'Anziano',
    description: 'Ancient wisdom, survivor of many cycles',
    descriptionIt: 'Saggezza antica, sopravvissuto a molti cicli',
    color: '#FFD700',
  },
  NASCENT: {
    name: 'Nascent',
    nameIt: 'Nascente',
    description: 'Too young to have a defined role',
    descriptionIt: 'Troppo giovane per avere un ruolo definito',
    color: '#FFFFFF',
  },
  UNKNOWN: {
    name: 'Unknown',
    nameIt: 'Sconosciuto',
    description: 'Pattern not recognized',
    descriptionIt: 'Pattern non riconosciuto',
    color: '#808080',
  },
}

// ============================================================================
// ROLE INFLUENCE ON BEHAVIOR (opzionale, per tick)
// ============================================================================

/**
 * Restituisce modificatori alle probabilità di azione basati sul ruolo.
 * NOTA: Questi sono SUGGERIMENTI, non forzature. L'Anima può comunque
 * decidere diversamente basandosi su altri fattori.
 */
export function getRoleBehaviorModifiers(role: EmergentRole): Record<string, number> {
  const modifiers: Record<EmergentRole, Record<string, number>> = {
    EXPLORER: { move: 1.3, explore: 1.5, socialize: 0.8, rest: 0.7 },
    CONNECTOR: { socialize: 1.5, move: 1.1, create: 1.2, rest: 0.9 },
    GATHERER: { rest: 1.3, move: 0.9, explore: 0.8, socialize: 1.0 },
    HERMIT: { flee: 1.3, rest: 1.2, socialize: 0.5, explore: 1.1 },
    SENTINEL: { rest: 1.4, move: 0.6, explore: 0.5, socialize: 0.9 },
    NURTURER: { socialize: 1.3, rest: 1.1, move: 0.9, flee: 0.8 },
    WANDERER: { move: 1.4, explore: 1.2, rest: 0.8, socialize: 0.9 },
    ELDER: { rest: 1.2, create: 1.3, socialize: 1.1, move: 0.8 },
    NASCENT: { explore: 1.2, move: 1.1, socialize: 1.0, rest: 1.0 },
    UNKNOWN: { move: 1.0, explore: 1.0, socialize: 1.0, rest: 1.0 },
  }

  return modifiers[role] || modifiers.UNKNOWN
}

/**
 * Applica i modificatori del ruolo ai pesi delle azioni.
 * Restituisce pesi modificati (non muta l'originale).
 */
export function applyRoleModifiers(
  actionWeights: Record<string, number>,
  role: EmergentRole
): Record<string, number> {
  const modifiers = getRoleBehaviorModifiers(role)
  const modified: Record<string, number> = { ...actionWeights }

  for (const [action, modifier] of Object.entries(modifiers)) {
    if (action in modified) {
      modified[action] *= modifier
    }
  }

  return modified
}
