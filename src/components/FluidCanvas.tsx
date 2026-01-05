'use client'

/**
 * VAEL - Fluid Canvas (Enhanced Edition)
 *
 * A VISUALLY RICH, hypnotic canvas renderer for 24/7 streaming.
 * Balances fluid organic movement with engaging visual effects.
 *
 * FEATURES:
 * - Multi-layer glowing particles with halos
 * - Long, visible trails that fade organically
 * - Proximity connection web between nearby Animae
 * - Breathing/pulsing animation
 * - Size variation based on energy/generation
 * - Dense ambient particle field
 * - Nebula clusters when Animae gather
 */

import React, { useRef, useEffect, useCallback } from 'react'
import {
  LOFI_PALETTE,
  getParticleStyle,
  createAmbientGradient,
  drawAmbientGradientBackground,
  VISUAL_PRESETS,
  VisualPreset,
  FluidParticleStyle,
} from '@/lib/visual/FluidZenStyle'

// ============================================================================
// TYPES
// ============================================================================

export interface FluidAnima {
  id: string
  x: number
  y: number
  energy: number
  generation: number
  parentId?: string | null
  color?: { hue: number }
}

interface FluidCanvasProps {
  width: number
  height: number
  animae: FluidAnima[]
  zoom?: number
  offsetX?: number
  offsetY?: number
  preset?: VisualPreset
  onAnimaClick?: (anima: FluidAnima) => void
}

interface ParticleState {
  id: string
  positions: Array<{ x: number; y: number }>
  style: FluidParticleStyle
  smoothX: number
  smoothY: number
  phase: number  // For individual pulsing
}

interface AmbientStar {
  x: number
  y: number
  size: number
  twinkleSpeed: number
  twinklePhase: number
  color: string
}

// ============================================================================
// CONSTANTS
// ============================================================================

const CONNECTION_DISTANCE = 120  // Max distance for proximity connections
const TRAIL_LENGTH = 25          // Longer trails
const AMBIENT_STAR_COUNT = 80    // More ambient particles
const NEBULA_THRESHOLD = 3       // Min animae for nebula effect

// ============================================================================
// COMPONENT
// ============================================================================

