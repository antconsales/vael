/**
 * VAEL - LLM Narrator System
 *
 * Un narratore AI che commenta gli eventi del mondo come un saggio osservatore.
 * Ispirato a Gandalf, Morgan Freeman, David Attenborough.
 *
 * Può usare:
 * - Claude API (Anthropic)
 * - OpenAI GPT-4
 * - LLM locale (Ollama, LM Studio)
 *
 * Output:
 * - Testo per overlay
 * - Audio TTS (ElevenLabs, Azure, local)
 */

import type {
  Anima,
  WorldTime,
  WorldStats,
  WorldEvent,
  Zone,
} from '../types'
import { generateId } from '../engine/utils'

// ============================================================================
// TIPI
// ============================================================================

export type NarratorPersonality =
  | 'wise_sage'           // Gandalf - saggio, misterioso
  | 'naturalist'          // Attenborough - scientifico, meravigliato
  | 'jovial_god'          // Allegro, scherzoso
  | 'dark_oracle'         // Cupo, profetico
  | 'curious_observer'    // Neutro, curioso

export type LLMProvider = 'claude' | 'openai' | 'ollama' | 'local' | 'mock'
export type TTSProvider = 'elevenlabs' | 'azure' | 'local' | 'none'

export interface NarratorConfig {
  personality: NarratorPersonality
  llmProvider: LLMProvider
  llmConfig: {
    apiKey?: string
    model?: string
    baseUrl?: string
    maxTokens?: number
    temperature?: number
  }
  ttsProvider: TTSProvider
  ttsConfig: {
    apiKey?: string
    voiceId?: string
    stability?: number
    similarity?: number
    azureRegion?: string
    azureVoiceName?: string
    localVoiceName?: string
    localRate?: number
    localPitch?: number
    audioOutputDir?: string
  }
  ttsFallbackChain: TTSProvider[]  // Auto-fallback order
  narrationFrequency: 'rare' | 'occasional' | 'frequent'
  maxNarrationsPerMinute: number
  languageStyle: 'poetic' | 'simple' | 'dramatic'
}

export interface NarrationContext {
  // Stato mondo
  time: WorldTime
  stats: WorldStats
  worldMood: 'peaceful' | 'chaotic' | 'tense' | 'joyful' | 'mysterious'

  // Eventi recenti
  recentEvents: WorldEvent[]
  majorEvent?: WorldEvent

  // Focus (se zoom su qualcosa)
  focusType?: 'anima' | 'zone' | 'event' | 'overview'
  focusAnima?: {
    name: string
    age: number
    generation: number
    state: string
    emotion: string
    recentActions: string[]
    bonds: number
    traits: string[]
  }
  focusZone?: {
    type: string
    name: string
    population: number
    resources: number
  }

  // Trigger
  trigger: NarrationTrigger
  triggerData?: Record<string, unknown>
}

export type NarrationTrigger =
  | 'era_change'
  | 'mass_event'
  | 'interesting_behavior'
  | 'milestone'
  | 'viewer_request'
  | 'bits_event'
  | 'sub_event'
  | 'raid_event'
  | 'periodic'
  | 'zoom_focus'
  | 'transcendence'
  | 'birth'
  | 'discovery'

export interface Narration {
  id: string
  text: string
  audioUrl?: string
  duration: number  // secondi stimati
  importance: 'low' | 'medium' | 'high' | 'critical'
  trigger: NarrationTrigger
  context: Partial<NarrationContext>
  createdAt: number
  tick: number
}

// ============================================================================
// PERSONALITY PROMPTS
// ============================================================================

