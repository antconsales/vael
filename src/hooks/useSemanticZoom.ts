'use client'

/**
 * VAEL - Semantic Zoom Hook
 *
 * Hook per camera AI-driven che:
 * - Trova automaticamente eventi interessanti
 * - Rileva pattern (formazioni, migrazioni, sincronizzazioni)
 * - Zoom automatico basato su contesto
 */

import { useState, useCallback, useRef } from 'react'
import {
  createCameraState,
  updateCamera,
  detectPatterns,
  getCameraViewBounds,
  type CameraState,
  type DetectedPattern,
  type ZoomLevel,
} from '@/lib/engine'
import type { World, Anima } from '@/lib/types'

export interface SemanticZoomState {
  camera: CameraState
  patterns: DetectedPattern[]
  viewBounds: {
    x: number
    y: number
    width: number
    height: number
  }
  isAutoMode: boolean
}

interface UseSemanticZoomOptions {
  worldWidth?: number
  worldHeight?: number
  updateInterval?: number
}

export function useSemanticZoom(options: UseSemanticZoomOptions = {}) {
  const {
    worldWidth = 80,
    worldHeight = 60,
    updateInterval = 100,
  } = options

  const [state, setState] = useState<SemanticZoomState>(() => {
    // Create initial camera state with minimal world
    const initialWorld = {
      width: worldWidth,
      height: worldHeight,
      animae: [],
      time: { tick: 0, cycle: 'day', season: 'growth', era: 1, eraName: 'Genesis' },
      bounds: { minX: 0, minY: 0, maxX: worldWidth, maxY: worldHeight },
    } as unknown as World

    const camera = createCameraState(initialWorld)
    const viewBounds = getCameraViewBounds(camera, worldWidth, worldHeight)

    return {
      camera,
      patterns: [],
      viewBounds,
      isAutoMode: true,
    }
  })

  const lastUpdateRef = useRef<number>(0)
  const recentEventsRef = useRef<Array<{
    position: { x: number; y: number }
    intensity: number
    type: string
    tick: number
  }>>([])

  // Update camera based on world state
  const updateZoom = useCallback((
    world: World | null,
    animae: Anima[] | Array<{ id: string; position: { x: number; y: number }; state: string; emotion: string; generation: number; hue: number; energy: number }>,
    currentTick: number
  ) => {
    if (!world && animae.length === 0) return

    const now = Date.now()
    if (now - lastUpdateRef.current < updateInterval) return
    lastUpdateRef.current = now

    setState(prev => {
      if (!prev.isAutoMode) return prev

      // Create a minimal world object for the camera update
      const effectiveWorld = world || {
        width: worldWidth,
        height: worldHeight,
        animae: animae as Anima[],
        time: { tick: currentTick, cycle: 'day', season: 'growth', era: 1, eraName: 'Genesis' },
        bounds: { minX: 0, minY: 0, maxX: worldWidth, maxY: worldHeight },
      } as unknown as World

      // Update camera
      const newCamera = updateCamera(
        prev.camera,
        effectiveWorld,
        recentEventsRef.current,
        currentTick
      )

      // Detect patterns
      const patterns = detectPatterns(animae as Anima[], currentTick)

      // Calculate view bounds
      const viewBounds = getCameraViewBounds(newCamera, worldWidth, worldHeight)

      return {
        ...prev,
        camera: newCamera,
        patterns,
        viewBounds,
      }
    })
  }, [worldWidth, worldHeight, updateInterval])

  // Add event to recent events (for interest tracking)
  const addEvent = useCallback((event: {
    position: { x: number; y: number }
    intensity: number
    type: string
    tick: number
  }) => {
    recentEventsRef.current.push(event)
    // Keep only last 50 events
    if (recentEventsRef.current.length > 50) {
      recentEventsRef.current = recentEventsRef.current.slice(-50)
    }
  }, [])

  // Toggle auto mode
  const toggleAutoMode = useCallback(() => {
    setState(prev => ({
      ...prev,
      isAutoMode: !prev.isAutoMode,
    }))
  }, [])

  // Set zoom level manually
  const setZoomLevel = useCallback((level: ZoomLevel) => {
    setState(prev => {
      const zoomValue = level === 'macro' ? 0.5 : level === 'meso' ? 1.0 : 2.0
      const newCamera: CameraState = {
        ...prev.camera,
        level,
        zoom: zoomValue,
      }
      const viewBounds = getCameraViewBounds(newCamera, worldWidth, worldHeight)
      return {
        ...prev,
        camera: newCamera,
        viewBounds,
        isAutoMode: false, // Disable auto when manually setting zoom
      }
    })
  }, [worldWidth, worldHeight])

  // Pan to position
  const panTo = useCallback((x: number, y: number) => {
    setState(prev => {
      const newCamera: CameraState = {
        ...prev.camera,
        center: { x, y },
      }
      const viewBounds = getCameraViewBounds(newCamera, worldWidth, worldHeight)
      return {
        ...prev,
        camera: newCamera,
        viewBounds,
        isAutoMode: false,
      }
    })
  }, [worldWidth, worldHeight])

  // Focus on a specific anima
  const focusOnAnima = useCallback((animaId: string, animae: Array<{ id: string; position: { x: number; y: number } }>) => {
    const anima = animae.find(a => a.id === animaId)
    if (anima) {
      setState(prev => {
        const newCamera: CameraState = {
          ...prev.camera,
          center: anima.position,
          targetId: animaId,
          level: 'micro',
          zoom: 2.0,
        }
        const viewBounds = getCameraViewBounds(newCamera, worldWidth, worldHeight)
        return {
          ...prev,
          camera: newCamera,
          viewBounds,
          isAutoMode: false,
        }
      })
    }
  }, [worldWidth, worldHeight])

  return {
    ...state,
    updateZoom,
    addEvent,
    toggleAutoMode,
    setZoomLevel,
    panTo,
    focusOnAnima,
  }
}

export default useSemanticZoom
