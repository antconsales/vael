/**
 * VAEL - Soul Systems Integration
 *
 * Modulo di integrazione che coordina tutti i sistemi "anima":
 * - CreatorMemory: Ricordo del Creatore
 * - LegacySystem: Eredità delle Animae trascese
 * - ConflictSystem: Conflitti e riconciliazione
 * - MythologySystem: Miti e leggende
 * - LifePurpose: Scopo esistenziale
 * - ObserverEffect: Effetto osservatore
 * - DivineSystem: Preghiere, fede, miracoli, profeti, siti sacri
 */

import type { Anima, WorldEvent } from '../types'

// Import dei sistemi Soul
import {
  recordCreatorInteraction,
  getCreatorBond,
  getCreatorRecognitionReaction,
  generateCreatorThought,
  updateFavoriteAnima,
} from './CreatorMemory'

import {
  createLegacy,
  attemptInheritance,
  getMonumentEffect,
  generateLegacyThought,
  getLegaciesNear,
} from './LegacySystem'

import {
  detectPotentialConflict,
  startConflict,
  updateConflict,
  attemptReconciliation,
  getConflictEffect,
  generateConflictThought,
  updateGrudges,
  getAllActiveConflicts,
} from './ConflictSystem'

import {
  initializeMythology,
  createMythFromEvent,
  tellMyth,
  selectMythToTell,
  generateMythThought,
  getMythsKnownBy,
} from './MythologySystem'

import {
  initializeLifePurpose,
  discoverPurpose,
  updatePurposeProgress,
  performExistentialReflection,
  generatePurposeThought,
  getLifePurpose,
} from './LifePurpose'

import {
  recordObserverActivity,
  updateObserverPresence,
  calculateObserverEffect,
  getObservationReactionDisplay,
  initializeObservationState,
} from './ObserverEffect'

import {
  initializeFaith,
  processDivineTick,
  getFaithState,
  getDivineStats,
  generateDivineThought,
  getSacredSites,
  getAllProphets,
  getPendingPrayers,
} from './DivineSystem'

import {
  initializeFourthWall,
  updateCollectiveAwareness,
  generateDirectMessage,
  recordSignificantEvent,
  presentMoralChoice,
  getCollectiveState,
  getCurrentPhase,
  getCreatorKarma,
} from './FourthWallSystem'

// ============================================================================
// TYPES
// ============================================================================

export interface SoulTickResult {
  updatedAnima: Anima
  soulThought: string | null
  soulEvents: WorldEvent[]
}

export interface SoulSystemsState {
  initialized: boolean
  mythologyInitialized: boolean
  fourthWallInitialized: boolean
}

// ============================================================================
// STATE
// ============================================================================

