/**
 * KRONOS - The Director
 *
 * The main AI Director that orchestrates event detection, camera control,
 * and narrative generation. Kronos creates a documentary experience
 * of the VAEL universe without affecting the simulation.
 *
 * PURE OBSERVATION - No interference with the ecosystem.
 */

import { World, WorldEvent, Anima, AnimaId } from '../types'
import {
  DirectorState,
  DirectorMode,
  KronosEvent,
  WorldMemory,
  CameraState,
  NarrativeState,
  Protagonist,
  ProtagonistRole,
  NarrativeSegment,
  ArcType,
} from './types'
import { EventDetector, createEventDetector } from './EventDetector'
import { CameraController, createCameraController } from './CameraController'
import { NarrativeEngine, createNarrativeEngine } from './NarrativeEngine'

// ============================================================================
// DIRECTOR CONFIGURATION
// ============================================================================

const DIRECTOR_CONFIG = {
  // How often to generate ambient narration (in ticks)
  AMBIENT_NARRATION_INTERVAL: 600, // Every 10 seconds at 60fps

  // Minimum importance to auto-focus on an event
  AUTO_FOCUS_THRESHOLD: 50,

  // How long to focus on an event before moving on
  EVENT_FOCUS_DURATION: 180, // 3 seconds

  // Protagonist interest thresholds
  PROTAGONIST_MIN_INTEREST: 30,
  PROTAGONIST_MAX_COUNT: 5,

  // Camera mode probabilities for exploration
  EXPLORATION_WEIGHTS: {
    overview: 0.2,
    tracking: 0.4,
    exploration: 0.3,
    event: 0.1,
  },
}

// ============================================================================
// DIRECTOR CLASS
// ============================================================================

export class Director {
  private eventDetector: EventDetector
  private cameraController: CameraController
  private narrativeEngine: NarrativeEngine

  private mode: DirectorMode = 'automatic'
  private lastUpdateTick: number = 0
  private lastAmbientTick: number = 0
  private eventFocusTick: number = 0
  private protagonists: Protagonist[] = []

  constructor(worldWidth: number, worldHeight: number) {
    this.eventDetector = createEventDetector()
    this.cameraController = createCameraController(worldWidth, worldHeight)
    this.narrativeEngine = createNarrativeEngine()
  }

  /**
   * Main update loop - called every tick.
   */
  update(world: World, worldEvents: WorldEvent[]): DirectorOutput {
    const tick = world.time.tick
    this.lastUpdateTick = tick

    // 1. Detect events
    const kronosEvents = this.eventDetector.detectEvents(world, worldEvents)

    // 2. Process significant events
    const significantEvent = this.processEvents(kronosEvents, world)

    // 3. Update camera
    this.updateCamera(world, significantEvent)

    // 4. Generate narration
    const narration = this.updateNarration(world, significantEvent, tick)

    // 5. Update protagonists
    this.updateProtagonists(world)

    return {
      cameraState: this.cameraController.getState(),
      narrativeState: this.narrativeEngine.getState(),
      currentNarration: narration,
      detectedEvents: kronosEvents,
      protagonists: [...this.protagonists],
      mode: this.mode,
    }
  }

  /**
   * Get current director state.
   */
  getState(): DirectorState {
    return {
      events: this.eventDetector.getEventsByImportance(20),
      camera: this.cameraController.getState(),
      narrative: this.narrativeEngine.getState(),
      protagonists: [...this.protagonists],
      worldMemory: this.getMemory(),
      mode: this.mode,
      lastUpdateTick: this.lastUpdateTick,
    }
  }

  /**
   * Get world memory (history).
   */
  getMemory(): WorldMemory {
    return (this.eventDetector as any).memory
  }

  /**
   * Switch director mode.
   */
  setMode(mode: DirectorMode): void {
    this.mode = mode
  }

  /**
   * Manually focus on an Anima (for adoption feature).
   */
  focusOnAnima(animaId: AnimaId, world: World): void {
    const anima = world.animae.find(a => a.id === animaId)
    if (anima) {
      this.cameraController.trackAnima(animaId, anima)

      // Add as protagonist if not already
      if (!this.protagonists.find(p => p.animaId === animaId)) {
        this.narrativeEngine.addProtagonist(anima, 'Viewer interest', 'anomaly')
        this.protagonists.push({
          animaId,
          interestReason: 'Adopted by viewer',
          interestScore: 100,
          trackedSince: Date.now(),
          keyEvents: [],
          role: 'anomaly',
        })
      }
    }
  }

