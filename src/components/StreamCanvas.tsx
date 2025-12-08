'use client'

/**
 * VAEL - Stream Canvas
 *
 * Canvas ottimizzato per streaming. Risoluzione fissa,
 * niente interazioni, solo visualizzazione.
 */

import { useRef, useEffect, useCallback, useMemo } from 'react'
import { AnimaSnapshot, AnimaMorphology, Island, WorldBounds } from '@/hooks/useVael'

// ============================================================================
// CONSTANTS
// ============================================================================

const WORLD_WIDTH = 80
const WORLD_HEIGHT = 60
const LERP_SPEED = 0.18

// ============================================================================
// TYPES
// ============================================================================

interface InterpolatedAnima extends AnimaSnapshot {
  displayX: number
  displayY: number
  targetX: number
  targetY: number
}

// ============================================================================
// COMPONENT
// ============================================================================

interface StreamCanvasProps {
  animae: AnimaSnapshot[]
  islands?: Island[]
  bounds?: WorldBounds
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  width: number
  height: number
}

const DEFAULT_BOUNDS: WorldBounds = {
  minX: 0,
  minY: 0,
  maxX: WORLD_WIDTH,
  maxY: WORLD_HEIGHT,
}

const CYCLE_BRIGHTNESS = {
  dawn: 0.7,
  day: 1.0,
  dusk: 0.6,
  night: 0.3,
}

export default function StreamCanvas({
  animae,
  islands = [],
  bounds = DEFAULT_BOUNDS,
  cycle,
  width,
  height,
}: StreamCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)
  const timeRef = useRef(0)
  const interpolatedAnimaeRef = useRef<Map<string, InterpolatedAnima>>(new Map())

  // Calcola dimensioni mondo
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

  // Aggiorna posizioni target
  useEffect(() => {
    const currentMap = interpolatedAnimaeRef.current
    const newIds = new Set(animae.map(a => a.id))

    for (const id of currentMap.keys()) {
      if (!newIds.has(id)) {
        currentMap.delete(id)
      }
    }

    for (const anima of animae) {
      const existing = currentMap.get(anima.id)
      if (existing) {
        existing.targetX = anima.position.x
        existing.targetY = anima.position.y
        existing.energy = anima.energy
        existing.state = anima.state
        existing.emotion = anima.emotion
        existing.size = anima.size
        existing.hue = anima.hue
        existing.morphology = anima.morphology
      } else {
        currentMap.set(anima.id, {
          ...anima,
          displayX: anima.position.x,
          displayY: anima.position.y,
          targetX: anima.position.x,
          targetY: anima.position.y,
        })
      }
    }
  }, [animae])

  // Draw function
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const canvasWidth = canvas.width
    const canvasHeight = canvas.height
    const time = timeRef.current

    // Interpolazione
    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      interpolated.displayX += (interpolated.targetX - interpolated.displayX) * LERP_SPEED
      interpolated.displayY += (interpolated.targetY - interpolated.displayY) * LERP_SPEED
    }

    // Clear
    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    const worldW = worldDimensions.width
    const worldH = worldDimensions.height
    const scaleX = canvasWidth / worldW
    const scaleY = canvasHeight / worldH

    // Draw islands
    for (const island of islands) {
      drawIsland(ctx, island, canvasWidth, canvasHeight, worldW, worldH, worldDimensions.offsetX, worldDimensions.offsetY, time)
    }

    // Subtle grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.02)'
    ctx.lineWidth = 1
    const cellWidth = canvasWidth / worldW
    const cellHeight = canvasHeight / worldH

    for (let x = 0; x <= worldW; x += 10) {
      ctx.beginPath()
      ctx.moveTo((x - worldDimensions.offsetX) * cellWidth, 0)
      ctx.lineTo((x - worldDimensions.offsetX) * cellWidth, canvasHeight)
      ctx.stroke()
    }

    for (let y = 0; y <= worldH; y += 10) {
      ctx.beginPath()
      ctx.moveTo(0, (y - worldDimensions.offsetY) * cellHeight)
      ctx.lineTo(canvasWidth, (y - worldDimensions.offsetY) * cellHeight)
      ctx.stroke()
    }

    // Cycle lighting
    const brightness = CYCLE_BRIGHTNESS[cycle]
    if (brightness < 1) {
      ctx.fillStyle = `rgba(0, 0, 20, ${1 - brightness})`
      ctx.fillRect(0, 0, canvasWidth, canvasHeight)
    }

    // Draw Animae
    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      drawAnima(ctx, interpolated, canvasWidth, canvasHeight, worldW, worldH, worldDimensions.offsetX, worldDimensions.offsetY, time)
    }

    // Vignette effect for streaming
    const vignette = ctx.createRadialGradient(
      canvasWidth / 2, canvasHeight / 2, canvasWidth * 0.3,
      canvasWidth / 2, canvasHeight / 2, canvasWidth * 0.7
    )
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.3)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    timeRef.current += 0.016
  }, [cycle, islands, worldDimensions])

  // Animation loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    canvas.width = width
    canvas.height = height

    const animate = () => {
      draw()
      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [draw, width, height])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0"
      style={{ imageRendering: 'auto' }}
    />
  )
}

