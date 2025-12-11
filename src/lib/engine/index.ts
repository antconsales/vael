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

// Spatial Hash - Ottimizzazione query spaziali O(1)
export { SpatialHashGrid, getSpatialGrid, rebuildSpatialGrid } from './SpatialHash'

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

// Divine System - Sistema divino (preghiere, fede, miracoli, profeti)
export * from './DivineSystem'

// Fourth Wall System - Thronglets-inspired (Animae parlano al Creatore)
export * from './FourthWallSystem'

// NEAT Evolution - Evoluzione topologia neurale COMPLETAMENTE EMERGENTE
// Nota: NEATGenome ed EmergentState sono già esportati da types
export {
  // Creazione genoma
  createMinimalGenome,
  createEmergentState,
  // Forward pass
  forwardNEAT,
  selectActionFromNEAT,
  // Decodifica outputs (nuovo sistema emergente!)
  decodeNEATOutputs,
  interpretNEATDecision,
  // Encoding inputs (nuovo sistema emergente!)
  encodeAnimaForNEAT,
  // Sensi evoluti
  createDefaultSenses,
  // Evoluzione
  crossover,
  mutateStructure,
  mutateWeights,
  calculateCompatibilityDistance,
  speciate,
  evolvePopulation,
  // Statistiche
  getNEATStatistics,
  NEAT_INPUT_LABELS,
  NEAT_OUTPUT_LABELS,
  // Types
  type NodeType,
  type NodeGene,
  type ConnectionGene,
  type Species,
  type NEATConfig,
  type EmergentState,
  type NearbyAnimaInfo,
  type NEATDecision,
  type EvolvedSenses,
} from './NEATEvolution'

// Sensory System - Sistema sensoriale evoluto (tatto, olfatto, feromoni)
export {
  SensorySystem,
  PheromoneGrid,
  sensorySystem,
  getBiomeAtPosition,
  applySensoryModifiers,
  type Position as SensoryPosition,
  type PheromoneType,
  type PheromoneDeposit,
  type PerceivableResource,
  type NearbyAnima,
  type BiomeType,
} from './SensorySystem'

// Tool System - Strumenti, Crafting, Artefatti
export {
  // Inventory management
  createInventory,
  inheritInventory,
  addMaterial,
  removeMaterial,
  // Harvesting
  harvest,
  // Crafting
  canCraft,
  craftTool,
  craftArtifact,
  // Tool usage
  useTool,
  repairTool,
  // Artifact system
  updateArtifact,
  getArtifactEffectsAt,
  // Recipes
  getAvailableRecipes,
  learnRecipe,
  RECIPES,
  // Types (also exported from types/index.ts)
  type Tool,
  type Artifact,
  type ArtifactType,
  type ToolType,
  type ArtifactEffect,
  type ArtifactVisualStyle,
  type Inventory,
  type Recipe,
} from './ToolSystem'

// World Resonance - Frequenza del mondo
export {
  createWorldResonanceState,
  updateWorldResonance,
  generateSonicSignature,
  calculateCollectiveHarmony,
  type WorldResonanceState,
  type WorldResonanceInput,
  type ResonanceMood,
  type SonicSignature,
} from './WorldResonance'

// Semantic Zoom - Camera AI e pattern detection
export {
  createCameraState,
  updateCamera,
  detectPatterns,
  getCameraViewBounds,
  type CameraState,
  type CameraInterest,
  type DetectedPattern,
  type CameraTarget,
  type ZoomLevel,
} from '../visual/SemanticZoom'

// Dream Consolidation - Sistema sogni e consolidamento memoria
export {
  createDreamState,
  inheritDreamState,
  enterSleep,
  exitSleep,
  advanceSleepPhase,
  processDreamTick,
  consolidateMemories,
  generateDream,
  accessSemanticMemory,
  recallRelevantMemories,
  getDreamModifiers,
  createDreamMemory,
  type DreamState,
  type SleepPhase,
  type Dream,
  type SemanticMemory,
  type ExtractedPattern,
} from './DreamConsolidation'

// Animation Controller - Movimento arti ed espressioni
export {
  createAnimationState,
  updateAnimationState,
  extractAnimationFromNEAT,
  interpolatePoses,
  generateRandomPose,
  getAnimationDescription,
  type AnimationConfig,
  type AnimationInput,
  type LimbAnimationParams,
} from './AnimationController'

// Voice Evolution - Sistema vocale evolutivo
export {
  createPrimordialVoice,
  inheritVoice,
  mutateVoice,
  evolveVoiceFromAppendages,
  evolveVoiceWithAge,
  generateVoiceFromNEAT,
  generateVoiceEmission,
  modulateVoiceRealtime,
  calculateRegionalDialect,
  applyDialectInfluence,
  canSingTogether,
  generateCollectiveSong,
  getVoiceDescription,
  calculateVoiceSimilarity,
  type VoiceEvolutionConfig,
  type VoiceModulation,
  type RegionalDialect,
  type VoiceEmission,
} from './VoiceEvolution'

// Infinite World - Espansione procedurale del mondo
export {
  determineBiome,
  generateBiomeGrid,
  checkExpansionNeeded,
  expandWorld,
  generateGeologicalEvent,
  applyGeologicalEvent,
  evolveBiomes,
  getRegionDescription,
  findNearestIsland,
  type ExpansionEvent,
  type GeologicalEvent,
  type BiomeGenerator,
  type WorldExpansionConfig,
} from './InfiniteWorld'
