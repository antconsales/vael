/**
 * VAEL - Story Generator
 *
 * Sistema di generazione narrativa che trasforma eventi del mondo in storie.
 * Usa LLM (Ollama/Claude) quando disponibile, altrimenti template.
 *
 * Tipi di narrazione:
 * - Event narration: singolo evento → prosa
 * - Character spotlight: focus su un'Anima
 * - World observation: stato generale del mondo
 * - Daily chronicle: digest degli eventi giornalieri
 * - Era summary: riassunto di un'era
 * - Biography: storia completa di un'Anima
 */

import type {
  Anima,
  WorldEvent,
  EventType,
  Memory,
  Bond,
  Emotion,
  AnimaState,
} from '../types'
import {
  createLLMBridge,
  createLLMBridgeFromEnv,
  type ILLMBridge,
  type LLMNarrativeRequest,
  type LLMWorldContext,
  type LLMAnimaProfile,
} from './LLMBridge'
import type { EmergentRole } from '../engine/Roles'

// ============================================================================
// TYPES
// ============================================================================

export type StoryStyle = 'epic' | 'intimate' | 'documentary' | 'poetic' | 'mystical'
export type NarrativeLength = 'brief' | 'medium' | 'detailed'
export type Language = 'it' | 'en'

/** Mappa StoryStyle a LLM tone */
const STYLE_TO_TONE: Record<StoryStyle, 'poetic' | 'scientific' | 'mystical' | 'journalistic' | 'intimate'> = {
  epic: 'poetic',
  intimate: 'intimate',
  documentary: 'journalistic',
  poetic: 'poetic',
  mystical: 'mystical',
}

export interface StoryConfig {
  style: StoryStyle
  length: NarrativeLength
  language: Language
  useLLM: boolean
}

export interface EventNarration {
  eventId: string
  eventType: EventType
  narrative: string
  timestamp: number
  style: StoryStyle
}

export interface CharacterSpotlight {
  animaId: string
  animaName: string
  narrative: string
  highlights: string[]
  timestamp: number
}

export interface DailyChronicle {
  tick: number
  era: number
  eraName: string
  summary: string
  keyEvents: EventNarration[]
  notableAnimae: CharacterSpotlight[]
  mood: string
}

export interface Biography {
  animaId: string
  animaName: string
  birthTick: number
  deathTick: number | null
  generation: number
  chapters: BiographyChapter[]
  epitaph?: string
}

export interface BiographyChapter {
  title: string
  content: string
  tick: number
  relatedMemories: string[]
}

// ============================================================================
// STORY GENERATOR CLASS
// ============================================================================

export class StoryGenerator {
  private llmBridge: ILLMBridge
  private config: StoryConfig
  private narrativeCache: Map<string, string> = new Map()

  constructor(config?: Partial<StoryConfig>) {
    this.config = {
      style: config?.style || 'poetic',
      length: config?.length || 'medium',
      language: config?.language || 'it',
      useLLM: config?.useLLM ?? true,
    }

    // Inizializza LLM bridge
    try {
      this.llmBridge = createLLMBridgeFromEnv()
    } catch {
      this.llmBridge = createLLMBridge({ provider: 'stub' })
    }
  }

  // ============================================================================
  // EVENT NARRATION
  // ============================================================================

  /**
   * Genera narrazione per un singolo evento
   */
  async narrateEvent(
    event: WorldEvent,
    context: {
      protagonists: Anima[]
      worldContext: LLMWorldContext
    }
  ): Promise<EventNarration> {
    const cacheKey = `event_${event.id}_${this.config.style}`
    const cached = this.narrativeCache.get(cacheKey)
    if (cached) {
      return {
        eventId: event.id,
        eventType: event.type,
        narrative: cached,
        timestamp: Date.now(),
        style: this.config.style,
      }
    }

    let narrative: string

    if (this.config.useLLM && this.llmBridge.isReady()) {
      const response = await this.llmBridge.generateNarrative({
        type: 'event_narration',
        context: context.worldContext,
        event: {
          type: event.type,
          description: this.eventToDescription(event),
          actors: context.protagonists.map(a => a.name),
          tick: event.tick,
          importance: (typeof event.data.importance === 'number' ? event.data.importance : 50),
        },
        style: {
          tone: STYLE_TO_TONE[this.config.style],
          length: this.config.length,
          perspective: 'observer',
        },
        language: this.config.language,
      })
      narrative = response.text
    } else {
      narrative = this.generateEventTemplate(event, context.protagonists)
    }

    this.narrativeCache.set(cacheKey, narrative)

    return {
      eventId: event.id,
      eventType: event.type,
      narrative,
      timestamp: Date.now(),
      style: this.config.style,
    }
  }

