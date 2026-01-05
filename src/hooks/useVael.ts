'use client'

/**
 * VAEL - React Hooks
 *
 * Hook per gestire la connessione al mondo VAEL.
 * Usa Server-Sent Events per aggiornamenti real-time.
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import type { NEATGenome } from '@/lib/types'

// ============================================================================
// TYPES
// ============================================================================

export interface AnimaMorphology {
  shapeType: string
  vertices: number
  irregularity: number
  pulseIntensity: number
  rotationOffset: number
  glowRadius: number
  coreOpacity: number
  colorShift: number
  // Forme emergenti
  shapePoints?: Array<{ angle: number; radius: number; curvature: number }>
  fluidity?: number
  asymmetry?: number
  fractalDepth?: number
}

export interface AnimaAppendage {
  type: string
  category: string
  development: number
  position: number // angle 0-2π
  size: number
  hueShift: number
  symmetric: boolean
  count: number
}

export interface AnimaBody {
  appendages: AnimaAppendage[]
}

export interface AnimaVoice {
  baseFrequency: number
  harmonics: [number, number][]
  frequencyModulation: number
  amplitudeModulation: number
  attackSpeed: number
  decaySpeed: number
  roughness: number
  warmth: number
}

export interface AnimaSnapshot {
  id: string
  name: string
  position: { x: number; y: number; z: number }  // TRUE 3D position! z = altitude (-10 to +20)
  depth: number  // Legacy normalized depth (-1 to 1) for compatibility
  energy: number
  size: number
  hue: number
  state: string
  emotion: string
  generation: number
  age: number  // Età in ticks
  morphology: AnimaMorphology
  body?: AnimaBody
  voice?: AnimaVoice
  /** NEAT genome per visualizzazione rete neurale */
  genome?: NEATGenome
  /** Segnali neurali emessi (per vocalizzazione evoluta) */
  signals?: {
    signal1: number
    signal2: number
    signal3: number
    signal4: number
  }
}

export interface WorldTime {
  tick: number
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  season: 'growth' | 'peak' | 'harvest' | 'dormant'
  era: number
  eraName: string
}

export interface WorldStats {
  population: number
  totalBirths: number
  totalTranscendences: number
  maxGeneration: number
  averageEnergy: number
  averageAge: number
  density: number
  availableEnergy: number
}

export interface Island {
  id: string
  name: string
  position: { x: number; y: number }
  width: number
  height: number
  createdAtTick: number
  parentIslandId: string | null
  bridge: {
    fromX: number
    fromY: number
    toX: number
    toY: number
    width: number
  } | null
}

export interface WorldBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

// Resource snapshot (from API)
export interface ResourceVisual {
  hue: number
  saturation: number
  lightness: number
  shape: 'blob' | 'crystal' | 'drop' | 'rock' | 'swirl' | 'star' | 'void' | 'hourglass'
  glowing: boolean
  glowIntensity: number
  pulseRate: number
  scale: number
}

export interface ResourceSnapshot {
  id: string
  type: string  // MaterialType
  position: { x: number; y: number }
  depth: number
  quantity: number
  maxQuantity: number
  visual: ResourceVisual
}

// Weather snapshot (from API)
export interface WeatherSnapshot {
  id: string
  type: string  // WeatherType
  position: { x: number; y: number }
  radius: number
  intensity: number
}

export interface WorldSnapshot {
  time: WorldTime
  stats: WorldStats
  islands: Island[]
  bounds: WorldBounds
  animae: AnimaSnapshot[]
  resources?: ResourceSnapshot[]
  weather?: WeatherSnapshot[]
}

export interface SimulationStats {
  tick: number
  era: number
  eraName: string
  cycle: string
  season: string
  population: number
  maxGeneration: number
  averageEnergy: number
  averageAge: number
  totalBirths: number
  totalTranscendences: number
  isRunning: boolean
  uptime: number
}

