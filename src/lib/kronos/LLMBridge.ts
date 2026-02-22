/**
 * VAEL - LLM Bridge
 *
 * Preparatory interface for future LLM integration.
 * Defines the contract for communicating with a language model
 * that can generate more sophisticated narratives.
 *
 * FUNDAMENTAL PRINCIPLE:
 * - The LLM can only READ data from the world
 * - The LLM can only GENERATE narrative text
 * - The LLM can NEVER modify the world state
 *
 * NOTE: This file does NOT implement real LLM calls.
 * It only defines interfaces and types for future integration.
 */

import { Anima, World, WorldEvent } from '../types'
import { EmergentRole } from '../engine/Roles'

// ============================================================================
// TYPES - Input for LLM
// ============================================================================

/**
 * Compact world snapshot for the LLM.
 * Contains only the information needed to generate narrative.
 */
export interface LLMWorldContext {
  // Time
  tick: number
  era: number
  eraName: string
  season: string
  cycle: string  // Time of day cycle (dawn, noon, dusk, night)

  // Global statistics
  population: number
  maxGeneration: number
  averageEnergy: number
  averageAge: number

  // Top Animae (protagonists)
  protagonists: LLMAnimaProfile[]

  // Recent events
  recentEvents: LLMEventSummary[]

  // Current themes/mood
  currentMood: WorldMood

  // Recent history
  recentHistory: string[]
}

/**
 * Compact Anima profile for the LLM.
 */
export interface LLMAnimaProfile {
  id: string
  name: string
  generation: number
  age: number
  energy: number
  role: EmergentRole
  personality: {
    dominant: string      // Dominant trait
    secondary: string     // Secondary trait
  }
  state: string
  emotion: string
  bondCount: number
  memoryCount: number
  zone: string
  isLegend: boolean
  recentActivity: string  // Brief description of recent activity
}

/**
 * Event summary for LLM.
 */
export interface LLMEventSummary {
  type: string
  tick: number
  importance: number
  description: string
  actors: string[]        // Names of the Animae involved
}

/**
 * World mood/atmosphere.
 */
export interface WorldMood {
  tension: number         // 0-1, how tense the world is
  activity: number        // 0-1, how active it is
  harmony: number         // 0-1, how harmonious it is
  mystery: number         // 0-1, how mysterious it is
  dominant: 'peaceful' | 'tense' | 'thriving' | 'declining' | 'transforming'
}

// ============================================================================
// TYPES - Output from LLM
// ============================================================================

/**
 * Narrative generation request.
 */
export interface LLMNarrativeRequest {
  type: NarrativeRequestType
  context: LLMWorldContext
  focus?: LLMAnimaProfile     // Anima to focus on (optional)
  event?: LLMEventSummary     // Event to narrate (optional)
  style?: NarrativeStyle
  maxLength?: number          // Maximum characters
  language?: 'it' | 'en'
}

export type NarrativeRequestType =
  | 'world_observation'       // General world observation
  | 'event_narration'         // Narration of a specific event
  | 'character_spotlight'     // Focus on an Anima
  | 'era_summary'             // Summary of an era
  | 'relationship_story'      // Story of a relationship
  | 'poetic_interlude'        // Poetic interlude

export interface NarrativeStyle {
  tone: 'poetic' | 'scientific' | 'mystical' | 'journalistic' | 'intimate'
  length: 'brief' | 'medium' | 'detailed'
  perspective: 'observer' | 'omniscient' | 'empathic'
}

/**
 * Response from LLM.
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
 * Interface for the LLM bridge.
 * Any implementation must respect this contract.
 */
export interface ILLMBridge {
  /**
   * Name of the LLM provider.
   */
  readonly provider: string

  /**
   * Check if the bridge is configured and ready.
   */
  isReady(): boolean

  /**
   * Generate narrative based on the request.
   */
  generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse>

  /**
   * Generate a title/name for an era.
   */
  generateEraName(context: LLMWorldContext): Promise<string>

  /**
   * Generate a title for a legend.
   */
  generateLegendTitle(profile: LLMAnimaProfile): Promise<string>
}

// ============================================================================
// CONTEXT BUILDERS
// ============================================================================

/**
 * Builds the LLM context from the world.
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

    recentHistory: [],  // To be populated with past narrative
  }
}

/**
 * Builds an Anima profile for LLM.
 */
