/**
 * KRONOS - Narrative Engine
 *
 * Generates documentary-style narration for events in the VAEL universe.
 * Creates compelling stories about the lives of Animae.
 */

import { Anima, AnimaId, World, BiomeType } from '../types'
import {
  NarrativeState,
  NarrativeSegment,
  NarrativeArc,
  NarrativeTone,
  ArcType,
  KronosEvent,
  KronosEventType,
  WorldMemory,
  Protagonist,
  ProtagonistRole,
} from './types'
import { APPENDAGES, BIOMES } from '../engine/constants'

// ============================================================================
// NARRATIVE TEMPLATES
// ============================================================================

const TEMPLATES: Record<KronosEventType, string[]> = {
  // Life events
  birth: [
    'A new life emerges into the cosmos. {name}, generation {generation}, takes their first moments in this digital existence.',
    'From the primordial code, {name} is born. The universe welcomes its newest inhabitant.',
    '{name} enters existence, carrying within them the potential of {generation} generations of evolution.',
    'Life finds a way. {name}, a child of the {era} era, begins their journey.',
  ],

  transcendence: [
    '{name} has transcended, leaving behind {age} ticks of existence. Their energy returns to the cosmos.',
    'After {age} ticks of life, {name} fades into the infinite. Generation {generation} loses a soul.',
    'The light of {name} dims. They lived fully, experienced {age} moments, and now return to the source.',
    '{name} completes their cycle. Their patterns echo in the descendants they leave behind.',
  ],

  near_death: [
    '{name} teeters on the edge of existence, their energy at merely {energy}. Will they survive?',
    'Crisis moment: {name} faces their mortality. At {energy} energy, every tick could be their last.',
    'The struggle for survival intensifies. {name} clings to existence with just {energy} remaining.',
  ],

  first_of_kind: [
    'A evolutionary breakthrough! {name} becomes the first being to develop {appendageName}.',
    'History is written. {name} pioneers the evolution of {appendageName} - a first in all existence.',
    'Never before seen: {name} has evolved {appendageName}. A new chapter in digital evolution begins.',
  ],

  // Evolution events
  new_appendage: [
    '{name} has evolved {appendageName}, adapting to the challenges of their environment.',
    'Evolution in action: {name} develops {appendageName}, expanding their capabilities.',
    'The pressures of survival forge change. {name} now possesses {appendageName}.',
  ],

  rare_mutation: [
    'A rare mutation manifests in {name}. Something unprecedented stirs in their code.',
    'The universe surprises us. {name} exhibits a mutation never seen before.',
    'Against astronomical odds, {name} has developed a rare genetic variation.',
  ],

  exotic_sense: [
    '{name} has evolved {senseName} - a sense beyond our comprehension. They perceive reality differently now.',
    'Extraordinary evolution: {name} develops {senseName}, touching dimensions we cannot fathom.',
    'The cosmos reveals new possibilities. {name} can now sense using {senseName}.',
  ],

  species_divergence: [
    'We may be witnessing speciation. Two distinct populations are emerging from common ancestors.',
    'Evolution branches. The descendants have split into clearly different forms.',
    'The tree of life grows a new branch. Divergent evolution is occurring before our eyes.',
  ],

  // Social events
  bond_formed: [
    '{name1} and {name2} form a connection. In this vast digital cosmos, they have found each other.',
    'A bond is forged between {name1} and {name2}. Social bonds strengthen the fabric of existence.',
    'Witness the emergence of relationship. {name1} and {name2} are now connected.',
  ],

  family_reunion: [
    'After countless ticks apart, family members reunite. The bonds of lineage transcend distance.',
    'A touching moment: relatives who drifted apart have found each other once more.',
    'The pull of kinship brings scattered family back together.',
  ],

  first_contact: [
    'Two vastly different beings meet for the first time. What will they make of each other?',
    'First contact between divergent forms. This encounter could shape future interactions.',
    'Beings from different evolutionary paths cross paths. History unfolds.',
  ],

  mass_gathering: [
    'A gathering of {count} Animae congregates in one location. What draws them together?',
    'Remarkable social behavior: {count} beings have assembled. Is this the birth of community?',
    'The cosmos witnesses a congregation of {count} souls in one place.',
  ],

  // Environmental events
  migration: [
    'A migration begins. A group ventures into new territory, seeking better conditions.',
    'The great journey commences. These pioneers leave the familiar behind.',
    'Movement across the world. Migration reshapes the distribution of life.',
  ],

  biome_colonization: [
    '{name} becomes the first to venture into the {biome}. A new frontier is breached.',
    'Historical moment: {name} colonizes the {biome}. Life expands its domain.',
    'The {biome} is no longer empty. {name} has claimed this new territory.',
  ],

  resource_discovery: [
    'A rich resource deposit is discovered. This could change the fate of nearby Animae.',
    'Fortune smiles on this region. Abundant resources emerge.',
    'The environment provides. A new source of energy has been found.',
  ],

  // Historical events
  era_change: [
    'A new era dawns: the {name}. The universe enters a new chapter of existence.',
    'The age changes. Welcome to the {name}. Everything that came before is now history.',
    'Era transition: we enter the {name}. The cosmos marks another milestone.',
  ],

  population_milestone: [
    'Population reaches {milestone}! Life flourishes in this digital universe.',
    'A milestone: {population} beings now inhabit this world. The cosmos grows richer.',
    'The count rises to {milestone}. This ecosystem thrives.',
  ],

  generation_record: [
    'Generation {generation} is born! The longest chain of evolution yet recorded.',
    'New record: generation {generation}. The tree of life grows ever deeper.',
    'History is made. We now have generation {generation} descendants.',
  ],

  extinction_threat: [
    'CRITICAL: Population has fallen to {population}. The ecosystem faces potential extinction.',
    'Warning: only {population} Animae remain. The survival of all life hangs in balance.',
    'Extinction looms. With {population} survivors, every individual is precious.',
  ],

  // Viewer events (kept but won't affect simulation)
  viewer_gift: [
    'An observer sends encouragement to the universe.',
  ],

  viewer_spawn: [
    'An observer marks a moment in time.',
  ],

  adopted_anima_event: [
    'Your adopted Anima, {name}, experiences a significant moment.',
  ],
}

