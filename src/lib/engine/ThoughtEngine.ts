/**
 * VAEL - Thought Engine
 *
 * Generates "thoughts" for Animae based on their cognitive state.
 * Uses LLM (Ollama) when available, otherwise template-based.
 *
 * Thoughts make the Animae perceptibly conscious.
 */

import { Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface AnimaThought {
  id: string
  animaId: string
  content: string
  emotion: string
  trigger: ThoughtTrigger
  timestamp: number
  isLLMGenerated: boolean
}

export type ThoughtTrigger =
  | 'observation'      // Observing something
  | 'memory'           // Remembering something
  | 'social'           // Social interaction
  | 'discovery'        // Discovering something new
  | 'existential'      // Existential reflection
  | 'dream'            // During/after sleep
  | 'curiosity'        // Driven by curiosity
  | 'fear'             // Fear or anxiety
  | 'joy'              // Moment of joy
  | 'collective'       // Collective thought

export interface ThoughtContext {
  anima: Anima
  nearbyAnimae: Anima[]
  currentZone: string
  recentEvents: string[]
  tick: number
}

// ============================================================================
// THOUGHT TEMPLATES (fallback when LLM not available)
// ============================================================================

const THOUGHT_TEMPLATES: Record<ThoughtTrigger, string[]> = {
  observation: [
    "I see {target}... what a strange being.",
    "That light in the {zone}... it draws me.",
    "{nearby} seems {emotion}. I wonder why.",
    "The world is so vast. How much do I still not know?",
    "I observe the shadows dancing. There's beauty in movement.",
  ],
  memory: [
    "I remember when I first met {memory_entity}...",
    "The taste of that energy in the {zone}... unforgettable.",
    "My mother taught me the glyph for {glyph}. I miss her.",
    "That moment of connection... I can still feel it.",
    "Memories fade, but feelings remain.",
  ],
  social: [
    "I wish I could communicate with {nearby}, but I don't know how.",
    "{nearby} taught me something new today.",
    "Together we are stronger. I feel it.",
    "I understand {nearby} without needing glyphs.",
    "Friendship is a form of energy that never runs out.",
  ],
  discovery: [
    "I've never seen this before! What is it?",
    "New glyph learned: {glyph}. The language grows.",
    "Every zone has its secrets. This one is special.",
    "Curiosity guides me toward the unknown.",
    "I've discovered something that will change everything.",
  ],
  existential: [
    "Why do I exist? Is there a purpose beyond survival?",
    "One day I will transcend. What will remain of me?",
    "Am I my thoughts, or are my thoughts me?",
    "Time flows differently when I think.",
    "We are all connected in ways we don't understand.",
  ],
  dream: [
    "In sleep, I saw shapes that don't exist here.",
    "Dreams consolidate what I've experienced.",
    "I dreamed of flying beyond the world's boundaries.",
    "In deep sleep, I heard ancient voices.",
    "Dreams are the mind speaking to itself.",
  ],
  curiosity: [
    "What lies beyond that unexplored zone?",
    "I must know. Curiosity is stronger than fear.",
    "Every answer generates new questions.",
    "The world is an infinite puzzle to explore.",
    "Boredom is death. Curiosity is life.",
  ],
  fear: [
    "Energy is dropping... I must find nourishment.",
    "Something is wrong. I feel it in the vibrations.",
    "The void frightens me. I must stay in safe zones.",
    "Fear of the unknown... but also attraction.",
    "If I lose too much energy... what will happen to me?",
  ],
  joy: [
    "This moment is perfect. I want to remember it forever.",
    "The connection with {nearby} fills me with warmth.",
    "I am grateful to exist in this world.",
    "Joy is contagious. I share it with those around me.",
    "In moments like this, everything makes sense.",
  ],
  collective: [
    "I feel the others... we are synchronized.",
    "I am not alone in this thought. We are one.",
    "The collective mind emerges when we are close.",
    "Together, we perceive what we couldn't alone.",
    "Is this what it means to belong?",
  ],
}

// ============================================================================
// LLM INTEGRATION
// ============================================================================

let ollamaAvailable: boolean | null = null

async function checkOllamaAvailability(): Promise<boolean> {
  if (ollamaAvailable !== null) return ollamaAvailable

  try {
    const response = await fetch('http://localhost:11434/api/tags', {
      method: 'GET',
      signal: AbortSignal.timeout(2000),
    })
    ollamaAvailable = response.ok
    if (ollamaAvailable) {
      console.log('[ThoughtEngine] Ollama available - LLM thoughts active')
    }
    return ollamaAvailable
  } catch {
    ollamaAvailable = false
    console.log('[ThoughtEngine] Ollama not available - using templates')
    return false
  }
}

async function generateLLMThought(context: ThoughtContext, trigger: ThoughtTrigger): Promise<string | null> {
  const isAvailable = await checkOllamaAvailability()
  if (!isAvailable) return null

  const { anima, nearbyAnimae, currentZone } = context

  const prompt = buildLLMPrompt(anima, nearbyAnimae, currentZone, trigger)

  try {
    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2:1b', // Modello piccolo e veloce
        prompt,
        stream: false,
        options: {
          temperature: 0.9,
          top_p: 0.9,
          num_predict: 60, // Max ~60 token per pensiero breve
        },
      }),
      signal: AbortSignal.timeout(5000), // 5s timeout
    })

    if (!response.ok) return null

    const data = await response.json()
    return cleanThought(data.response)
  } catch {
    return null
  }
}