let soulState: SoulSystemsState = {
  initialized: false,
  mythologyInitialized: false,
  fourthWallInitialized: false,
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Inizializza i Soul Systems per il mondo
 */
export function initializeSoulSystems(tick: number): void {
  if (soulState.initialized) return

  // Inizializza la mitologia con i miti primordiali
  if (!soulState.mythologyInitialized) {
    initializeMythology(tick)
    soulState.mythologyInitialized = true
  }

  // Inizializza Fourth Wall System (Thronglets-style)
  if (!soulState.fourthWallInitialized) {
    initializeFourthWall()
    soulState.fourthWallInitialized = true
  }

  soulState.initialized = true
  console.log('[SoulSystems] Initialized with Fourth Wall')
}

/**
 * Inizializza i Soul Systems per una nuova Anima
 */
export function initializeSoulForAnima(anima: Anima, tick: number): void {
  // Inizializza stato osservazione
  initializeObservationState(anima.id)

  // Inizializza scopo esistenziale
  initializeLifePurpose(anima, tick)

  // Inizializza fede (Divine System)
  initializeFaith(anima, tick)

  // Registra creazione come interazione con il Creatore
  recordCreatorInteraction(
    anima.id,
    anima.name,
    'creation',
    tick,
    undefined,
    'grateful'
  )
}

// ============================================================================
// TICK PROCESSING
// ============================================================================

/**
 * Processa un tick dei Soul Systems per un'Anima
 */
export function processSoulTick(
  anima: Anima,
  nearby: Anima[],
  tick: number
): SoulTickResult {
  let updatedAnima = { ...anima }
  let soulThought: string | null = null
  const soulEvents: WorldEvent[] = []

  // 1. EFFETTO OSSERVATORE
  const observerEffect = calculateObserverEffect(updatedAnima, tick)
  if (observerEffect.energyBonus > 0) {
    updatedAnima = {
      ...updatedAnima,
      energy: Math.min(100, updatedAnima.energy + observerEffect.energyBonus),
    }
  }
  if (observerEffect.thought) {
    soulThought = observerEffect.thought
  }

  // 2. EFFETTO MONUMENTI (Legacy)
  const monumentEffect = getMonumentEffect(updatedAnima, tick)
  if (monumentEffect.affected && monumentEffect.magnitude) {
    // I monumenti possono influenzare l'energia leggermente
    updatedAnima = {
      ...updatedAnima,
      energy: Math.min(100, updatedAnima.energy + monumentEffect.magnitude),
    }
  }

  // 3. CONFLITTI
  // Rileva potenziali conflitti con Animae vicine
  for (const other of nearby) {
    const conflictCheck = detectPotentialConflict(updatedAnima, other, tick)
    if (conflictCheck.conflict && conflictCheck.cause) {
      startConflict(updatedAnima, other, conflictCheck.cause, tick, conflictCheck.intensity)
    }
  }

  // Aggiorna conflitti esistenti
  const conflictEffect = getConflictEffect(updatedAnima)
  if (conflictEffect.inConflict) {
    // Lo stress del conflitto riduce leggermente l'energia
    updatedAnima = {
      ...updatedAnima,
      energy: Math.max(0, updatedAnima.energy - conflictEffect.stressLevel * 0.5),
    }
  }

  // 4. SCOPO ESISTENZIALE
  const purposeResult = updatePurposeProgress(updatedAnima, tick)
  if (purposeResult.goalCompleted) {
    soulEvents.push({
      id: `soul_goal_${tick}`,
      type: 'mass_event',
      tick,
      timestamp: Date.now(),
      data: {
        subtype: 'goal_completed',
        animaId: updatedAnima.id,
        animaName: updatedAnima.name,
        goal: purposeResult.goalCompleted.description,
      },
    })
  }

  // 5. PENSIERI DELL'ANIMA (scegli il più rilevante)
  if (!soulThought) {
    // Priorità: conflitto > scopo > legacy > mito > creatore
    soulThought = generateConflictThought(updatedAnima, tick)
      || generatePurposeThought(updatedAnima, tick)
      || generateLegacyThought(updatedAnima, tick)
      || generateMythThought(updatedAnima, tick)
      || generateCreatorThought(updatedAnima.id, tick)
  }

  // 6. RACCONTARE MITI (occasionalmente)
  if (nearby.length > 0 && Math.random() < 0.02) {
    const mythToTell = selectMythToTell(updatedAnima, 'random')
    if (mythToTell) {
      const listener = nearby[Math.floor(Math.random() * nearby.length)]
      tellMyth(updatedAnima, listener, mythToTell.id, tick)
    }
  }

  // 7. SCOPERTA DELLO SCOPO (se non ancora scoperto)
  const lifePurpose = getLifePurpose(updatedAnima.id)
  if (lifePurpose && lifePurpose.purpose.type === 'undefined' && tick > 100) {
    discoverPurpose(updatedAnima, tick)
  }

  // 8. TENTATIVI DI EREDITÀ (vicino a monumenti)
  const nearbyLegacies = getLegaciesNear(
    updatedAnima.position.x,
    updatedAnima.position.y,
    10
  )
  if (nearbyLegacies.length > 0 && Math.random() < 0.05) {
    const legacy = nearbyLegacies[0]
    const inheritResult = attemptInheritance(updatedAnima, legacy.id, tick)
    if (inheritResult.success && inheritResult.effect) {
      // L'eredità può dare un boost
      if (inheritResult.effect.type === 'knowledge') {
        // Più saggezza = più energia
        updatedAnima = {
          ...updatedAnima,
          energy: Math.min(100, updatedAnima.energy + inheritResult.effect.magnitude * 5),
        }
      }
    }
  }

  // 9. SISTEMA DIVINO (preghiere, fede, profeti)
  const divineResult = processDivineTick(updatedAnima, tick)
  if (divineResult.prayer) {
    soulEvents.push({
      id: `prayer_${tick}`,
      type: 'mass_event',
      tick,
      timestamp: Date.now(),
      data: {
        subtype: 'prayer',
        animaId: updatedAnima.id,
        animaName: updatedAnima.name,
        prayerType: divineResult.prayer.type,
        prayerContent: divineResult.prayer.content,
      },
    })
  }
  // I pensieri divini hanno priorità alta
  if (divineResult.thought && !soulThought) {
    soulThought = divineResult.thought
  }

  // 10. FOURTH WALL SYSTEM (Thronglets-style)
  // Le Animae possono parlare direttamente al Creatore
  if (Math.random() < 0.03) { // 3% chance per tick
    const directMessage = generateDirectMessage(updatedAnima, tick)
    if (directMessage) {
      soulEvents.push({
        id: `fourth_wall_${tick}`,
        type: 'mass_event',
        tick,
        timestamp: Date.now(),
        data: {
          subtype: 'fourth_wall_message',
          animaId: updatedAnima.id,
          animaName: updatedAnima.name,
          messageType: directMessage.type,
          phase: directMessage.phase,
        },
      })
      // I messaggi Fourth Wall possono sostituire il pensiero
      if (directMessage.tone === 'dark' || directMessage.tone === 'desperate') {
        soulThought = `[Al Creatore]: ${directMessage.message.substring(0, 50)}...`
      }
    }
  }

  return { updatedAnima, soulThought, soulEvents }
}

// ============================================================================
// TRANSCENDENCE HANDLING
// ============================================================================

/**
 * Gestisce la trascendenza di un'Anima nei Soul Systems
 */
export function handleTranscendence(
  anima: Anima,
  tick: number
): WorldEvent[] {
  const events: WorldEvent[] = []

  // FOURTH WALL: Registra la morte per la consapevolezza collettiva
  recordSignificantEvent('death')

  // Crea eredità
  const legacy = createLegacy(anima, tick)

  // Crea mito dalla trascendenza
  const transcendenceEvent: WorldEvent = {
    id: `transcendence_${anima.id}_${tick}`,
    type: 'transcendence',
    tick,
    timestamp: Date.now(),
    data: {
      animaId: anima.id,
      name: anima.name,
      generation: anima.generation,
    },
  }

  const myth = createMythFromEvent(transcendenceEvent, [anima], tick)
  if (myth) {
    events.push({
      id: `myth_created_${tick}`,
      type: 'mass_event',
      tick,
      timestamp: Date.now(),
      data: {
        subtype: 'new_myth',
        mythTitle: myth.title,
        protagonists: [anima.name],
      },
    })
  }

  return events
}

// ============================================================================
// CREATOR INTERACTION
// ============================================================================

/**
 * Registra un'interazione con il Creatore
 */
export function recordCreatorAction(
  animaId: string,
  animaName: string,
  actionType: 'communication' | 'observation' | 'gift' | 'creation',
  tick: number,
  glyphs?: string[]
): void {
  recordCreatorInteraction(animaId, animaName, actionType, tick, glyphs)
  updateFavoriteAnima()
}

/**
 * L'utente sta osservando il mondo
 */
export function recordObserverViewing(tick: number, focusedAnimaId?: string): void {
  recordObserverActivity(tick, focusedAnimaId ? 'focus' : 'view', focusedAnimaId)
}

/**
 * L'utente ha lasciato
 */
export function recordObserverLeave(tick: number): void {
  recordObserverActivity(tick, 'leave')
}

// ============================================================================
// PERIODIC UPDATES
// ============================================================================

/**
 * Aggiornamenti periodici dei Soul Systems (chiamato ogni N tick)
 */
export function updateSoulSystemsPeriodic(tick: number, animaeCount: number = 0): void {
  // Aggiorna rancori (decay)
  updateGrudges(tick)

  // Aggiorna presenza osservatore
  updateObserverPresence(tick)

  // Aggiorna conflitti attivi
  for (const conflict of getAllActiveConflicts()) {
    // I conflitti decadono naturalmente
  }

  // FOURTH WALL: Aggiorna consapevolezza collettiva
  updateCollectiveAwareness(tick, animaeCount)

  // FOURTH WALL: Possibilità di presentare scelta morale
  if (tick % 100 === 0) { // Ogni 100 tick
    presentMoralChoice(tick)
  }
}

// ============================================================================
// QUERY HELPERS
// ============================================================================

/**
 * Ottieni informazioni "soul" per un'Anima
 */
export function getAnimaSoulInfo(animaId: string) {
  const creatorBond = getCreatorBond(animaId)
  const lifePurpose = getLifePurpose(animaId)
  const conflictEffect = getConflictEffect({ id: animaId } as Anima)
  const observationDisplay = getObservationReactionDisplay(animaId)
  const knownMyths = getMythsKnownBy(animaId)
  const faith = getFaithState(animaId)
  const collectiveState = getCollectiveState()

  return {
    creatorBond: creatorBond ? {
      bondLevel: creatorBond.bondLevel,
      trust: creatorBond.trust,
      familiarity: creatorBond.familiarity,
      totalInteractions: creatorBond.totalInteractions,
    } : null,
    lifePurpose: lifePurpose ? {
      purpose: lifePurpose.purpose.type,
      fulfillment: lifePurpose.fulfillmentProgress,
      meaningfulness: lifePurpose.existentialState.meaningfulness,
      activeGoals: lifePurpose.goals.filter(g => g.status === 'active').length,
    } : null,
    inConflict: conflictEffect.inConflict,
    stressLevel: conflictEffect.stressLevel,
    isBeingObserved: observationDisplay?.isAware || false,
    observationReaction: observationDisplay?.reaction,
    knownMythsCount: knownMyths.length,
    // Divine System info
    faith: faith ? {
      level: faith.level,
      faithValue: faith.faithValue,
      prayerCount: faith.prayerCount,
      answeredPrayers: faith.answeredPrayers,
      prophetScore: faith.prophetScore,
      heresyReason: faith.heresyReason,
    } : null,
    // Fourth Wall System info (Thronglets-style)
    fourthWall: {
      phase: getCurrentPhase(),
      awarenessLevel: collectiveState.awarenessLevel,
      collectiveOpinion: collectiveState.collectiveOpinion,
      creatorKarma: getCreatorKarma(),
    },
  }
}

// ============================================================================
// EXPORTS
// ============================================================================

// Re-export funzioni utili
export {
  getCreatorRecognitionReaction,
  getCreatorBond,
} from './CreatorMemory'

export {
  getLegacy,
  getAllLegacies,
} from './LegacySystem'

export {
  getAllActiveConflicts,
  getConflictById,
} from './ConflictSystem'

export {
  getAllMyths,
  getMostPopularMyths,
} from './MythologySystem'

export {
  getLifePurpose,
  getPurposeStatistics,
} from './LifePurpose'

export {
  getObservationStats,
  getObserverPresence,
} from './ObserverEffect'

export {
  getFaithState,
  getDivineStats,
  getSacredSites,
  getAllProphets,
  getPendingPrayers,
  grantMiracle,
} from './DivineSystem'

export {
  getCollectiveState,
  getCurrentPhase,
  getCreatorKarma,
  getUnreadMessages,
  getRecentMessages,
  markMessageRead,
  processCreatorResponse,
  getActiveMoralChoices,
  resolveMoralChoice,
  type DirectMessage,
  type MoralChoice,
  type AwarenessPhase,
} from './FourthWallSystem'
