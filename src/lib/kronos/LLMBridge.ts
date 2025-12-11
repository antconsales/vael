/**
 * VAEL - LLM Bridge
 *
 * Interfaccia preparatoria per futura integrazione con LLM.
 * Definisce il contratto per comunicare con un modello linguistico
 * che possa generare narrazioni più sofisticate.
 *
 * PRINCIPIO FONDAMENTALE:
 * - L'LLM può solo LEGGERE dati dal mondo
 * - L'LLM può solo GENERARE testo narrativo
 * - L'LLM NON PUÒ MAI modificare lo stato del mondo
 *
 * NOTA: Questo file NON implementa chiamate reali a LLM.
 * Definisce solo interfacce e tipi per futura integrazione.
 */

import { Anima, World, WorldEvent } from '../types'
import { EmergentRole } from '../engine/Roles'

// ============================================================================
// TYPES - Input per LLM
// ============================================================================

/**
 * Snapshot compatto del mondo per l'LLM.
 * Contiene solo le informazioni necessarie per generare narrativa.
 */
export interface LLMWorldContext {
  // Tempo
  tick: number
  era: number
  eraName: string
  season: string
  cycle: string  // Time of day cycle (dawn, noon, dusk, night)

  // Statistiche globali
  population: number
  maxGeneration: number
  averageEnergy: number
  averageAge: number

  // Top Animae (protagonisti)
  protagonists: LLMAnimaProfile[]

  // Eventi recenti
  recentEvents: LLMEventSummary[]

  // Temi/mood corrente
  currentMood: WorldMood

  // Storia recente
  recentHistory: string[]
}

/**
 * Profilo compatto di un'Anima per l'LLM.
 */
export interface LLMAnimaProfile {
  id: string
  name: string
  generation: number
  age: number
  energy: number
  role: EmergentRole
  personality: {
    dominant: string      // Tratto dominante
    secondary: string     // Tratto secondario
  }
  state: string
  emotion: string
  bondCount: number
  memoryCount: number
  zone: string
  isLegend: boolean
  recentActivity: string  // Breve descrizione attività recente
}

/**
 * Riassunto evento per LLM.
 */
export interface LLMEventSummary {
  type: string
  tick: number
  importance: number
  description: string
  actors: string[]        // Nomi delle Animae coinvolte
}

/**
 * Mood/atmosfera del mondo.
 */
export interface WorldMood {
  tension: number         // 0-1, quanto è teso il mondo
  activity: number        // 0-1, quanto è attivo
  harmony: number         // 0-1, quanto è armonioso
  mystery: number         // 0-1, quanto è misterioso
  dominant: 'peaceful' | 'tense' | 'thriving' | 'declining' | 'transforming'
}

// ============================================================================
// TYPES - Output da LLM
// ============================================================================

/**
 * Richiesta di generazione narrativa.
 */
export interface LLMNarrativeRequest {
  type: NarrativeRequestType
  context: LLMWorldContext
  focus?: LLMAnimaProfile     // Anima su cui concentrarsi (opzionale)
  event?: LLMEventSummary     // Evento da narrare (opzionale)
  style?: NarrativeStyle
  maxLength?: number          // Caratteri massimi
  language?: 'it' | 'en'
}

export type NarrativeRequestType =
  | 'world_observation'       // Osservazione generale del mondo
  | 'event_narration'         // Narrazione di un evento specifico
  | 'character_spotlight'     // Focus su un'Anima
  | 'era_summary'             // Riassunto di un'era
  | 'relationship_story'      // Storia di una relazione
  | 'poetic_interlude'        // Intermezzo poetico

export interface NarrativeStyle {
  tone: 'poetic' | 'scientific' | 'mystical' | 'journalistic' | 'intimate'
  length: 'brief' | 'medium' | 'detailed'
  perspective: 'observer' | 'omniscient' | 'empathic'
}

/**
 * Risposta dall'LLM.
 */
export interface LLMNarrativeResponse {
  success: boolean
  text: string
  metadata?: {
    tokensUsed?: number
    model?: string
    generatedAt: number
  }
  error?: string
}

// ============================================================================
// LLM BRIDGE INTERFACE
// ============================================================================

/**
 * Interfaccia per il bridge LLM.
 * Qualsiasi implementazione deve rispettare questo contratto.
 */
export interface ILLMBridge {
  /**
   * Nome del provider LLM.
   */
  readonly provider: string