export function buildAnimaProfile(
  anima: Anima,
  role: EmergentRole
): LLMAnimaProfile {
  // Find dominant trait
  const traits = Object.entries(anima.personality)
    .sort((a, b) => (b[1] as number) - (a[1] as number))

  const dominant = traits[0][0]
  const secondary = traits[1][0]

  // Determine zone
  const zone = getZoneName(anima.position)

  // Recent activity
  const recentMemory = anima.memories[anima.memories.length - 1]
  const recentActivity = recentMemory
    ? describeMemory(recentMemory)
    : 'no recent activity'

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
 * Calculates the world mood.
 */
function calculateWorldMood(
  world: World,
  recentEvents: WorldEvent[]
): WorldMood {
  const { stats } = world

  // Tension: high if population is low or many transcendences
  const deathEvents = recentEvents.filter(e => e.type === 'transcendence').length
  const tension = Math.min(1,
    (deathEvents / 10) +
    (stats.population < 10 ? 0.5 : 0)
  )

  // Activity: based on events and movement
  const activity = Math.min(1, recentEvents.length / 20)

  // Harmony: based on bonds and average energy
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
    case 'birth': return 'was born'
    case 'bond_formed': return `formed a bond with ${memory.data.targetName || 'someone'}`
    case 'creation': return 'created something'
    case 'exploration': return 'explored'
    case 'interaction': return 'interacted'
    default: return memory.type
  }
}

// ============================================================================
// RETRY & CIRCUIT BREAKER UTILITIES
// ============================================================================

/**
 * Circuit breaker to prevent hammering a failing service.
 * Opens after `threshold` failures, re-closes after `resetTimeout` ms.
 */
class CircuitBreaker {
  private failures = 0
  private lastFailureTime = 0
  private isOpen = false

  constructor(
    private threshold: number = 5,
    private resetTimeout: number = 60000, // 1 minute
  ) {}

  canAttempt(): boolean {
    if (!this.isOpen) return true
    // Check if enough time has passed to try again (half-open)
    if (Date.now() - this.lastFailureTime > this.resetTimeout) {
      this.isOpen = false
      this.failures = 0
      return true
    }
    return false
  }

  recordSuccess(): void {
    this.failures = 0
    this.isOpen = false
  }

  recordFailure(): void {
    this.failures++
    this.lastFailureTime = Date.now()
    if (this.failures >= this.threshold) {
      this.isOpen = true
      console.warn(`[CircuitBreaker] OPEN after ${this.failures} failures, will retry after ${this.resetTimeout}ms`)
    }
  }

  getState(): 'closed' | 'open' | 'half-open' {
    if (!this.isOpen) return 'closed'
    if (Date.now() - this.lastFailureTime > this.resetTimeout) return 'half-open'
    return 'open'
  }
}

/**
 * Retry a function with exponential backoff.
 * Delays: 1s, 4s, 16s (base^attempt * 1000ms)
 */
async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number
    baseDelayMs?: number
    backoffMultiplier?: number
    circuitBreaker?: CircuitBreaker
    label?: string
  } = {},
): Promise<T> {
  const {
    maxRetries = 3,
    baseDelayMs = 1000,
    backoffMultiplier = 4,
    circuitBreaker,
    label = 'LLM',
  } = options

  if (circuitBreaker && !circuitBreaker.canAttempt()) {
    throw new Error(`[${label}] Circuit breaker is open`)
  }

  let lastError: Error | null = null

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const result = await fn()
      circuitBreaker?.recordSuccess()
      return result
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error))

      // Don't retry on rate limits (429) - let circuit breaker handle it
      if (lastError.message.includes('429')) {
        circuitBreaker?.recordFailure()
        throw lastError
      }

      if (attempt < maxRetries - 1) {
        const delay = baseDelayMs * Math.pow(backoffMultiplier, attempt)
        console.warn(`[${label}] Attempt ${attempt + 1}/${maxRetries} failed, retrying in ${delay}ms:`, lastError.message)
        await new Promise(resolve => setTimeout(resolve, delay))
      }
    }
  }

  circuitBreaker?.recordFailure()
  throw lastError!
}

// ============================================================================
// STUB IMPLEMENTATION (for testing without real LLM)
// ============================================================================

