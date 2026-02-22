'use client'

/**
 * VAEL - useDeepZoom Hook
 *
 * Manages deep zoom state, fetches visualization data per level,
 * and handles smooth transitions between zoom levels.
 */

import { useState, useCallback, useRef, useEffect } from 'react'

// ============================================================================
// TYPES
// ============================================================================

export type DeepZoomLevel = 'physical' | 'cellular' | 'neural' | 'memory' | 'dream' | 'quantum'

export const DEEP_ZOOM_LEVELS: DeepZoomLevel[] = [
  'physical', 'cellular', 'neural', 'memory', 'dream', 'quantum',
]

export const DEEP_ZOOM_LABELS: Record<DeepZoomLevel, { name: string; icon: string; color: string }> = {
  physical: { name: 'Fisico', icon: '🔬', color: '#5DADE2' },
  cellular: { name: 'Cellulare', icon: '🧬', color: '#27AE60' },
  neural: { name: 'Neurale', icon: '🧠', color: '#9B59B6' },
  memory: { name: 'Memoria', icon: '💭', color: '#F39C12' },
  dream: { name: 'Sogno', icon: '🌙', color: '#E74C3C' },
  quantum: { name: 'Quantico', icon: '⚛', color: '#FFD700' },
}

export interface DeepZoomData {
  level: number
  anima: {
    id: string
    name: string
    position: { x: number; y: number }
    state: string
    energy: number
    age: number
    generation: number
  }
  personality?: unknown
  memories?: unknown[]
  relationships?: unknown[]
  morphology?: unknown
  cognitive?: unknown
  soul?: unknown
}

export interface UseDeepZoomReturn {
  isActive: boolean
  level: DeepZoomLevel
  levelIndex: number
  data: DeepZoomData | null
  progress: number
  transitioning: boolean
  enter: (animaId: string) => void
  exit: () => void
  goDeeper: () => void
  goShallower: () => void
  goToLevel: (level: DeepZoomLevel) => void
}

// ============================================================================
// HOOK
// ============================================================================

const TRANSITION_DURATION = 600 // ms

export function useDeepZoom(): UseDeepZoomReturn {
  const [isActive, setIsActive] = useState(false)
  const [levelIndex, setLevelIndex] = useState(0)
  const [data, setData] = useState<DeepZoomData | null>(null)
  const [progress, setProgress] = useState(1)
  const [transitioning, setTransitioning] = useState(false)
  const animaIdRef = useRef<string | null>(null)
  const transitionRef = useRef<number | null>(null)

  const level = DEEP_ZOOM_LEVELS[levelIndex]

  // Fetch data for current level
  const fetchLevel = useCallback(async (id: string, lvl: number) => {
    try {
      const res = await fetch(`/api/kronos?view=deep-zoom&id=${id}&level=${lvl + 1}`)
      if (!res.ok) return
      const json = await res.json()
      if (json.success && json.data) {
        setData(json.data)
      }
    } catch {
      // Silently fail — deep zoom is non-critical
    }
  }, [])

  // Animate transition
  const startTransition = useCallback((targetLevel: number) => {
    setTransitioning(true)
    setProgress(0)

    const startTime = performance.now()
    if (transitionRef.current) cancelAnimationFrame(transitionRef.current)

    const animate = (now: number) => {
      const elapsed = now - startTime
      const p = Math.min(1, elapsed / TRANSITION_DURATION)
      // Ease-in-out cubic
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      setProgress(eased)

      if (p < 1) {
        transitionRef.current = requestAnimationFrame(animate)
      } else {
        setTransitioning(false)
        transitionRef.current = null
      }
    }

    transitionRef.current = requestAnimationFrame(animate)

    // Fetch data for the new level
    if (animaIdRef.current) {
      fetchLevel(animaIdRef.current, targetLevel)
    }
  }, [fetchLevel])

  const enter = useCallback((animaId: string) => {
    animaIdRef.current = animaId
    setIsActive(true)
    setLevelIndex(0)
    setProgress(1)
    setTransitioning(false)
    fetchLevel(animaId, 0)
  }, [fetchLevel])

  const exit = useCallback(() => {
    setIsActive(false)
    setLevelIndex(0)
    setData(null)
    animaIdRef.current = null
    if (transitionRef.current) {
      cancelAnimationFrame(transitionRef.current)
      transitionRef.current = null
    }
  }, [])

  const goDeeper = useCallback(() => {
    if (levelIndex < DEEP_ZOOM_LEVELS.length - 1) {
      const newLevel = levelIndex + 1
      setLevelIndex(newLevel)
      startTransition(newLevel)
    }
  }, [levelIndex, startTransition])

  const goShallower = useCallback(() => {
    if (levelIndex > 0) {
      const newLevel = levelIndex - 1
      setLevelIndex(newLevel)
      startTransition(newLevel)
    } else {
      // At physical level, scrolling up exits deep zoom
      exit()
    }
  }, [levelIndex, startTransition, exit])

  const goToLevel = useCallback((targetLevel: DeepZoomLevel) => {
    const targetIdx = DEEP_ZOOM_LEVELS.indexOf(targetLevel)
    if (targetIdx >= 0 && targetIdx !== levelIndex) {
      setLevelIndex(targetIdx)
      startTransition(targetIdx)
    }
  }, [levelIndex, startTransition])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (transitionRef.current) cancelAnimationFrame(transitionRef.current)
    }
  }, [])

  return {
    isActive,
    level,
    levelIndex,
    data,
    progress,
    transitioning,
    enter,
    exit,
    goDeeper,
    goShallower,
    goToLevel,
  }
}
