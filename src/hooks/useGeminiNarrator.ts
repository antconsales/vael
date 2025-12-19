'use client'

/**
 * VAEL - Gemini Narrator Hook
 *
 * Uses Google Gemini LLM to generate periodic world narrations
 * and event notifications via CosmoUIBridge.
 *
 * Features:
 * - Intelligent commentator style (like sports broadcasting)
 * - Memory system to avoid repetition
 * - English narrations
 * - Rate limited for free tier (conservative: 10/min, 500/day)
 */

import { useEffect, useRef, useCallback, useState } from 'react'
import { GeminiLLMBridge, type LLMWorldContext } from '@/lib/kronos/LLMBridge'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'

// Gemini API key (free tier)
const GEMINI_API_KEY = process.env.NEXT_PUBLIC_GEMINI_API_KEY || 'AIzaSyAZthKOeV3cziPL-jTsCTH4pWM6DKAiE0E'

// Narration interval (in ticks)
const NARRATION_INTERVAL_TICKS = 150 // ~2 minutes between narrations

// Memory: store recent narrations to avoid repetition
const MAX_MEMORY_SIZE = 10
const narrationMemory: string[] = []

function addToMemory(narration: string) {
  narrationMemory.push(narration)
  if (narrationMemory.length > MAX_MEMORY_SIZE) {
    narrationMemory.shift()
  }
}

function getRecentNarrations(): string[] {
  return [...narrationMemory]
}

export interface WorldStats {
  population: number
  era: number
  eraName: string
  tick: number
  averageEnergy: number
  maxGeneration: number
  cycle?: string
}

export interface UseGeminiNarratorConfig {
  enabled?: boolean
  language?: 'it' | 'en'
  narrateOnEraChange?: boolean
  narrateOnMilestone?: boolean
  narrateOnLowEnergy?: boolean
  /** Callback to speak the narration text (TTS) */
  onNarration?: (text: string) => void
}

