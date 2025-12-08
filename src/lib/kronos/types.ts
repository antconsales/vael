/**
 * KRONOS - Type Definitions
 *
 * Types for the AI Director system.
 */

import { AnimaId, Vector2D, BiomeType, AppendageType } from '../types'

// ============================================================================
// EVENT TYPES - What Kronos can detect
// ============================================================================

export type KronosEventType =
  // Life events
  | 'birth'                 // New Anima born
  | 'transcendence'         // Anima dies/transcends
  | 'near_death'            // Anima almost died
  | 'first_of_kind'         // First Anima with specific trait

  // Evolution events
  | 'new_appendage'         // Anima evolved new appendage
  | 'rare_mutation'         // Rare mutation appeared
  | 'exotic_sense'          // Exotic sense evolved
  | 'species_divergence'    // Clear split in population

  // Social events
  | 'bond_formed'           // New relationship
  | 'family_reunion'        // Relatives meet after long time
  | 'first_contact'         // Two very different Animae meet
  | 'mass_gathering'        // Many Animae in one place

  // Environmental events
  | 'migration'             // Group moving to new area
  | 'biome_colonization'    // First Anima in a biome
  | 'resource_discovery'    // Finding rich resource area

  // Historical events
  | 'era_change'            // World era changed
  | 'population_milestone'  // Population hit milestone
  | 'generation_record'     // New max generation
  | 'extinction_threat'     // Population critically low

  // Viewer events
  | 'viewer_gift'           // Viewer donated energy
  | 'viewer_spawn'          // Viewer created Anima
  | 'adopted_anima_event'   // Something happened to adopted Anima

// ============================================================================
// DETECTED EVENT
// ============================================================================

export interface KronosEvent {
  /** Unique event ID */
  id: string
  /** Type of event */
  type: KronosEventType
  /** When it happened (tick) */
  tick: number
  /** Timestamp */
  timestamp: number
  /** Importance score (0-100) */
  importance: number
  /** Location of event */
  location: Vector2D
  /** Primary subject(s) */
  subjects: AnimaId[]
  /** Additional context data */
  data: Record<string, unknown>
  /** Has this been narrated? */
  narrated: boolean
  /** Has this been shown on camera? */
  shown: boolean
}

// ============================================================================
// CAMERA STATE
// ============================================================================

export interface CameraState {
  /** Current center position */
  position: Vector2D
  /** Current zoom level (1 = normal, 0.5 = zoomed out, 2 = zoomed in) */
  zoom: number
  /** Target position (for smooth movement) */
  targetPosition: Vector2D
  /** Target zoom */
  targetZoom: number
  /** Currently tracking this Anima */
  trackingAnimaId: AnimaId | null
  /** Camera mode */
  mode: CameraMode
  /** Time in current mode (ticks) */
  modeTime: number
}

export type CameraMode =
  | 'overview'      // Wide shot of entire world
  | 'tracking'      // Following specific Anima
  | 'event'         // Focused on recent event
  | 'exploration'   // Slowly panning around
  | 'dramatic'      // Close-up on dramatic moment
  | 'comparison'    // Split screen (future)

// ============================================================================
// NARRATIVE STATE
// ============================================================================

export interface NarrativeState {
  /** Currently displayed text */
  currentText: string
  /** Text queue */
  textQueue: NarrativeSegment[]
  /** Voice currently playing */
  voicePlaying: boolean
  /** Current narrative arc */
  currentArc: NarrativeArc | null
  /** Animae we're currently "following" in the story */
  protagonists: AnimaId[]
  /** Recent narrative history */
  history: NarrativeSegment[]
}

export interface NarrativeSegment {
  /** Unique ID */
  id: string
  /** The narrative text */
  text: string
  /** Duration to display (seconds) */
  duration: number
  /** Emotion/tone of the segment */
  tone: NarrativeTone
  /** Related event (if any) */
  eventId: string | null
  /** Priority (higher = show first) */
  priority: number
  /** Timestamp created */
  timestamp: number
}

