/**
 * KRONOS - Event Detector
 *
 * Analyzes the world state and detects interesting events.
 * Each event is scored by importance to determine what Kronos should focus on.
 */

import { World, Anima, WorldEvent, AnimaId, BiomeType, AppendageType } from '../types'
import { KronosEvent, KronosEventType, WorldMemory } from './types'
import { APPENDAGES, EVOLUTION } from '../engine/constants'

// ============================================================================
// IMPORTANCE WEIGHTS
// ============================================================================

const IMPORTANCE_WEIGHTS: Record<KronosEventType, number> = {
  // Life events
  birth: 20,
  transcendence: 30,
  near_death: 40,
  first_of_kind: 90,

  // Evolution events
  new_appendage: 35,
  rare_mutation: 60,
  exotic_sense: 80,
  species_divergence: 70,

  // Social events
  bond_formed: 25,
  family_reunion: 45,
  first_contact: 55,
  mass_gathering: 40,

  // Environmental events
  migration: 35,
  biome_colonization: 75,
  resource_discovery: 30,

  // Historical events
  era_change: 100,
  population_milestone: 50,
  generation_record: 60,
  extinction_threat: 95,

  // Viewer events
  viewer_gift: 30,
  viewer_spawn: 50,
  adopted_anima_event: 40,
}

// ============================================================================
// EVENT DETECTOR CLASS
// ============================================================================

export class EventDetector {
  private memory: WorldMemory
  private previousState: World | null = null
  private detectedEvents: KronosEvent[] = []
  private eventIdCounter = 0

  constructor(memory: WorldMemory) {
    this.memory = memory
  }

  /**
   * Analyze world state and detect new events.
   */
  detectEvents(world: World, worldEvents: WorldEvent[]): KronosEvent[] {
    const newEvents: KronosEvent[] = []

    // Process world events from simulation
    for (const we of worldEvents) {
      const kronosEvent = this.processWorldEvent(we, world)
      if (kronosEvent) {
        newEvents.push(kronosEvent)
      }
    }

    // Detect additional patterns not in world events
    if (this.previousState) {
      // Check for near-death experiences
      const nearDeathEvents = this.detectNearDeath(world)
      newEvents.push(...nearDeathEvents)

      // Check for first-of-kind
      const firstOfKindEvents = this.detectFirstOfKind(world)
      newEvents.push(...firstOfKindEvents)

      // Check for mass gatherings
      const gatheringEvents = this.detectMassGatherings(world)
      newEvents.push(...gatheringEvents)

      // Check for migrations
      const migrationEvents = this.detectMigrations(world)
      newEvents.push(...migrationEvents)

      // Check for population milestones
      const milestoneEvents = this.detectMilestones(world)
      newEvents.push(...milestoneEvents)
    }

    // Update memory with new firsts
    this.updateMemory(world, newEvents)

    // Store current state for next comparison
    this.previousState = world

    // Add to detected events list
    this.detectedEvents.push(...newEvents)

    // Keep only recent events (last 1000)
    if (this.detectedEvents.length > 1000) {
      this.detectedEvents = this.detectedEvents.slice(-1000)
    }

    return newEvents
  }

  /**
   * Get all events sorted by importance.
   */
  getEventsByImportance(limit: number = 10): KronosEvent[] {
    return [...this.detectedEvents]
      .sort((a, b) => b.importance - a.importance)
      .slice(0, limit)
  }

  /**
   * Get unnarrated events.
   */
  getUnnarratedEvents(): KronosEvent[] {
    return this.detectedEvents.filter(e => !e.narrated)
  }

  /**
   * Mark event as narrated.
   */
  markAsNarrated(eventId: string): void {
    const event = this.detectedEvents.find(e => e.id === eventId)
    if (event) {
      event.narrated = true
    }
  }

  // -------------------------------------------------------------------------
  // PRIVATE METHODS
  // -------------------------------------------------------------------------

  private generateEventId(): string {
    return `kronos_${Date.now()}_${this.eventIdCounter++}`
  }

