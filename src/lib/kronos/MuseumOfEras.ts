/**
 * KRONOS - Museum of Eras
 *
 * Historical archive of the VAEL universe.
 * Preserves and displays the history of evolution, legends, and major events.
 *
 * Features:
 * - Timeline of eras
 * - Hall of Legends (notable Animae)
 * - Evolution gallery (first appearances)
 * - Population history
 * - Major event archive
 */

import { AnimaId, BiomeType, AppendageType } from '../types'
import { WorldMemory, KronosEvent, KronosEventType } from './types'
import { APPENDAGES, BIOMES } from '../engine/constants'

// ============================================================================
// TYPES
// ============================================================================

export interface Era {
  /** Era number */
  number: number
  /** Era name */
  name: string
  /** When era started (tick) */
  startTick: number
  /** When era ended (tick, null if current) */
  endTick: number | null
  /** Duration in ticks */
  duration: number | null
  /** Key events during this era */
  keyEvents: MuseumEvent[]
  /** Population at start */
  startPopulation: number
  /** Population at end (or current) */
  endPopulation: number
  /** Max generation reached */
  maxGeneration: number
  /** Notable Animae from this era */
  notableAnimae: LegendEntry[]
  /** New traits that evolved */
  newTraits: string[]
  /** Biomes colonized */
  biomesColonized: string[]
}

export interface LegendEntry {
  /** Anima ID */
  id: AnimaId
  /** Anima name */
  name: string
  /** Why they're legendary */
  reason: string
  /** Generation */
  generation: number
  /** Birth tick */
  bornAt: number
  /** Death tick (null if alive) */
  transcendedAt: number | null
  /** Achievement category */
  category: LegendCategory
  /** Notable traits */
  traits: string[]
  /** Descendants count (if known) */
  descendantsCount: number
}

export type LegendCategory =
  | 'pioneer'      // First to do something
  | 'elder'        // Lived longest
  | 'prolific'     // Most descendants
  | 'explorer'     // Visited most biomes
  | 'evolved'      // Most evolved traits
  | 'survivor'     // Survived against odds
  | 'founder'      // First of a lineage
  | 'exotic'       // Has exotic senses

export interface MuseumEvent {
  /** Event ID */
  id: string
  /** Event type */
  type: KronosEventType
  /** When it happened */
  tick: number
  /** Human-readable description */
  description: string
  /** Importance (0-100) */
  importance: number
  /** Related Animae */
  subjects: { id: AnimaId; name: string }[]
  /** Era it occurred in */
  eraNumber: number
}

export interface EvolutionMilestone {
  /** Trait type */
  trait: AppendageType
  /** Trait name */
  name: string
  /** Category */
  category: string
  /** First Anima to have it */
  pioneer: { id: AnimaId; name: string }
  /** When it first appeared */
  tick: number
  /** How many now have it */
  currentCount: number
  /** Description of what it does */
  description: string
}

export interface PopulationRecord {
  /** Tick */
  tick: number
  /** Population */
  population: number
  /** Max generation */
  maxGeneration: number
  /** Era */
  era: string
}

export interface MuseumState {
  /** All eras */
  eras: Era[]
  /** Current era number */
  currentEra: number
  /** Hall of legends */
  legends: LegendEntry[]
  /** Evolution milestones */
  evolutionMilestones: EvolutionMilestone[]
  /** Population history (sampled) */
  populationHistory: PopulationRecord[]
  /** Timeline of major events */
  majorEventsTimeline: MuseumEvent[]
  /** Statistics */
  statistics: MuseumStatistics
}

export interface MuseumStatistics {
  /** Total ticks elapsed */
  totalTicks: number
  /** Total Animae ever born */
  totalBirths: number
  /** Total transcendences */
  totalTranscendences: number
  /** Current population */
  currentPopulation: number
  /** Highest population ever */
  peakPopulation: number
  /** Lowest population (excluding 0) */
  lowestPopulation: number
  /** Highest generation */
  highestGeneration: number
  /** Total unique traits evolved */
  uniqueTraitsEvolved: number
  /** Biomes colonized */
  biomesColonized: number
  /** Average lifespan (in ticks) */
  averageLifespan: number
  /** Longest lived Anima */
  longestLivedAnima: { id: AnimaId; name: string; ticks: number } | null
}

// ============================================================================
// MUSEUM OF ERAS CLASS
// ============================================================================

export class MuseumOfEras {
  private eras: Era[] = []
  private legends: LegendEntry[] = []
  private evolutionMilestones: EvolutionMilestone[] = []
  private populationHistory: PopulationRecord[] = []
  private majorEvents: MuseumEvent[] = []
  private statistics: MuseumStatistics