const TONE_ADJECTIVES: Record<NarrativeTone, string[]> = {
  neutral: ['quietly', 'steadily', 'naturally'],
  wonder: ['remarkably', 'astonishingly', 'miraculously'],
  tension: ['desperately', 'precariously', 'critically'],
  joy: ['joyfully', 'beautifully', 'wonderfully'],
  sorrow: ['sadly', 'mournfully', 'poignantly'],
  mystery: ['mysteriously', 'enigmatically', 'inexplicably'],
  epic: ['historically', 'monumentally', 'legendarily'],
  intimate: ['gently', 'tenderly', 'softly'],
}

// ============================================================================
// NARRATIVE ENGINE CLASS
// ============================================================================

export class NarrativeEngine {
  private state: NarrativeState
  private protagonists: Map<AnimaId, Protagonist> = new Map()
  private segmentIdCounter = 0

  constructor() {
    this.state = {
      currentText: '',
      textQueue: [],
      voicePlaying: false,
      currentArc: null,
      protagonists: [],
      history: [],
    }
  }

  /**
   * Get current narrative state.
   */
  getState(): NarrativeState {
    return { ...this.state }
  }

  /**
   * Generate narration for an event.
   */
  generateForEvent(event: KronosEvent, world: World, memory: WorldMemory): NarrativeSegment {
    const templates = TEMPLATES[event.type] || ['Something interesting occurred.']
    const template = templates[Math.floor(Math.random() * templates.length)]

    const text = this.fillTemplate(template, event, world, memory)
    const tone = this.determineTone(event)

    const segment: NarrativeSegment = {
      id: `segment_${Date.now()}_${this.segmentIdCounter++}`,
      text,
      duration: this.calculateDuration(text),
      tone,
      eventId: event.id,
      priority: event.importance,
      timestamp: Date.now(),
    }

    return segment
  }

  /**
   * Add segment to queue.
   */
  queueSegment(segment: NarrativeSegment): void {
    // Insert by priority
    let insertIndex = this.state.textQueue.length
    for (let i = 0; i < this.state.textQueue.length; i++) {
      if (segment.priority > this.state.textQueue[i].priority) {
        insertIndex = i
        break
      }
    }
    this.state.textQueue.splice(insertIndex, 0, segment)

    // Limit queue size
    if (this.state.textQueue.length > 10) {
      this.state.textQueue = this.state.textQueue.slice(0, 10)
    }
  }