/**
 * Stub implementation that doesn't use a real LLM.
 * Generates simple text based on templates.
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
          : 'No event to narrate.'
        break
      case 'character_spotlight':
        text = focus
          ? this.generateCharacterSpotlight(focus, language)
          : 'No protagonist selected.'
        break
      default:
        text = 'Narrative not available.'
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
 * Implementation for Ollama (local LLM).
 * Uses models like llama3, mistral, etc.
 */
export class OllamaLLMBridge implements ILLMBridge {
  readonly provider = 'ollama'
  private baseUrl: string
  private model: string
  private circuitBreaker = new CircuitBreaker(5, 60000)

  constructor(config: { baseUrl?: string; model?: string } = {}) {
    this.baseUrl = config.baseUrl || 'http://localhost:11434'
    this.model = config.model || 'llama3'
  }

  isReady(): boolean {
    return this.circuitBreaker.canAttempt()
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    const prompt = this.buildPrompt(request)

    try {
      return await withRetry(
        async () => {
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
          } as LLMNarrativeResponse
        },
        {
          maxRetries: 3,
          baseDelayMs: 1000,
          backoffMultiplier: 4,
          circuitBreaker: this.circuitBreaker,
          label: 'OllamaLLMBridge',
        },
      )
    } catch (error) {
      console.error('[OllamaLLMBridge] All retries exhausted:', error)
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
 * Implementation for Claude API.
 */
export class AnthropicLLMBridge implements ILLMBridge {
  readonly provider = 'anthropic'
  private apiKey: string
  private model: string
  private circuitBreaker = new CircuitBreaker(5, 60000)

  constructor(config: { apiKey: string; model?: string }) {
    this.apiKey = config.apiKey
    this.model = config.model || 'claude-3-haiku-20240307'
  }

  isReady(): boolean {
    return !!this.apiKey && this.circuitBreaker.canAttempt()
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    const prompt = this.buildPrompt(request)

    try {
      return await withRetry(
        async () => {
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
          } as LLMNarrativeResponse
        },
        {
          maxRetries: 3,
          baseDelayMs: 1000,
          backoffMultiplier: 4,
          circuitBreaker: this.circuitBreaker,
          label: 'AnthropicLLMBridge',
        },
      )
    } catch (error) {
      console.error('[AnthropicLLMBridge] All retries exhausted:', error)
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
    // Similar to Ollama
    const ollama = new OllamaLLMBridge()
    return (ollama as unknown as { buildPrompt: (r: LLMNarrativeRequest) => string }).buildPrompt(request)
  }
}

// ============================================================================
// GEMINI IMPLEMENTATION (Google AI)
// ============================================================================

/**
 * Rate limiter for API calls
 * Gemini Free tier: 15 RPM, 1500 req/day
 */
class RateLimiter {
  private timestamps: number[] = []
  private dailyCount = 0
  private lastDayReset = Date.now()

  constructor(
    private maxPerMinute: number = 10,  // Conservative: 10 instead of 15
    private maxPerDay: number = 500     // Conservative: 500 instead of 1500
  ) {}

  canMakeRequest(): boolean {
    const now = Date.now()

    // Reset daily counter if new day
    if (now - this.lastDayReset > 24 * 60 * 60 * 1000) {
      this.dailyCount = 0
      this.lastDayReset = now
    }

    // Check daily limit
    if (this.dailyCount >= this.maxPerDay) {
      console.warn('[RateLimiter] Daily limit reached')
      return false
    }

    // Clean old timestamps (older than 1 minute)
    this.timestamps = this.timestamps.filter(t => now - t < 60000)

    // Check per-minute limit
    if (this.timestamps.length >= this.maxPerMinute) {
      console.warn('[RateLimiter] Per-minute limit reached')
      return false
    }

    return true
  }

  recordRequest() {
    this.timestamps.push(Date.now())
    this.dailyCount++
  }

  getStats() {
    return {
      requestsThisMinute: this.timestamps.length,
      requestsToday: this.dailyCount,
      canRequest: this.canMakeRequest(),
    }
  }
}

/**
 * Implementation for Google Gemini API.
 * Uses gemini-1.5-flash for fast, cheap responses.
 */
export class GeminiLLMBridge implements ILLMBridge {
  readonly provider = 'gemini'
  private apiKey: string
  private model: string
  private rateLimiter: RateLimiter

  constructor(config: { apiKey: string; model?: string }) {
    this.apiKey = config.apiKey
    this.model = config.model || 'gemini-2.0-flash-exp'
    this.rateLimiter = new RateLimiter(10, 500)  // 10/min, 500/day
  }

  isReady(): boolean {
    return !!this.apiKey && this.rateLimiter.canMakeRequest()
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    if (!this.rateLimiter.canMakeRequest()) {
      console.log('[GeminiLLMBridge] Rate limited, using stub')
      const stub = new StubLLMBridge()
      return stub.generateNarrative(request)
    }

    const prompt = this.buildPrompt(request)

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.8,
              topP: 0.9,
              maxOutputTokens: request.maxLength || 300,
            },
          }),
        }
      )

      this.rateLimiter.recordRequest()

      if (!response.ok) {
        // Handle errors gracefully - return fallback instead of throwing
        if (response.status === 429) {
          console.warn('[GeminiLLMBridge] Rate limited - using fallback')
          const stub = new StubLLMBridge()
          return stub.generateNarrative(request)
        } else if (response.status === 404) {
          console.warn('[GeminiLLMBridge] Model not found:', this.model)
          const stub = new StubLLMBridge()
          return stub.generateNarrative(request)
        }
        // For other errors, also use fallback
        console.warn('[GeminiLLMBridge] API error:', response.status)
        const stub = new StubLLMBridge()
        return stub.generateNarrative(request)
      }

      const data = await response.json()
      console.log('[GeminiLLMBridge] Success with model:', this.model)
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

      return {
        success: true,
        text: text.trim(),
        metadata: {
          model: this.model,
          generatedAt: Date.now(),
        },
      }
    } catch (error) {
      console.error('[GeminiLLMBridge] Error:', error)
      const stub = new StubLLMBridge()
      return stub.generateNarrative(request)
    }
  }

  async generateEraName(context: LLMWorldContext): Promise<string> {
    if (!this.rateLimiter.canMakeRequest()) {
      const stub = new StubLLMBridge()
      return stub.generateEraName(context)
    }

    const prompt = `Genera un nome poetico e breve per un'era in un mondo alieno.
Era numero: ${context.era}
Popolazione: ${context.population}
Mood: ${context.currentMood.dominant}
Stagione: ${context.season}

Rispondi SOLO con il nome dell'era, niente altro. Esempio: "Era delle Ombre Fluide"
Nome:`

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.9,
              maxOutputTokens: 50,
            },
          }),
        }
      )

      this.rateLimiter.recordRequest()

      if (!response.ok) throw new Error('Gemini error')

      const data = await response.json()
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
      return text.trim().split('\n')[0] || `Era ${context.era}`
    } catch {
      const stub = new StubLLMBridge()
      return stub.generateEraName(context)
    }
  }

  async generateLegendTitle(profile: LLMAnimaProfile): Promise<string> {
    const stub = new StubLLMBridge()
    return stub.generateLegendTitle(profile)
  }

  /**
   * Generate a Cosmo UI HUDCard JSON for an event
   */
  async generateCosmoNotification(
    eventType: string,
    context: LLMWorldContext,
    language: 'it' | 'en' = 'en'
  ): Promise<{ title: string; content: string; variant: string } | null> {
    if (!this.rateLimiter.canMakeRequest()) {
      return null
    }

    const prompt = `You are a narrator for VAEL, an alien world with creatures called Animae.
Generate a brief notification for this event: ${eventType}

Context:
- Era: ${context.eraName}
- Population: ${context.population} Animae
- Mood: ${context.currentMood.dominant}
- Season: ${context.season}

Reply ONLY with valid JSON, nothing else:
{"title": "title max 30 chars", "content": "description max 100 chars", "variant": "info|success|warning"}

JSON:`

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 100,
            },
          }),
        }
      )

      this.rateLimiter.recordRequest()

      if (!response.ok) return null

      const data = await response.json()
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''

      // Parse JSON from response
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0])
      }
      return null
    } catch {
      return null
    }
  }

  getRateLimitStats() {
    return this.rateLimiter.getStats()
  }

  private buildPrompt(request: LLMNarrativeRequest): string {
    const { type, context, focus, event, style, language = 'en' } = request

    // System prompt: Intelligent sports commentator style
    let systemPrompt = `You are an eloquent nature documentary narrator for VAEL, an alien world where creatures called Animae evolve, form bonds, and transcend.

STYLE: ${style?.tone === 'scientific' ? 'Scientific observer, like David Attenborough' :
        style?.tone === 'mystical' ? 'Mystical and poetic, like a wise elder' :
        style?.tone === 'journalistic' ? 'Engaging sports commentator, exciting and dynamic' :
        'Warm documentary narrator, thoughtful and observant'}

RULES:
- Write in English only
- Be concise: 1-2 sentences maximum
- NEVER repeat what you said before (see RECENT_NARRATIONS below)
- Vary your vocabulary and sentence structure
- Focus on something NEW each time
- Be specific: mention names, numbers, unique details
- Sound natural, like a skilled broadcaster`

    // World context
    let contextPrompt = `
WORLD STATE:
- Era: "${context.eraName}" (Era ${context.era})
- Population: ${context.population} Animae
- Max Generation: ${context.maxGeneration}
- Average Energy: ${Math.round(context.averageEnergy)}%
- Mood: ${context.currentMood.dominant}
- Time: ${context.cycle}, ${context.season}`

    // Protagonists
    if (context.protagonists.length > 0) {
      contextPrompt += '\n\nNOTABLE ANIMAE:'
      for (const p of context.protagonists.slice(0, 3)) {
        contextPrompt += `\n- ${p.name} (Gen ${p.generation}, ${p.role}): ${p.emotion}, ${p.recentActivity}`
      }
    }

    // Recent narrations to avoid repetition
    if (context.recentHistory && context.recentHistory.length > 0) {
      contextPrompt += '\n\nRECENT NARRATIONS (DO NOT REPEAT THESE):'
      for (const recent of context.recentHistory.slice(-3)) {
        contextPrompt += `\n- "${recent.slice(0, 80)}..."`
      }
    }

    // Task based on type
    let taskPrompt = ''
    switch (type) {
      case 'world_observation':
        taskPrompt = `Describe something NEW happening in VAEL. Focus on: ${
          ['a specific Anima\'s behavior', 'the overall atmosphere', 'an interesting interaction',
           'the environment', 'population dynamics', 'energy levels'][Math.floor(Math.random() * 6)]
        }. Be fresh and original.`
        break
      case 'event_narration':
        taskPrompt = event
          ? `Narrate this event: "${event.description}". Make it engaging and specific.`
          : 'Describe a meaningful moment you observe.'
        break
      case 'character_spotlight':
        taskPrompt = focus
          ? `Briefly spotlight ${focus.name}, a ${focus.role}. State: ${focus.state}, Emotion: ${focus.emotion}. What makes them unique right now?`
          : 'Describe a notable Anima you notice.'
        break
      case 'poetic_interlude':
        taskPrompt = 'Share a brief poetic observation about this moment in time.'
        break
      default:
        taskPrompt = 'Offer a unique observation about the world.'
    }

    return `${systemPrompt}\n\n${contextPrompt}\n\nTASK: ${taskPrompt}\n\nNARRATION:`
  }
}