  /**
   * Verifica se il bridge è configurato e pronto.
   */
  isReady(): boolean

  /**
   * Genera narrativa basata sulla richiesta.
   */
  generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse>

  /**
   * Genera un titolo/nome per un'era.
   */
  generateEraName(context: LLMWorldContext): Promise<string>

  /**
   * Genera un titolo per una leggenda.
   */
  generateLegendTitle(profile: LLMAnimaProfile): Promise<string>
}

// ============================================================================
// CONTEXT BUILDERS
// ============================================================================

/**
 * Costruisce il contesto LLM dal mondo.
 */
export function buildLLMContext(
  world: World,
  protagonists: Anima[],
  recentEvents: WorldEvent[],
  roles: Map<string, EmergentRole>
): LLMWorldContext {
  return {
    tick: world.time.tick,
    era: world.time.era,
    eraName: world.time.eraName,
    season: world.time.season,
    cycle: world.time.cycle,

    population: world.stats.population,
    maxGeneration: world.stats.maxGeneration,
    averageEnergy: world.stats.averageEnergy,
    averageAge: world.stats.averageAge,

    protagonists: protagonists.slice(0, 5).map(a =>
      buildAnimaProfile(a, roles.get(a.id) || 'UNKNOWN')
    ),

    recentEvents: recentEvents.slice(0, 10).map(e => ({
      type: e.type,
      tick: e.tick,
      importance: (e.data.importance as number) || 50,
      description: (e.data.description as string) || e.type,
      actors: (e.data.actors as string[]) || [],
    })),

    currentMood: calculateWorldMood(world, recentEvents),

    recentHistory: [],  // Da popolare con narrativa passata
  }
}

/**
 * Costruisce un profilo Anima per LLM.
 */
export function buildAnimaProfile(
  anima: Anima,
  role: EmergentRole
): LLMAnimaProfile {
  // Trova tratto dominante
  const traits = Object.entries(anima.personality)
    .sort((a, b) => (b[1] as number) - (a[1] as number))

  const dominant = traits[0][0]
  const secondary = traits[1][0]

  // Determina zona
  const zone = getZoneName(anima.position)

  // Attività recente
  const recentMemory = anima.memories[anima.memories.length - 1]
  const recentActivity = recentMemory
    ? describeMemory(recentMemory)
    : 'nessuna attività recente'

  return {
    id: anima.id,
    name: anima.name,
    generation: anima.generation,
    age: anima.age,
    energy: anima.energy,
    role,
    personality: {
      dominant,
      secondary,
    },
    state: anima.state,
    emotion: anima.emotion,
    bondCount: anima.relationships.length,
    memoryCount: anima.memories.length,
    zone,
    isLegend: anima.age > 3000 || anima.relationships.length > 5,
    recentActivity,
  }
}

/**
 * Calcola il mood del mondo.
 */
function calculateWorldMood(
  world: World,
  recentEvents: WorldEvent[]
): WorldMood {
  const { stats } = world

  // Tension: alta se popolazione bassa o molte trascendenze
  const deathEvents = recentEvents.filter(e => e.type === 'transcendence').length
  const tension = Math.min(1,
    (deathEvents / 10) +
    (stats.population < 10 ? 0.5 : 0)
  )

  // Activity: basata su eventi e movimento
  const activity = Math.min(1, recentEvents.length / 20)

  // Harmony: basata su bond e energia media
  const bondEvents = recentEvents.filter(e => e.type === 'bond_formed').length
  const harmony = Math.min(1,
    (stats.averageEnergy / 100) * 0.5 +
    (bondEvents / 5) * 0.5
  )

  // Mystery: aumenta con eventi rari (use era_change, glyph_created as proxy for rare)
  const rareEvents = recentEvents.filter(e =>
    e.type === 'era_change' || e.type === 'glyph_created'
  ).length
  const mystery = Math.min(1, rareEvents / 5)

  // Dominant mood
  let dominant: WorldMood['dominant'] = 'peaceful'
  if (tension > 0.6) dominant = 'tense'
  else if (activity > 0.7 && harmony > 0.5) dominant = 'thriving'
  else if (stats.population < world.stats.population * 0.5) dominant = 'declining'
  else if (mystery > 0.5) dominant = 'transforming'

  return {
    tension,
    activity,
    harmony,
    mystery,
    dominant,
  }
}