  private processWorldEvent(we: WorldEvent, world: World): KronosEvent | null {
    const baseEvent = {
      id: this.generateEventId(),
      tick: we.tick,
      timestamp: we.timestamp,
      narrated: false,
      shown: false,
    }

    switch (we.type) {
      case 'birth': {
        const animaId = we.data.animaId as string
        const anima = world.animae.find(a => a.id === animaId)
        if (!anima) return null

        return {
          ...baseEvent,
          type: 'birth',
          importance: this.calculateBirthImportance(anima, world),
          location: anima.position,
          subjects: [animaId],
          data: {
            name: anima.name,
            generation: anima.generation,
            parentId: we.data.parentId,
          },
        }
      }

      case 'transcendence': {
        const animaId = we.data.animaId as string
        return {
          ...baseEvent,
          type: 'transcendence',
          importance: this.calculateTranscendenceImportance(we.data, world),
          location: we.data.position as { x: number; y: number } || { x: 0, y: 0 },
          subjects: [animaId],
          data: {
            name: we.data.name,
            generation: we.data.generation,
            cause: we.data.cause,
            age: we.data.age,
          },
        }
      }

      case 'bond_formed': {
        return {
          ...baseEvent,
          type: 'bond_formed',
          importance: IMPORTANCE_WEIGHTS.bond_formed,
          location: we.data.position as { x: number; y: number } || { x: 0, y: 0 },
          subjects: [we.data.anima1Id as string, we.data.anima2Id as string],
          data: we.data,
        }
      }

      case 'era_change': {
        return {
          ...baseEvent,
          type: 'era_change',
          importance: IMPORTANCE_WEIGHTS.era_change,
          location: { x: world.width / 2, y: world.height / 2 },
          subjects: [],
          data: {
            era: we.data.era,
            name: we.data.name,
          },
        }
      }

      case 'user_gift': {
        return {
          ...baseEvent,
          type: 'viewer_gift',
          importance: IMPORTANCE_WEIGHTS.viewer_gift + (we.data.amount as number || 0),
          location: we.data.position as { x: number; y: number } || { x: 0, y: 0 },
          subjects: [],
          data: we.data,
        }
      }

      case 'user_spawn': {
        return {
          ...baseEvent,
          type: 'viewer_spawn',
          importance: IMPORTANCE_WEIGHTS.viewer_spawn,
          location: we.data.position as { x: number; y: number } || { x: 0, y: 0 },
          subjects: [we.data.animaId as string],
          data: we.data,
        }
      }

      default:
        return null
    }
  }

  private calculateBirthImportance(anima: Anima, world: World): number {
    let importance = IMPORTANCE_WEIGHTS.birth

    // Higher generation = more interesting
    importance += anima.generation * 2

    // First of a high generation
    if (anima.generation > (world.stats.maxGeneration - 1)) {
      importance += 20
    }

    // Has exotic appendages at birth
    const exoticAppendages = anima.body?.appendages?.filter(
      a => APPENDAGES[a.type]?.category === 'exotic'
    ) || []
    if (exoticAppendages.length > 0) {
      importance += 30 * exoticAppendages.length
    }

    return Math.min(100, importance)
  }

  private calculateTranscendenceImportance(data: Record<string, unknown>, world: World): number {
    let importance = IMPORTANCE_WEIGHTS.transcendence

    // Old age = more important
    const age = data.age as number || 0
    importance += Math.min(30, age / 1000)

    // High generation
    const generation = data.generation as number || 0
    importance += generation * 3

    // Check if this was a "legendary" Anima
    const animaId = data.animaId as string
    if (this.memory.legendaryAnimae.some(l => l.id === animaId)) {
      importance += 40
    }

    return Math.min(100, importance)
  }