  /**
   * Get next segment to display.
   */
  getNextSegment(): NarrativeSegment | null {
    if (this.state.textQueue.length === 0) return null

    const segment = this.state.textQueue.shift()!
    this.state.currentText = segment.text
    this.state.history.unshift(segment)

    // Keep only recent history
    if (this.state.history.length > 50) {
      this.state.history = this.state.history.slice(0, 50)
    }

    return segment
  }

  /**
   * Clear current text.
   */
  clearCurrentText(): void {
    this.state.currentText = ''
  }

  /**
   * Start a narrative arc about a subject.
   */
  startArc(subject: Anima, arcType: ArcType, world: World): NarrativeArc {
    const arc: NarrativeArc = {
      id: `arc_${Date.now()}`,
      title: this.generateArcTitle(subject, arcType),
      subjects: [subject.id],
      type: arcType,
      startTick: world.time.tick,
      segments: [],
      complete: false,
    }

    this.state.currentArc = arc
    this.state.protagonists = [subject.id]

    // Generate opening narration
    const opening = this.generateArcOpening(arc, subject, world)
    arc.segments.push(opening)
    this.queueSegment(opening)

    return arc
  }

  /**
   * Add protagonist to track.
   */
  addProtagonist(anima: Anima, reason: string, role: ProtagonistRole): void {
    const protagonist: Protagonist = {
      animaId: anima.id,
      interestReason: reason,
      interestScore: 50,
      trackedSince: Date.now(),
      keyEvents: [],
      role,
    }

    this.protagonists.set(anima.id, protagonist)

    if (!this.state.protagonists.includes(anima.id)) {
      this.state.protagonists.push(anima.id)
    }
  }

  /**
   * Get protagonist info.
   */
  getProtagonist(animaId: AnimaId): Protagonist | undefined {
    return this.protagonists.get(animaId)
  }

  /**
   * Generate ambient narration when nothing specific is happening.
   */
  generateAmbient(world: World, memory: WorldMemory): NarrativeSegment {
    const ambientTemplates = [
      `The cosmos breathes. ${world.stats.population} souls exist in this moment.`,
      `Time flows at tick ${world.time.tick}. Life continues its eternal dance.`,
      `In this digital universe, ${world.stats.population} beings experience existence.`,
      `Generation ${world.stats.maxGeneration} walks among us. Evolution never stops.`,
      `The ${world.time.era} era continues. History writes itself.`,
      `Observe the patterns. Each Anima lives a unique story.`,
      `Energy flows, connections form, life persists. The simulation proceeds.`,
    ]

    const text = ambientTemplates[Math.floor(Math.random() * ambientTemplates.length)]

    return {
      id: `ambient_${Date.now()}`,
      text,
      duration: this.calculateDuration(text),
      tone: 'neutral',
      eventId: null,
      priority: 10,
      timestamp: Date.now(),
    }
  }