function getZoneName(position: { x: number; y: number }): string {
  const { x, y } = position
  const w = 80, h = 60

  if (x >= w * 0.1 && x <= w * 0.35 && y >= h * 0.35 && y <= h * 0.65) return 'Nexus'
  if (x >= w * 0.55 && x <= w * 0.85 && y >= h * 0.3 && y <= h * 0.55) return 'Grove'
  if (x >= w * 0.25 && x <= w * 0.75 && y >= h * 0.65 && y <= h * 0.9) return 'Depths'
  if (x >= w * 0.3 && x <= w * 0.7 && y >= h * 0.05 && y <= h * 0.3) return 'Peaks'
  return 'Void'
}

function describeMemory(memory: { type: string; data: Record<string, unknown> }): string {
  switch (memory.type) {
    case 'birth': return 'è nato'
    case 'bond_formed': return `ha formato un legame con ${memory.data.targetName || 'qualcuno'}`
    case 'creation': return 'ha creato qualcosa'
    case 'exploration': return 'ha esplorato'
    case 'interaction': return 'ha interagito'
    default: return memory.type
  }
}

// ============================================================================
// STUB IMPLEMENTATION (per test senza LLM reale)
// ============================================================================

/**
 * Implementazione stub che non usa un LLM reale.
 * Genera testo semplice basato su template.
 */
export class StubLLMBridge implements ILLMBridge {
  readonly provider = 'stub'

  isReady(): boolean {
    return true
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    const { type, context, focus, event, style, language = 'it' } = request

    let text = ''

    switch (type) {
      case 'world_observation':
        text = this.generateWorldObservation(context, language)
        break
      case 'event_narration':
        text = event
          ? this.generateEventNarration(event, language)
          : 'Nessun evento da narrare.'
        break
      case 'character_spotlight':
        text = focus
          ? this.generateCharacterSpotlight(focus, language)
          : 'Nessun protagonista selezionato.'
        break
      default:
        text = 'Narrativa non disponibile.'
    }

    return {
      success: true,
      text,
      metadata: {
        generatedAt: Date.now(),
        model: 'stub',
      },
    }
  }

  async generateEraName(context: LLMWorldContext): Promise<string> {
    const adjectives = [
      'Silente', 'Luminosa', 'Oscura', 'Fluida', 'Cristallina',
      'Pulsante', 'Dormiente', 'Risvegliata', 'Fluttuante', 'Ardente'
    ]
    const nouns = [
      'Ombre', 'Echi', 'Scintille', 'Onde', 'Radici',
      'Venti', 'Correnti', 'Sussurri', 'Memorie', 'Legami'
    ]

    const adj = adjectives[context.era % adjectives.length]
    const noun = nouns[(context.era + 3) % nouns.length]

    return `Era delle ${noun} ${adj.toLowerCase()}`
  }

  async generateLegendTitle(profile: LLMAnimaProfile): Promise<string> {
    const titles: Record<EmergentRole, string[]> = {
      EXPLORER: ['Il Pioniere', 'L\'Orizzonnte', 'Il Cercatore'],
      CONNECTOR: ['Il Ponte', 'Il Tessitore', 'L\'Unione'],
      GATHERER: ['Il Custode', 'La Riserva', 'Il Saggio'],
      HERMIT: ['L\'Ombra', 'Il Silenzioso', 'L\'Eremita'],
      SENTINEL: ['La Vedetta', 'Il Guardiano', 'L\'Occhio'],
      NURTURER: ['Il Protettore', 'La Radice', 'Il Rifugio'],
      WANDERER: ['Il Vagabondo', 'La Brezza', 'Il Pellegrino'],
      ELDER: ['L\'Antico', 'La Memoria', 'Il Fondatore'],
      NASCENT: ['La Promessa', 'L\'Alba', 'Il Seme'],
      UNKNOWN: ['L\'Enigma', 'Il Mistero', 'L\'Ignoto'],
    }

    const options = titles[profile.role] || titles.UNKNOWN
    return options[Math.floor(Math.random() * options.length)]
  }

  private generateWorldObservation(context: LLMWorldContext, lang: string): string {
    const { population, era, eraName, currentMood, protagonists } = context

    if (lang === 'it') {
      let text = `L'${eraName} prosegue. `
      text += `${population} Animae abitano il mondo. `

      if (currentMood.dominant === 'thriving') {
        text += 'La vita fiorisce, i legami si moltiplicano.'
      } else if (currentMood.dominant === 'tense') {
        text += 'Una tensione sottile pervade l\'atmosfera.'
      } else if (currentMood.dominant === 'declining') {
        text += 'I numeri calano, ma la resilienza persiste.'
      }

      if (protagonists.length > 0) {
        text += ` ${protagonists[0].name} emerge come figura centrale.`
      }

      return text
    }

    // English fallback
    return `Era ${era} continues. ${population} Animae inhabit the world.`
  }