  private totalBirths = 0
  private totalTranscendences = 0
  private lifespans: number[] = []

  constructor() {
    this.statistics = {
      totalTicks: 0,
      totalBirths: 0,
      totalTranscendences: 0,
      currentPopulation: 0,
      peakPopulation: 0,
      lowestPopulation: Infinity,
      highestGeneration: 0,
      uniqueTraitsEvolved: 0,
      biomesColonized: 0,
      averageLifespan: 0,
      longestLivedAnima: null,
    }
  }

  /**
   * Get current museum state.
   */
  getState(): MuseumState {
    return {
      eras: [...this.eras],
      currentEra: this.eras.length > 0 ? this.eras[this.eras.length - 1].number : 0,
      legends: [...this.legends],
      evolutionMilestones: [...this.evolutionMilestones],
      populationHistory: [...this.populationHistory],
      majorEventsTimeline: [...this.majorEvents],
      statistics: { ...this.statistics },
    }
  }

  /**
   * Update museum with world memory.
   */
  updateFromMemory(memory: WorldMemory, currentTick: number, currentPopulation: number): void {
    this.statistics.totalTicks = currentTick
    this.statistics.currentPopulation = currentPopulation

    if (currentPopulation > this.statistics.peakPopulation) {
      this.statistics.peakPopulation = currentPopulation
    }

    if (currentPopulation > 0 && currentPopulation < this.statistics.lowestPopulation) {
      this.statistics.lowestPopulation = currentPopulation
    }

    this.statistics.highestGeneration = memory.populationRecords.maxGeneration.value

    // Update eras
    this.updateEras(memory)

    // Update legends
    this.updateLegends(memory)

    // Update evolution milestones
    this.updateEvolutionMilestones(memory)

    // Sample population (every 600 ticks = 10 seconds)
    if (currentTick % 600 === 0) {
      this.populationHistory.push({
        tick: currentTick,
        population: currentPopulation,
        maxGeneration: this.statistics.highestGeneration,
        era: this.eras.length > 0 ? this.eras[this.eras.length - 1].name : 'Unknown',
      })

      // Keep only last 1000 samples
      if (this.populationHistory.length > 1000) {
        this.populationHistory = this.populationHistory.slice(-1000)
      }
    }
  }

  /**
   * Process a Kronos event for the museum.
   */
  processEvent(event: KronosEvent): void {
    // Track births and transcendences
    if (event.type === 'birth') {
      this.totalBirths++
      this.statistics.totalBirths = this.totalBirths
    }

    if (event.type === 'transcendence') {
      this.totalTranscendences++
      this.statistics.totalTranscendences = this.totalTranscendences

      // Track lifespan
      const age = event.data.age as number
      if (age) {
        this.lifespans.push(age)
        if (this.lifespans.length > 1000) {
          this.lifespans = this.lifespans.slice(-1000)
        }

        // Calculate average
        this.statistics.averageLifespan = this.lifespans.reduce((a, b) => a + b, 0) / this.lifespans.length

        // Check for longest lived
        if (!this.statistics.longestLivedAnima || age > this.statistics.longestLivedAnima.ticks) {
          this.statistics.longestLivedAnima = {
            id: event.subjects[0],
            name: event.data.name as string || 'Unknown',
            ticks: age,
          }
        }
      }
    }

    // Add to major events if important enough
    if (event.importance >= 60) {
      const museumEvent: MuseumEvent = {
        id: event.id,
        type: event.type,
        tick: event.tick,
        description: this.generateEventDescription(event),
        importance: event.importance,
        subjects: event.subjects.map(id => ({
          id,
          name: (event.data.name as string) || id,
        })),
        eraNumber: this.eras.length,
      }

      this.majorEvents.push(museumEvent)

      // Keep only last 500 major events
      if (this.majorEvents.length > 500) {
        this.majorEvents = this.majorEvents.slice(-500)
      }

      // Add to current era
      if (this.eras.length > 0) {
        const currentEra = this.eras[this.eras.length - 1]
        currentEra.keyEvents.push(museumEvent)
        if (currentEra.keyEvents.length > 50) {
          currentEra.keyEvents = currentEra.keyEvents.slice(-50)
        }
      }
    }
  }

  /**
   * Get era by number.
   */
  getEra(number: number): Era | null {
    return this.eras.find(e => e.number === number) || null
  }

