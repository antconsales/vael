'use client'

/**
 * VAEL - WebGL Canvas Component
 *
 * High-performance GPU-accelerated rendering of Animae.
 * Uses instanced rendering to draw thousands of entities in a single draw call.
 *
 * Features:
 * - Instanced rendering (1 draw call for ALL animae)
 * - GPU-based glow effects via fragment shaders
 * - Smooth interpolation for movement
 * - Dynamic LOD based on zoom level
 */

import { useRef, useEffect, useCallback, useMemo } from 'react'
import { WebGLRenderer, AnimaRenderData, STATE_CODES } from '@/lib/visual/webgl'
import { AnimaSnapshot, WorldBounds } from '@/hooks/useVael'

// ============================================================================
// CONSTANTS
// ============================================================================

import { WORLD } from '@/lib/engine/constants'

const WORLD_WIDTH = WORLD.WIDTH
const WORLD_HEIGHT = WORLD.HEIGHT
const LERP_SPEED = 0.12

// ============================================================================
// TYPES
// ============================================================================

interface InterpolatedAnima {
  id: string
  displayX: number
  displayY: number
  targetX: number
  targetY: number
  size: number
  hue: number
  energy: number
  state: string
  pulsePhase: number
}

interface WebGLCanvasProps {
  animae: AnimaSnapshot[]
  bounds?: WorldBounds
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  width: number
  height: number
  /** Called when WebGL initialization fails, so parent can fallback to Canvas 2D */
  onError?: () => void
}

const DEFAULT_BOUNDS: WorldBounds = {
  minX: 0,
  minY: 0,
  maxX: WORLD_WIDTH,
  maxY: WORLD_HEIGHT,
}

const CYCLE_BRIGHTNESS: Record<string, number> = {
  dawn: 0.7,
  day: 1.0,
  dusk: 0.6,
  night: 0.3,
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function WebGLCanvas({
  animae,
  bounds = DEFAULT_BOUNDS,
  cycle,
  width,
  height,
  onError,
}: WebGLCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<WebGLRenderer | null>(null)
  const animationRef = useRef<number | null>(null)
  const timeRef = useRef(0)
  const interpolatedAnimaeRef = useRef<Map<string, InterpolatedAnima>>(new Map())

  // Calculate world dimensions
  const worldDimensions = useMemo(() => {
    const worldWidth = bounds.maxX - bounds.minX
    const worldHeight = bounds.maxY - bounds.minY
    return {
      width: Math.max(WORLD_WIDTH, worldWidth),
      height: Math.max(WORLD_HEIGHT, worldHeight),
      offsetX: bounds.minX,
      offsetY: bounds.minY,
    }
  }, [bounds])

  // Initialize WebGL renderer
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    try {
      const renderer = new WebGLRenderer(canvas)
      renderer.resize(width, height)
      renderer.setWorldSize(worldDimensions.width, worldDimensions.height)
      rendererRef.current = renderer
    } catch (error) {
      console.error('WebGL initialization failed:', error)
      onError?.()
    }

    return () => {
      if (rendererRef.current) {
        rendererRef.current.dispose()
        rendererRef.current = null
      }
    }
  }, [])

  // Resize handler
  useEffect(() => {
    const renderer = rendererRef.current
    if (renderer) {
      renderer.resize(width, height)
    }
  }, [width, height])

  // Update world size
  useEffect(() => {
    const renderer = rendererRef.current
    if (renderer) {
      renderer.setWorldSize(worldDimensions.width, worldDimensions.height)
    }
  }, [worldDimensions])

  // Update target positions when animae data changes
  useEffect(() => {
    const currentMap = interpolatedAnimaeRef.current
    const newIds = new Set(animae.map(a => a.id))

    // Remove animae that no longer exist
    for (const id of currentMap.keys()) {
      if (!newIds.has(id)) {
        currentMap.delete(id)
      }
    }

    // Update or add animae
    for (const anima of animae) {
      const existing = currentMap.get(anima.id)
      if (existing) {
        // Update target position
        existing.targetX = anima.position.x
        existing.targetY = anima.position.y
        existing.energy = anima.energy
        existing.state = anima.state
        existing.size = anima.size
        existing.hue = anima.hue
      } else {
        // New anima
        currentMap.set(anima.id, {
          id: anima.id,
          displayX: anima.position.x,
          displayY: anima.position.y,
          targetX: anima.position.x,
          targetY: anima.position.y,
          size: anima.size,
          hue: anima.hue,
          energy: anima.energy,
          state: anima.state,
          pulsePhase: Math.random() * Math.PI * 2, // Random initial phase
        })
      }
    }
  }, [animae])

  // Render function
  const render = useCallback(() => {
    const renderer = rendererRef.current
    if (!renderer) return

    const time = timeRef.current
    const brightness = CYCLE_BRIGHTNESS[cycle]

    // Interpolate positions
    const interpolated = interpolatedAnimaeRef.current
    for (const anima of interpolated.values()) {
      anima.displayX += (anima.targetX - anima.displayX) * LERP_SPEED
      anima.displayY += (anima.targetY - anima.displayY) * LERP_SPEED
    }

    // Convert to render data
    const renderData: AnimaRenderData[] = []
    for (const anima of interpolated.values()) {
      renderData.push({
        x: anima.displayX,
        y: anima.displayY,
        size: 0.5 + anima.size * 0.3, // Scale size for world coordinates
        hue: anima.hue,
        energy: anima.energy / 100, // Normalize to 0-1
        pulse: anima.pulsePhase,
        state: STATE_CODES[anima.state] || 0,
      })
    }

    // Render frame
    renderer.render(renderData, {
      worldWidth: worldDimensions.width,
      worldHeight: worldDimensions.height,
      brightness,
    }, time)

    timeRef.current += 0.016 // ~60fps
  }, [cycle, worldDimensions])

  // Animation loop
  useEffect(() => {
    const animate = () => {
      render()
      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [render])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0"
      style={{ imageRendering: 'auto' }}
    />
  )
}
