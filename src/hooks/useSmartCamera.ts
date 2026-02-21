'use client'

/**
 * Hook per integrare SmartCameraAI nel rendering.
 * Gestisce automaticamente il focus su eventi interessanti.
 */

import { useRef, useCallback, useEffect } from 'react'
import {
  SmartCameraAI,
  createSmartCameraAI,
  CameraDecision,
  CameraStats,
  DEFAULT_CAMERA_CONFIG,
} from '@/lib/kronos/SmartCameraAI'
import { Camera3D } from '@/lib/visual/Pseudo3D'
import type { World, WorldEvent } from '@/lib/types'

/** Camera director backend: 'smart' (rule-based), 'gemini' (API), 'functiongemma' (offline AI) */
export type CameraDirectorBackend = 'smart' | 'gemini' | 'functiongemma'

export interface UseSmartCameraOptions {
  worldWidth?: number
  worldHeight?: number
  enabled?: boolean
  cinematicMode?: boolean
  /** Camera director backend. Default: 'smart' (rule-based) */
  directorBackend?: CameraDirectorBackend
}

export interface SmartCameraState {
  camera: Camera3D
  decision: CameraDecision
  stats: CameraStats
}

export function useSmartCamera(options: UseSmartCameraOptions = {}) {
  const {
    worldWidth = 80,
    worldHeight = 60,
    enabled = true,
    cinematicMode = true,
  } = options

  const cameraAI = useRef<SmartCameraAI | null>(null)
  const lastTick = useRef(0)

  // Initialize camera AI
  useEffect(() => {
    if (enabled && !cameraAI.current) {
      cameraAI.current = createSmartCameraAI(worldWidth, worldHeight, {
        ...DEFAULT_CAMERA_CONFIG,
        cinematicMode,
      })
    }
  }, [enabled, worldWidth, worldHeight, cinematicMode])

  // Update camera based on world state
  const updateCamera = useCallback((
    world: World | null,
    recentEvents: WorldEvent[],
    tick: number,
    deltaTime: number = 0.016
  ): Camera3D | null => {
    if (!enabled || !cameraAI.current || !world) {
      return null
    }

    // Avoid updating multiple times per tick
    if (tick === lastTick.current) {
      return cameraAI.current.getCamera3D()
    }
    lastTick.current = tick

    return cameraAI.current.update(world, recentEvents, tick, deltaTime)
  }, [enabled])

  // Get current camera state
  const getCamera = useCallback((): Camera3D | null => {
    return cameraAI.current?.getCamera3D() ?? null
  }, [])

  // Get current decision
  const getDecision = useCallback((): CameraDecision | null => {
    return cameraAI.current?.getDecision() ?? null
  }, [])

  // Get stats
  const getStats = useCallback((): CameraStats | null => {
    return cameraAI.current?.getStats() ?? null
  }, [])

  // Manual override
  const setManualPosition = useCallback((x: number, y: number, zoom: number) => {
    cameraAI.current?.setManualPosition({ x, y }, zoom)
  }, [])

  // Convert Camera3D to canvas transform (includes 3D rotation)
  const getCameraTransform = useCallback((
    canvasWidth: number,
    canvasHeight: number
  ): { x: number; y: number; scale: number; tilt: number; orbit: number } | null => {
    const camera = cameraAI.current?.getCamera3D()
    if (!camera) return null

    // Scale factor from world to canvas
    const baseScale = Math.min(
      canvasWidth / worldWidth,
      canvasHeight / worldHeight
    )

    return {
      x: canvasWidth / 2 - camera.position.x * baseScale * camera.zoom,
      y: canvasHeight / 2 - camera.position.y * baseScale * camera.zoom,
      scale: baseScale * camera.zoom,
      tilt: camera.tilt ?? 0,    // 3D vertical rotation
      orbit: camera.orbit ?? 0,  // 3D horizontal rotation
    }
  }, [worldWidth, worldHeight])

  return {
    updateCamera,
    getCamera,
    getDecision,
    getStats,
    setManualPosition,
    getCameraTransform,
    enabled,
  }
}
