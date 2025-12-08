/**
 * VAEL - Engine Module
 *
 * Questo modulo esporta tutte le funzionalità del motore di simulazione.
 */

// Types
export * from '../types'

// Constants - Le leggi dell'universo
export * from './constants'

// Utilities
export * from './utils'

// Anima - Le creature
export {
  createPrimordialAnima,
  createChildAnima,
  decideAction,
  executeMove,
  executeRest,
  executeSocialize,
  executeCreate,
  updateBrain,
  ageAnima,
  shouldTranscend,
  transcend,
  addMemory,
  getCognitiveState,
  type AnimaAction,
  type CognitiveModifiers,
} from './Anima'

// World - Il contenitore
export {
  createWorld,
  tick,
  processUserAction,
  serializeWorld,
  deserializeWorld,
  createWorldSnapshot,
} from './World'

// Roles - Sistema ruoli emergenti
export * from './Roles'

// Stimuli - Sistema stimoli utente
export * from './Stimuli'

// Soul Systems - Sistemi che danno "anima" alle Animae
export * from './SoulSystems'

// User Communication - Comunicazione utente-Anima
export * from './UserCommunication'

// Creator Memory - Memoria del Creatore
export * from './CreatorMemory'

// Legacy System - Eredità delle Animae trascese
export * from './LegacySystem'

// Conflict System - Conflitti e riconciliazione
export * from './ConflictSystem'

// Mythology System - Miti e leggende
export * from './MythologySystem'

// Life Purpose - Scopo esistenziale
export * from './LifePurpose'

// Observer Effect - Effetto osservatore
export * from './ObserverEffect'