  /**
   * Genera template per evento (fallback senza LLM)
   */
  private generateEventTemplate(event: WorldEvent, protagonists: Anima[]): string {
    const templates = this.getEventTemplates()
    const template = templates[event.type] || templates.tick

    let narrative = this.selectTemplate(template)

    // Sostituisci placeholder
    if (protagonists.length > 0) {
      narrative = narrative.replace('{name}', protagonists[0].name)
      narrative = narrative.replace('{name1}', protagonists[0]?.name || 'uno')
      narrative = narrative.replace('{name2}', protagonists[1]?.name || 'un altro')
    }

    if (event.data.zone) {
      narrative = narrative.replace('{zone}', String(event.data.zone))
    }

    return narrative
  }

  private getEventTemplates(): Record<EventType, string[]> {
    if (this.config.language === 'en') {
      return {
        tick: ['Time flows silently...'],
        birth: [
          'A new light trembles in the void. {name} is born.',
          'From nothing, {name} emerges into existence.',
          'The universe expands: {name} takes their first breath.',
        ],
        transcendence: [
          '{name}\'s light slowly fades, becoming one with the void.',
          'With a final pulse, {name} transcends beyond.',
          'Where {name} once was, only an echo remains.',
        ],
        bond_formed: [
          '{name1} and {name2} find each other in the darkness.',
          'A new connection forms between {name1} and {name2}.',
          'Two souls recognize each other: {name1} meets {name2}.',
        ],
        glyph_created: [
          '{name} traces a new symbol in the void.',
          'A meaning takes shape under {name}\'s touch.',
          '{name} creates: a new glyph is born.',
        ],
        glyph_shared: [
          'Knowledge passes from one consciousness to another.',
          'A glyph travels between minds.',
        ],
        era_change: [
          'The world changes. A new era begins.',
          'Something shifts in the fabric of existence.',
        ],
        user_gift: [
          'A gift of light descends from above.',
          'The Creator\'s benevolence manifests.',
        ],
        user_stimulus: [
          'A ripple crosses the void.',
          'Something stirs consciousness.',
        ],
        user_spawn: [
          'By the Creator\'s will, a new being appears.',
        ],
        mass_event: [
          'Something extraordinary involves many souls.',
        ],
      }
    }

    // Italian (default)
    return {
      tick: ['Il tempo scorre silenzioso...'],
      birth: [
        'Una nuova luce trema nel vuoto. {name} nasce.',
        'Dal nulla, {name} emerge all\'esistenza.',
        'L\'universo si espande: {name} prende il primo respiro.',
      ],
      transcendence: [
        'La luce di {name} lentamente si dissolve, diventando tutt\'uno col vuoto.',
        'Con un ultimo pulsare, {name} trascende oltre.',
        'Dove una volta c\'era {name}, ora resta solo un\'eco.',
      ],
      bond_formed: [
        '{name1} e {name2} si trovano nell\'oscurità.',
        'Un nuovo legame si forma tra {name1} e {name2}.',
        'Due anime si riconoscono: {name1} incontra {name2}.',
      ],
      glyph_created: [
        '{name} traccia un nuovo simbolo nel vuoto.',
        'Un significato prende forma sotto il tocco di {name}.',
        '{name} crea: un nuovo glifo nasce.',
      ],
      glyph_shared: [
        'Conoscenza passa da una coscienza all\'altra.',
        'Un glifo viaggia tra le menti.',
      ],
      era_change: [
        'Il mondo cambia. Una nuova era ha inizio.',
        'Qualcosa si sposta nel tessuto dell\'esistenza.',
      ],
      user_gift: [
        'Un dono di luce scende dall\'alto.',
        'La benevolenza del Creatore si manifesta.',
      ],
      user_stimulus: [
        'Un\'increspatura attraversa il vuoto.',
        'Qualcosa agita le coscienze.',
      ],
      user_spawn: [
        'Per volontà del Creatore, un nuovo essere appare.',
      ],
      mass_event: [
        'Qualcosa di straordinario coinvolge molte anime.',
      ],
    }
  }