export function useGeminiNarrator(
  stats: WorldStats | null,
  config: UseGeminiNarratorConfig = {}
) {
  const {
    enabled = true,
    language = 'it',
    narrateOnEraChange = true,
    narrateOnMilestone = true,
    narrateOnLowEnergy = true,
    onNarration,
  } = config

  const geminiRef = useRef<GeminiLLMBridge | null>(null)
  const lastNarrationTickRef = useRef(0)
  const lastEraRef = useRef(0)
  const lastPopulationMilestoneRef = useRef(0)
  const isNarratingRef = useRef(false)

  const [rateLimitStats, setRateLimitStats] = useState<{
    requestsThisMinute: number
    requestsToday: number
    canRequest: boolean
  } | null>(null)

  // Initialize Gemini bridge
  useEffect(() => {
    if (!enabled) return

    console.log('[GeminiNarrator] Initializing with API key:', GEMINI_API_KEY.slice(0, 10) + '...')
    geminiRef.current = new GeminiLLMBridge({
      apiKey: GEMINI_API_KEY,
      model: 'gemini-2.0-flash-exp',  // FIX: Updated from deprecated gemini-1.5-flash
    })
    console.log('[GeminiNarrator] Bridge created, ready:', geminiRef.current.isReady())

    // Update rate limit stats periodically
    const interval = setInterval(() => {
      if (geminiRef.current) {
        setRateLimitStats(geminiRef.current.getRateLimitStats())
      }
    }, 30000) // Every 30 seconds

    return () => clearInterval(interval)
  }, [enabled])

  // Build LLM context from stats - includes memory of recent narrations
  const buildContext = useCallback((stats: WorldStats): LLMWorldContext => {
    return {
      era: stats.era,
      eraName: stats.eraName,
      population: stats.population,
      maxGeneration: stats.maxGeneration,
      averageEnergy: stats.averageEnergy,
      averageAge: 0, // Not tracked in WorldStats, default to 0
      tick: stats.tick,
      cycle: stats.cycle || 'day',
      season: getSeason(stats.tick),
      currentMood: {
        dominant: stats.averageEnergy > 60 ? 'thriving' :
                  stats.averageEnergy > 40 ? 'peaceful' :
                  stats.averageEnergy > 20 ? 'tense' : 'declining',
        tension: stats.averageEnergy < 40 ? 0.7 : 0.3,
        activity: 0.5,
        harmony: stats.averageEnergy / 100,
        mystery: 0.3,
      },
      protagonists: [],
      recentEvents: [],
      // Pass recent narrations to LLM so it can avoid repetition
      recentHistory: getRecentNarrations(),
    }
  }, [])

  // Generate and show narration
  const generateNarration = useCallback(async (
    type: 'world_observation' | 'event_narration' | 'era_change' | 'milestone',
    context: LLMWorldContext,
    eventDescription?: string
  ) => {
    if (!geminiRef.current || isNarratingRef.current) return
    if (!geminiRef.current.isReady()) {
      console.log('[GeminiNarrator] Rate limited, skipping')
      return
    }

    isNarratingRef.current = true
    const bridge = getCosmoUIBridge()

    try {
      // Use generateCosmoNotification for event-based narrations
      if (type === 'era_change' || type === 'milestone') {
        const notification = await geminiRef.current.generateCosmoNotification(
          type === 'era_change' ? 'era_change' : 'milestone',
          context,
          language
        )

        if (notification) {
          // Save to memory
          const fullText = `${notification.title}. ${notification.content}`
          addToMemory(fullText)

          bridge.addHudCard({
            title: notification.title,
            content: notification.content,
            variant: notification.variant as 'info' | 'success' | 'warning',
            icon: type === 'era_change' ? 'bell' : 'star',
            position: 'bottom-right',
            autoHideAfterSeconds: 10,
            dismissible: true,
            priority: type === 'era_change' ? 4 : 3,
          })
          // === VOICE NARRATION: Speak the notification ===
          if (onNarration) {
            onNarration(fullText)
          }
        }
      } else {
        // Use full narrative for observations
        const response = await geminiRef.current.generateNarrative({
          type: type === 'event_narration' ? 'event_narration' : 'world_observation',
          context,
          event: eventDescription ? {
            type: 'observation',
            tick: context.tick,
            importance: 3,
            actors: [],
            description: eventDescription,
          } : undefined,
          language,
          style: { tone: 'poetic', length: 'brief', perspective: 'observer' },
        })

        if (response.success && response.text) {
          // Save to memory to avoid repetition
          addToMemory(response.text)

          bridge.addHudCard({
            title: 'VAEL Chronicle',
            content: response.text.slice(0, 200),
            variant: 'info',
            icon: 'info',
            position: 'bottom-right',
            autoHideAfterSeconds: 12,
            dismissible: true,
            priority: 2,
          })
          // === VOICE NARRATION: Speak the chronicle ===
          if (onNarration) {
            onNarration(response.text)
          }
        }
      }

      // Update rate limit stats
      setRateLimitStats(geminiRef.current.getRateLimitStats())
    } catch (error) {
      console.error('[GeminiNarrator] Error:', error)
    } finally {
      isNarratingRef.current = false
    }
  }, [language])

  // Main narration logic
  useEffect(() => {
    if (!enabled || !stats || !geminiRef.current) {
      console.log('[GeminiNarrator] Skip - enabled:', enabled, 'stats:', !!stats, 'bridge:', !!geminiRef.current)
      return
    }

    const tickDiff = stats.tick - lastNarrationTickRef.current
    console.log('[GeminiNarrator] Check - tick:', stats.tick, 'lastTick:', lastNarrationTickRef.current, 'diff:', tickDiff, 'interval:', NARRATION_INTERVAL_TICKS)

    const context = buildContext(stats)

    // Era change narration
    if (narrateOnEraChange && stats.era > lastEraRef.current && lastEraRef.current > 0) {
      lastEraRef.current = stats.era
      generateNarration('era_change', context)
      return
    }
    lastEraRef.current = stats.era

    // Population milestone (every 10 Animae)
    const popMilestone = Math.floor(stats.population / 10) * 10
    if (narrateOnMilestone && popMilestone > lastPopulationMilestoneRef.current && popMilestone >= 10) {
      lastPopulationMilestoneRef.current = popMilestone
      generateNarration('milestone', context, `Population reached ${popMilestone} Animae`)
      return
    }

    // Low energy alert
    if (narrateOnLowEnergy && stats.averageEnergy < 25 &&
        stats.tick - lastNarrationTickRef.current > NARRATION_INTERVAL_TICKS / 2) {
      lastNarrationTickRef.current = stats.tick
      generateNarration('event_narration', context, 'The Animae are struggling, energy levels critically low')
      return
    }

    // Periodic world observation
    if (stats.tick - lastNarrationTickRef.current >= NARRATION_INTERVAL_TICKS) {
      console.log('[GeminiNarrator] Triggering world_observation at tick', stats.tick)
      lastNarrationTickRef.current = stats.tick
      generateNarration('world_observation', context)
    }
  }, [enabled, stats, buildContext, generateNarration, narrateOnEraChange, narrateOnMilestone, narrateOnLowEnergy])

  // Manual narration trigger
  const triggerNarration = useCallback(async (type?: 'world_observation' | 'event_narration') => {
    if (!stats || !geminiRef.current) return

    const context = buildContext(stats)
    await generateNarration(type || 'world_observation', context)
  }, [stats, buildContext, generateNarration])

  return {
    rateLimitStats,
    triggerNarration,
    isEnabled: enabled && geminiRef.current !== null,
  }
}

// Helper: Get season from tick
function getSeason(tick: number): string {
  const yearLength = 10000 // Ticks per year
  const seasonLength = yearLength / 4
  const position = tick % yearLength

  if (position < seasonLength) return 'spring'
  if (position < seasonLength * 2) return 'summer'
  if (position < seasonLength * 3) return 'autumn'
  return 'winter'
}

export default useGeminiNarrator