export function FluidCanvas({
  width,
  height,
  animae,
  zoom = 1,
  offsetX = 0,
  offsetY = 0,
  preset = 'zen',
  onAnimaClick,
}: FluidCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const particleStates = useRef<Map<string, ParticleState>>(new Map())
  const ambientStars = useRef<AmbientStar[]>([])
  const frameRef = useRef<number>(0)
  const timeRef = useRef<number>(0)

  const config = VISUAL_PRESETS[preset]

  // Initialize ambient stars
  useEffect(() => {
    const stars: AmbientStar[] = []
    const colors = ['#e8a4b8', '#b8a4e8', '#a4e8d4', '#a4c4e8', '#e8d8a4']

    for (let i = 0; i < AMBIENT_STAR_COUNT; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 0.5 + Math.random() * 2,
        twinkleSpeed: 0.001 + Math.random() * 0.003,
        twinklePhase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
      })
    }
    ambientStars.current = stars
  }, [width, height])

  // Smooth position interpolation
  const smoothPosition = useCallback((
    current: number,
    target: number,
    factor: number = 0.08
  ): number => {
    return current + (target - current) * factor
  }, [])

  // Main render loop
  const render = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    timeRef.current += 16
    const time = timeRef.current

    // === BACKGROUND GRADIENT ===
    const gradientConfig = createAmbientGradient(time)
    drawAmbientGradientBackground(ctx, width, height, gradientConfig)

    // === AMBIENT STARS (twinkling) ===
    for (const star of ambientStars.current) {
      const twinkle = Math.sin(time * star.twinkleSpeed + star.twinklePhase)
      const opacity = 0.15 + twinkle * 0.15
      const size = star.size * (1 + twinkle * 0.3)

      // Glow
      const gradient = ctx.createRadialGradient(star.x, star.y, 0, star.x, star.y, size * 4)
      gradient.addColorStop(0, star.color.replace(')', `, ${opacity})`).replace('rgb', 'rgba').replace('#e8a4b8', 'rgba(232,164,184').replace('#b8a4e8', 'rgba(184,164,232').replace('#a4e8d4', 'rgba(164,232,212').replace('#a4c4e8', 'rgba(164,196,232').replace('#e8d8a4', 'rgba(232,216,164'))
      gradient.addColorStop(1, 'transparent')

      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(star.x, star.y, size * 4, 0, Math.PI * 2)
      ctx.fill()

      // Core
      ctx.fillStyle = `rgba(255, 255, 255, ${opacity * 0.8})`
      ctx.beginPath()
      ctx.arc(star.x, star.y, size * 0.5, 0, Math.PI * 2)
      ctx.fill()
    }

    // === APPLY CAMERA TRANSFORM ===
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.scale(zoom, zoom)
    ctx.translate(-width / 2 - offsetX, -height / 2 - offsetY)

    // === PROXIMITY CONNECTIONS (web between nearby animae) ===
    if (config.showConnections && animae.length > 1) {
      for (let i = 0; i < animae.length; i++) {
        for (let j = i + 1; j < animae.length; j++) {
          const a1 = animae[i]
          const a2 = animae[j]
          const dx = a1.x - a2.x
          const dy = a1.y - a2.y
          const dist = Math.sqrt(dx * dx + dy * dy)

          if (dist < CONNECTION_DISTANCE) {
            const opacity = (1 - dist / CONNECTION_DISTANCE) * 0.25
            const hue1 = a1.color?.hue || 180
            const hue2 = a2.color?.hue || 180
            const avgHue = (hue1 + hue2) / 2

            // Gradient line
            const gradient = ctx.createLinearGradient(a1.x, a1.y, a2.x, a2.y)
            gradient.addColorStop(0, `hsla(${hue1}, 60%, 70%, ${opacity})`)
            gradient.addColorStop(0.5, `hsla(${avgHue}, 50%, 80%, ${opacity * 0.5})`)
            gradient.addColorStop(1, `hsla(${hue2}, 60%, 70%, ${opacity})`)

            ctx.strokeStyle = gradient
            ctx.lineWidth = 1 + (1 - dist / CONNECTION_DISTANCE) * 2
            ctx.beginPath()
            ctx.moveTo(a1.x, a1.y)
            ctx.lineTo(a2.x, a2.y)
            ctx.stroke()
          }
        }
      }
    }

    // === NEBULA EFFECT (when animae cluster) ===
    const clusters = findClusters(animae, 80)
    for (const cluster of clusters) {
      if (cluster.length >= NEBULA_THRESHOLD) {
        const centerX = cluster.reduce((sum, a) => sum + a.x, 0) / cluster.length
        const centerY = cluster.reduce((sum, a) => sum + a.y, 0) / cluster.length
        const avgHue = cluster.reduce((sum, a) => sum + (a.color?.hue || 180), 0) / cluster.length

        const nebulaSize = 40 + cluster.length * 15
        const nebulaPulse = Math.sin(time * 0.001) * 0.2 + 0.8

        const nebulaGradient = ctx.createRadialGradient(
          centerX, centerY, 0,
          centerX, centerY, nebulaSize * nebulaPulse
        )
        nebulaGradient.addColorStop(0, `hsla(${avgHue}, 50%, 60%, 0.15)`)
        nebulaGradient.addColorStop(0.5, `hsla(${avgHue}, 40%, 50%, 0.08)`)
        nebulaGradient.addColorStop(1, 'transparent')

        ctx.fillStyle = nebulaGradient
        ctx.beginPath()
        ctx.arc(centerX, centerY, nebulaSize * nebulaPulse, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // === ANIMAE AS FLUID PARTICLES ===
    for (const anima of animae) {
      const id = anima.id

      let state = particleStates.current.get(id)

      if (!state) {
        state = {
          id,
          positions: [],
          style: getParticleStyle(
            anima.color?.hue || Math.random() * 360,
            anima.energy / 100,
            anima.generation,
            anima.generation > 10
          ),
          smoothX: anima.x,
          smoothY: anima.y,
          phase: Math.random() * Math.PI * 2,
        }
        particleStates.current.set(id, state)
      }

      // Smooth position
      state.smoothX = smoothPosition(state.smoothX, anima.x, 0.12)
      state.smoothY = smoothPosition(state.smoothY, anima.y, 0.12)

      // Update trail
      if (config.trailsEnabled) {
        state.positions.push({ x: state.smoothX, y: state.smoothY })
        if (state.positions.length > TRAIL_LENGTH) {
          state.positions.shift()
        }

        // Draw trail with gradient
        if (state.positions.length > 2) {
          const hue = anima.color?.hue || 180

          for (let i = 1; i < state.positions.length; i++) {
            const progress = i / state.positions.length
            const opacity = progress * 0.4
            const width = progress * state.style.baseRadius * 1.5

            ctx.strokeStyle = `hsla(${hue}, 55%, 65%, ${opacity})`
            ctx.lineWidth = width
            ctx.lineCap = 'round'

            ctx.beginPath()
            ctx.moveTo(state.positions[i - 1].x, state.positions[i - 1].y)
            ctx.lineTo(state.positions[i].x, state.positions[i].y)
            ctx.stroke()
          }
        }
      }

      // Draw particle with enhanced glow
      drawEnhancedParticle(ctx, state, anima, time, config.glowIntensity)
    }

    // Clean up dead particles
    const activeIds = new Set(animae.map(a => a.id))
    for (const [id] of particleStates.current) {
      if (!activeIds.has(id)) {
        particleStates.current.delete(id)
      }
    }

    ctx.restore()

    frameRef.current = requestAnimationFrame(render)
  }, [animae, width, height, zoom, offsetX, offsetY, config, smoothPosition])

  // Start render loop
  useEffect(() => {
    frameRef.current = requestAnimationFrame(render)
    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current)
      }
    }
  }, [render])

  // Handle clicks
  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onAnimaClick) return

    const canvas = canvasRef.current
    if (!canvas) return

    const rect = canvas.getBoundingClientRect()
    const clickX = (e.clientX - rect.left - width / 2) / zoom + width / 2 + offsetX
    const clickY = (e.clientY - rect.top - height / 2) / zoom + height / 2 + offsetY

    for (const anima of animae) {
      const dx = anima.x - clickX
      const dy = anima.y - clickY
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < 20 / zoom) {
        onAnimaClick(anima)
        break
      }
    }
  }, [animae, zoom, offsetX, offsetY, width, height, onAnimaClick])

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      onClick={handleClick}
      style={{
        display: 'block',
        background: LOFI_PALETTE.background.deep,
      }}
    />
  )
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function drawEnhancedParticle(
  ctx: CanvasRenderingContext2D,
  state: ParticleState,
  anima: FluidAnima,
  time: number,
  glowMultiplier: number
): void {
  const { smoothX: x, smoothY: y, style, phase } = state
  const hue = anima.color?.hue || 180

  // Breathing pulse
  const breathe = Math.sin(time * 0.003 + phase) * 0.3 + 1
  const energyScale = 0.7 + (anima.energy / 100) * 0.6
  const genScale = 1 + anima.generation * 0.02

  const baseSize = style.baseRadius * energyScale * genScale * breathe
  const glowSize = baseSize * 4 * glowMultiplier

  // Outer glow (large, soft)
  const outerGlow = ctx.createRadialGradient(x, y, 0, x, y, glowSize)
  outerGlow.addColorStop(0, `hsla(${hue}, 50%, 70%, 0.3)`)
  outerGlow.addColorStop(0.3, `hsla(${hue}, 45%, 60%, 0.15)`)
  outerGlow.addColorStop(0.6, `hsla(${hue}, 40%, 50%, 0.05)`)
  outerGlow.addColorStop(1, 'transparent')

  ctx.fillStyle = outerGlow
  ctx.beginPath()
  ctx.arc(x, y, glowSize, 0, Math.PI * 2)
  ctx.fill()

  // Middle glow
  const midGlow = ctx.createRadialGradient(x, y, 0, x, y, baseSize * 2)
  midGlow.addColorStop(0, `hsla(${hue}, 55%, 75%, 0.6)`)
  midGlow.addColorStop(0.5, `hsla(${hue}, 50%, 65%, 0.3)`)
  midGlow.addColorStop(1, 'transparent')

  ctx.fillStyle = midGlow
  ctx.beginPath()
  ctx.arc(x, y, baseSize * 2, 0, Math.PI * 2)
  ctx.fill()

  // Core (bright)
  const coreGradient = ctx.createRadialGradient(x, y, 0, x, y, baseSize)
  coreGradient.addColorStop(0, `hsla(${hue}, 40%, 95%, 0.95)`)
  coreGradient.addColorStop(0.4, `hsla(${hue}, 55%, 80%, 0.9)`)
  coreGradient.addColorStop(0.8, `hsla(${hue}, 60%, 70%, 0.7)`)
  coreGradient.addColorStop(1, `hsla(${hue}, 60%, 60%, 0.3)`)

  ctx.fillStyle = coreGradient
  ctx.beginPath()
  ctx.arc(x, y, baseSize, 0, Math.PI * 2)
  ctx.fill()

  // Inner highlight (shimmer)
  const shimmer = Math.sin(time * 0.005 + phase * 2) * 0.3 + 0.7
  ctx.fillStyle = `rgba(255, 255, 255, ${shimmer * 0.4})`
  ctx.beginPath()
  ctx.arc(x - baseSize * 0.25, y - baseSize * 0.25, baseSize * 0.35, 0, Math.PI * 2)
  ctx.fill()
}

function findClusters(animae: FluidAnima[], maxDist: number): FluidAnima[][] {
  const clusters: FluidAnima[][] = []
  const visited = new Set<string>()

  for (const anima of animae) {
    if (visited.has(anima.id)) continue

    const cluster: FluidAnima[] = [anima]
    visited.add(anima.id)

    // BFS to find connected animae
    const queue = [anima]
    while (queue.length > 0) {
      const current = queue.shift()!

      for (const other of animae) {
        if (visited.has(other.id)) continue

        const dx = current.x - other.x
        const dy = current.y - other.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        if (dist < maxDist) {
          cluster.push(other)
          visited.add(other.id)
          queue.push(other)
        }
      }
    }

    if (cluster.length > 1) {
      clusters.push(cluster)
    }
  }

  return clusters
}

export default FluidCanvas