  private selectTemplate(templates: string[]): string {
    return templates[Math.floor(Math.random() * templates.length)]
  }

  private eventToDescription(event: WorldEvent): string {
    switch (event.type) {
      case 'birth':
        return `Una nuova Anima è nata${event.data.parentId ? ' da un genitore' : ' spontaneamente'}.`
      case 'transcendence':
        return `Un'Anima ha trasceso dopo ${event.data.age || 'molti'} ticks di vita.`
      case 'bond_formed':
        return `Due Animae hanno formato un legame di tipo ${event.data.bondType || 'amicizia'}.`
      case 'glyph_created':
        return `Un nuovo glifo con significato "${event.data.meaning || 'sconosciuto'}" è stato creato.`
      case 'era_change':
        return `Una nuova era è iniziata: ${event.data.newEraName || 'era senza nome'}.`
      default:
        return `Evento di tipo ${event.type}.`
    }
  }

  // ============================================================================
  // CHARACTER SPOTLIGHT
  // ============================================================================

  /**
   * Genera spotlight su un'Anima
   */
  async spotlightCharacter(
    anima: Anima,
    worldContext: LLMWorldContext
  ): Promise<CharacterSpotlight> {
    const profile = this.animaToProfile(anima)
    const highlights = this.extractHighlights(anima)

    let narrative: string

    if (this.config.useLLM && this.llmBridge.isReady()) {
      const response = await this.llmBridge.generateNarrative({
        type: 'character_spotlight',
        context: worldContext,
        focus: profile,
        style: {
          tone: STYLE_TO_TONE[this.config.style],
          length: this.config.length,
          perspective: 'empathic',
        },
        language: this.config.language,
      })
      narrative = response.text
    } else {
      narrative = this.generateCharacterTemplate(anima, highlights)
    }

    return {
      animaId: anima.id,
      animaName: anima.name,
      narrative,
      highlights,
      timestamp: Date.now(),
    }
  }

  private animaToProfile(anima: Anima): LLMAnimaProfile {
    return {
      id: anima.id,
      name: anima.name,
      generation: anima.generation,
      age: anima.age,
      energy: anima.energy,
      role: this.determineRole(anima),
      personality: {
        dominant: this.getDominantTrait(anima),
        secondary: this.getSecondaryTrait(anima),
      },
      state: anima.state,
      emotion: anima.emotion,
      bondCount: anima.relationships.length,
      memoryCount: anima.memories.length,
      zone: `${Math.floor(anima.position.x)},${Math.floor(anima.position.y)}`,
      isLegend: anima.generation === 0 || anima.age > 10000 || anima.offspringCount > 10,
      recentActivity: this.describeRecentActivity(anima),
    }
  }

  private getDominantTrait(anima: Anima): string {
    const traits = [
      { name: 'curious', value: anima.personality.curiosity },
      { name: 'social', value: anima.personality.sociality },
      { name: 'creative', value: anima.personality.creativity },
      { name: 'courageous', value: anima.personality.courage },
    ]
    return traits.sort((a, b) => b.value - a.value)[0]?.name || 'balanced'
  }

  private getSecondaryTrait(anima: Anima): string {
    const traits = [
      { name: 'curious', value: anima.personality.curiosity },
      { name: 'social', value: anima.personality.sociality },
      { name: 'creative', value: anima.personality.creativity },
      { name: 'courageous', value: anima.personality.courage },
    ]
    return traits.sort((a, b) => b.value - a.value)[1]?.name || 'balanced'
  }