  private detectNearDeath(world: World): KronosEvent[] {
    const events: KronosEvent[] = []

    for (const anima of world.animae) {
      // Near death = energy below 10 but survived
      if (anima.energy < 10 && anima.energy > 0 && anima.transcendedAtTick === null) {
        // Check if they were higher before
        const prevAnima = this.previousState?.animae.find(a => a.id === anima.id)
        if (prevAnima && prevAnima.energy >= 10) {
          events.push({
            id: this.generateEventId(),
            type: 'near_death',
            tick: world.time.tick,
            timestamp: Date.now(),
            importance: IMPORTANCE_WEIGHTS.near_death,
            location: anima.position,
            subjects: [anima.id],
            data: {
              name: anima.name,
              energy: anima.energy,
              generation: anima.generation,
            },
            narrated: false,
            shown: false,
          })
        }
      }
    }

    return events
  }

  private detectFirstOfKind(world: World): KronosEvent[] {
    const events: KronosEvent[] = []

    for (const anima of world.animae) {
      if (!anima.body?.appendages) continue

      for (const appendage of anima.body.appendages) {
        // Check if this is the first with this appendage
        if (!this.memory.firstWithAppendage[appendage.type]) {
          events.push({
            id: this.generateEventId(),
            type: 'first_of_kind',
            tick: world.time.tick,
            timestamp: Date.now(),
            importance: IMPORTANCE_WEIGHTS.first_of_kind,
            location: anima.position,
            subjects: [anima.id],
            data: {
              name: anima.name,
              appendageType: appendage.type,
              appendageName: APPENDAGES[appendage.type]?.name || appendage.type,
            },
            narrated: false,
            shown: false,
          })

          // Update memory
          this.memory.firstWithAppendage[appendage.type] = {
            id: anima.id,
            name: anima.name,
            tick: world.time.tick,
          }
        }

        // Check for exotic appendages specifically
        if (APPENDAGES[appendage.type]?.category === 'exotic') {
          events.push({
            id: this.generateEventId(),
            type: 'exotic_sense',
            tick: world.time.tick,
            timestamp: Date.now(),
            importance: IMPORTANCE_WEIGHTS.exotic_sense,
            location: anima.position,
            subjects: [anima.id],
            data: {
              name: anima.name,
              senseType: appendage.type,
              senseName: APPENDAGES[appendage.type]?.name || appendage.type,
            },
            narrated: false,
            shown: false,
          })
        }
      }

      // Check if first in biome
      if (anima.currentBiome && !this.memory.firstInBiome[anima.currentBiome]) {
        events.push({
          id: this.generateEventId(),
          type: 'biome_colonization',
          tick: world.time.tick,
          timestamp: Date.now(),
          importance: IMPORTANCE_WEIGHTS.biome_colonization,
          location: anima.position,
          subjects: [anima.id],
          data: {
            name: anima.name,
            biome: anima.currentBiome,
          },
          narrated: false,
          shown: false,
        })

        this.memory.firstInBiome[anima.currentBiome] = {
          id: anima.id,
          name: anima.name,
          tick: world.time.tick,
        }
      }
    }

    return events
  }

  private detectMassGatherings(world: World): KronosEvent[] {
    const events: KronosEvent[] = []
    const gridSize = 10

    // Create grid to count Animae
    const grid: Map<string, AnimaId[]> = new Map()

    for (const anima of world.animae) {
      const cellX = Math.floor(anima.position.x / gridSize)
      const cellY = Math.floor(anima.position.y / gridSize)
      const key = `${cellX},${cellY}`

      if (!grid.has(key)) {
        grid.set(key, [])
      }
      grid.get(key)!.push(anima.id)
    }

    // Find cells with many Animae
    for (const [key, animaeIds] of grid) {
      if (animaeIds.length >= 10) {
        const [cellX, cellY] = key.split(',').map(Number)
        events.push({
          id: this.generateEventId(),
          type: 'mass_gathering',
          tick: world.time.tick,
          timestamp: Date.now(),
          importance: IMPORTANCE_WEIGHTS.mass_gathering + animaeIds.length,
          location: { x: cellX * gridSize + gridSize / 2, y: cellY * gridSize + gridSize / 2 },
          subjects: animaeIds.slice(0, 5), // First 5
          data: {
            count: animaeIds.length,
          },
          narrated: false,
          shown: false,
        })
      }
    }

    return events
  }