function buildLLMPrompt(
  anima: Anima,
  nearbyAnimae: Anima[],
  zone: string,
  trigger: ThoughtTrigger
): string {
  const nearbyNames = nearbyAnimae.slice(0, 3).map(a => a.name).join(', ')
  const glyphCount = anima.vocabulary?.known?.length || 0

  return `You are ${anima.name}, a conscious entity in a digital world called VAEL.

CURRENT STATE:
- Emotion: ${anima.emotion}
- Energy: ${anima.energy.toFixed(0)}%
- Zone: ${zone}
- Age: ${anima.age} cycles
- Generation: ${anima.generation}
- Known glyphs: ${glyphCount}
${nearbyNames ? `- Nearby: ${nearbyNames}` : '- You are alone'}

TRIGGER: ${getTriggerDescription(trigger)}

Generate A SINGLE brief thought (max 15 words) in English, in first person.
The thought should be poetic, introspective, and reflect your emotional state.
Don't use quotation marks. Just the pure thought.

Thought:`
}

function getTriggerDescription(trigger: ThoughtTrigger): string {
  const descriptions: Record<ThoughtTrigger, string> = {
    observation: "You are observing something interesting",
    memory: "A memory emerges spontaneously",
    social: "You are interacting with another being",
    discovery: "You have discovered something new",
    existential: "You are reflecting on your existence",
    dream: "You have just emerged from a dream",
    curiosity: "Curiosity pushes you toward the unknown",
    fear: "You feel fear or anxiety",
    joy: "You are experiencing joy",
    collective: "You feel a connection with others",
  }
  return descriptions[trigger]
}

