/**
 * VAEL - Visual Module
 *
 * Esporta tutti i sistemi visivi per il rendering del mondo.
 */

// Visual Signatures - Identità unica delle Animae
export {
  generateVisualSignature,
  hslToString,
  lerpColor,
  calculatePulseValue,
  calculateOrbitPositions,
  type VisualSignature,
  type HSLColor,
  type GlowPattern,
  type PulsePattern,
  type OrbitPattern,
  type AuraPattern,
  type VoiceSignature,
} from './VisualSignature'

// Environment Effects - Correnti, campi, onde
export {
  createEnvironmentState,
  updateEnvironment,
  createWave,
  calculateCurrentInfluence,
  getFieldAtPosition,
  getCurrentRenderData,
  type EnvironmentState,
  type Current,
  type EnergyField,
  type Wave,
} from './EnvironmentEffects'

// Cosmic Events - Eventi spettacolari
export {
  createCosmicEventManager,
  updateCosmicEvents,
  triggerCosmicEvent,
  getEventRenderInstructions,
  type CosmicEventManager,
  type CosmicEvent,
  type CosmicEventType,
  type RenderInstruction,
} from './CosmicEvents'