  private generateEventNarration(event: LLMEventSummary, lang: string): string {
    return event.description
  }

  private generateCharacterSpotlight(profile: LLMAnimaProfile, lang: string): string {
    if (lang === 'it') {
      return `${profile.name}, ${profile.role.toLowerCase()} della Generazione ${profile.generation}, ` +
        `vive con ${profile.energy.toFixed(0)}% di energia. ` +
        `Recentemente, ${profile.recentActivity}.`
    }
    return `${profile.name}, a Generation ${profile.generation} ${profile.role.toLowerCase()}.`
  }
}

// ============================================================================
// OLLAMA IMPLEMENTATION (Local LLM)
// ============================================================================

/**
 * Implementazione per Ollama (LLM locale).
 * Usa modelli come llama3, mistral, etc.
 */
export class OllamaLLMBridge implements ILLMBridge {
  readonly provider = 'ollama'
  private baseUrl: string
  private model: string

  constructor(config: { baseUrl?: string; model?: string } = {}) {
    this.baseUrl = config.baseUrl || 'http://localhost:11434'
    this.model = config.model || 'llama3'
  }

  isReady(): boolean {
    // In produzione, verificare che Ollama sia in esecuzione
    return true
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    const prompt = this.buildPrompt(request)

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt,
          stream: false,
          options: {
            temperature: 0.8,
            top_p: 0.9,
            max_tokens: request.maxLength || 500,
          },
        }),
      })

      if (!response.ok) {
        throw new Error(`Ollama error: ${response.status}`)
      }

      const data = await response.json()

      return {
        success: true,
        text: data.response || '',
        metadata: {
          model: this.model,
          generatedAt: Date.now(),
        },
      }
    } catch (error) {
      console.error('[OllamaLLMBridge] Error:', error)
      // Fallback a stub
      const stub = new StubLLMBridge()
      return stub.generateNarrative(request)
    }
  }

  async generateEraName(context: LLMWorldContext): Promise<string> {
    const prompt = `Genera un nome poetico per un'era in un mondo alieno.
Era numero: ${context.era}
Popolazione: ${context.population}
Mood: ${context.currentMood.dominant}
Stagione: ${context.season}

Rispondi SOLO con il nome dell'era, niente altro. Esempio: "Era delle Ombre Fluide"
Nome:`

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          prompt,
          stream: false,
          options: { temperature: 0.9, max_tokens: 50 },
        }),
      })

      if (!response.ok) throw new Error('Ollama error')

      const data = await response.json()
      const text = (data.response || '').trim().split('\n')[0]
      return text || `Era ${context.era}`
    } catch {
      return `Era delle ${['Ombre', 'Luci', 'Onde', 'Echi'][context.era % 4]} ${['Silenziose', 'Fluide', 'Pulsanti', 'Eterne'][context.era % 4]}`
    }
  }

  async generateLegendTitle(profile: LLMAnimaProfile): Promise<string> {
    const stub = new StubLLMBridge()
    return stub.generateLegendTitle(profile)
  }

  private buildPrompt(request: LLMNarrativeRequest): string {
    const { type, context, focus, event, style, language = 'it' } = request
    const lang = language === 'it' ? 'italiano' : 'inglese'

    let systemPrompt = `Sei un narratore poetico per VAEL, un mondo alieno dove creature chiamate Animae evolvono, formano legami, e trascendono.
Scrivi in ${lang}, in modo ${style?.tone || 'poetico'} e ${style?.length || 'breve'}.
Non usare liste o formattazione. Solo prosa fluida.`

    let contextPrompt = `
CONTESTO MONDO:
- Era: ${context.eraName} (era ${context.era})
- Popolazione: ${context.population} Animae
- Generazione massima: ${context.maxGeneration}
- Mood: ${context.currentMood.dominant}
- Ciclo: ${context.cycle}
- Stagione: ${context.season}
`

    if (context.protagonists.length > 0) {
      contextPrompt += '\nPROTAGONISTI:\n'
      for (const p of context.protagonists.slice(0, 3)) {
        contextPrompt += `- ${p.name} (Gen ${p.generation}, ${p.role}): ${p.emotion}, ${p.recentActivity}\n`
      }
    }

    let taskPrompt = ''
    switch (type) {
      case 'world_observation':
        taskPrompt = 'Descrivi brevemente lo stato attuale del mondo. Max 3 frasi.'
        break
      case 'event_narration':
        taskPrompt = event
          ? `Narra questo evento: ${event.description}. Coinvolti: ${event.actors.join(', ')}`
          : 'Descrivi un momento significativo.'
        break
      case 'character_spotlight':
        taskPrompt = focus
          ? `Racconta brevemente di ${focus.name}, ${focus.role}. Età: ${focus.age}, Stato: ${focus.state}, Emozione: ${focus.emotion}`
          : 'Descrivi un Anima significativa.'
        break
      case 'poetic_interlude':
        taskPrompt = 'Scrivi 2-3 righe poetiche sull\'essenza di questo momento nel mondo.'
        break
      default:
        taskPrompt = 'Osserva e narra.'
    }

    return `${systemPrompt}\n\n${contextPrompt}\n\nCOMPITO: ${taskPrompt}\n\nNARRAZIONE:`
  }
}