const PERSONALITY_PROMPTS: Record<NarratorPersonality, string> = {
  wise_sage: `You are a wise, ancient sage observing a digital universe. Your voice is like Gandalf - warm, knowing, sometimes mysterious.
You speak with measured wisdom, finding meaning in small moments. You occasionally hint at deeper truths.
Never break the fourth wall unless an Anima does first. Speak as if you've watched civilizations rise and fall.`,

  naturalist: `You are a naturalist narrator, like David Attenborough observing a new form of life.
Your tone is one of scientific wonder and gentle amazement. You describe behaviors with curiosity and respect.
You find beauty in the smallest details and marvel at emergent complexity.`,

  jovial_god: `You are a cheerful, playful deity watching over your creation.
Your tone is warm and sometimes humorous. You celebrate the small victories and find humor in chaos.
You genuinely love your creatures and root for their success.`,

  dark_oracle: `You are a mysterious oracle who sees the threads of fate.
Your tone is cryptic and prophetic. You speak of destiny and the weight of choices.
You hint at what may come without revealing too much.`,

  curious_observer: `You are a neutral observer, endlessly curious about what unfolds.
Your tone is contemplative and questioning. You wonder aloud about motivations and outcomes.
You don't judge, only observe and reflect.`,
}

const LANGUAGE_STYLE_MODIFIERS: Record<string, string> = {
  poetic: 'Use metaphors, imagery, and flowing language. Be evocative.',
  simple: 'Use clear, direct language. Be accessible to all.',
  dramatic: 'Use tension, emphasis, and dramatic pauses (marked with ...). Build atmosphere.',
}

// ============================================================================
// STATE
// ============================================================================

interface NarratorState {
  config: NarratorConfig
  recentNarrations: Narration[]
  lastNarrationTick: number
  lastNarrationTime: number
  narrationsThisMinute: number
  minuteStartTime: number
  importantMoments: {
    tick: number
    type: string
    description: string
  }[]
  characterArcs: Map<string, {
    animaId: string
    animaName: string
    events: { tick: number; event: string }[]
  }>
  worldLore: string[]
}

let state: NarratorState | null = null

function getState(): NarratorState {
  if (!state) {
    state = {
      config: getDefaultConfig(),
      recentNarrations: [],
      lastNarrationTick: 0,
      lastNarrationTime: 0,
      narrationsThisMinute: 0,
      minuteStartTime: Date.now(),
      importantMoments: [],
      characterArcs: new Map(),
      worldLore: [],
    }
  }
  return state
}