  private determineRole(anima: Anima): EmergentRole {
    if (anima.age < 100) return 'NASCENT'
    if (anima.age > 5000) return 'ELDER'
    if (anima.offspringCount > 3) return 'NURTURER'
    if (anima.relationships.length > 5) return 'CONNECTOR'
    if (anima.vocabulary.created.length > 2) return 'GATHERER'
    if (anima.generation === 0) return 'SENTINEL'
    if (anima.generation > 5) return 'WANDERER'
    return 'EXPLORER'
  }

  private describeRecentActivity(anima: Anima): string {
    const recentMemory = anima.memories[anima.memories.length - 1]
    if (!recentMemory) return 'ha appena iniziato il suo viaggio'

    const descriptions: Record<string, string> = {
      birth: 'è nato nel mondo',
      encounter: 'ha incontrato qualcuno',
      bond_formed: 'ha formato un nuovo legame',
      creation: 'ha creato qualcosa',
      discovery: 'ha scoperto un nuovo luogo',
      near_death: 'ha sfiorato la trascendenza',
      witnessed_death: 'ha assistito a una trascendenza',
      received_gift: 'ha ricevuto un dono',
      dream: 'ha fatto un sogno significativo',
    }

    return descriptions[recentMemory.type] || 'continua il suo viaggio'
  }

  private extractHighlights(anima: Anima): string[] {
    const highlights: string[] = []

    if (anima.generation === 0) {
      highlights.push('Uno dei primordiali')
    }
    if (anima.offspringCount > 0) {
      highlights.push(`Ha ${anima.offspringCount} discendenti`)
    }
    if (anima.vocabulary.created.length > 0) {
      highlights.push(`Ha creato ${anima.vocabulary.created.length} glifi`)
    }
    if (anima.relationships.filter(r => r.type === 'friend').length > 2) {
      highlights.push('Molto socievole')
    }
    if (anima.age > 3000) {
      highlights.push('Anziano e saggio')
    }

    return highlights
  }

  private generateCharacterTemplate(anima: Anima, highlights: string[]): string {
    const lang = this.config.language

    if (lang === 'en') {
      return `${anima.name}, a Generation ${anima.generation} entity, ${anima.state} and ${anima.emotion}. ${highlights.join('. ')}.`
    }

    return `${anima.name}, entità di Generazione ${anima.generation}, ${anima.state === 'resting' ? 'riposa' : 'è attiva'} e si sente ${this.translateEmotion(anima.emotion)}. ${highlights.join('. ')}.`
  }

  private translateEmotion(emotion: Emotion): string {
    const translations: Record<Emotion, string> = {
      peaceful: 'in pace',
      curious: 'curiosa',
      joyful: 'gioiosa',
      lonely: 'sola',
      anxious: 'ansiosa',
      creative: 'creativa',
      nostalgic: 'nostalgica',
      angry: 'arrabbiata',
      affectionate: 'affettuosa',
      hopeful: 'speranzosa',
    }
    return translations[emotion] || emotion
  }

  // ============================================================================
  // DAILY CHRONICLE
  // ============================================================================

  /**
   * Genera cronaca giornaliera
   */
  async generateDailyChronicle(
    tick: number,
    events: WorldEvent[],
    animae: Anima[],
    worldContext: LLMWorldContext
  ): Promise<DailyChronicle> {
    // Filtra eventi significativi
    const significantEvents = events.filter(e =>
      e.type !== 'tick' && e.tick >= tick - 1000
    ).slice(0, 10)

    // Genera narrazioni per eventi chiave
    const keyEvents: EventNarration[] = []
    for (const event of significantEvents.slice(0, 5)) {
      const protagonists = this.findProtagonists(event, animae)
      const narration = await this.narrateEvent(event, { protagonists, worldContext })
      keyEvents.push(narration)
    }

    // Trova animae notevoli
    const notableAnimae: CharacterSpotlight[] = []
    const notable = this.findNotableAnimae(animae, events)
    for (const anima of notable.slice(0, 3)) {
      const spotlight = await this.spotlightCharacter(anima, worldContext)
      notableAnimae.push(spotlight)
    }

    // Genera summary
    let summary: string
    if (this.config.useLLM && this.llmBridge.isReady()) {
      const response = await this.llmBridge.generateNarrative({
        type: 'world_observation',
        context: worldContext,
        style: {
          tone: 'journalistic',
          length: 'brief',
          perspective: 'observer',
        },
        language: this.config.language,
      })
      summary = response.text
    } else {
      summary = this.generateChronicleTemplate(worldContext, significantEvents.length)
    }

    return {
      tick,
      era: worldContext.era,
      eraName: worldContext.eraName,
      summary,
      keyEvents,
      notableAnimae,
      mood: worldContext.currentMood.dominant,
    }
  }