// ============================================================================
// DRAWING HELPERS
// ============================================================================

function drawIsland(
  ctx: CanvasRenderingContext2D,
  island: Island,
  canvasWidth: number,
  canvasHeight: number,
  worldWidth: number,
  worldHeight: number,
  offsetX: number,
  offsetY: number,
  time: number
) {
  const scaleX = canvasWidth / worldWidth
  const scaleY = canvasHeight / worldHeight

  const x = (island.position.x - offsetX) * scaleX
  const y = (island.position.y - offsetY) * scaleY
  const w = island.width * scaleX
  const h = island.height * scaleY

  // Bridge
  if (island.bridge) {
    const bridgeFromX = (island.bridge.fromX - offsetX) * scaleX
    const bridgeFromY = (island.bridge.fromY - offsetY) * scaleY
    const bridgeToX = (island.bridge.toX - offsetX) * scaleX
    const bridgeToY = (island.bridge.toY - offsetY) * scaleY
    const bridgeWidth = island.bridge.width * Math.min(scaleX, scaleY)

    const bridgeGradient = ctx.createLinearGradient(bridgeFromX, bridgeFromY, bridgeToX, bridgeToY)
    bridgeGradient.addColorStop(0, 'rgba(40, 40, 60, 0.8)')
    bridgeGradient.addColorStop(0.5, 'rgba(50, 50, 80, 0.9)')
    bridgeGradient.addColorStop(1, 'rgba(40, 40, 60, 0.8)')

    ctx.beginPath()
    ctx.moveTo(bridgeFromX, bridgeFromY - bridgeWidth / 2)
    ctx.lineTo(bridgeToX, bridgeToY - bridgeWidth / 2)
    ctx.lineTo(bridgeToX, bridgeToY + bridgeWidth / 2)
    ctx.lineTo(bridgeFromX, bridgeFromY + bridgeWidth / 2)
    ctx.closePath()
    ctx.fillStyle = bridgeGradient
    ctx.fill()

    ctx.strokeStyle = `rgba(100, 150, 255, ${0.3 + Math.sin(time * 0.5) * 0.1})`
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Island background
  const isMainIsland = island.id === 'main'
  const bgAlpha = isMainIsland ? 0.03 : 0.08

  const centerX = x + w / 2
  const centerY = y + h / 2
  const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, Math.max(w, h) / 2)
  gradient.addColorStop(0, `rgba(30, 30, 50, ${bgAlpha})`)
  gradient.addColorStop(1, `rgba(20, 20, 30, ${bgAlpha * 0.5})`)

  ctx.fillStyle = gradient
  ctx.fillRect(x, y, w, h)

  // Border
  const borderHue = isMainIsland ? 220 : 180 + (parseInt(island.id.slice(-2), 16) % 60)
  const pulse = 1 + Math.sin(time * 0.3 + parseInt(island.id.slice(-2), 16)) * 0.1

  ctx.strokeStyle = `hsla(${borderHue}, 60%, 50%, ${0.15 * pulse})`
  ctx.lineWidth = 2
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2)

  // Island name
  if (!isMainIsland) {
    ctx.font = '16px monospace'
    ctx.fillStyle = `rgba(150, 180, 255, ${0.4 + Math.sin(time * 0.5) * 0.1})`
    ctx.textAlign = 'center'
    ctx.fillText(island.name, centerX, y + 20)
  }
}