export interface VaelState {
  snapshot: WorldSnapshot | null
  stats: SimulationStats | null
  isConnected: boolean
  isLoading: boolean
  error: string | null
  selectedAnima: AnimaSnapshot | null
}

// ============================================================================
// MAIN HOOK
// ============================================================================

export function useVael() {
  const [state, setState] = useState<VaelState>({
    snapshot: null,
    stats: null,
    isConnected: false,
    isLoading: true,
    error: null,
    selectedAnima: null,
  })

  const eventSourceRef = useRef<EventSource | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Connetti allo stream SSE
  const connect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
    }

    setState(s => ({ ...s, isLoading: true, error: null }))

    try {
      const eventSource = new EventSource('/api/stream')
      eventSourceRef.current = eventSource

      eventSource.onopen = () => {
        setState(s => ({ ...s, isConnected: true, isLoading: false, error: null }))
      }

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)

          if (data.type === 'initial' || data.type === 'update') {
            setState(s => ({
              ...s,
              snapshot: data.snapshot,
              stats: data.stats,
              isConnected: true,
              isLoading: false,
            }))
          }
        } catch (e) {
          console.error('[VAEL] Failed to parse SSE message:', e)
        }
      }

      eventSource.onerror = () => {
        setState(s => ({
          ...s,
          isConnected: false,
          error: 'Connection lost. Reconnecting...',
        }))

        eventSource.close()
        eventSourceRef.current = null

        // Riconnetti dopo 3 secondi
        reconnectTimeoutRef.current = setTimeout(() => {
          connect()
        }, 3000)
      }
    } catch (e) {
      setState(s => ({
        ...s,
        isLoading: false,
        error: 'Failed to connect to VAEL',
      }))
    }
  }, [])

  // Disconnetti
  const disconnect = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }
    setState(s => ({ ...s, isConnected: false }))
  }, [])

  // Seleziona un'Anima
  const selectAnima = useCallback((anima: AnimaSnapshot | null) => {
    setState(s => ({ ...s, selectedAnima: anima }))
  }, [])

  // Effect per connessione iniziale
  // IMPORTANTE: dependency array vuoto per evitare loop infinito di riconnessione
  // connect e disconnect usano refs quindi non serve metterli nelle dipendenze
  useEffect(() => {
    connect()

    return () => {
      disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return {
    ...state,
    connect,
    disconnect,
    selectAnima,
  }
}

// ============================================================================
// ACTION HOOK
// ============================================================================

export function useVaelActions() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [lastAction, setLastAction] = useState<{
    type: string
    success: boolean
    timestamp: number
  } | null>(null)

  const sendAction = useCallback(async (action: {
    type: string
    [key: string]: unknown
  }) => {
    setIsSubmitting(true)

    try {
      const response = await fetch('/api/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action),
      })

      const data = await response.json()

      setLastAction({
        type: action.type,
        success: data.success,
        timestamp: Date.now(),
      })

      return data
    } catch (e) {
      setLastAction({
        type: action.type,
        success: false,
        timestamp: Date.now(),
      })
      throw e
    } finally {
      setIsSubmitting(false)
    }
  }, [])

  const giftEnergy = useCallback((zone: string, amount: number = 10) => {
    return sendAction({ type: 'gift_energy', zone, amount })
  }, [sendAction])

  const sendStimulus = useCallback((pattern: number[]) => {
    return sendAction({ type: 'send_stimulus', pattern })
  }, [sendAction])

  const spawnAnima = useCallback((traits?: {
    curiosity?: number
    sociality?: number
    creativity?: number
    courage?: number
  }) => {
    return sendAction({ type: 'spawn_anima', traits })
  }, [sendAction])

  const observeAnima = useCallback((animaId: string) => {
    return sendAction({ type: 'observe', animaId })
  }, [sendAction])

  return {
    isSubmitting,
    lastAction,
    giftEnergy,
    sendStimulus,
    spawnAnima,
    observeAnima,
  }
}