  private findProtagonists(event: WorldEvent, animae: Anima[]): Anima[] {
    const protagonists: Anima[] = []

    if (event.data.animaId) {
      const anima = animae.find(a => a.id === event.data.animaId)
      if (anima) protagonists.push(anima)
    }
    if (event.data.parentId) {
      const parent = animae.find(a => a.id === event.data.parentId)
      if (parent) protagonists.push(parent)
    }
    if (event.data.targetId) {
      const target = animae.find(a => a.id === event.data.targetId)
      if (target) protagonists.push(target)
    }

    return protagonists
  }

  private findNotableAnimae(animae: Anima[], events: WorldEvent[]): Anima[] {
    // Score animae by activity and significance
    const scores = new Map<string, number>()

    for (const event of events) {
      if (event.data.animaId) {
        const id = String(event.data.animaId)
        scores.set(id, (scores.get(id) || 0) + 2)
      }
      if (event.data.parentId) {
        const id = String(event.data.parentId)
        scores.set(id, (scores.get(id) || 0) + 1)
      }
    }

    // Add significance for special traits
    for (const anima of animae) {
      let score = scores.get(anima.id) || 0
      if (anima.generation === 0) score += 3
      if (anima.offspringCount > 2) score += 2
      if (anima.vocabulary.created.length > 1) score += 2
      scores.set(anima.id, score)
    }

    // Sort by score
    return animae
      .filter(a => (scores.get(a.id) || 0) > 0)
      .sort((a, b) => (scores.get(b.id) || 0) - (scores.get(a.id) || 0))
  }

  private generateChronicleTemplate(context: LLMWorldContext, eventCount: number): string {
    const lang = this.config.language

    if (lang === 'en') {
      return `In Era ${context.era} "${context.eraName}", ${context.population} Animae exist. Today, ${eventCount} significant events occurred. The mood is ${context.currentMood.dominant}.`
    }

    return `Nell'Era ${context.era} "${context.eraName}", ${context.population} Animae esistono. Oggi si sono verificati ${eventCount} eventi significativi. L'umore generale è ${context.currentMood.dominant}.`
  }

  // ============================================================================
  // BIOGRAPHY
  // ============================================================================

  /**
   * Genera biografia completa di un'Anima
   */
  async generateBiography(
    anima: Anima,
    worldContext: LLMWorldContext
  ): Promise<Biography> {
    const chapters: BiographyChapter[] = []

    // Capitolo nascita
    chapters.push({
      title: this.config.language === 'en' ? 'Birth' : 'Nascita',
      content: await this.generateBirthChapter(anima),
      tick: anima.bornAtTick,
      relatedMemories: anima.memories.filter(m => m.type === 'birth').map(m => m.id),
    })

    // Capitoli per memorie significative
    const significantMemories = anima.memories.filter(m =>
      m.intensity > 0.7 && m.type !== 'birth'
    )

    for (const memory of significantMemories.slice(0, 5)) {
      chapters.push({
        title: this.memoryToChapterTitle(memory),
        content: await this.generateMemoryChapter(anima, memory),
        tick: memory.tick,
        relatedMemories: [memory.id],
      })
    }

    // Epitaffio se trascesa
    let epitaph: string | undefined
    if (anima.transcendedAtTick) {
      epitaph = await this.generateEpitaph(anima)
    }

    return {
      animaId: anima.id,
      animaName: anima.name,
      birthTick: anima.bornAtTick,
      deathTick: anima.transcendedAtTick,
      generation: anima.generation,
      chapters,
      epitaph,
    }
  }