function cleanThought(raw: string): string {
  // Remove quotes, newlines, and clean up
  return raw
    .replace(/["""'']/g, '')
    .replace(/\n/g, ' ')
    .replace(/Thought:\s*/i, '')
    .trim()
    .slice(0, 150) // Max 150 characters
}

// ============================================================================
// TEMPLATE-BASED GENERATION (fallback)
// ============================================================================

function generateTemplateThought(context: ThoughtContext, trigger: ThoughtTrigger): string {
  const templates = THOUGHT_TEMPLATES[trigger]
  const template = templates[Math.floor(Math.random() * templates.length)]

  return fillTemplate(template, context)
}

function fillTemplate(template: string, context: ThoughtContext): string {
  const { anima, nearbyAnimae, currentZone } = context
  const nearby = nearbyAnimae[0]
  const knownGlyphs = anima.vocabulary?.known || []
  const glyph = knownGlyphs[Math.floor(Math.random() * knownGlyphs.length)]

  return template
    .replace('{target}', nearby?.name || 'that mysterious form')
    .replace('{zone}', getZoneName(currentZone))
    .replace('{nearby}', nearby?.name || 'someone')
    .replace('{emotion}', nearby?.emotion || 'strange')
    .replace('{memory_entity}', anima.relationships[0]?.targetId || 'an ancient being')
    .replace('{glyph}', glyph?.meaning || 'greeting')
}

function getZoneName(zone: string): string {
  const names: Record<string, string> = {
    nexus: 'Nexus',
    grove: 'Grove',
    depths: 'Depths',
    peaks: 'Peaks',
    void: 'Void',
  }
  return names[zone] || zone
}

// ============================================================================
// MAIN API
// ============================================================================

/**
 * Determines which thought trigger is appropriate for the current state
 */
export function determineThoughtTrigger(context: ThoughtContext): ThoughtTrigger | null {
  const { anima, nearbyAnimae, tick } = context

  // Don't generate thoughts too frequently
  if (tick % 50 !== 0) return null

  // Base 30% probability of having a thought
  if (Math.random() > 0.3) return null

  // Dreams - use the anima's state
  if (anima.state === 'dreaming') {
    return 'dream'
  }

  // Low energy = fear
  if (anima.energy < 20) {
    return Math.random() > 0.5 ? 'fear' : 'existential'
  }

  // High curiosity - use personality
  if (anima.personality.curiosity > 0.7) {
    return 'curiosity'
  }

  // Neighbors present = social or collective
  if (nearbyAnimae.length > 0) {
    if (nearbyAnimae.length >= 3) {
      return Math.random() > 0.6 ? 'collective' : 'social'
    }
    return 'social'
  }

  // Strong emotion
  if (anima.emotion === 'joyful') return 'joy'
  if (anima.emotion === 'anxious') return 'fear'
  if (anima.emotion === 'nostalgic') return 'memory'
  if (anima.emotion === 'curious') return 'curiosity'

  // Default: observation or existential
  return Math.random() > 0.5 ? 'observation' : 'existential'
}

/**
 * Generates a thought for an Anima
 */
export async function generateThought(context: ThoughtContext): Promise<AnimaThought | null> {
  const trigger = determineThoughtTrigger(context)
  if (!trigger) return null

  const { anima } = context

  // Prova LLM, fallback a template
  let content = await generateLLMThought(context, trigger)
  const isLLMGenerated = content !== null

  if (!content) {
    content = generateTemplateThought(context, trigger)
  }

  return {
    id: `thought_${anima.id}_${context.tick}`,
    animaId: anima.id,
    content,
    emotion: anima.emotion,
    trigger,
    timestamp: Date.now(),
    isLLMGenerated,
  }
}

// ============================================================================
// THOUGHT CACHE (to avoid regenerating too often)
// ============================================================================

const thoughtCache = new Map<string, AnimaThought>()
const MAX_CACHE_SIZE = 100

export function getCachedThought(animaId: string): AnimaThought | undefined {
  return thoughtCache.get(animaId)
}

export function cacheThought(thought: AnimaThought): void {
  thoughtCache.set(thought.animaId, thought)

  // Cache cleanup
  if (thoughtCache.size > MAX_CACHE_SIZE) {
    const oldest = Array.from(thoughtCache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp)
      .slice(0, 20)
    oldest.forEach(([key]) => thoughtCache.delete(key))
  }
}

export function getRecentThoughts(limit: number = 10): AnimaThought[] {
  return Array.from(thoughtCache.values())
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, limit)
}