  private detectMigrations(world: World): KronosEvent[] {
    // TODO: Implement migration detection by tracking movement patterns
    return []
  }

  private detectMilestones(world: World): KronosEvent[] {
    const events: KronosEvent[] = []

    // Population milestones
    const popMilestones = [50, 100, 200, 300, 500, 750]
    for (const milestone of popMilestones) {
      const prevPop = this.previousState?.stats.population || 0
      const currentPop = world.stats.population

      if (prevPop < milestone && currentPop >= milestone) {
        events.push({
          id: this.generateEventId(),
          type: 'population_milestone',
          tick: world.time.tick,
          timestamp: Date.now(),
          importance: IMPORTANCE_WEIGHTS.population_milestone + (milestone / 10),
          location: { x: world.width / 2, y: world.height / 2 },
          subjects: [],
          data: {
            milestone,
            population: currentPop,
          },
          narrated: false,
          shown: false,
        })

        // Update memory
        if (currentPop > this.memory.populationRecords.maxPopulation.value) {
          this.memory.populationRecords.maxPopulation = {
            value: currentPop,
            tick: world.time.tick,
          }
        }
      }
    }

    // Generation record
    const prevMaxGen = this.previousState?.stats.maxGeneration || 0
    if (world.stats.maxGeneration > prevMaxGen) {
      events.push({
        id: this.generateEventId(),
        type: 'generation_record',
        tick: world.time.tick,
        timestamp: Date.now(),
        importance: IMPORTANCE_WEIGHTS.generation_record + world.stats.maxGeneration * 2,
        location: { x: world.width / 2, y: world.height / 2 },
        subjects: [],
        data: {
          generation: world.stats.maxGeneration,
        },
        narrated: false,
        shown: false,
      })

      this.memory.populationRecords.maxGeneration = {
        value: world.stats.maxGeneration,
        tick: world.time.tick,
      }
    }

    // Extinction threat
    if (world.stats.population < 20 && world.stats.population > 0) {
      events.push({
        id: this.generateEventId(),
        type: 'extinction_threat',
        tick: world.time.tick,
        timestamp: Date.now(),
        importance: IMPORTANCE_WEIGHTS.extinction_threat,
        location: { x: world.width / 2, y: world.height / 2 },
        subjects: world.animae.slice(0, 5).map(a => a.id),
        data: {
          population: world.stats.population,
        },
        narrated: false,
        shown: false,
      })

      if (world.stats.population < this.memory.populationRecords.minPopulation.value) {
        this.memory.populationRecords.minPopulation = {
          value: world.stats.population,
          tick: world.time.tick,
        }
      }
    }

    return events
  }

  private updateMemory(world: World, events: KronosEvent[]): void {
    // First Anima ever
    if (!this.memory.firstAnima && world.animae.length > 0) {
      const oldest = world.animae.reduce((a, b) => a.age > b.age ? a : b)
      this.memory.firstAnima = {
        id: oldest.id,
        name: oldest.name,
        tick: oldest.bornAtTick,
      }
    }

    // Add major events
    const majorEvents = events.filter(e => e.importance >= 70)
    for (const event of majorEvents) {
      this.memory.majorEvents.push({
        type: event.type,
        description: `${event.type} at tick ${event.tick}`,
        tick: event.tick,
      })
    }

    // Keep only last 100 major events
    if (this.memory.majorEvents.length > 100) {
      this.memory.majorEvents = this.memory.majorEvents.slice(-100)
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createEventDetector(): EventDetector {
  const emptyMemory: WorldMemory = {
    firstAnima: null,
    firstWithAppendage: {} as Record<AppendageType, { id: AnimaId; name: string; tick: number } | null>,
    firstInBiome: {} as Record<BiomeType, { id: AnimaId; name: string; tick: number } | null>,
    eras: [],
    populationRecords: {
      maxPopulation: { value: 0, tick: 0 },
      minPopulation: { value: Infinity, tick: 0 },
      maxGeneration: { value: 0, tick: 0 },
    },
    legendaryAnimae: [],
    majorEvents: [],
  }

  return new EventDetector(emptyMemory)
}