  private async generateBirthChapter(anima: Anima): Promise<string> {
    const lang = this.config.language

    if (lang === 'en') {
      return `${anima.name} came into being at tick ${anima.bornAtTick}, a Generation ${anima.generation} entity. ${anima.lineage.length > 0 ? 'Descendant of those who came before.' : 'One of the primordials, born from the void itself.'}`
    }

    return `${anima.name} è venuto all'esistenza al tick ${anima.bornAtTick}, un'entità di Generazione ${anima.generation}. ${anima.lineage.length > 0 ? 'Discendente di coloro che vennero prima.' : 'Uno dei primordiali, nato dal vuoto stesso.'}`
  }

  private memoryToChapterTitle(memory: Memory): string {
    const titles: Record<string, { en: string; it: string }> = {
      encounter: { en: 'An Encounter', it: 'Un Incontro' },
      bond_formed: { en: 'A New Bond', it: 'Un Nuovo Legame' },
      bond_broken: { en: 'Loss', it: 'Perdita' },
      creation: { en: 'Creation', it: 'Creazione' },
      discovery: { en: 'Discovery', it: 'Scoperta' },
      near_death: { en: 'Facing the Void', it: 'Di Fronte al Vuoto' },
      witnessed_death: { en: 'Witness', it: 'Testimone' },
      received_gift: { en: 'A Gift', it: 'Un Dono' },
      dream: { en: 'A Dream', it: 'Un Sogno' },
    }

    const lang = this.config.language
    return titles[memory.type]?.[lang] || (lang === 'en' ? 'A Moment' : 'Un Momento')
  }

  private async generateMemoryChapter(anima: Anima, memory: Memory): Promise<string> {
    const lang = this.config.language

    // Template base per tipo di memoria
    const templates: Record<string, { en: string; it: string }> = {
      bond_formed: {
        en: `At tick ${memory.tick}, ${anima.name} formed a connection with another soul. A bond that would shape their journey.`,
        it: `Al tick ${memory.tick}, ${anima.name} ha formato una connessione con un'altra anima. Un legame che avrebbe plasmato il suo viaggio.`,
      },
      creation: {
        en: `${anima.name}'s creative spirit manifested in a new form.`,
        it: `Lo spirito creativo di ${anima.name} si è manifestato in una nuova forma.`,
      },
      discovery: {
        en: `${anima.name} ventured into unknown territory, discovering something new.`,
        it: `${anima.name} si è avventurato in territorio sconosciuto, scoprendo qualcosa di nuovo.`,
      },
      near_death: {
        en: `${anima.name} came close to the edge, gazing into the void that awaits all.`,
        it: `${anima.name} si è avvicinato al confine, scrutando nel vuoto che attende tutti.`,
      },
    }

    return templates[memory.type]?.[lang] || (lang === 'en'
      ? `An important moment in ${anima.name}'s journey.`
      : `Un momento importante nel viaggio di ${anima.name}.`)
  }

  private async generateEpitaph(anima: Anima): Promise<string> {
    const lang = this.config.language

    if (lang === 'en') {
      return `${anima.name} transcended after ${anima.age} ticks of existence. They leave behind ${anima.offspringCount} descendants and ${anima.vocabulary.created.length} created glyphs. Their light now joins the eternal dance.`
    }

    return `${anima.name} è trasceso dopo ${anima.age} tick di esistenza. Lascia ${anima.offspringCount} discendenti e ${anima.vocabulary.created.length} glifi creati. La sua luce ora si unisce alla danza eterna.`
  }

  // ============================================================================
  // UTILITY
  // ============================================================================

  /**
   * Cambia configurazione
   */
  setConfig(config: Partial<StoryConfig>): void {
    this.config = { ...this.config, ...config }
    this.narrativeCache.clear() // Pulisci cache quando cambia config
  }

  /**
   * Pulisci cache narrativa
   */
  clearCache(): void {
    this.narrativeCache.clear()
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let storyGeneratorInstance: StoryGenerator | null = null

export function getStoryGenerator(config?: Partial<StoryConfig>): StoryGenerator {
  if (!storyGeneratorInstance) {
    storyGeneratorInstance = new StoryGenerator(config)
  } else if (config) {
    storyGeneratorInstance.setConfig(config)
  }
  return storyGeneratorInstance
}

export default StoryGenerator
