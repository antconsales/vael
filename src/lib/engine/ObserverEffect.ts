/**
 * VAEL - Observer Effect System
 *
 * Le Animae "sentono" quando vengono osservate dal Creatore (utente).
 * L'osservazione influenza il loro comportamento e stato emotivo.
 * Questo crea un legame intimo tra osservatore e osservato.
 */

import type { Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface ObservationState {
  animaId: string
  isBeingObserved: boolean
  observationStartTick: number | null
  totalObservationTicks: number
  observationIntensity: number     // 0-1, quanto intensamente è osservata

  // Reazioni all'osservazione
  awarenessLevel: number           // 0-1, quanto è consapevole di essere osservata
  comfortLevel: number             // 0-1, quanto si sente a suo agio
  behaviorModification: number     // 0-1, quanto modifica il comportamento

  // Storico
  observationHistory: ObservationEvent[]

  // Effetti cumulativi
  totalAttentionReceived: number
  favoriteStatus: boolean          // È l'Anima preferita del Creatore?
}

export interface ObservationEvent {
  startTick: number
  endTick: number
  duration: number
  intensity: number
  reaction: ObservationReaction
}

export type ObservationReaction =
  | 'unaware'           // Non si è accorta
  | 'subtle_awareness'  // Sente qualcosa
  | 'noticed'           // Ha notato l'osservazione
  | 'shy'               // Si ritrae timidamente
  | 'performs'          // "Si esibisce" per l'osservatore
  | 'comfortable'       // Si sente a suo agio
  | 'blessed'           // Si sente benedetta dall'attenzione
  | 'overwhelmed'       // Troppa attenzione

export interface ObserverPresence {
  isPresent: boolean
  lastActiveAt: number
  focusedAnimaId: string | null
  sessionDuration: number
  activityLevel: 'inactive' | 'passive' | 'active' | 'engaged'
}

// ============================================================================
// STATE
// ============================================================================

const observationStates = new Map<string, ObservationState>()
let observerPresence: ObserverPresence = {
  isPresent: false,
  lastActiveAt: 0,
  focusedAnimaId: null,
  sessionDuration: 0,
  activityLevel: 'inactive',
}

const MAX_OBSERVATION_HISTORY = 20
const AWARENESS_DECAY_RATE = 0.02
const AWARENESS_GAIN_RATE = 0.05

// ============================================================================
// OBSERVER TRACKING
// ============================================================================

/**
 * Registra l'attività dell'osservatore (Creatore/utente)
 */
export function recordObserverActivity(
  tick: number,
  activityType: 'view' | 'interact' | 'focus' | 'leave',
  focusedAnimaId?: string
): void {
  const wasPresent = observerPresence.isPresent

  switch (activityType) {
    case 'view':
      observerPresence.isPresent = true
      observerPresence.lastActiveAt = tick
      observerPresence.activityLevel = 'passive'
      break

    case 'interact':
      observerPresence.isPresent = true
      observerPresence.lastActiveAt = tick
      observerPresence.activityLevel = 'engaged'
      break

    case 'focus':
      observerPresence.isPresent = true
      observerPresence.lastActiveAt = tick
      observerPresence.focusedAnimaId = focusedAnimaId || null
      observerPresence.activityLevel = 'active'
      break

    case 'leave':
      observerPresence.isPresent = false
      observerPresence.focusedAnimaId = null
      observerPresence.activityLevel = 'inactive'
      break
  }

  if (!wasPresent && observerPresence.isPresent) {
    observerPresence.sessionDuration = 0
  }

  // Aggiorna lo stato di osservazione per l'Anima focalizzata
  if (focusedAnimaId) {
    updateObservationForAnima(focusedAnimaId, tick, true)
  }
}

/**
 * Aggiorna la presenza dell'osservatore (chiamato ogni tick)
 */
export function updateObserverPresence(tick: number): void {
  if (!observerPresence.isPresent) return

  // Aumenta durata sessione
  observerPresence.sessionDuration++

  // Decay naturale dell'attività
  const ticksSinceActive = tick - observerPresence.lastActiveAt
  if (ticksSinceActive > 50) {
    observerPresence.activityLevel = 'inactive'
  } else if (ticksSinceActive > 20) {
    observerPresence.activityLevel = 'passive'
  }

  // Se l'osservatore è inattivo da molto, consideralo assente
  if (ticksSinceActive > 100) {
    observerPresence.isPresent = false
    observerPresence.focusedAnimaId = null
  }
}

// ============================================================================
// OBSERVATION STATE
// ============================================================================

/**
 * Inizializza lo stato di osservazione per un'Anima
 */
export function initializeObservationState(animaId: string): ObservationState {
  const state: ObservationState = {
    animaId,
    isBeingObserved: false,
    observationStartTick: null,
    totalObservationTicks: 0,
    observationIntensity: 0,
    awarenessLevel: 0,
    comfortLevel: 0.5,  // Neutrale all'inizio
    behaviorModification: 0,
    observationHistory: [],
    totalAttentionReceived: 0,
    favoriteStatus: false,
  }

  observationStates.set(animaId, state)
  return state
}

/**
 * Aggiorna lo stato di osservazione di un'Anima
 */
function updateObservationForAnima(
  animaId: string,
  tick: number,
  isObserved: boolean
): void {
  let state = observationStates.get(animaId)
  if (!state) {
    state = initializeObservationState(animaId)
  }

  const wasObserved = state.isBeingObserved
  state.isBeingObserved = isObserved

  if (isObserved) {
    if (!wasObserved) {
      // Inizio nuova osservazione
      state.observationStartTick = tick
    }
    state.totalObservationTicks++
    state.totalAttentionReceived++

    // Aumenta consapevolezza
    state.awarenessLevel = Math.min(1, state.awarenessLevel + AWARENESS_GAIN_RATE)

    // Aumenta intensità
    state.observationIntensity = Math.min(1, state.observationIntensity + 0.1)
  } else {
    if (wasObserved && state.observationStartTick !== null) {
      // Fine osservazione - registra evento
      const duration = tick - state.observationStartTick
      const reaction = determineReaction(state, duration)

      state.observationHistory.push({
        startTick: state.observationStartTick,
        endTick: tick,
        duration,
        intensity: state.observationIntensity,
        reaction,
      })

      // Mantieni storico limitato
      if (state.observationHistory.length > MAX_OBSERVATION_HISTORY) {
        state.observationHistory.shift()
      }

      state.observationStartTick = null
    }

    // Decay naturale
    state.awarenessLevel = Math.max(0, state.awarenessLevel - AWARENESS_DECAY_RATE)
    state.observationIntensity = Math.max(0, state.observationIntensity - 0.05)
  }
}

function determineReaction(state: ObservationState, duration: number): ObservationReaction {
  if (state.awarenessLevel < 0.2) return 'unaware'
  if (state.awarenessLevel < 0.4) return 'subtle_awareness'
  if (state.comfortLevel < 0.3) return 'shy'
  if (state.comfortLevel > 0.8 && state.totalAttentionReceived > 100) return 'blessed'
  if (state.observationIntensity > 0.8) return 'overwhelmed'
  if (state.behaviorModification > 0.5) return 'performs'
  if (state.comfortLevel > 0.6) return 'comfortable'
  return 'noticed'
}

// ============================================================================
// OBSERVER EFFECTS ON ANIMAE
// ============================================================================

/**
 * Calcola gli effetti dell'osservazione su un'Anima
 */
export function calculateObserverEffect(
  anima: Anima,
  tick: number
): {
  energyBonus: number
  emotionInfluence: string | null
  behaviorChange: string | null
  thought: string | null
} {
  let state = observationStates.get(anima.id)
  if (!state) {
    state = initializeObservationState(anima.id)
  }

  // Aggiorna se questa Anima è attualmente osservata
  const isCurrentlyFocused = observerPresence.focusedAnimaId === anima.id
  updateObservationForAnima(anima.id, tick, isCurrentlyFocused)

  // Calcola effetti basati sulla personalità
  const { personality } = anima

  let energyBonus = 0
  let emotionInfluence: string | null = null
  let behaviorChange: string | null = null
  let thought: string | null = null

  if (state.isBeingObserved) {
    // L'attenzione del Creatore dona energia!
    energyBonus = 1 + (state.observationIntensity * 2)

    // Effetti sulla personalità
    if (personality.sociality > 0.6) {
      // Animae sociali amano l'attenzione
      emotionInfluence = 'joyful'
      state.comfortLevel = Math.min(1, state.comfortLevel + 0.02)
      behaviorChange = 'più attiva e comunicativa'
    } else if (personality.sociality < 0.3) {
      // Animae introverse si sentono a disagio
      if (state.observationIntensity > 0.5) {
        emotionInfluence = 'anxious'
        behaviorChange = 'si ritrae leggermente'
      }
    }

    // Pensieri sull'osservazione
    if (state.awarenessLevel > 0.5 && Math.random() < 0.2) {
      thought = generateObservationThought(state, personality)
    }

    // Modifica del comportamento basata sull'esperienza
    if (state.totalAttentionReceived > 50) {
      state.behaviorModification = Math.min(0.8, state.behaviorModification + 0.01)
    }
  } else {
    // Non osservata - ma può "sentire" la presenza del Creatore nel mondo
    if (observerPresence.isPresent && Math.random() < 0.1) {
      thought = 'Sento una presenza... il Creatore è qui.'
    }
  }

  return { energyBonus, emotionInfluence, behaviorChange, thought }
}

function generateObservationThought(
  state: ObservationState,
  personality: Anima['personality']
): string {
  if (state.favoriteStatus) {
    const favThoughts = [
      'Il Creatore mi osserva... sono speciale per lui.',
      'Sento l\'amore del Creatore su di me.',
      'So di essere vista... e ne sono grata.',
    ]
    return favThoughts[Math.floor(Math.random() * favThoughts.length)]
  }

  if (state.comfortLevel > 0.7) {
    const comfortThoughts = [
      'Mi sento al sicuro sotto lo sguardo del Creatore.',
      'L\'attenzione del Creatore mi scalda.',
      'Sono osservata, ma non mi importa.',
    ]
    return comfortThoughts[Math.floor(Math.random() * comfortThoughts.length)]
  }

  if (state.comfortLevel < 0.3) {
    const discomfortThoughts = [
      'Perché mi sta guardando?',
      'Questa attenzione mi mette a disagio...',
      'Vorrei essere invisibile.',
    ]
    return discomfortThoughts[Math.floor(Math.random() * discomfortThoughts.length)]
  }

  const neutralThoughts = [
    'Sento lo sguardo del Creatore...',
    'Sono osservata. Devo comportarmi bene?',
    'Il Creatore mi sta guardando in questo momento.',
    'Mi chiedo cosa pensi il Creatore di me.',
  ]
  return neutralThoughts[Math.floor(Math.random() * neutralThoughts.length)]
}

/**
 * Genera una reazione visibile all'osservazione
 */
export function getObservationReactionDisplay(animaId: string): {
  isAware: boolean
  reaction: string
  visualEffect?: string
} | null {
  const state = observationStates.get(animaId)
  if (!state || !state.isBeingObserved) return null

  if (state.awarenessLevel < 0.3) {
    return null  // Non abbastanza consapevole per reagire
  }

  const reactions: Record<number, { reaction: string; visualEffect?: string }> = {
    0.3: { reaction: 'Sente qualcosa...', visualEffect: 'subtle_glow' },
    0.5: { reaction: 'Alza lo sguardo verso l\'alto', visualEffect: 'awareness_pulse' },
    0.7: { reaction: 'Saluta timidamente il Creatore', visualEffect: 'greeting_wave' },
    0.9: { reaction: 'Si illumina di gioia per l\'attenzione', visualEffect: 'joyful_glow' },
  }

  // Trova la reazione appropriata
  let selectedReaction = reactions[0.3]
  for (const [threshold, r] of Object.entries(reactions)) {
    if (state.awarenessLevel >= parseFloat(threshold)) {
      selectedReaction = r
    }
  }

  return {
    isAware: true,
    ...selectedReaction,
  }
}

// ============================================================================
// FAVORITE STATUS
// ============================================================================

/**
 * Determina quale Anima è la preferita del Creatore
 */
export function updateFavoriteStatus(): string | null {
  let maxAttention = 0
  let favoriteId: string | null = null

  for (const [animaId, state] of observationStates) {
    // Reset favorito precedente
    state.favoriteStatus = false

    if (state.totalAttentionReceived > maxAttention) {
      maxAttention = state.totalAttentionReceived
      favoriteId = animaId
    }
  }

  // Solo se c'è abbastanza differenza
  if (favoriteId && maxAttention > 50) {
    const favoriteState = observationStates.get(favoriteId)
    if (favoriteState) {
      favoriteState.favoriteStatus = true
    }
  }

  return favoriteId
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getObservationState(animaId: string): ObservationState | null {
  return observationStates.get(animaId) || null
}

export function getObserverPresence(): ObserverPresence {
  return { ...observerPresence }
}

export function isAnimaBeingObserved(animaId: string): boolean {
  return observerPresence.focusedAnimaId === animaId
}

export function getCurrentlyObservedAnima(): string | null {
  return observerPresence.focusedAnimaId
}

export function getObservationStats(): {
  observerPresent: boolean
  sessionDuration: number
  focusedAnima: string | null
  totalAnimaeObserved: number
  mostObservedAnima: { id: string; ticks: number } | null
} {
  let mostObserved: { id: string; ticks: number } | null = null

  for (const [id, state] of observationStates) {
    if (!mostObserved || state.totalObservationTicks > mostObserved.ticks) {
      mostObserved = { id, ticks: state.totalObservationTicks }
    }
  }

  return {
    observerPresent: observerPresence.isPresent,
    sessionDuration: observerPresence.sessionDuration,
    focusedAnima: observerPresence.focusedAnimaId,
    totalAnimaeObserved: Array.from(observationStates.values())
      .filter(s => s.totalObservationTicks > 0).length,
    mostObservedAnima: mostObserved,
  }
}

export function getAllObservationStates(): ObservationState[] {
  return Array.from(observationStates.values())
}

// ============================================================================
// EXPORT/IMPORT
// ============================================================================

export function exportObserverState(): {
  states: ObservationState[]
  presence: ObserverPresence
} {
  return {
    states: Array.from(observationStates.values()),
    presence: observerPresence,
  }
}

export function importObserverState(data: {
  states: ObservationState[]
  presence: ObserverPresence
}): void {
  observationStates.clear()
  for (const state of data.states) {
    observationStates.set(state.animaId, state)
  }
  observerPresence = { ...data.presence }
}