  /**
   * Get legends by category.
   */
  getLegendsByCategory(category: LegendCategory): LegendEntry[] {
    return this.legends.filter(l => l.category === category)
  }

  /**
   * Get evolution timeline.
   */
  getEvolutionTimeline(): EvolutionMilestone[] {
    return [...this.evolutionMilestones].sort((a, b) => a.tick - b.tick)
  }

  /**
   * Get population chart data.
   */
  getPopulationChartData(): { labels: number[]; data: number[] } {
    return {
      labels: this.populationHistory.map(p => p.tick),
      data: this.populationHistory.map(p => p.population),
    }
  }

  /**
   * Search events by keyword.
   */
  searchEvents(keyword: string): MuseumEvent[] {
    const lower = keyword.toLowerCase()
    return this.majorEvents.filter(e =>
      e.description.toLowerCase().includes(lower) ||
      e.subjects.some(s => s.name.toLowerCase().includes(lower))
    )
  }

  /**
   * Get summary text for an era.
   */
  getEraSummary(eraNumber: number): string {
    const era = this.getEra(eraNumber)
    if (!era) return 'Era not found.'

    const lines: string[] = [
      `Era ${era.number}: ${era.name}`,
      `Duration: ${era.duration ? `${era.duration} ticks` : 'ongoing'}`,
      `Population: ${era.startPopulation} → ${era.endPopulation}`,
      `Max Generation: ${era.maxGeneration}`,
    ]

    if (era.newTraits.length > 0) {
      lines.push(`New Traits: ${era.newTraits.join(', ')}`)
    }

    if (era.biomesColonized.length > 0) {
      lines.push(`Biomes Colonized: ${era.biomesColonized.join(', ')}`)
    }

    if (era.notableAnimae.length > 0) {
      lines.push(`Notable Animae: ${era.notableAnimae.map(a => a.name).join(', ')}`)
    }

    return lines.join('\n')
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private updateEras(memory: WorldMemory): void {
    for (const memoryEra of memory.eras) {
      const existing = this.eras.find(e => e.number === memoryEra.era)

      if (!existing) {
        // Create new era
        this.eras.push({
          number: memoryEra.era,
          name: memoryEra.name,
          startTick: memoryEra.startTick,
          endTick: memoryEra.endTick,
          duration: memoryEra.endTick ? memoryEra.endTick - memoryEra.startTick : null,
          keyEvents: [],
          startPopulation: this.statistics.currentPopulation,
          endPopulation: this.statistics.currentPopulation,
          maxGeneration: this.statistics.highestGeneration,
          notableAnimae: [],
          newTraits: [],
          biomesColonized: [],
        })
      } else {
        // Update existing era
        existing.endTick = memoryEra.endTick
        existing.duration = memoryEra.endTick ? memoryEra.endTick - existing.startTick : null
        existing.endPopulation = this.statistics.currentPopulation
        existing.maxGeneration = Math.max(existing.maxGeneration, this.statistics.highestGeneration)
      }
    }
  }

  private updateLegends(memory: WorldMemory): void {
    // Add legendary Animae from memory
    for (const legendary of memory.legendaryAnimae) {
      if (!this.legends.find(l => l.id === legendary.id)) {
        this.legends.push({
          id: legendary.id,
          name: legendary.name,
          reason: legendary.reason,
          generation: 0, // Unknown from memory
          bornAt: 0,
          transcendedAt: legendary.tick,
          category: 'pioneer',
          traits: [],
          descendantsCount: 0,
        })
      }
    }

    // Keep sorted by transcendedAt (most recent first)
    this.legends.sort((a, b) => (b.transcendedAt || 0) - (a.transcendedAt || 0))

    // Keep only last 100 legends
    if (this.legends.length > 100) {
      this.legends = this.legends.slice(0, 100)
    }
  }

  private updateEvolutionMilestones(memory: WorldMemory): void {
    // Add appendage firsts
    for (const [type, data] of Object.entries(memory.firstWithAppendage)) {
      if (!data) continue

      const appendageType = type as AppendageType
      const existing = this.evolutionMilestones.find(m => m.trait === appendageType)

      if (!existing) {
        const appendageInfo = APPENDAGES[appendageType]
        this.evolutionMilestones.push({
          trait: appendageType,
          name: appendageInfo?.name || type,
          category: appendageInfo?.category || 'unknown',
          pioneer: { id: data.id, name: data.name },
          tick: data.tick,
          currentCount: 1,
          description: this.getAppendageDescription(appendageType),
        })

        this.statistics.uniqueTraitsEvolved = this.evolutionMilestones.length
      }
    }

    // Add biome firsts
    for (const [biome, data] of Object.entries(memory.firstInBiome)) {
      if (!data) continue

      const biomeType = biome as BiomeType
      const biomeInfo = BIOMES[biomeType]

      // Add to current era
      if (this.eras.length > 0) {
        const currentEra = this.eras[this.eras.length - 1]
        if (!currentEra.biomesColonized.includes(biomeInfo?.name || biome)) {
          currentEra.biomesColonized.push(biomeInfo?.name || biome)
        }
      }

      this.statistics.biomesColonized = Object.keys(memory.firstInBiome).filter(
        k => memory.firstInBiome[k as BiomeType] !== null
      ).length
    }
  }

  private generateEventDescription(event: KronosEvent): string {
    const descriptions: Record<KronosEventType, (e: KronosEvent) => string> = {
      birth: (e) => `${e.data.name} was born (Gen ${e.data.generation})`,
      transcendence: (e) => `${e.data.name} transcended after ${e.data.age} ticks`,
      near_death: (e) => `${e.data.name} nearly died (${e.data.energy} energy)`,
      first_of_kind: (e) => `${e.data.name} evolved ${e.data.appendageName} (first ever)`,
      new_appendage: (e) => `${e.data.name} evolved ${e.data.appendageName}`,
      rare_mutation: (e) => `${e.data.name} experienced a rare mutation`,
      exotic_sense: (e) => `${e.data.name} developed ${e.data.senseName}`,
      species_divergence: () => `Population divergence detected`,
      bond_formed: (e) => `Bond formed between ${e.data.name1} and ${e.data.name2}`,
      family_reunion: () => `Family members reunited`,
      first_contact: () => `First contact between different species`,
      mass_gathering: (e) => `${e.data.count} Animae gathered`,
      migration: () => `Migration began`,
      biome_colonization: (e) => `${e.data.name} colonized the ${e.data.biome}`,
      resource_discovery: () => `Resources discovered`,
      era_change: (e) => `Era changed to ${e.data.name}`,
      population_milestone: (e) => `Population reached ${e.data.milestone}`,
      generation_record: (e) => `Generation ${e.data.generation} reached`,
      extinction_threat: (e) => `Extinction threat: ${e.data.population} remaining`,
      viewer_gift: () => `Viewer interaction`,
      viewer_spawn: () => `Viewer spawn marker`,
      adopted_anima_event: () => `Adopted Anima event`,
    }

    const generator = descriptions[event.type]
    return generator ? generator(event) : `Event: ${event.type}`
  }

  private getAppendageDescription(type: AppendageType): string {
    const descriptions: Partial<Record<AppendageType, string>> = {
      // Locomotion
      cilia: 'Tiny hair-like structures for swimming',
      jet: 'Whip-like appendage for propulsion',
      pseudopod: 'Extending body part for crawling',
      fin: 'Flat appendages for swimming',
      leg: 'Articulated limbs for walking',
      wing: 'Flight-enabling appendages',
      membrane: 'Flexible membrane for gliding',

      // Manipulation
      tendril: 'Flexible grasping appendage',
      claw: 'Strong gripping appendage',
      sucker: 'Adhesive appendage',
      proboscis: 'Precision feeding appendage',

      // Senses
      eye: 'Light-sensitive organ',
      antenna: 'Chemical sensing appendage',
      ear: 'Sound-detecting organ',
      nose: 'Olfactory organ',
      whisker: 'Tactile sensing appendage',

      // Feeding
      mouth: 'Ingestion organ',
      filter: 'Passive feeding structure',
      stinger: 'Injection/extraction organ',
      absorber: 'Osmotic feeding organ',
      root: 'Anchoring and absorption organ',

      // Defense
      spike: 'Defensive protrusion',
      shell: 'Protective covering',
      camouflage: 'Mimicry adaptation',
      toxin: 'Poison-producing gland',

      // Communication
      biolume: 'Light-emitting organ',
      vibrator: 'Sound-producing organ',
      chromato: 'Color-changing organ',

      // Exotic
      gravisen: 'Sense gravity fluctuations',
      magnesen: 'Detect magnetic fields',
      timesen: 'Perceive time distortions',
      echomind: 'Telepathic echoes',
      aurasen: 'See energy patterns',
      voidtouch: 'Sense empty space',
      quantum: 'Quantum probability sense',
      dreamlink: 'Dream connection ability',
    }

    return descriptions[type] || 'A unique appendage'
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createMuseumOfEras(): MuseumOfEras {
  return new MuseumOfEras()
}