// ============================================================================
// FUNCTIONGEMMA IMPLEMENTATION (Offline Function Calling)
// ============================================================================

/**
 * Implementation for FunctionGemma via Ollama.
 * Uses function calling for structured routing of narration requests,
 * with template-based text generation (FunctionGemma generates function calls, not prose).
 *
 * This bridge uses FunctionGemma to intelligently ROUTE narration requests
 * (choosing type, tone, focus) while using local templates for text generation.
 * Best of both worlds: smart routing + zero latency text.
 */
export class FunctionGemmaLLMBridge implements ILLMBridge {
  readonly provider = 'functiongemma'
  private ollamaUrl: string
  private model: string
  private stub: StubLLMBridge

  constructor(config: { ollamaUrl?: string; model?: string } = {}) {
    this.ollamaUrl = config.ollamaUrl || 'http://localhost:11434'
    this.model = config.model || 'functiongemma'
    this.stub = new StubLLMBridge()
  }

  isReady(): boolean {
    return true // Stub fallback always available
  }

  async generateNarrative(request: LLMNarrativeRequest): Promise<LLMNarrativeResponse> {
    // FunctionGemma routes the request, stub generates the text
    // This is intentional: FunctionGemma is a function-calling model, not a text generator
    try {
      const routing = await this.routeNarration(request)
      if (routing) {
        // Use routing hints to improve stub output
        const enhancedRequest: LLMNarrativeRequest = {
          ...request,
          type: routing.type || request.type,
          style: {
            tone: routing.tone || request.style?.tone || 'poetic',
            length: routing.length || request.style?.length || 'brief',
            perspective: request.style?.perspective || 'observer',
          },
        }
        return this.stub.generateNarrative(enhancedRequest)
      }
    } catch {
      // Silent fallback
    }

    return this.stub.generateNarrative(request)
  }