export type NarrativeTone =
  | 'neutral'       // Standard observation
  | 'wonder'        // Amazement at discovery
  | 'tension'       // Dramatic moment
  | 'joy'           // Happy event
  | 'sorrow'        // Sad event
  | 'mystery'       // Unknown/exotic
  | 'epic'          // Grand historical moment
  | 'intimate'      // Close personal moment

export interface NarrativeArc {
  /** Arc ID */
  id: string
  /** Arc title */
  title: string
  /** Main subject(s) */
  subjects: AnimaId[]
  /** Arc type */
  type: ArcType
  /** When arc started */
  startTick: number
  /** Segments in this arc */
  segments: NarrativeSegment[]
  /** Is arc complete? */
  complete: boolean
}

export type ArcType =
  | 'life_story'        // Following one Anima's life
  | 'evolution'         // Tracking evolutionary change
  | 'relationship'      // Two Animae's relationship
  | 'migration'         // Journey to new land
  | 'survival'          // Struggle against odds
  | 'discovery'         // Finding something new
  | 'era_chronicle'     // Documenting an era

// ============================================================================
// PROTAGONIST TRACKING
// ============================================================================

export interface Protagonist {
  /** Anima ID */
  animaId: AnimaId
  /** Why they're interesting */
  interestReason: string
  /** Interest score (0-100) */
  interestScore: number
  /** When we started tracking */
  trackedSince: number
  /** Key events in their story */
  keyEvents: string[]
  /** Their "role" in the narrative */
  role: ProtagonistRole
}

export type ProtagonistRole =
  | 'pioneer'       // First to do something
  | 'elder'         // Ancient, wise
  | 'youth'         // Young with potential
  | 'survivor'      // Overcame hardship
  | 'connector'     // Links different groups
  | 'anomaly'       // Strange/unique
  | 'legend'        // Historical importance

// ============================================================================
// DIRECTOR STATE
// ============================================================================

export interface DirectorState {
  /** Event detection state */
  events: KronosEvent[]
  /** Camera state */
  camera: CameraState
  /** Narrative state */
  narrative: NarrativeState
  /** Tracked protagonists */
  protagonists: Protagonist[]
  /** World memory (key historical facts) */
  worldMemory: WorldMemory
  /** Director mode */
  mode: DirectorMode
  /** Last update tick */
  lastUpdateTick: number
}

export type DirectorMode =
  | 'automatic'     // Full AI control
  | 'guided'        // AI with viewer hints
  | 'manual'        // User controlled camera
  | 'meditation'    // Slow, ambient, no narration

// ============================================================================
// WORLD MEMORY
// ============================================================================

export interface WorldMemory {
  /** First Anima ever */
  firstAnima: { id: AnimaId; name: string; tick: number } | null
  /** First Anima with each appendage type */
  firstWithAppendage: Record<AppendageType, { id: AnimaId; name: string; tick: number } | null>
  /** First Anima in each biome */
  firstInBiome: Record<BiomeType, { id: AnimaId; name: string; tick: number } | null>
  /** Era history */
  eras: { era: number; name: string; startTick: number; endTick: number | null }[]
  /** Population records */
  populationRecords: {
    maxPopulation: { value: number; tick: number }
    minPopulation: { value: number; tick: number }
    maxGeneration: { value: number; tick: number }
  }
  /** Notable deaths */
  legendaryAnimae: { id: AnimaId; name: string; reason: string; tick: number }[]
  /** Major events */
  majorEvents: { type: string; description: string; tick: number }[]
}

// ============================================================================
// NARRATIVE TEMPLATES
// ============================================================================

export interface NarrativeTemplate {
  /** Template ID */
  id: string
  /** Event type this template handles */
  eventType: KronosEventType
  /** Tone of the template */
  tone: NarrativeTone
  /** Template text with placeholders */
  template: string
  /** Required data fields */
  requiredFields: string[]
  /** Priority for this template */
  priority: number
}