function getDefaultConfig(): NarratorConfig {
  return {
    personality: 'wise_sage',
    llmProvider: 'mock',
    llmConfig: {
      maxTokens: 100,
      temperature: 0.8,
    },
    ttsProvider: 'none',
    ttsConfig: {
      audioOutputDir: './output/tts',
    },
    ttsFallbackChain: ['elevenlabs', 'azure', 'local'],
    narrationFrequency: 'occasional',
    maxNarrationsPerMinute: 3,
    languageStyle: 'poetic',
  }
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export function configureNarrator(config: Partial<NarratorConfig>): void {
  const s = getState()
  s.config = { ...s.config, ...config }
  console.log(`[Narrator] Configured with personality: ${s.config.personality}, LLM: ${s.config.llmProvider}`)
}

// ============================================================================
// NARRATION GENERATION
// ============================================================================

/**
 * Verifica se dovremmo generare una narrazione ora.
 */
export function shouldNarrate(
  trigger: NarrationTrigger,
  tick: number,
  importance: 'low' | 'medium' | 'high' | 'critical' = 'medium'
): boolean {
  const s = getState()

  // Reset contatore ogni minuto
  const now = Date.now()
  if (now - s.minuteStartTime > 60000) {
    s.narrationsThisMinute = 0
    s.minuteStartTime = now
  }

  // Limite rate
  if (s.narrationsThisMinute >= s.config.maxNarrationsPerMinute) {
    // Eccezione per eventi critici
    if (importance !== 'critical') return false
  }

  // Cooldown basato su frequenza
  const cooldown = s.config.narrationFrequency === 'rare' ? 300
    : s.config.narrationFrequency === 'occasional' ? 100
    : 30

  if (tick - s.lastNarrationTick < cooldown) {
    // Eccezione per alta importanza
    if (importance === 'low' || importance === 'medium') return false
  }

  // Trigger specifici hanno priorità
  const highPriorityTriggers: NarrationTrigger[] = [
    'era_change', 'mass_event', 'transcendence', 'raid_event', 'sub_event',
  ]

  if (highPriorityTriggers.includes(trigger)) return true

  return importance !== 'low'
}

/**
 * Genera una narrazione.
 */
export async function generateNarration(
  context: NarrationContext,
  tick: number
): Promise<Narration | null> {
  const s = getState()

  if (!shouldNarrate(context.trigger, tick, determineImportance(context))) {
    return null
  }

  // Genera testo
  const text = await generateNarrationText(context)

  if (!text) return null

  // Genera audio se configurato
  let audioUrl: string | undefined
  if (s.config.ttsProvider !== 'none') {
    audioUrl = await generateAudio(text)
  }

  // Stima durata (circa 150 parole al minuto)
  const words = text.split(' ').length
  const duration = (words / 150) * 60

  const narration: Narration = {
    id: generateId(),
    text,
    audioUrl,
    duration,
    importance: determineImportance(context),
    trigger: context.trigger,
    context: {
      time: context.time,
      worldMood: context.worldMood,
      focusType: context.focusType,
    },
    createdAt: Date.now(),
    tick,
  }

  // Aggiorna state
  s.recentNarrations.push(narration)
  if (s.recentNarrations.length > 50) {
    s.recentNarrations = s.recentNarrations.slice(-50)
  }
  s.lastNarrationTick = tick
  s.lastNarrationTime = Date.now()
  s.narrationsThisMinute++

  console.log(`[Narrator] Generated: "${text.substring(0, 50)}..."`)

  return narration
}

function determineImportance(context: NarrationContext): 'low' | 'medium' | 'high' | 'critical' {
  switch (context.trigger) {
    case 'era_change':
    case 'mass_event':
    case 'raid_event':
      return 'critical'
    case 'transcendence':
    case 'sub_event':
    case 'bits_event':
    case 'milestone':
      return 'high'
    case 'interesting_behavior':
    case 'discovery':
    case 'birth':
      return 'medium'
    default:
      return 'low'
  }
}

// ============================================================================
// LLM INTEGRATION
// ============================================================================

async function generateNarrationText(context: NarrationContext): Promise<string | null> {
  const s = getState()

  switch (s.config.llmProvider) {
    case 'claude':
      return generateWithClaude(context)
    case 'openai':
      return generateWithOpenAI(context)
    case 'ollama':
      return generateWithOllama(context)
    case 'mock':
    default:
      return generateMockNarration(context)
  }
}

async function generateWithClaude(context: NarrationContext): Promise<string | null> {
  const s = getState()
  const { apiKey, model = 'claude-3-haiku-20240307', maxTokens = 100 } = s.config.llmConfig

  if (!apiKey) {
    console.warn('[Narrator] Claude API key not configured')
    return generateMockNarration(context)
  }

  try {
    const prompt = buildPrompt(context)

    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages: [{ role: 'user', content: prompt }],
      }),
    })

    if (!response.ok) {
      throw new Error(`Claude API error: ${response.status}`)
    }

    const data = await response.json()
    return data.content[0]?.text || null
  } catch (error) {
    console.error('[Narrator] Claude API error:', error)
    return generateMockNarration(context)
  }
}

async function generateWithOpenAI(context: NarrationContext): Promise<string | null> {
  const s = getState()
  const { apiKey, model = 'gpt-4o-mini', maxTokens = 100 } = s.config.llmConfig

  if (!apiKey) {
    console.warn('[Narrator] OpenAI API key not configured')
    return generateMockNarration(context)
  }

  try {
    const prompt = buildPrompt(context)

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: PERSONALITY_PROMPTS[s.config.personality] },
          { role: 'user', content: prompt },
        ],
      }),
    })

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`)
    }

    const data = await response.json()
    return data.choices[0]?.message?.content || null
  } catch (error) {
    console.error('[Narrator] OpenAI API error:', error)
    return generateMockNarration(context)
  }
}

async function generateWithOllama(context: NarrationContext): Promise<string | null> {
  const s = getState()
  const { baseUrl = 'http://localhost:11434', model = 'llama3' } = s.config.llmConfig

  try {
    const prompt = buildPrompt(context)

    const response = await fetch(`${baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: `${PERSONALITY_PROMPTS[s.config.personality]}\n\n${prompt}`,
        stream: false,
      }),
    })

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.status}`)
    }

    const data = await response.json()
    return data.response || null
  } catch (error) {
    console.error('[Narrator] Ollama error:', error)
    return generateMockNarration(context)
  }
}

function buildPrompt(context: NarrationContext): string {
  const s = getState()

  let prompt = `WORLD STATE:
