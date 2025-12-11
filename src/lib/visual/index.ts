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

// Pseudo-3D Rendering - Depth, parallax, perspective
export {
  // Config
  DEFAULT_PSEUDO3D_CONFIG,
  type Pseudo3DConfig,

  // Types
  type RenderLayer,
  type RenderEntity,
  type Camera3D,
  type Pseudo3DFrame,
  type AnimaRenderData3D,

  // Core functions
  normalizeDepth3D,
  getPerspectiveScale,
  getParallaxFactor,
  calculateFogFactor,
  calculateScreenPosition,
  calculateShadow,

  // Layer management
  getLayerIndex,
  createEmptyLayers,

  // Main processor
  processEntitiesTo3D,

  // Camera utilities
  createCamera3D,
  updateCamera3D,
  focusCameraOn,
  setCameraHeight,

  // Shader integration
  entityToShaderData,
  prepareRenderBatch,
} from './Pseudo3D'