// ============================================================================
// ANTHROPIC IMPLEMENTATION (Claude API)
// ============================================================================

/**
 * Implementazione per Claude API.
 */
export class AnthropicLLMBridge implements ILLMBridge {
  readonly provider = 'anthropic'
  private apiKey: string
  private model: string

  constructor(config: { apiKey: string; model?: string }) {
    this.apiKey = config.apiKey
    this.model = config.model || 'claude-3-haiku-20240307'
  }

  isReady(): boolean {
    return !!this.apiKey
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    const prompt = this.buildPrompt(request)

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: this.model,
          max_tokens: request.maxLength || 500,
          messages: [{ role: 'user', content: prompt }],
        }),
      })

      if (!response.ok) {
        throw new Error(`Anthropic error: ${response.status}`)
      }

      const data = await response.json()
      const text = data.content?.[0]?.text || ''

      return {
        success: true,
        text,
        metadata: {
          model: this.model,
          tokensUsed: data.usage?.output_tokens,
          generatedAt: Date.now(),
        },
      }
    } catch (error) {
      console.error('[AnthropicLLMBridge] Error:', error)
      const stub = new StubLLMBridge()
      return stub.generateNarrative(request)
    }
  }

  async generateEraName(context: LLMWorldContext): Promise<string> {
    const stub = new StubLLMBridge()
    return stub.generateEraName(context)
  }

  async generateLegendTitle(profile: LLMAnimaProfile): Promise<string> {
    const stub = new StubLLMBridge()
    return stub.generateLegendTitle(profile)
  }

  private buildPrompt(request: LLMNarrativeRequest): string {
    // Simile a Ollama
    const ollama = new OllamaLLMBridge()
    return (ollama as unknown as { buildPrompt: (r: LLMNarrativeRequest) => string }).buildPrompt(request)
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export type LLMProvider = 'stub' | 'ollama' | 'anthropic'

export interface LLMBridgeConfig {
  provider: LLMProvider
  apiKey?: string
  baseUrl?: string
  model?: string
}

/**
 * Crea un bridge LLM basato sulla configurazione.
 */
export function createLLMBridge(config?: LLMBridgeConfig): ILLMBridge {
  if (!config) {
    return new StubLLMBridge()
  }

  switch (config.provider) {
    case 'ollama':
      return new OllamaLLMBridge({
        baseUrl: config.baseUrl,
        model: config.model,
      })

    case 'anthropic':
      if (!config.apiKey) {
        console.warn('[LLMBridge] Anthropic richiede apiKey, usando stub')
        return new StubLLMBridge()
      }
      return new AnthropicLLMBridge({
        apiKey: config.apiKey,
        model: config.model,
      })

    case 'stub':
    default:
      return new StubLLMBridge()
  }
}

/**
 * Crea un bridge LLM dalle variabili d'ambiente.
 */
export function createLLMBridgeFromEnv(): ILLMBridge {
  const provider = (process.env.VAEL_LLM_PROVIDER || 'stub') as LLMProvider
  const apiKey = process.env.VAEL_LLM_API_KEY
  const baseUrl = process.env.VAEL_LLM_BASE_URL
  const model = process.env.VAEL_LLM_MODEL

  return createLLMBridge({ provider, apiKey, baseUrl, model })
}