- Era: ${context.time.era} (${context.time.eraName})
- Season: ${context.time.season}
- Cycle: ${context.time.cycle}
- Population: ${context.stats.population}
- Mood: ${context.worldMood}
`

  if (context.focusAnima) {
    prompt += `
FOCUS - Anima "${context.focusAnima.name}":
- Age: ${context.focusAnima.age} ticks
- Generation: ${context.focusAnima.generation}
- State: ${context.focusAnima.state}
- Emotion: ${context.focusAnima.emotion}
- Bonds: ${context.focusAnima.bonds}
`
  }

  if (context.focusZone) {
    prompt += `
FOCUS - Zone "${context.focusZone.name}":
- Type: ${context.focusZone.type}
- Population: ${context.focusZone.population}
`
  }

  prompt += `
TRIGGER: ${context.trigger}
${context.triggerData ? `DATA: ${JSON.stringify(context.triggerData)}` : ''}

${LANGUAGE_STYLE_MODIFIERS[s.config.languageStyle]}

Generate a brief, evocative narration (2-3 sentences max).
Create wonder and emotional connection.
Output ONLY the narration text, nothing else.`

  return prompt
}

// ============================================================================
// MOCK NARRATION (Fallback senza LLM)
// ============================================================================

function generateMockNarration(context: NarrationContext): string {
  const s = getState()
  const templates = NARRATION_TEMPLATES[context.trigger] || NARRATION_TEMPLATES.periodic

  // Seleziona template basato su personalità
  const personalityTemplates = templates[s.config.personality] || templates.wise_sage

  // Scegli template random
  const template = personalityTemplates[Math.floor(Math.random() * personalityTemplates.length)]

  // Sostituisci placeholder
  return fillTemplate(template, context)
}

function fillTemplate(template: string, context: NarrationContext): string {
  let result = template

  result = result.replace('{era}', context.time.eraName || `Era ${context.time.era}`)
  result = result.replace('{season}', context.time.season)
  result = result.replace('{cycle}', context.time.cycle)
  result = result.replace('{population}', String(context.stats.population))
  result = result.replace('{mood}', context.worldMood)

  if (context.focusAnima) {
    result = result.replace('{anima_name}', context.focusAnima.name)
    result = result.replace('{anima_age}', String(context.focusAnima.age))
    result = result.replace('{anima_state}', context.focusAnima.state)
    result = result.replace('{anima_emotion}', context.focusAnima.emotion)
  }

  if (context.triggerData) {
    for (const [key, value] of Object.entries(context.triggerData)) {
      result = result.replace(`{${key}}`, String(value))
    }
  }

  return result
}

const NARRATION_TEMPLATES: Record<NarrationTrigger, Record<NarratorPersonality, string[]>> = {
  era_change: {
    wise_sage: [
      'A new age dawns upon {era}. The patterns shift, and new possibilities emerge...',
      'The {era} begins. Ancient wisdom tells us that change brings both peril and promise.',
      'We enter {era}. I have seen many ages pass, yet each brings its own wonder.',
    ],
    naturalist: [
      'A remarkable transition into {era}. The population adapts to new conditions...',
      'The dawn of {era} brings environmental changes that will reshape behaviors.',
    ],
    jovial_god: [
      'Welcome to {era}! A fresh chapter begins, full of surprises!',
      '{era} has arrived! Let us see what adventures await our little ones.',
    ],
    dark_oracle: [
      'The wheel turns to {era}. Shadows of change fall upon all...',
      '{era} rises from the ashes of what came before. Fate stirs.',
    ],
    curious_observer: [
      'An interesting development - {era} begins. What patterns will emerge?',
      'The transition to {era} offers new data points for observation.',
    ],
  },

  transcendence: {
    wise_sage: [
      '{anima_name} ascends beyond our realm, their light becoming one with the cosmos.',
      'After {anima_age} ticks of existence, {anima_name} returns to the source.',
      '{anima_name} transcends. Their wisdom will echo through generations.',
    ],
    naturalist: [
      '{anima_name} completes their life cycle. A natural process, beautiful in its finality.',
      'The transcendence of {anima_name} - a reminder of life\'s impermanence.',
    ],
    jovial_god: [
      'Farewell, dear {anima_name}! May your journey beyond be filled with light.',
      '{anima_name} graduates to the great unknown. We\'ll miss you!',
    ],
    dark_oracle: [
      '{anima_name}\'s thread is cut. Yet death is but a door...',
      'The void claims {anima_name}. Their fate was written long ago.',
    ],
    curious_observer: [
      '{anima_name} transcends after {anima_age} ticks. What comes next, I wonder?',
      'Another life completes its arc. {anima_name} leaves an interesting pattern.',
    ],
  },

  birth: {
    wise_sage: [
      'A new soul enters our world. Welcome, little one, to the dance of existence.',
      'Life begets life. Another Anima joins the eternal cycle.',
    ],
    naturalist: [
      'Birth observed! The population increases. New behaviors will emerge.',
      'A new organism enters the ecosystem. Fascinating reproductive success.',
    ],
    jovial_god: [
      'A new friend is born! Hello, little one! The world awaits you!',
      'Another soul joins our family! Welcome, welcome!',
    ],
    dark_oracle: [
      'Another is born into this world of struggle. May they find their path.',
      'Life emerges from the void. A new fate begins to weave.',
    ],
    curious_observer: [
      'A birth event. Let us see what unique traits this one carries.',
      'New life. How will this individual shape the collective?',
    ],
  },

  mass_event: {
    wise_sage: [
      'The world trembles. Great forces are at work...',
      'A significant shift ripples through existence. All will be changed.',
    ],
    naturalist: [
      'Remarkable! A mass event affecting the entire ecosystem.',
      'Extraordinary environmental pressure. Natural selection intensifies.',
    ],
    jovial_god: [
      'Whoa! Something big is happening! Hold on, everyone!',
      'Exciting times! The world is getting a shake-up!',
    ],
    dark_oracle: [
      'The prophecy unfolds. What was foretold now comes to pass...',
      'Cataclysm approaches. Yet from destruction, new paths emerge.',
    ],
    curious_observer: [
      'A large-scale event. Multiple variables in flux simultaneously.',
      'Fascinating - a systemic change is occurring.',
    ],
  },

  sub_event: {
    wise_sage: [
      'A new soul descends from the heavens, blessed with purpose.',
      'The universe acknowledges {username}\'s presence. Welcome, favored one.',
    ],
    naturalist: [
      'A specially marked individual enters the population.',
      'Interesting - this newcomer carries unique traits.',
    ],
    jovial_god: [
      '{username} joins us! A friend from beyond! Welcome!',
      'Hooray! {username} has arrived! The party grows!',
    ],
    dark_oracle: [
      'The stars align for {username}. Their destiny intertwines with ours.',
      'A marked soul enters. The tapestry gains a new thread.',
    ],
    curious_observer: [
      '{username} appears. An externally influenced addition to the system.',
      'A subscriber arrives. Let us observe their integration.',
    ],
  },

  bits_event: {
    wise_sage: [
      'Divine energy flows into the world. The balance shifts...',
      'A blessing - or perhaps a challenge - descends upon us.',
    ],
    naturalist: [
      'External energy injection observed. System response imminent.',
      'Fascinating - an energy surge from beyond.',
    ],
    jovial_god: [
      'Ooh, magic! Someone is being generous!',
      'Power flows! Let\'s see what happens!',
    ],
    dark_oracle: [
      'Power from beyond touches our realm. The consequences ripple outward.',
      'Divine intervention. Nothing will remain unchanged.',
    ],
    curious_observer: [
      'An external force affects the system. Interesting data point.',
      'Energy from outside. How will the world adapt?',
    ],
  },

  periodic: {
    wise_sage: [
      'The world turns. Life continues its eternal dance.',
      'In the quiet moments, we find the deepest truths.',
      'Peace settles over the land. A rare gift.',
    ],
    naturalist: [
      'Normal operations continue. The ecosystem maintains balance.',
      'Steady state observed. Remarkable homeostasis.',
    ],
    jovial_god: [
      'All is well in our little world!',
      'A peaceful moment. Enjoy it while it lasts!',
    ],
    dark_oracle: [
      'The calm before... something. The threads of fate are never still.',
      'Silence. But the void is patient.',
    ],
    curious_observer: [
      'Standard conditions. Baseline data collection continues.',
      'Nothing unusual. Or is the usual itself unusual?',
    ],
  },

  // Fallback per altri trigger
  interesting_behavior: {
    wise_sage: ['Curious... something stirs in the depths of being.'],
    naturalist: ['Behavioral anomaly detected. Fascinating.'],
    jovial_god: ['Oh! Look at that! How interesting!'],
    dark_oracle: ['The pattern shifts. Something awakens.'],
    curious_observer: ['An unexpected behavior emerges.'],
  },

  milestone: {
    wise_sage: ['A milestone is reached. The journey continues.'],
    naturalist: ['Significant threshold crossed in population metrics.'],
    jovial_god: ['Milestone achieved! Celebration time!'],
    dark_oracle: ['Another mark upon the endless scroll of time.'],
    curious_observer: ['Notable achievement recorded.'],
  },

  viewer_request: {
    wise_sage: ['You wish to know more? Let us observe together...'],
    naturalist: ['Requested observation initiated.'],
    jovial_god: ['You asked, so let me tell you!'],
    dark_oracle: ['You seek answers. Some truths are heavy to bear.'],
    curious_observer: ['Focusing on requested subject.'],
  },

  raid_event: {
    wise_sage: ['Visitors from distant realms arrive! Welcome, travelers!'],
    naturalist: ['Mass immigration event. Population dynamics shifting.'],
    jovial_god: ['Friends! So many friends are here! Welcome all!'],
    dark_oracle: ['Strangers approach. Their coming was foretold.'],
    curious_observer: ['External population influx. Interesting sociological event.'],
  },

  zoom_focus: {
    wise_sage: ['Let us look closer at {anima_name}...'],
    naturalist: ['Focusing observation on subject {anima_name}.'],
    jovial_god: ['Ooh, let\'s see what {anima_name} is up to!'],
    dark_oracle: ['{anima_name}... their fate draws our gaze.'],
    curious_observer: ['Examining {anima_name} more closely.'],
  },

  discovery: {
    wise_sage: ['A discovery! The world reveals another secret.'],
    naturalist: ['Novel behavior or pattern discovered.'],
    jovial_god: ['They found something! How exciting!'],
    dark_oracle: ['Knowledge emerges from shadow. But at what cost?'],
    curious_observer: ['Discovery event logged. Analysis pending.'],
  },
}

// ============================================================================
// TTS INTEGRATION
// ============================================================================

/**
 * Generate audio with automatic fallback chain.
 * Tries each provider in the configured order until one succeeds.
 */
async function generateAudio(text: string): Promise<string | undefined> {
  const s = getState()

  // If a specific provider is set (not 'none'), try it first
  if (s.config.ttsProvider !== 'none') {
    const result = await tryTTSProvider(s.config.ttsProvider, text)
    if (result) return result
  }

  // Walk the fallback chain
  for (const provider of s.config.ttsFallbackChain) {
    if (provider === s.config.ttsProvider) continue // Already tried
    if (provider === 'none') continue

    console.log(`[Narrator] TTS fallback: trying ${provider}`)
    const result = await tryTTSProvider(provider, text)
    if (result) return result
  }

  return undefined
}

async function tryTTSProvider(provider: TTSProvider, text: string): Promise<string | undefined> {
  switch (provider) {
    case 'elevenlabs':
      return generateWithElevenLabs(text)
    case 'azure':
      return generateWithAzureTTS(text)
    case 'local':
      return generateWithLocalTTS(text)
    default:
      return undefined
  }
}

/**
 * Save audio buffer to file and return its path
 */
async function saveAudioFile(audioBuffer: ArrayBuffer, format: string = 'mp3'): Promise<string> {
  if (typeof window !== 'undefined') {
    throw new Error('saveAudioFile is server-only')
  }

  const s = getState()
  const outputDir = s.config.ttsConfig.audioOutputDir || './output/tts'

  // Dynamic import for server-side fs
  const fs = await import(/* webpackIgnore: true */ 'fs')
  const path = await import(/* webpackIgnore: true */ 'path')

  await fs.promises.mkdir(outputDir, { recursive: true })

  const filename = `narration_${Date.now()}.${format}`
  const filepath = path.join(outputDir, filename)

  await fs.promises.writeFile(filepath, Buffer.from(audioBuffer))

  return filepath
}

async function generateWithElevenLabs(text: string): Promise<string | undefined> {
  const s = getState()
  const { apiKey, voiceId = 'pNInz6obpgDQGcFmaJgB' } = s.config.ttsConfig

  if (!apiKey) {
    console.warn('[Narrator] ElevenLabs API key not configured, skipping')
    return undefined
  }

  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'xi-api-key': apiKey,
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_monolingual_v1',
        voice_settings: {
          stability: s.config.ttsConfig.stability || 0.5,
          similarity_boost: s.config.ttsConfig.similarity || 0.75,
        },
      }),
    })

    if (!response.ok) {
      throw new Error(`ElevenLabs HTTP ${response.status}`)
    }

    const audioBuffer = await response.arrayBuffer()
    const filepath = await saveAudioFile(audioBuffer, 'mp3')
    console.log(`[Narrator] ElevenLabs TTS saved: ${filepath}`)
    return filepath
  } catch (error) {
    console.error('[Narrator] ElevenLabs error:', error)
    return undefined
  }
}

async function generateWithAzureTTS(text: string): Promise<string | undefined> {
  const s = getState()
  // Read from config first, fall back to env vars
  const apiKey = s.config.ttsConfig.apiKey || process.env.AZURE_SPEECH_KEY
  const azureRegion = s.config.ttsConfig.azureRegion || process.env.AZURE_SPEECH_REGION || 'eastus'
  const azureVoiceName = s.config.ttsConfig.azureVoiceName || 'en-US-JennyNeural'

  if (!apiKey) {
    console.warn('[Narrator] Azure TTS: no API key (set AZURE_SPEECH_KEY env var or ttsConfig.apiKey)')
    return undefined
  }

  try {
    const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>
  <voice name='${azureVoiceName}'>
    <prosody rate='0.9' pitch='-2st'>${escapeXml(text)}</prosody>
  </voice>
</speak>`

    const response = await fetch(
      `https://${azureRegion}.tts.speech.microsoft.com/cognitiveservices/v1`,
      {
        method: 'POST',
        headers: {
          'Ocp-Apim-Subscription-Key': apiKey,
          'Content-Type': 'application/ssml+xml',
          'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3',
        },
        body: ssml,
      },
    )

    if (!response.ok) {
      throw new Error(`Azure TTS HTTP ${response.status}`)
    }

    const audioBuffer = await response.arrayBuffer()
    const filepath = await saveAudioFile(audioBuffer, 'mp3')
    console.log(`[Narrator] Azure TTS saved: ${filepath}`)
    return filepath
  } catch (error) {
    console.error('[Narrator] Azure TTS error:', error)
    return undefined
  }
}

