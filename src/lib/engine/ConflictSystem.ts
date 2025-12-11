/**
 * VAEL - Conflict & Reconciliation System
 *
 * Le Animae non sono sempre in armonia. Possono avere rivalità,
 * incomprensioni, e conflitti. Ma possono anche perdonare,
 * riconciliarsi, e rafforzare i legami attraverso il conflitto risolto.
 */

import type { Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface Conflict {
  id: string
  participants: [string, string]  // IDs delle due Animae
  participantNames: [string, string]
  startedAtTick: number
  resolvedAtTick: number | null

  cause: ConflictCause
  intensity: number               // 0-1, quanto è grave
  escalations: number             // Quante volte è peggiorato

  state: ConflictState
  history: ConflictEvent[]

  // Effetti sul mondo
  areaOfTension?: { x: number; y: number; radius: number }
}

export type ConflictCause =
  | 'resource_competition'     // Competizione per energia
  | 'territory_dispute'        // Disputa territoriale
  | 'communication_failure'    // Non si sono capiti
  | 'personality_clash'        // Personalità incompatibili
  | 'jealousy'                 // Gelosia per un terzo
  | 'betrayal'                 // Tradimento di fiducia
  | 'misunderstanding'         // Semplice malinteso

export type ConflictState =
  | 'brewing'                  // In formazione
  | 'active'                   // Conflitto attivo
  | 'cooling_down'             // Si sta calmando
  | 'reconciling'              // In riconciliazione
  | 'resolved'                 // Risolto
  | 'escalated'                // Degenerato

export interface ConflictEvent {
  tick: number
  type: 'started' | 'escalated' | 'de_escalated' | 'reconciliation_attempt' | 'reconciled' | 'forgiven'
  description: string
  initiator?: string           // Chi ha iniziato l'evento
}

export interface Grudge {
  id: string
  holderId: string             // Chi tiene il rancore
  targetId: string             // Verso chi
  reason: string
  intensity: number            // 0-1
  formedAtTick: number
  lastReinforcedTick: number
  decayRate: number            // Quanto velocemente diminuisce
}

export interface ReconciliationResult {
  success: boolean
  newRelationshipStrength?: number
  bondType?: 'stronger_than_before' | 'fragile_peace' | 'wary_truce'
  message: string
}

// ============================================================================
// STATE
// ============================================================================

const activeConflicts = new Map<string, Conflict>()
const resolvedConflicts: Conflict[] = []
const grudges = new Map<string, Grudge>()

const MAX_ACTIVE_CONFLICTS = 20
const MAX_RESOLVED_CONFLICTS = 50
const CONFLICT_DECAY_RATE = 0.01  // Quanto diminuisce naturalmente

// ============================================================================
// CONFLICT DETECTION
// ============================================================================

/**
 * Rileva potenziali conflitti tra due Animae
 */
export function detectPotentialConflict(
  anima1: Anima,
  anima2: Anima,
  tick: number
): { conflict: boolean; cause?: ConflictCause; intensity?: number } {
  // Non creare conflitti tra Animae troppo lontane
  const dx = anima1.position.x - anima2.position.x
  const dy = anima1.position.y - anima2.position.y
  const distance = Math.sqrt(dx * dx + dy * dy)
  if (distance > 10) return { conflict: false }

  // Non creare conflitti se già in conflitto
  if (hasActiveConflict(anima1.id, anima2.id)) {
    return { conflict: false }
  }

  // Fattori che causano conflitto
  let conflictChance = 0
  let likelyCause: ConflictCause = 'misunderstanding'

  // Competizione per risorse (entrambe a bassa energia, stessa zona)
  if (anima1.energy < 30 && anima2.energy < 30 && distance < 5) {
    conflictChance += 0.3
    likelyCause = 'resource_competition'
  }

  // Personalità incompatibili
  const personalityClash = Math.abs(anima1.personality.sociality - anima2.personality.sociality) +
    Math.abs(anima1.personality.courage - anima2.personality.courage)
  if (personalityClash > 1.2) {
    conflictChance += 0.2
    likelyCause = 'personality_clash'
  }

  // Fallimento comunicativo (vocabolari molto diversi)
  const sharedGlyphs = anima1.vocabulary.known.filter(g1 =>
    anima2.vocabulary.known.some(g2 => g2.meaning === g1.meaning)
  ).length
  if (sharedGlyphs < 2 && anima1.vocabulary.known.length > 3 && anima2.vocabulary.known.length > 3) {
    conflictChance += 0.15
    likelyCause = 'communication_failure'
  }

  // Rancori esistenti aumentano la probabilità
  const existingGrudge = getGrudge(anima1.id, anima2.id) || getGrudge(anima2.id, anima1.id)
  if (existingGrudge) {
    conflictChance += existingGrudge.intensity * 0.4
    likelyCause = 'betrayal'
  }

  // Aggressività alta aumenta la probabilità
  conflictChance += anima1.personality.courage * 0.15
  conflictChance += anima2.personality.courage * 0.15

  // Socialità alta diminuisce la probabilità
  conflictChance -= anima1.personality.sociality * 0.1
  conflictChance -= anima2.personality.sociality * 0.1

  // Probabilità finale
  conflictChance = Math.max(0, Math.min(conflictChance, 0.8))

  if (Math.random() < conflictChance * 0.02) {  // Ridotto da 10% a 2% per performance
    return {
      conflict: true,
      cause: likelyCause,
      intensity: conflictChance,
    }
  }

  return { conflict: false }
}

// ============================================================================
// CONFLICT MANAGEMENT
// ============================================================================

/**
 * Inizia un nuovo conflitto
 */
export function startConflict(
  anima1: Anima,
  anima2: Anima,
  cause: ConflictCause,
  tick: number,
  intensity: number = 0.3
): Conflict {
  const conflict: Conflict = {
    id: `conflict_${anima1.id}_${anima2.id}_${tick}`,
    participants: [anima1.id, anima2.id],
    participantNames: [anima1.name, anima2.name],
    startedAtTick: tick,
    resolvedAtTick: null,
    cause,
    intensity: Math.min(intensity, 1),
    escalations: 0,
    state: 'brewing',
    history: [{
      tick,
      type: 'started',
      description: getConflictStartDescription(cause, anima1.name, anima2.name),
    }],
    areaOfTension: {
      x: (anima1.position.x + anima2.position.x) / 2,
      y: (anima1.position.y + anima2.position.y) / 2,
      radius: 8,
    },
  }

  activeConflicts.set(conflict.id, conflict)

  // Limita i conflitti attivi
  if (activeConflicts.size > MAX_ACTIVE_CONFLICTS) {
    // Risolvi forzatamente il conflitto più vecchio
    const oldest = Array.from(activeConflicts.values())
      .sort((a, b) => a.startedAtTick - b.startedAtTick)[0]
    if (oldest) {
      forceResolveConflict(oldest.id, tick)
    }
  }

  // Log disabilitato per performance
  // console.log(`[Conflict] Nuovo conflitto: ${anima1.name} vs ${anima2.name} (${cause})`)

  return conflict
}

function getConflictStartDescription(cause: ConflictCause, name1: string, name2: string): string {
  switch (cause) {
    case 'resource_competition':
      return `${name1} e ${name2} competono per le stesse risorse.`
    case 'territory_dispute':
      return `${name1} e ${name2} reclamano lo stesso territorio.`
    case 'communication_failure':
      return `${name1} e ${name2} non riescono a capirsi.`
    case 'personality_clash':
      return `${name1} e ${name2} hanno personalità incompatibili.`
    case 'jealousy':
      return `La gelosia separa ${name1} e ${name2}.`
    case 'betrayal':
      return `La fiducia tra ${name1} e ${name2} è stata tradita.`
    case 'misunderstanding':
    default:
      return `Un malinteso ha creato tensione tra ${name1} e ${name2}.`
  }
}

/**
 * Aggiorna lo stato di un conflitto
 */
export function updateConflict(
  conflictId: string,
  anima1: Anima,
  anima2: Anima,
  tick: number
): { stateChanged: boolean; newState?: ConflictState } {
  const conflict = activeConflicts.get(conflictId)
  if (!conflict) return { stateChanged: false }

  const oldState = conflict.state

  // Fattori che influenzano l'evoluzione
  const distance = Math.sqrt(
    Math.pow(anima1.position.x - anima2.position.x, 2) +
    Math.pow(anima1.position.y - anima2.position.y, 2)
  )

  // Decadimento naturale
  conflict.intensity -= CONFLICT_DECAY_RATE

  // Se le Animae si allontanano, il conflitto si raffredda
  if (distance > 15) {
    conflict.intensity -= 0.02
    if (conflict.state === 'active') {
      conflict.state = 'cooling_down'
    }
  }

  // Se le Animae si avvicinano durante un conflitto attivo, può escalare
  if (distance < 5 && conflict.state === 'active') {
    const escalateChance = (anima1.personality.courage + anima2.personality.courage) / 2
    if (Math.random() < escalateChance * 0.1) {
      conflict.intensity += 0.15
      conflict.escalations++
      conflict.history.push({
        tick,
        type: 'escalated',
        description: `La tensione tra ${anima1.name} e ${anima2.name} aumenta.`,
      })
    }
  }

  // Aggiorna lo stato basato sull'intensità
  if (conflict.intensity <= 0) {
    conflict.state = 'resolved'
    conflict.resolvedAtTick = tick
    conflict.history.push({
      tick,
      type: 'reconciled',
      description: `Il conflitto si è risolto naturalmente.`,
    })
    moveToResolved(conflict)
  } else if (conflict.intensity < 0.2 && conflict.state !== 'resolved') {
    conflict.state = 'cooling_down'
  } else if (conflict.intensity < 0.5 && conflict.state === 'brewing') {
    conflict.state = 'active'
  } else if (conflict.intensity >= 0.8) {
    conflict.state = 'escalated'
  }

  return {
    stateChanged: oldState !== conflict.state,
    newState: conflict.state,
  }
}

/**
 * Tenta una riconciliazione
 */
export function attemptReconciliation(
  conflictId: string,
  initiator: Anima,
  other: Anima,
  tick: number
): ReconciliationResult {
  const conflict = activeConflicts.get(conflictId)
  if (!conflict) {
    return { success: false, message: 'Conflitto non trovato.' }
  }

  // Calcola probabilità di successo
  let successChance = 0.3  // Base 30%

  // Socialità dell'iniziatore aumenta le probabilità
  successChance += initiator.personality.sociality * 0.3

  // Socialità dell'altro aumenta le probabilità
  successChance += other.personality.sociality * 0.2

  // Conflitti più vecchi sono più difficili da risolvere
  const conflictAge = tick - conflict.startedAtTick
  successChance -= Math.min(conflictAge * 0.001, 0.2)

  // Escalazioni rendono più difficile
  successChance -= conflict.escalations * 0.1

  // Intensità alta rende più difficile
  successChance -= conflict.intensity * 0.3

  successChance = Math.max(0.05, Math.min(successChance, 0.9))

  conflict.history.push({
    tick,
    type: 'reconciliation_attempt',
    description: `${initiator.name} tenta di riconciliarsi con ${other.name}.`,
    initiator: initiator.id,
  })

  if (Math.random() < successChance) {
    // Riconciliazione riuscita!
    conflict.state = 'reconciling'
    conflict.intensity -= 0.3

    const bondStrength = successChance > 0.7 ? 'stronger_than_before' :
                        successChance > 0.4 ? 'fragile_peace' : 'wary_truce'

    conflict.history.push({
      tick,
      type: 'forgiven',
      description: `${other.name} ha perdonato ${initiator.name}. ${getBondDescription(bondStrength)}`,
    })

    // Se l'intensità è abbastanza bassa, il conflitto è risolto
    if (conflict.intensity <= 0.1) {
      conflict.state = 'resolved'
      conflict.resolvedAtTick = tick
      moveToResolved(conflict)
    }

    // Rimuovi rancori
    const grudgeId1 = `grudge_${initiator.id}_${other.id}`
    const grudgeId2 = `grudge_${other.id}_${initiator.id}`
    grudges.delete(grudgeId1)
    grudges.delete(grudgeId2)

    console.log(`[Conflict] Riconciliazione riuscita: ${initiator.name} e ${other.name}`)

    return {
      success: true,
      newRelationshipStrength: 0.6 + (successChance * 0.4),
      bondType: bondStrength,
      message: `${initiator.name} e ${other.name} si sono riconciliati.`,
    }
  } else {
    // Riconciliazione fallita
    conflict.intensity += 0.1  // Peggiora leggermente

    return {
      success: false,
      message: `${other.name} non è ancora pronto/a a perdonare.`,
    }
  }
}

function getBondDescription(type: 'stronger_than_before' | 'fragile_peace' | 'wary_truce'): string {
  switch (type) {
    case 'stronger_than_before':
      return 'Il loro legame è ora più forte di prima.'
    case 'fragile_peace':
      return 'La pace è fragile, ma è un inizio.'
    case 'wary_truce':
      return 'C\'è ancora diffidenza, ma almeno non c\'è più conflitto.'
  }
}

function forceResolveConflict(conflictId: string, tick: number): void {
  const conflict = activeConflicts.get(conflictId)
  if (!conflict) return

  conflict.state = 'resolved'
  conflict.resolvedAtTick = tick
  conflict.history.push({
    tick,
    type: 'reconciled',
    description: 'Il conflitto si è dissolto con il tempo.',
  })
  moveToResolved(conflict)
}

function moveToResolved(conflict: Conflict): void {
  activeConflicts.delete(conflict.id)
  resolvedConflicts.push(conflict)
  if (resolvedConflicts.length > MAX_RESOLVED_CONFLICTS) {
    resolvedConflicts.shift()
  }
}

// ============================================================================
// GRUDGES
// ============================================================================

/**
 * Crea un rancore
 */
export function createGrudge(
  holder: Anima,
  target: Anima,
  reason: string,
  tick: number,
  intensity: number = 0.5
): Grudge {
  const grudge: Grudge = {
    id: `grudge_${holder.id}_${target.id}`,
    holderId: holder.id,
    targetId: target.id,
    reason,
    intensity: Math.min(intensity, 1),
    formedAtTick: tick,
    lastReinforcedTick: tick,
    decayRate: 0.001 * (1 - holder.personality.courage),  // Animae meno aggressive perdonano prima
  }

  grudges.set(grudge.id, grudge)
  console.log(`[Conflict] ${holder.name} prova rancore verso ${target.name}: ${reason}`)

  return grudge
}

/**
 * Aggiorna i rancori (decadimento naturale)
 */
export function updateGrudges(tick: number): void {
  for (const [id, grudge] of grudges) {
    grudge.intensity -= grudge.decayRate

    if (grudge.intensity <= 0) {
      grudges.delete(id)
    }
  }
}

export function getGrudge(holderId: string, targetId: string): Grudge | null {
  return grudges.get(`grudge_${holderId}_${targetId}`) || null
}

export function reinforceGrudge(holderId: string, targetId: string, tick: number): void {
  const grudge = getGrudge(holderId, targetId)
  if (grudge) {
    grudge.intensity = Math.min(grudge.intensity + 0.2, 1)
    grudge.lastReinforcedTick = tick
  }
}

// ============================================================================
// CONFLICT EFFECTS
// ============================================================================

/**
 * Calcola l'effetto di un conflitto su un'Anima
 */
export function getConflictEffect(anima: Anima): {
  inConflict: boolean
  stressLevel: number
  opponents: string[]
} {
  const conflicts = getActiveConflictsForAnima(anima.id)

  if (conflicts.length === 0) {
    return { inConflict: false, stressLevel: 0, opponents: [] }
  }

  const totalStress = conflicts.reduce((sum, c) => sum + c.intensity, 0)
  const opponents = conflicts.flatMap(c =>
    c.participants.filter(p => p !== anima.id)
  )

  return {
    inConflict: true,
    stressLevel: Math.min(totalStress, 1),
    opponents,
  }
}

/**
 * Genera un pensiero relativo a un conflitto
 */
export function generateConflictThought(anima: Anima, tick: number): string | null {
  const effect = getConflictEffect(anima)

  if (!effect.inConflict) {
    // Controlla rancori
    const myGrudges = Array.from(grudges.values()).filter(g => g.holderId === anima.id)
    if (myGrudges.length > 0 && Math.random() < 0.1) {
      const grudge = myGrudges[Math.floor(Math.random() * myGrudges.length)]
      return `Non posso dimenticare quello che mi ha fatto...`
    }
    return null
  }

  if (Math.random() > 0.2) return null

  const thoughts = [
    'Perché non riusciamo a capirci?',
    'Questa tensione mi consuma energia.',
    'Forse dovrei provare a riconciliarmi...',
    'Non posso continuare così.',
    'Il conflitto non porta a nulla.',
    'Mi chiedo se l\'altro soffra quanto me.',
  ]

  if (effect.stressLevel > 0.7) {
    thoughts.push(
      'Non ce la faccio più!',
      'Questa situazione è insostenibile.',
      'Devo allontanarmi.'
    )
  }

  return thoughts[Math.floor(Math.random() * thoughts.length)]
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function hasActiveConflict(animaId1: string, animaId2: string): boolean {
  for (const conflict of activeConflicts.values()) {
    if (conflict.participants.includes(animaId1) && conflict.participants.includes(animaId2)) {
      return true
    }
  }
  return false
}

export function getActiveConflictsForAnima(animaId: string): Conflict[] {
  return Array.from(activeConflicts.values()).filter(c =>
    c.participants.includes(animaId)
  )
}

export function getAllActiveConflicts(): Conflict[] {
  return Array.from(activeConflicts.values())
}

export function getResolvedConflicts(limit: number = 10): Conflict[] {
  return resolvedConflicts.slice(-limit)
}

export function getConflictById(id: string): Conflict | null {
  return activeConflicts.get(id) || resolvedConflicts.find(c => c.id === id) || null
}

export function getGrudgesForAnima(animaId: string): Grudge[] {
  return Array.from(grudges.values()).filter(g => g.holderId === animaId)
}

// ============================================================================
// EXPORT/IMPORT
// ============================================================================

export function exportConflictState(): {
  active: Conflict[]
  resolved: Conflict[]
  grudges: Grudge[]
} {
  return {
    active: Array.from(activeConflicts.values()),
    resolved: resolvedConflicts,
    grudges: Array.from(grudges.values()),
  }
}

export function importConflictState(data: {
  active: Conflict[]
  resolved: Conflict[]
  grudges: Grudge[]
}): void {
  activeConflicts.clear()
  for (const conflict of data.active) {
    activeConflicts.set(conflict.id, conflict)
  }
  resolvedConflicts.length = 0
  resolvedConflicts.push(...data.resolved)
  grudges.clear()
  for (const grudge of data.grudges) {
    grudges.set(grudge.id, grudge)
  }
}