function drawAnima(
  ctx: CanvasRenderingContext2D,
  anima: InterpolatedAnima,
  canvasWidth: number,
  canvasHeight: number,
  worldWidth: number,
  worldHeight: number,
  offsetX: number,
  offsetY: number,
  time: number
) {
  const scaleX = canvasWidth / worldWidth
  const scaleY = canvasHeight / worldHeight

  const x = (anima.displayX - offsetX) * scaleX
  const y = (anima.displayY - offsetY) * scaleY

  const morph = anima.morphology || {
    shapeType: 'circle',
    vertices: 0,
    irregularity: 0.1,
    pulseIntensity: 0.3,
    rotationOffset: 0,
    glowRadius: 1.0,
    coreOpacity: 0.9,
    colorShift: 0,
  }

  // Scaled base radius for streaming
  const baseRadius = (4 + anima.size * 3) * Math.min(scaleX, scaleY) / 8

  // Pulse
  let pulse = 1
  const morphPulse = morph.pulseIntensity || 0.3
  if (anima.state === 'dreaming') {
    pulse = 1 - morphPulse + Math.sin(time * 2 + anima.displayX) * morphPulse
  } else if (anima.state === 'creating') {
    pulse = 1 + Math.sin(time * 4) * morphPulse
  } else if (anima.state === 'bonding') {
    pulse = 1 + morphPulse * 0.3
  }

  const radius = Math.max(2, baseRadius * pulse)

  // Colors
  const hue = (anima.hue + (morph.colorShift || 0) + 360) % 360
  const saturation = 70
  const lightness = 50 + (anima.energy / 100) * 20

  // Glow
  const glowSize = Math.max(2, radius * 4 * (morph.glowRadius || 1.0))
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowSize)
  gradient.addColorStop(0, `hsla(${hue}, ${saturation}%, ${lightness}%, 1)`)
  gradient.addColorStop(0.3, `hsla(${hue}, ${saturation}%, ${lightness}%, 0.6)`)
  gradient.addColorStop(0.6, `hsla(${hue}, ${saturation}%, ${lightness}%, 0.2)`)
  gradient.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, 0)`)

  ctx.beginPath()
  ctx.arc(x, y, glowSize, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Core
  const rotation = (morph.rotationOffset || 0) + time * 0.2

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)

  ctx.beginPath()
  drawShape(ctx, morph.shapeType, radius, morph.vertices || 4, morph.irregularity || 0, time)
  ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, ${morph.coreOpacity || 0.9})`
  ctx.fill()

  ctx.restore()

  // Dreaming particles
  if (anima.state === 'dreaming') {
    for (let i = 0; i < 3; i++) {
      const angle = time * 0.5 + (i * Math.PI * 2) / 3
      const dist = radius * 2 + Math.sin(time * 2 + i) * radius
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist

      ctx.beginPath()
      ctx.arc(px, py, 3, 0, Math.PI * 2)
      ctx.fillStyle = `hsla(${hue + 60}, 70%, 70%, 0.5)`
      ctx.fill()
    }
  }

  // Low energy
  if (anima.energy < 20) {
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.5, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 100, 100, ${0.3 + Math.sin(time * 5) * 0.3})`
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  shapeType: string,
  radius: number,
  vertices: number,
  irregularity: number,
  time: number
) {
  switch (shapeType) {
    case 'circle':
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
      break
    case 'blob':
      drawBlob(ctx, radius, vertices || 8, irregularity, time)
      break
    case 'polygon':
      drawPolygon(ctx, radius, vertices || 5)
      break
    case 'star':
      drawStar(ctx, radius, vertices || 5, irregularity)
      break
    case 'flower':
      drawFlower(ctx, radius, vertices || 6, irregularity, time)
      break
    case 'crystal':
      drawCrystal(ctx, radius, vertices || 4)
      break
    default:
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
  }
}

function drawBlob(ctx: CanvasRenderingContext2D, radius: number, points: number, irregularity: number, time: number) {
  ctx.moveTo(radius, 0)
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2
    const variation = 1 + Math.sin(angle * 3 + time) * irregularity * 0.3
    const r = radius * variation
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
  }
  ctx.closePath()
}

function drawPolygon(ctx: CanvasRenderingContext2D, radius: number, sides: number) {
  const angleStep = (Math.PI * 2) / sides
  ctx.moveTo(radius, 0)
  for (let i = 1; i <= sides; i++) {
    const angle = i * angleStep
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  ctx.closePath()
}

function drawStar(ctx: CanvasRenderingContext2D, radius: number, points: number, irregularity: number) {
  const innerRadius = radius * (0.4 + irregularity * 0.2)
  const angleStep = Math.PI / points
  ctx.moveTo(radius, 0)
  for (let i = 1; i <= points * 2; i++) {
    const angle = i * angleStep
    const r = i % 2 === 0 ? radius : innerRadius
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
  }
  ctx.closePath()
}

function drawFlower(ctx: CanvasRenderingContext2D, radius: number, petals: number, irregularity: number, time: number) {
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2
    const nextAngle = ((i + 1) / petals) * Math.PI * 2
    const midAngle = (angle + nextAngle) / 2
    const petalSize = radius * (0.9 + Math.sin(time + i) * irregularity * 0.2)

    const startX = Math.cos(angle) * radius * 0.3
    const startY = Math.sin(angle) * radius * 0.3
    const endX = Math.cos(nextAngle) * radius * 0.3
    const endY = Math.sin(nextAngle) * radius * 0.3
    const ctrlX = Math.cos(midAngle) * petalSize
    const ctrlY = Math.sin(midAngle) * petalSize

    if (i === 0) ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY)
  }
  ctx.closePath()
}

function drawCrystal(ctx: CanvasRenderingContext2D, radius: number, facets: number) {
  const angles = []
  for (let i = 0; i < facets; i++) {
    angles.push((i / facets) * Math.PI * 2 + (i % 2 === 0 ? 0.1 : -0.1))
  }
  ctx.moveTo(Math.cos(angles[0]) * radius, Math.sin(angles[0]) * radius)
  for (let i = 1; i < facets; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.7
    ctx.lineTo(Math.cos(angles[i]) * r, Math.sin(angles[i]) * r)
  }
  ctx.closePath()
}