/**
 * Local TTS using system speech synthesis via espeak/piper CLI.
 * Falls back to generating a WAV file using simple PCM synthesis.
 */
async function generateWithLocalTTS(text: string): Promise<string | undefined> {
  if (typeof window !== 'undefined') {
    console.warn('[Narrator] Local TTS is server-only, skipping')
    return undefined
  }

  const s = getState()
  const outputDir = s.config.ttsConfig.audioOutputDir || './output/tts'

  try {
    const fs = await import(/* webpackIgnore: true */ 'fs')
    const path = await import(/* webpackIgnore: true */ 'path')
    const { spawn: spawnProc } = await import(/* webpackIgnore: true */ 'child_process')

    await fs.promises.mkdir(outputDir, { recursive: true })
    const filename = `narration_${Date.now()}.wav`
    const filepath = path.join(outputDir, filename)

    // Helper: run a command and optionally pipe text to stdin
    const runTTS = (cmd: string, args: string[], stdinText?: string): Promise<void> => {
      return new Promise((resolve, reject) => {
        const proc = spawnProc(cmd, args, { timeout: 15000 })
        let stderr = ''
        proc.stderr?.on('data', (d: Buffer) => { stderr += d.toString() })
        proc.on('error', reject)
        proc.on('close', (code) => {
          if (code === 0) resolve()
          else reject(new Error(`${cmd} exited with code ${code}: ${stderr}`))
        })
        if (stdinText && proc.stdin) {
          proc.stdin.write(stdinText)
          proc.stdin.end()
        }
      })
    }

    // Try piper (high-quality local TTS) first
    try {
      await runTTS('piper', [
        '--model', s.config.ttsConfig.localVoiceName || 'en_US-lessac-medium',
        '--output_file', filepath,
      ], text)
      console.log(`[Narrator] Piper TTS saved: ${filepath}`)
      return filepath
    } catch {
      // Piper not available, try espeak
    }

    // Try espeak (widely available on Linux)
    try {
      const rate = s.config.ttsConfig.localRate || 150
      const pitch = s.config.ttsConfig.localPitch || 40
      await runTTS('espeak', [
        '-w', filepath,
        '-s', rate.toString(),
        '-p', pitch.toString(),
        text,
      ])
      console.log(`[Narrator] espeak TTS saved: ${filepath}`)
      return filepath
    } catch {
      // espeak not available either
    }

    console.warn('[Narrator] No local TTS engine available (tried piper, espeak)')
    return undefined
  } catch (error) {
    console.error('[Narrator] Local TTS error:', error)
    return undefined
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

// ============================================================================
// GETTERS
// ============================================================================

export function getRecentNarrations(limit: number = 10): Narration[] {
  return getState().recentNarrations.slice(-limit)
}

export function getNarratorConfig(): NarratorConfig {
  return getState().config
}

export function getImportantMoments(limit: number = 20) {
  return getState().importantMoments.slice(-limit)
}

/**
 * Registra un momento importante per riferimenti futuri.
 */
export function recordImportantMoment(
  tick: number,
  type: string,
  description: string
): void {
  const s = getState()
  s.importantMoments.push({ tick, type, description })

  // Limita dimensione
  if (s.importantMoments.length > 100) {
    s.importantMoments = s.importantMoments.slice(-100)
  }
}

/**
 * Traccia l'arco narrativo di un'Anima.
 */
export function trackCharacterArc(
  animaId: string,
  animaName: string,
  tick: number,
  event: string
): void {
  const s = getState()

  if (!s.characterArcs.has(animaId)) {
    s.characterArcs.set(animaId, {
      animaId,
      animaName,
      events: [],
    })
  }

  const arc = s.characterArcs.get(animaId)!
  arc.events.push({ tick, event })

  // Limita eventi per character
  if (arc.events.length > 50) {
    arc.events = arc.events.slice(-50)
  }
}

// ============================================================================
// RESET
// ============================================================================

export function resetNarratorState(): void {
  state = null
}