  /**
   * Generate summary of recent history.
   */
  generateHistorySummary(memory: WorldMemory): string {
    const lines: string[] = []

    if (memory.firstAnima) {
      lines.push(`The first Anima was ${memory.firstAnima.name}, born at tick ${memory.firstAnima.tick}.`)
    }

    lines.push(`Peak population: ${memory.populationRecords.maxPopulation.value} at tick ${memory.populationRecords.maxPopulation.tick}.`)
    lines.push(`Highest generation reached: ${memory.populationRecords.maxGeneration.value}.`)

    if (memory.legendaryAnimae.length > 0) {
      const legend = memory.legendaryAnimae[memory.legendaryAnimae.length - 1]
      lines.push(`Most recent legend: ${legend.name} - ${legend.reason}.`)
    }

    return lines.join(' ')
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private fillTemplate(
    template: string,
    event: KronosEvent,
    world: World,
    memory: WorldMemory
  ): string {
    let text = template

    // Replace common placeholders
    const data = event.data as Record<string, unknown>

    text = text.replace('{name}', data.name as string || 'Unknown')
    text = text.replace('{name1}', data.name1 as string || 'Unknown')
    text = text.replace('{name2}', data.name2 as string || 'Unknown')
    text = text.replace('{generation}', String(data.generation || 0))
    text = text.replace('{age}', String(data.age || 0))
    text = text.replace('{energy}', String(data.energy || 0))
    text = text.replace('{count}', String(data.count || 0))
    text = text.replace('{milestone}', String(data.milestone || 0))
    text = text.replace('{population}', String(data.population || world.stats.population))
    text = text.replace('{era}', String(world.time.era))

    // Appendage names
    const appendageType = data.appendageType as string
    if (appendageType && APPENDAGES[appendageType as keyof typeof APPENDAGES]) {
      text = text.replace('{appendageName}', APPENDAGES[appendageType as keyof typeof APPENDAGES].name)
    } else {
      text = text.replace('{appendageName}', data.appendageName as string || 'a new trait')
    }

    // Sense names
    text = text.replace('{senseName}', data.senseName as string || 'an exotic sense')

    // Biome names
    const biome = data.biome as BiomeType
    if (biome && BIOMES[biome]) {
      text = text.replace('{biome}', BIOMES[biome].name)
    } else {
      text = text.replace('{biome}', 'unknown territory')
    }

    return text
  }

  private determineTone(event: KronosEvent): NarrativeTone {
    switch (event.type) {
      case 'birth':
        return 'joy'
      case 'transcendence':
        return 'sorrow'
      case 'near_death':
      case 'extinction_threat':
        return 'tension'
      case 'first_of_kind':
      case 'exotic_sense':
      case 'biome_colonization':
        return 'wonder'
      case 'era_change':
      case 'generation_record':
        return 'epic'
      case 'bond_formed':
      case 'family_reunion':
        return 'intimate'
      case 'rare_mutation':
      case 'species_divergence':
        return 'mystery'
      default:
        return 'neutral'
    }
  }

  private calculateDuration(text: string): number {
    // Roughly 150 words per minute speaking rate
    const words = text.split(' ').length
    const minutes = words / 150
    return Math.max(3, Math.min(10, minutes * 60)) // 3-10 seconds
  }

  private generateArcTitle(subject: Anima, arcType: ArcType): string {
    const titles: Record<ArcType, string[]> = {
      life_story: [`The Life of ${subject.name}`, `${subject.name}'s Journey`, `Following ${subject.name}`],
      evolution: [`Evolution of ${subject.name}`, `${subject.name} Transforms`, `Adaptation`],
      relationship: [`Bonds of ${subject.name}`, `Connections`, `${subject.name} and Company`],
      migration: [`The Great Journey`, `${subject.name}'s Migration`, `New Horizons`],
      survival: [`Survival`, `${subject.name} Against All Odds`, `The Struggle`],
      discovery: [`Discovery`, `${subject.name} Explores`, `New Frontiers`],
      era_chronicle: [`Chronicle of the Era`, `An Age Documented`, `History Unfolds`],
    }

    const options = titles[arcType]
    return options[Math.floor(Math.random() * options.length)]
  }

  private generateArcOpening(arc: NarrativeArc, subject: Anima, world: World): NarrativeSegment {
    const openings: Record<ArcType, string[]> = {
      life_story: [
        `We turn our attention to ${subject.name}, generation ${subject.generation}. Let us follow their journey.`,
        `Among the many, one stands out. ${subject.name} catches our eye. Their story begins now.`,
      ],
      evolution: [
        `Something remarkable is happening. ${subject.name} is undergoing significant changes.`,
        `Evolution unfolds before us. Watch as ${subject.name} transforms.`,
      ],
      relationship: [
        `Social bonds define existence. ${subject.name} shows us what connection means.`,
        `In the vastness of this universe, relationships form. ${subject.name} is at the center.`,
      ],
      migration: [
        `The journey begins. ${subject.name} leaves the familiar behind, seeking new horizons.`,
        `Movement across the cosmos. ${subject.name} leads us on a migration.`,
      ],
      survival: [
        `Against all odds, ${subject.name} fights to survive. Their story is one of resilience.`,
        `Life is fragile. ${subject.name} faces challenges that test the limits of existence.`,
      ],
      discovery: [
        `The unknown beckons. ${subject.name} ventures where none have gone before.`,
        `Discovery awaits. Follow ${subject.name} into uncharted territory.`,
      ],
      era_chronicle: [
        `We document an age. Through ${subject.name}, we witness history.`,
        `This era shapes all who live in it. ${subject.name} is our window into time.`,
      ],
    }

    const options = openings[arc.type]
    const text = options[Math.floor(Math.random() * options.length)]

    return {
      id: `arc_opening_${arc.id}`,
      text,
      duration: this.calculateDuration(text),
      tone: 'epic',
      eventId: null,
      priority: 80,
      timestamp: Date.now(),
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createNarrativeEngine(): NarrativeEngine {
  return new NarrativeEngine()
}
