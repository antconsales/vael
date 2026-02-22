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
import {
  GeminiLLMBridge,
  FunctionGemmaLLMBridge,
  type ILLMBridge,
  type LLMWorldContext,
} from '@/lib/kronos/LLMBridge'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'

// Gemini API key (client-side read; prefer server proxy for production)
const GEMINI_API_KEY = process.env.NEXT_PUBLIC_GEMINI_API_KEY

// LLM provider override: 'functiongemma' for offline, 'gemini' (default) for cloud
const LLM_PROVIDER = process.env.NEXT_PUBLIC_LLM_PROVIDER || 'gemini'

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

  const bridgeRef = useRef<ILLMBridge | null>(null)
  const lastNarrationTickRef = useRef(0)
  const lastEraRef = useRef(0)
  const lastPopulationMilestoneRef = useRef(0)
  const isNarratingRef = useRef(false)

  const [rateLimitStats, setRateLimitStats] = useState<{
    requestsThisMinute: number
    requestsToday: number
    canRequest: boolean
  } | null>(null)

  // Initialize LLM bridge based on provider
  useEffect(() => {
    if (!enabled) return

    if (LLM_PROVIDER === 'functiongemma') {
      // Offline: FunctionGemma via Ollama — no API key needed
      bridgeRef.current = new FunctionGemmaLLMBridge({
        ollamaUrl: process.env.NEXT_PUBLIC_FUNCTIONGEMMA_URL || 'http://localhost:11434',
        model: process.env.NEXT_PUBLIC_FUNCTIONGEMMA_MODEL || 'functiongemma',
      })
      console.log('[Narrator] Using FunctionGemma (offline) for narration routing')
      // FunctionGemma has no rate limiting — always available
      setRateLimitStats({ requestsThisMinute: 0, requestsToday: 0, canRequest: true })
      return
    }

    // Default: Gemini cloud
    if (!GEMINI_API_KEY) {
      console.warn('[Narrator] Disabilitato: API key Gemini non presente')
      return
    }

    bridgeRef.current = new GeminiLLMBridge({
      apiKey: GEMINI_API_KEY,
      model: 'gemini-2.0-flash-exp',
    })
    console.log('[Narrator] Using Gemini (cloud) for narration')

    // Update rate limit stats periodically (Gemini only)
    const interval = setInterval(() => {
      const bridge = bridgeRef.current
      if (bridge && bridge instanceof GeminiLLMBridge) {
        setRateLimitStats(bridge.getRateLimitStats())
      }
    }, 30000)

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
    const llmBridge = bridgeRef.current
    if (!llmBridge || isNarratingRef.current) return
    if (!llmBridge.isReady()) {
      console.log('[Narrator] Not ready, skipping')
      return
    }

    isNarratingRef.current = true
    const cosmoBridge = getCosmoUIBridge()

    try {
      // Gemini-specific: use generateCosmoNotification for events
      if ((type === 'era_change' || type === 'milestone') && llmBridge instanceof GeminiLLMBridge) {
        const notification = await llmBridge.generateCosmoNotification(
          type === 'era_change' ? 'era_change' : 'milestone',
          context,
          language
        )

        if (notification) {
          const fullText = `${notification.title}. ${notification.content}`
          addToMemory(fullText)

          cosmoBridge.addHudCard({
            title: notification.title,
            content: notification.content,
            variant: notification.variant as 'info' | 'success' | 'warning',
            icon: type === 'era_change' ? 'bell' : 'star',
            position: 'bottom-right',
            autoHideAfterSeconds: 10,
            dismissible: true,
            priority: type === 'era_change' ? 4 : 3,
          })
          if (onNarration) {
            onNarration(fullText)
          }
        }
      } else {
        // All providers: use generateNarrative (ILLMBridge interface)
        const narrativeType = (type === 'era_change' || type === 'milestone')
          ? 'event_narration'
          : type === 'event_narration' ? 'event_narration' : 'world_observation'

        const response = await llmBridge.generateNarrative({
          type: narrativeType,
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
          addToMemory(response.text)

          const title = type === 'era_change' ? 'New Era'
            : type === 'milestone' ? 'Milestone'
            : 'VAEL Chronicle'

          cosmoBridge.addHudCard({
            title,
            content: response.text.slice(0, 200),
            variant: type === 'era_change' ? 'success' : 'info',
            icon: type === 'era_change' ? 'bell' : type === 'milestone' ? 'star' : 'info',
            position: 'bottom-right',
            autoHideAfterSeconds: 12,
            dismissible: true,
            priority: type === 'era_change' ? 4 : type === 'milestone' ? 3 : 2,
          })
          if (onNarration) {
            onNarration(response.text)
          }
        }
      }

      // Update rate limit stats (Gemini only)
      if (llmBridge instanceof GeminiLLMBridge) {
        setRateLimitStats(llmBridge.getRateLimitStats())
      }
    } catch (error) {
      console.error('[Narrator] Error:', error)
    } finally {
      isNarratingRef.current = false
    }
  }, [language])

  // Main narration logic
  useEffect(() => {
    if (!enabled || !stats || !bridgeRef.current) {
      console.log('[Narrator] Skip - enabled:', enabled, 'stats:', !!stats, 'bridge:', !!bridgeRef.current)
      return
    }

    const tickDiff = stats.tick - lastNarrationTickRef.current
    console.log('[Narrator] Check - tick:', stats.tick, 'lastTick:', lastNarrationTickRef.current, 'diff:', tickDiff, 'interval:', NARRATION_INTERVAL_TICKS)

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
    if (!stats || !bridgeRef.current) return

    const context = buildContext(stats)
    await generateNarration(type || 'world_observation', context)
  }, [stats, buildContext, generateNarration])

  return {
    rateLimitStats,
    triggerNarration,
    isEnabled: enabled && bridgeRef.current !== null,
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