  /**
   * Return to automatic control.
   */
  releaseControl(): void {
    this.cameraController.stopTracking()
  }

  /**
   * Start a narrative arc about an Anima.
   */
  startStoryArc(animaId: AnimaId, arcType: ArcType, world: World): void {
    const anima = world.animae.find(a => a.id === animaId)
    if (anima) {
      this.narrativeEngine.startArc(anima, arcType, world)
      this.cameraController.trackAnima(animaId, anima)
    }
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private processEvents(events: KronosEvent[], world: World): KronosEvent | null {
    if (events.length === 0) return null

    // Find most significant unshown event
    const significantEvents = events
      .filter(e => !e.shown && e.importance >= DIRECTOR_CONFIG.AUTO_FOCUS_THRESHOLD)
      .sort((a, b) => b.importance - a.importance)

    if (significantEvents.length === 0) return null

    const topEvent = significantEvents[0]
    topEvent.shown = true

    return topEvent
  }

  private updateCamera(world: World, event: KronosEvent | null): void {
    // Update camera physics
    this.cameraController.update(world)

    // In manual mode, don't auto-control
    if (this.mode === 'manual') return

    // If we're currently focused on an event, check duration
    if (this.eventFocusTick > 0) {
      const focusDuration = this.lastUpdateTick - this.eventFocusTick
      if (focusDuration < DIRECTOR_CONFIG.EVENT_FOCUS_DURATION) {
        return // Still focusing on previous event
      }
      this.eventFocusTick = 0
    }

    // Focus on new significant event
    if (event && this.mode === 'automatic') {
      this.cameraController.focusOnEvent(event)
      this.eventFocusTick = this.lastUpdateTick
      return
    }

    // Check if current mode should change
    if (this.cameraController.shouldSwitchMode()) {
      this.selectNextCameraMode(world)
    }
  }

  private selectNextCameraMode(world: World): void {
    // Weighted random selection
    const rand = Math.random()
    let cumulative = 0

    for (const [mode, weight] of Object.entries(DIRECTOR_CONFIG.EXPLORATION_WEIGHTS)) {
      cumulative += weight
      if (rand <= cumulative) {
        switch (mode) {
          case 'overview':
            this.cameraController.showOverview()
            break
          case 'tracking':
            this.selectAnimaToTrack(world)
            break
          case 'exploration':
            this.cameraController.startExploration()
            break
          case 'event':
            // Focus on recent important event
            const events = this.eventDetector.getEventsByImportance(5)
            if (events.length > 0) {
              this.cameraController.focusOnEvent(events[0])
            } else {
              this.cameraController.showOverview()
            }
            break
        }
        return
      }
    }

    // Fallback
    this.cameraController.showOverview()
  }

  private selectAnimaToTrack(world: World): void {
    // Prefer protagonists
    if (this.protagonists.length > 0) {
      const protagonist = this.protagonists[Math.floor(Math.random() * this.protagonists.length)]
      const anima = world.animae.find(a => a.id === protagonist.animaId)
      if (anima) {
        this.cameraController.trackAnima(protagonist.animaId, anima)
        return
      }
    }

    // Otherwise pick an interesting random Anima
    if (world.animae.length > 0) {
      // Prefer higher generation or unusual Animae
      const sorted = [...world.animae].sort((a, b) => {
        const scoreA = a.generation * 10 + (a.body?.appendages?.length || 0) * 5
        const scoreB = b.generation * 10 + (b.body?.appendages?.length || 0) * 5
        return scoreB - scoreA
      })

      const topCandidates = sorted.slice(0, Math.min(5, sorted.length))
      const selected = topCandidates[Math.floor(Math.random() * topCandidates.length)]

      this.cameraController.trackAnima(selected.id, selected)
    }
  }

  private updateNarration(
    world: World,
    event: KronosEvent | null,
    tick: number
  ): NarrativeSegment | null {
    // In meditation mode, no narration
    if (this.mode === 'meditation') return null

    // Generate narration for significant events
    if (event) {
      const segment = this.narrativeEngine.generateForEvent(
        event,
        world,
        this.getMemory()
      )
      this.narrativeEngine.queueSegment(segment)
      this.eventDetector.markAsNarrated(event.id)
    }

    // Periodic ambient narration
    if (tick - this.lastAmbientTick >= DIRECTOR_CONFIG.AMBIENT_NARRATION_INTERVAL) {
      const ambient = this.narrativeEngine.generateAmbient(world, this.getMemory())
      this.narrativeEngine.queueSegment(ambient)
      this.lastAmbientTick = tick
    }

    // Return next segment to display
    return this.narrativeEngine.getNextSegment()
  }

  private updateProtagonists(world: World): void {
    // Remove dead protagonists
    this.protagonists = this.protagonists.filter(p => {
      const anima = world.animae.find(a => a.id === p.animaId)
      return anima && anima.transcendedAtTick === null
    })

    // Decay interest over time
    for (const p of this.protagonists) {
      p.interestScore -= 0.01
    }

    // Remove low-interest protagonists (except adopted ones)
    this.protagonists = this.protagonists.filter(p =>
      p.interestScore >= DIRECTOR_CONFIG.PROTAGONIST_MIN_INTEREST ||
      p.role === 'anomaly' // Keep adopted ones
    )

    // Auto-discover interesting Animae
    if (this.protagonists.length < DIRECTOR_CONFIG.PROTAGONIST_MAX_COUNT) {
      const candidate = this.findInterestingAnima(world)
      if (candidate) {
        const role = this.determineRole(candidate, world)
        this.protagonists.push({
          animaId: candidate.id,
          interestReason: `Auto-discovered: ${role}`,
          interestScore: 50,
          trackedSince: Date.now(),
          keyEvents: [],
          role,
        })
        this.narrativeEngine.addProtagonist(candidate, `Auto-discovered: ${role}`, role)
      }
    }
  }

  private findInterestingAnima(world: World): Anima | null {
    // Skip if no Animae
    if (world.animae.length === 0) return null

    // Score each Anima
    const scored = world.animae
      .filter(a => !this.protagonists.some(p => p.animaId === a.id))
      .map(a => ({
        anima: a,
        score: this.calculateInterestScore(a, world),
      }))
      .sort((a, b) => b.score - a.score)

    // Return top candidate if interesting enough
    if (scored.length > 0 && scored[0].score >= 40) {
      return scored[0].anima
    }

    return null
  }

  private calculateInterestScore(anima: Anima, world: World): number {
    let score = 0

    // High generation
    score += anima.generation * 5

    // Many appendages
    score += (anima.body?.appendages?.length || 0) * 10

    // Exotic appendages
    const exoticCount = anima.body?.appendages?.filter(
      a => ['gravisen', 'magnesen', 'timesen', 'echomind', 'aurasen', 'voidtouch', 'quantum', 'dreamlink'].includes(a.type)
    ).length || 0
    score += exoticCount * 30

    // Near death but surviving
    if (anima.energy < 20) score += 20

    // Very old
    if (anima.age > 5000) score += 15

    // Many relationships
    score += anima.relationships.length * 5

    return score
  }

  private determineRole(anima: Anima, world: World): ProtagonistRole {
    // Pioneer: first in biome or with appendage
    const memory = this.getMemory()
    if (anima.currentBiome && memory.firstInBiome[anima.currentBiome]?.id === anima.id) {
      return 'pioneer'
    }

    // Elder: very old
    if (anima.age > 5000) return 'elder'

    // Youth: low generation but high potential
    if (anima.generation <= 2 && (anima.body?.appendages?.length || 0) >= 3) return 'youth'

    // Survivor: low energy but persisting
    if (anima.energy < 30) return 'survivor'

    // Connector: many relationships
    if (anima.relationships.length >= 5) return 'connector'

    // Anomaly: exotic traits
    const exoticCount = anima.body?.appendages?.filter(
      a => ['gravisen', 'magnesen', 'timesen', 'echomind', 'aurasen', 'voidtouch', 'quantum', 'dreamlink'].includes(a.type)
    ).length || 0
    if (exoticCount > 0) return 'anomaly'

    // Default
    return 'youth'
  }
}

// ============================================================================
// OUTPUT INTERFACE
// ============================================================================

export interface DirectorOutput {
  cameraState: CameraState
  narrativeState: NarrativeState
  currentNarration: NarrativeSegment | null
  detectedEvents: KronosEvent[]
  protagonists: Protagonist[]
  mode: DirectorMode
}

// ============================================================================
// FACTORY
// ============================================================================

export function createDirector(worldWidth: number, worldHeight: number): Director {
  return new Director(worldWidth, worldHeight)
}