  async generateEraName(context: LLMWorldContext): Promise<string> {
    return this.stub.generateEraName(context)
  }

  async generateLegendTitle(profile: LLMAnimaProfile): Promise<string> {
    return this.stub.generateLegendTitle(profile)
  }

  /**
   * Use FunctionGemma to intelligently route narration requests.
   * Returns hints about what type/tone to use.
   */
  private async routeNarration(request: LLMNarrativeRequest): Promise<{
    type?: NarrativeRequestType
    tone?: 'poetic' | 'scientific' | 'mystical' | 'journalistic' | 'intimate'
    length?: 'brief' | 'medium' | 'detailed'
  } | null> {
    try {
      const response = await fetch(`${this.ollamaUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.model,
          messages: [
            {
              role: 'system',
              content: 'You route narration requests. Call the appropriate function.',
            },
            {
              role: 'user',
              content: `Mood: ${request.context.currentMood.dominant}, Population: ${request.context.population}, Event: ${request.type}. Route this narration.`,
            },
          ],
          tools: [{
            type: 'function',
            function: {
              name: 'route_narration',
              description: 'Route a narration request to the best type and tone',
              parameters: {
                type: 'object',
                properties: {
                  type: {
                    type: 'string',
                    enum: ['world_observation', 'event_narration', 'character_spotlight', 'poetic_interlude'],
                  },
                  tone: {
                    type: 'string',
                    enum: ['poetic', 'scientific', 'mystical', 'journalistic', 'intimate'],
                  },
                  length: {
                    type: 'string',
                    enum: ['brief', 'medium', 'detailed'],
                  },
                },
                required: ['type', 'tone'],
              },
            },
          }],
          stream: false,
          options: { temperature: 0.3, num_predict: 64 },
        }),
        signal: AbortSignal.timeout(3000),
      })

      if (!response.ok) return null

      const data = await response.json()
      const toolCall = data.message?.tool_calls?.[0]
      if (toolCall) {
        return toolCall.function?.arguments || null
      }
      return null
    } catch {
      return null
    }
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export type LLMProvider = 'stub' | 'ollama' | 'anthropic' | 'gemini' | 'functiongemma'

export interface LLMBridgeConfig {
  provider: LLMProvider
  apiKey?: string
  baseUrl?: string
  model?: string
}

/**
 * Creates an LLM bridge based on configuration.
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
        console.warn('[LLMBridge] Anthropic requires apiKey, using stub')
        return new StubLLMBridge()
      }
      return new AnthropicLLMBridge({
        apiKey: config.apiKey,
        model: config.model,
      })

    case 'gemini':
      if (!config.apiKey) {
        console.warn('[LLMBridge] Gemini requires apiKey, using stub')
        return new StubLLMBridge()
      }
      return new GeminiLLMBridge({
        apiKey: config.apiKey,
        model: config.model,
      })

    case 'functiongemma':
      return new FunctionGemmaLLMBridge({
        ollamaUrl: config.baseUrl,
        model: config.model,
      })

    case 'stub':
    default:
      return new StubLLMBridge()
  }
}

/**
 * Creates an LLM bridge from environment variables.
 */
export function createLLMBridgeFromEnv(): ILLMBridge {
  const provider = (process.env.VAEL_LLM_PROVIDER || 'stub') as LLMProvider
  const apiKey = process.env.VAEL_LLM_API_KEY
  const baseUrl = process.env.VAEL_LLM_BASE_URL
  const model = process.env.VAEL_LLM_MODEL

  return createLLMBridge({ provider, apiKey, baseUrl, model })
}
