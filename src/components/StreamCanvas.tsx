'use client'

/**
 * VAEL - Stream Canvas (Enhanced)
 *
 * Canvas ottimizzato per streaming con effetti visivi avanzati.
 * Include: correnti, campi energia, eventi cosmici, glow avanzato.
 */

import { useRef, useEffect, useCallback, useMemo } from 'react'
import { AnimaSnapshot, AnimaMorphology, Island, WorldBounds, ResourceSnapshot, WeatherSnapshot } from '@/hooks/useVael'

// ============================================================================
// CONSTANTS
// ============================================================================

const WORLD_WIDTH = 80
const WORLD_HEIGHT = 60
const LERP_SPEED = 0.12 // Più fluido

// Environment Effects Constants
const CURRENT_COUNT = 3
const PARTICLE_COUNT = 50

// ============================================================================
// TYPES
// ============================================================================

interface InterpolatedAnima extends AnimaSnapshot {
  displayX: number
  displayY: number
  displayZ: number  // TRUE 3D altitude!
  targetX: number
  targetY: number
  targetZ: number   // Z target for smooth interpolation
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
  hue: number
}

interface Current {
  x: number
  y: number
  angle: number
  strength: number
  length: number
}

// ============================================================================
// COMPONENT
// ============================================================================

interface StreamCanvasProps {
  animae: AnimaSnapshot[]
  islands?: Island[]
  bounds?: WorldBounds
  resources?: ResourceSnapshot[]
  weather?: WeatherSnapshot[]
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

// LOD (Level of Detail) thresholds
const LOD_THRESHOLDS = {
  FULL: 100,      // < 100 animae: full detail
  MEDIUM: 300,    // 100-300: medium detail
  LOW: 600,       // 300-600: low detail
  MINIMAL: 999,   // > 600: minimal detail
}

type LODLevel = 'FULL' | 'MEDIUM' | 'LOW' | 'MINIMAL'

function getLODLevel(animaeCount: number): LODLevel {
  if (animaeCount < LOD_THRESHOLDS.FULL) return 'FULL'
  if (animaeCount < LOD_THRESHOLDS.MEDIUM) return 'MEDIUM'
  if (animaeCount < LOD_THRESHOLDS.LOW) return 'LOW'
  return 'MINIMAL'
}

export default function StreamCanvas({
  animae,
  islands = [],
  bounds = DEFAULT_BOUNDS,
  resources = [],
  weather = [],
  cycle,
  width,
  height,
}: StreamCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)
  const timeRef = useRef(0)
  const interpolatedAnimaeRef = useRef<Map<string, InterpolatedAnima>>(new Map())

  // Environment state
  const particlesRef = useRef<Particle[]>([])
  const currentsRef = useRef<Current[]>([])

  // Initialize particles and currents
  useEffect(() => {
    // Initialize particles
    const particles: Particle[] = []
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        vx: (Math.random() - 0.5) * 0.1,
        vy: (Math.random() - 0.5) * 0.1,
        life: Math.random() * 200,
        maxLife: 200 + Math.random() * 200,
        size: 1 + Math.random() * 2,
        hue: 180 + Math.random() * 60,
      })
    }
    particlesRef.current = particles

    // Initialize currents
    const currents: Current[] = []
    for (let i = 0; i < CURRENT_COUNT; i++) {
      currents.push({
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        angle: Math.random() * Math.PI * 2,
        strength: 0.1 + Math.random() * 0.2,
        length: 20 + Math.random() * 30,
      })
    }
    currentsRef.current = currents
  }, [])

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
        existing.targetZ = anima.position.z ?? 0  // TRUE 3D!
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
          displayZ: anima.position.z ?? 0,  // TRUE 3D!
          targetX: anima.position.x,
          targetY: anima.position.y,
          targetZ: anima.position.z ?? 0,   // Z target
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

    // Interpolazione (now with TRUE 3D!)
    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      interpolated.displayX += (interpolated.targetX - interpolated.displayX) * LERP_SPEED
      interpolated.displayY += (interpolated.targetY - interpolated.displayY) * LERP_SPEED
      interpolated.displayZ += (interpolated.targetZ - interpolated.displayZ) * LERP_SPEED * 0.5  // Slower Z for smooth altitude
    }

    const worldW = worldDimensions.width
    const worldH = worldDimensions.height
    const scaleX = canvasWidth / worldW
    const scaleY = canvasHeight / worldH
    const brightness = CYCLE_BRIGHTNESS[cycle]

    // ==========================================
    // BACKGROUND with gradient
    // ==========================================
    const bgGradient = ctx.createRadialGradient(
      canvasWidth / 2, canvasHeight / 2, 0,
      canvasWidth / 2, canvasHeight / 2, canvasWidth * 0.8
    )
    const bgColors = {
      dawn: ['#1a1525', '#0a0a12'],
      day: ['#12141e', '#080810'],
      dusk: ['#1a1220', '#0a080f'],
      night: ['#0d0d15', '#050508'],
    }
    bgGradient.addColorStop(0, bgColors[cycle][0])
    bgGradient.addColorStop(1, bgColors[cycle][1])
    ctx.fillStyle = bgGradient
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    // ==========================================
    // ENERGY FIELDS (zone glow)
    // ==========================================
    const energyZones = [
      { x: worldW * 0.22, y: worldH * 0.5, r: worldW * 0.12, hue: 260, name: 'nexus' },
      { x: worldW * 0.7, y: worldH * 0.42, r: worldW * 0.15, hue: 140, name: 'grove' },
      { x: worldW * 0.5, y: worldH * 0.77, r: worldW * 0.2, hue: 220, name: 'depths' },
      { x: worldW * 0.5, y: worldH * 0.17, r: worldW * 0.18, hue: 40, name: 'peaks' },
    ]

    for (const zone of energyZones) {
      const pulse = 1 + Math.sin(time * 0.5 + zone.hue * 0.01) * 0.15
      const zx = (zone.x - worldDimensions.offsetX) * scaleX
      const zy = (zone.y - worldDimensions.offsetY) * scaleY
      const zr = zone.r * scaleX * pulse

      const zoneGradient = ctx.createRadialGradient(zx, zy, 0, zx, zy, zr)
      zoneGradient.addColorStop(0, `hsla(${zone.hue}, 50%, 30%, ${0.08 * brightness})`)
      zoneGradient.addColorStop(0.5, `hsla(${zone.hue}, 40%, 20%, ${0.04 * brightness})`)
      zoneGradient.addColorStop(1, `hsla(${zone.hue}, 30%, 15%, 0)`)

      ctx.fillStyle = zoneGradient
      ctx.beginPath()
      ctx.arc(zx, zy, zr, 0, Math.PI * 2)
      ctx.fill()
    }

    // ==========================================
    // FRONTIER ZONES (corner glow - Game of Life expansion)
    // ==========================================
    const frontierZones = [
      { x1: 0, y1: 0, x2: worldW * 0.15, y2: worldH * 0.2 },           // Top-Left
      { x1: worldW * 0.85, y1: 0, x2: worldW, y2: worldH * 0.2 },      // Top-Right
      { x1: 0, y1: worldH * 0.8, x2: worldW * 0.15, y2: worldH },      // Bottom-Left
      { x1: worldW * 0.85, y1: worldH * 0.8, x2: worldW, y2: worldH }, // Bottom-Right
    ]

    const frontierPulse = 0.8 + Math.sin(time * 0.8) * 0.2
    const frontierHue = 160 // Verde-turchese (frontiera = opportunità)

    for (const frontier of frontierZones) {
      const fx1 = (frontier.x1 - worldDimensions.offsetX) * scaleX
      const fy1 = (frontier.y1 - worldDimensions.offsetY) * scaleY
      const fx2 = (frontier.x2 - worldDimensions.offsetX) * scaleX
      const fy2 = (frontier.y2 - worldDimensions.offsetY) * scaleY
      const fw = fx2 - fx1
      const fh = fy2 - fy1

      // Glow gradient from corner toward center
      const centerX = (fx1 + fx2) / 2
      const centerY = (fy1 + fy2) / 2
      const maxDist = Math.sqrt(fw * fw + fh * fh)

      const frontierGradient = ctx.createRadialGradient(
        centerX, centerY, 0,
        centerX, centerY, maxDist * 0.7
      )
      frontierGradient.addColorStop(0, `hsla(${frontierHue}, 60%, 40%, ${0.12 * brightness * frontierPulse})`)
      frontierGradient.addColorStop(0.5, `hsla(${frontierHue}, 50%, 30%, ${0.06 * brightness * frontierPulse})`)
      frontierGradient.addColorStop(1, `hsla(${frontierHue}, 40%, 20%, 0)`)

      ctx.fillStyle = frontierGradient
      ctx.fillRect(fx1, fy1, fw, fh)

      // Small sparkles in frontier zones
      const sparkleCount = 3
      for (let i = 0; i < sparkleCount; i++) {
        const sparklePhase = (time * 0.5 + i * 2.1) % 3
        if (sparklePhase < 1) {
          const sx = fx1 + Math.random() * fw
          const sy = fy1 + Math.random() * fh
          const sparkleAlpha = (1 - sparklePhase) * 0.4 * brightness

          ctx.fillStyle = `hsla(${frontierHue + 20}, 70%, 70%, ${sparkleAlpha})`
          ctx.beginPath()
          ctx.arc(sx, sy, 2 + sparklePhase * 3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    // ==========================================
    // CURRENTS (flowing lines)
    // ==========================================
    ctx.globalAlpha = 0.15 * brightness
    for (const current of currentsRef.current) {
      const cx = (current.x - worldDimensions.offsetX) * scaleX
      const cy = (current.y - worldDimensions.offsetY) * scaleY

      // Animate current
      current.x += Math.cos(current.angle) * 0.05
      current.y += Math.sin(current.angle) * 0.05
      current.angle += (Math.random() - 0.5) * 0.02

      // Wrap around
      if (current.x < 0) current.x = worldW
      if (current.x > worldW) current.x = 0
      if (current.y < 0) current.y = worldH
      if (current.y > worldH) current.y = 0

      // Draw current as curved line
      ctx.beginPath()
      ctx.moveTo(cx, cy)
      for (let i = 1; i <= 5; i++) {
        const t = i / 5
        const wave = Math.sin(time * 2 + i) * 10
        ctx.lineTo(
          cx + Math.cos(current.angle + wave * 0.02) * current.length * scaleX * t,
          cy + Math.sin(current.angle + wave * 0.02) * current.length * scaleY * t
        )
      }
      ctx.strokeStyle = `hsla(200, 60%, 60%, ${current.strength})`
      ctx.lineWidth = 2
      ctx.lineCap = 'round'
      ctx.stroke()
    }
    ctx.globalAlpha = 1

    // ==========================================
    // PARTICLES (ambient dust) - Skip for MINIMAL/LOW LOD
    // ==========================================
    const particleLod = getLODLevel(interpolatedAnimaeRef.current.size)
    if (particleLod === 'FULL' || particleLod === 'MEDIUM') {
      // Reduce particle count for MEDIUM
      const particleStep = particleLod === 'MEDIUM' ? 2 : 1
      let particleIndex = 0

      for (const particle of particlesRef.current) {
        particleIndex++
        // Skip particles for MEDIUM LOD
        if (particleLod === 'MEDIUM' && particleIndex % particleStep !== 0) continue

        // Update particle
        particle.x += particle.vx
        particle.y += particle.vy
        particle.life++

        // Respawn if dead
        if (particle.life > particle.maxLife) {
          particle.x = Math.random() * worldW
          particle.y = Math.random() * worldH
          particle.life = 0
          particle.hue = 180 + Math.random() * 60
        }

        // Wrap around
        if (particle.x < 0) particle.x = worldW
        if (particle.x > worldW) particle.x = 0
        if (particle.y < 0) particle.y = worldH
        if (particle.y > worldH) particle.y = 0

        // Draw particle
        const px = (particle.x - worldDimensions.offsetX) * scaleX
        const py = (particle.y - worldDimensions.offsetY) * scaleY
        const alpha = Math.sin((particle.life / particle.maxLife) * Math.PI) * 0.4 * brightness

        ctx.beginPath()
        ctx.arc(px, py, particle.size, 0, Math.PI * 2)
        ctx.fillStyle = `hsla(${particle.hue}, 40%, 70%, ${alpha})`
        ctx.fill()
      }
    }

    // ==========================================
    // ISLANDS
    // ==========================================
    for (const island of islands) {
      drawIsland(ctx, island, canvasWidth, canvasHeight, worldW, worldH, worldDimensions.offsetX, worldDimensions.offsetY, time)
    }

    // ==========================================
    // SUBTLE GRID
    // ==========================================
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.015 * brightness})`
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

    // ==========================================
    // RESOURCES (if provided)
    // ==========================================
    for (const resource of resources) {
      drawResource(ctx, resource, scaleX, scaleY, worldDimensions.offsetX, worldDimensions.offsetY, time, brightness)
    }

    // ==========================================
    // WEATHER EFFECTS
    // ==========================================
    for (const w of weather) {
      drawWeather(ctx, w, scaleX, scaleY, worldDimensions.offsetX, worldDimensions.offsetY, time, brightness)
    }

    // ==========================================
    // CYCLE LIGHTING OVERLAY
    // ==========================================
    if (brightness < 1) {
      ctx.fillStyle = `rgba(5, 5, 20, ${(1 - brightness) * 0.5})`
      ctx.fillRect(0, 0, canvasWidth, canvasHeight)

      // Night stars
      if (cycle === 'night') {
        for (let i = 0; i < 30; i++) {
          const sx = (Math.sin(i * 1234.5) * 0.5 + 0.5) * canvasWidth
          const sy = (Math.cos(i * 2345.6) * 0.5 + 0.5) * canvasHeight
          const twinkle = Math.sin(time * 3 + i) * 0.3 + 0.7
          ctx.beginPath()
          ctx.arc(sx, sy, 1 + Math.random(), 0, Math.PI * 2)
          ctx.fillStyle = `rgba(255, 255, 255, ${0.3 * twinkle})`
          ctx.fill()
        }
      }
    }

    // ==========================================
    // ANIMAE (with LOD optimization)
    // ==========================================
    const animaeCount = interpolatedAnimaeRef.current.size
    const lodLevel = getLODLevel(animaeCount)

    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      drawAnima(ctx, interpolated, canvasWidth, canvasHeight, worldW, worldH, worldDimensions.offsetX, worldDimensions.offsetY, time, brightness, lodLevel)
    }

    // ==========================================
    // VIGNETTE
    // ==========================================
    const vignette = ctx.createRadialGradient(
      canvasWidth / 2, canvasHeight / 2, canvasWidth * 0.25,
      canvasWidth / 2, canvasHeight / 2, canvasWidth * 0.75
    )
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)')
    vignette.addColorStop(1, 'rgba(0, 0, 0, 0.4)')
    ctx.fillStyle = vignette
    ctx.fillRect(0, 0, canvasWidth, canvasHeight)

    timeRef.current += 0.016
  }, [cycle, islands, resources, weather, worldDimensions])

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
  time: number,
  brightness: number = 1,
  lodLevel: LODLevel = 'FULL'
) {
  const scaleX = canvasWidth / worldWidth
  const scaleY = canvasHeight / worldHeight

  // === TRUE 3D POSITION CALCULATION ===
  const z = anima.displayZ ?? 0  // Altitude: -10 (underground) to +20 (high sky)

  // Visual Y offset: flying Animae appear higher on screen
  // Surface (z=0) is baseline, positive z moves up visually
  const altitudeYOffset = z * scaleY * 0.5  // Higher = visually higher

  // Size scaling: closer to camera (higher altitude) = larger
  // Range from 0.8 (deep underground) to 1.3 (high sky)
  const altitudeScale = 1 + (z / 30) * 0.3  // Subtle scale based on altitude

  // Depth brightness: underground = darker, sky = brighter
  const altitudeBrightness = Math.max(0.6, Math.min(1.2, 1 + (z / 20) * 0.2))

  const x = (anima.displayX - offsetX) * scaleX
  const y = (anima.displayY - offsetY) * scaleY - altitudeYOffset  // Apply altitude offset!

  // Combined brightness with altitude effect
  const effectiveBrightness = brightness * altitudeBrightness

  // === SHADOW FOR FLYING ANIMAE (z > 0) ===
  if (z > 0.5 && lodLevel !== 'MINIMAL') {
    const shadowY = (anima.displayY - offsetY) * scaleY + z * scaleY * 0.3  // Shadow on ground
    const shadowScale = 0.5 + z * 0.05  // Shadow spreads with altitude
    const shadowAlpha = Math.max(0.1, 0.3 - z * 0.01)  // Shadow fades with altitude
    const shadowRadius = Math.max(3, (3 + anima.size * 2) * Math.min(scaleX, scaleY) / 8 * shadowScale)

    ctx.beginPath()
    ctx.ellipse(x, shadowY, shadowRadius * 1.2, shadowRadius * 0.5, 0, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha * brightness})`
    ctx.fill()
  }

  // === LOD MINIMAL: Solo un cerchio base ===
  if (lodLevel === 'MINIMAL') {
    const radius = Math.max(2, (3 + anima.size * 2) * Math.min(scaleX, scaleY) / 8 * altitudeScale)
    const hue = anima.hue
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = `hsla(${hue}, 60%, 55%, ${0.8 * effectiveBrightness})`
    ctx.fill()
    return
  }

  // === LOD LOW: Cerchio con glow semplice ===
  if (lodLevel === 'LOW') {
    const radius = Math.max(2, (4 + anima.size * 2.5) * Math.min(scaleX, scaleY) / 8 * altitudeScale)
    const hue = anima.hue
    const saturation = 60 + (anima.energy / 100) * 20
    const lightness = 50 + (anima.energy / 100) * 20

    // Glow semplice
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3)
    glow.addColorStop(0, `hsla(${hue}, ${saturation}%, ${lightness}%, ${0.7 * effectiveBrightness})`)
    glow.addColorStop(0.5, `hsla(${hue}, ${saturation}%, ${lightness}%, ${0.2 * effectiveBrightness})`)
    glow.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, 0)`)

    ctx.beginPath()
    ctx.arc(x, y, radius * 3, 0, Math.PI * 2)
    ctx.fillStyle = glow
    ctx.fill()

    // Core
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness + 15}%, ${0.9 * effectiveBrightness})`
    ctx.fill()
    return
  }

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

  // Scaled base radius for streaming (with TRUE 3D altitude scaling!)
  const baseRadius = (5 + anima.size * 3.5) * Math.min(scaleX, scaleY) / 8 * altitudeScale

  // State-based pulse (skip animation for MEDIUM LOD)
  let pulse = 1
  const morphPulse = morph.pulseIntensity || 0.3

  if (lodLevel === 'FULL') {
    if (anima.state === 'dreaming') {
      pulse = 1 - morphPulse * 0.5 + Math.sin(time * 1.5 + anima.displayX) * morphPulse * 0.5
    } else if (anima.state === 'creating') {
      pulse = 1 + Math.sin(time * 4) * morphPulse
    } else if (anima.state === 'bonding' || anima.state === 'socializing') {
      pulse = 1 + morphPulse * 0.3 + Math.sin(time * 2) * 0.1
    } else if (anima.state === 'exploring') {
      pulse = 1 + Math.sin(time * 3) * 0.15
    }
  } else {
    // MEDIUM: pulse semplificato
    pulse = 1 + Math.sin(time * 2) * 0.1
  }

  const radius = Math.max(3, baseRadius * pulse)

  // Colors with emotion influence
  const emotionHueShift: Record<string, number> = {
    joyful: 10, peaceful: 0, curious: 20, anxious: -20,
    lonely: -40, angry: -60, creative: 40, affectionate: 30,
  }
  const emotionShift = lodLevel === 'FULL' ? (emotionHueShift[anima.emotion || 'neutral'] || 0) : 0
  const hue = (anima.hue + (morph.colorShift || 0) + emotionShift + 360) % 360
  const saturation = 65 + (anima.energy / 100) * 25
  const lightness = 45 + (anima.energy / 100) * 25

  // OUTER GLOW (larger, softer) - solo per FULL LOD
  if (lodLevel === 'FULL') {
    const outerGlowSize = Math.max(4, radius * 5 * (morph.glowRadius || 1.0))
    const outerGradient = ctx.createRadialGradient(x, y, 0, x, y, outerGlowSize)
    outerGradient.addColorStop(0, `hsla(${hue}, ${saturation}%, ${lightness}%, ${0.6 * effectiveBrightness})`)
    outerGradient.addColorStop(0.2, `hsla(${hue}, ${saturation}%, ${lightness}%, ${0.3 * effectiveBrightness})`)
    outerGradient.addColorStop(0.5, `hsla(${hue}, ${saturation * 0.8}%, ${lightness}%, ${0.1 * effectiveBrightness})`)
    outerGradient.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, 0)`)

    ctx.beginPath()
    ctx.arc(x, y, outerGlowSize, 0, Math.PI * 2)
    ctx.fillStyle = outerGradient
    ctx.fill()
  }

  // INNER GLOW (brighter core) - per FULL e MEDIUM
  const innerGlowSize = radius * (lodLevel === 'FULL' ? 2.5 : 2.0)
  const innerGradient = ctx.createRadialGradient(x, y, 0, x, y, innerGlowSize)
  innerGradient.addColorStop(0, `hsla(${hue}, ${saturation}%, ${Math.min(90, lightness + 30)}%, ${0.9 * effectiveBrightness})`)
  innerGradient.addColorStop(0.4, `hsla(${hue}, ${saturation}%, ${lightness + 10}%, ${0.5 * effectiveBrightness})`)
  innerGradient.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, 0)`)

  ctx.beginPath()
  ctx.arc(x, y, innerGlowSize, 0, Math.PI * 2)
  ctx.fillStyle = innerGradient
  ctx.fill()

  // CORE BODY
  const rotation = (morph.rotationOffset || 0) + time * 0.2

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)

  // Draw shape with gradient fill
  ctx.beginPath()
  drawShape(ctx, morph.shapeType, radius, morph.vertices || 4, morph.irregularity || 0, time)

  const coreGradient = ctx.createRadialGradient(-radius * 0.2, -radius * 0.2, 0, 0, 0, radius)
  coreGradient.addColorStop(0, `hsla(${hue}, ${saturation * 0.5}%, 95%, ${(morph.coreOpacity || 0.9) * effectiveBrightness})`)
  coreGradient.addColorStop(0.3, `hsla(${hue}, ${saturation}%, ${lightness + 15}%, ${(morph.coreOpacity || 0.9) * effectiveBrightness})`)
  coreGradient.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, ${(morph.coreOpacity || 0.85) * effectiveBrightness})`)

  ctx.fillStyle = coreGradient
  ctx.fill()

  // Subtle border
  ctx.strokeStyle = `hsla(${hue}, ${saturation}%, ${lightness + 20}%, ${0.4 * effectiveBrightness})`
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.restore()

  // STATE EFFECTS
  if (anima.state === 'dreaming') {
    // Dreaming particles (orbiting thoughts)
    for (let i = 0; i < 4; i++) {
      const angle = time * 0.4 + (i * Math.PI * 2) / 4
      const dist = radius * 2.5 + Math.sin(time * 1.5 + i * 0.8) * radius * 0.5
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist
      const particleSize = 2 + Math.sin(time * 2 + i) * 1

      const pGradient = ctx.createRadialGradient(px, py, 0, px, py, particleSize * 2)
      pGradient.addColorStop(0, `hsla(${hue + 60}, 70%, 70%, ${0.6 * effectiveBrightness})`)
      pGradient.addColorStop(1, `hsla(${hue + 60}, 70%, 70%, 0)`)

      ctx.beginPath()
      ctx.arc(px, py, particleSize * 2, 0, Math.PI * 2)
      ctx.fillStyle = pGradient
      ctx.fill()
    }
  }

  if (anima.state === 'creating') {
    // Creation sparkles
    for (let i = 0; i < 6; i++) {
      const angle = time * 2 + (i * Math.PI * 2) / 6
      const dist = radius * 1.5 + Math.sin(time * 4 + i) * radius
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist

      ctx.beginPath()
      ctx.arc(px, py, 1.5, 0, Math.PI * 2)
      ctx.fillStyle = `hsla(${hue + 120}, 80%, 80%, ${0.7 * effectiveBrightness})`
      ctx.fill()
    }
  }

  // LOW ENERGY warning ring
  if (anima.energy < 25) {
    const warningPulse = 0.4 + Math.sin(time * 4) * 0.3
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.8, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 80, 80, ${warningPulse * effectiveBrightness})`
    ctx.lineWidth = 1.5
    ctx.stroke()
  }

  // EMOTION indicator (small dot above)
  const emotionColors: Record<string, string> = {
    joyful: '#4ade80', peaceful: '#34d399', curious: '#fbbf24',
    anxious: '#f87171', angry: '#ef4444', creative: '#a855f7',
    lonely: '#818cf8', affectionate: '#f472b6', hopeful: '#22d3ee',
  }
  const emotionColor = emotionColors[anima.emotion || 'neutral'] || '#94a3b8'

  ctx.beginPath()
  ctx.arc(x, y - radius - 5, 2.5, 0, Math.PI * 2)
  ctx.fillStyle = emotionColor
  ctx.globalAlpha = 0.8 * effectiveBrightness
  ctx.fill()
  ctx.globalAlpha = 1

  // === ALTITUDE INDICATOR for very high/low Animae ===
  if (z > 5) {
    // Flying high - add wings/halo effect
    ctx.strokeStyle = `hsla(200, 70%, 70%, ${0.3 * effectiveBrightness})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.5, -Math.PI * 0.7, -Math.PI * 0.3)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.5, -Math.PI * 0.7 + Math.PI, -Math.PI * 0.3 + Math.PI)
    ctx.stroke()
  } else if (z < -2) {
    // Underground - add darker aura
    ctx.fillStyle = `rgba(30, 20, 40, ${0.3 * effectiveBrightness})`
    ctx.beginPath()
    ctx.arc(x, y, radius * 2, 0, Math.PI * 2)
    ctx.fill()
  }
}

// ============================================================================
// RESOURCE DRAWING
// ============================================================================

function drawResource(
  ctx: CanvasRenderingContext2D,
  resource: ResourceSnapshot,
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  time: number,
  brightness: number
) {
  const x = (resource.position.x - offsetX) * scaleX
  const y = (resource.position.y - offsetY) * scaleY
  const size = (3 + resource.quantity * 0.5) * (resource.visual?.scale || 1)

  const hue = resource.visual?.hue || 120
  const sat = resource.visual?.saturation || 50
  const light = (resource.visual?.lightness || 50) * brightness

  // Glow for glowing resources
  if (resource.visual?.glowing) {
    const glowPulse = 1 + Math.sin(time * 2 + resource.position.x) * 0.2
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size * 3 * glowPulse)
    gradient.addColorStop(0, `hsla(${hue}, ${sat}%, ${light}%, 0.5)`)
    gradient.addColorStop(0.5, `hsla(${hue}, ${sat}%, ${light}%, 0.2)`)
    gradient.addColorStop(1, `hsla(${hue}, ${sat}%, ${light}%, 0)`)
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, size * 3 * glowPulse, 0, Math.PI * 2)
    ctx.fill()
  }

  // Resource shape
  ctx.beginPath()
  const shape = resource.visual?.shape || 'circle'
  drawResourceShape(ctx, shape, x, y, size, time)
  ctx.fillStyle = `hsla(${hue}, ${sat}%, ${light}%, 0.8)`
  ctx.fill()
  ctx.strokeStyle = `hsla(${hue}, ${sat}%, ${light + 20}%, 0.5)`
  ctx.lineWidth = 1
  ctx.stroke()
}

function drawResourceShape(
  ctx: CanvasRenderingContext2D,
  shape: string,
  x: number,
  y: number,
  size: number,
  time: number
) {
  switch (shape) {
    case 'crystal':
      // Hexagonal crystal
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 - Math.PI / 2
        const r = i % 2 === 0 ? size : size * 0.6
        if (i === 0) ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
        else ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
      }
      ctx.closePath()
      break
    case 'blob':
      // Organic blob
      for (let i = 0; i <= 8; i++) {
        const angle = (i / 8) * Math.PI * 2
        const wobble = 1 + Math.sin(angle * 3 + time * 0.5) * 0.2
        const r = size * wobble
        if (i === 0) ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
        else ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
      }
      ctx.closePath()
      break
    case 'star':
      // Star shape
      for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2 - Math.PI / 2
        const r = i % 2 === 0 ? size : size * 0.5
        if (i === 0) ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
        else ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
      }
      ctx.closePath()
      break
    default:
      ctx.arc(x, y, size, 0, Math.PI * 2)
  }
}

// ============================================================================
// WEATHER DRAWING
// ============================================================================

function drawWeather(
  ctx: CanvasRenderingContext2D,
  weather: WeatherSnapshot,
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  time: number,
  brightness: number
) {
  const x = (weather.position.x - offsetX) * scaleX
  const y = (weather.position.y - offsetY) * scaleY
  const radius = weather.radius * scaleX

  const weatherColors: Record<string, { hue: number; sat: number }> = {
    rain: { hue: 210, sat: 60 },
    wind: { hue: 200, sat: 20 },
    crystal_shower: { hue: 280, sat: 70 },
    energy_storm: { hue: 45, sat: 80 },
    dream_fog: { hue: 270, sat: 50 },
  }

  const color = weatherColors[weather.type] || { hue: 200, sat: 40 }
  const pulse = 1 + Math.sin(time + weather.position.x * 0.1) * 0.15

  // Weather area gradient
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius * pulse)
  gradient.addColorStop(0, `hsla(${color.hue}, ${color.sat}%, 60%, ${0.2 * weather.intensity * brightness})`)
  gradient.addColorStop(0.5, `hsla(${color.hue}, ${color.sat}%, 50%, ${0.1 * weather.intensity * brightness})`)
  gradient.addColorStop(1, `hsla(${color.hue}, ${color.sat}%, 40%, 0)`)

  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, radius * pulse, 0, Math.PI * 2)
  ctx.fill()

  // Weather-specific particles
  if (weather.type === 'rain' || weather.type === 'crystal_shower') {
    for (let i = 0; i < 8; i++) {
      const px = x + (Math.random() - 0.5) * radius * 2
      const py = y + (Math.random() - 0.5) * radius * 2
      const fallSpeed = (time * 50 + i * 100) % (radius * 2)

      ctx.beginPath()
      ctx.moveTo(px, py - radius + fallSpeed)
      ctx.lineTo(px, py - radius + fallSpeed + 5)
      ctx.strokeStyle = `hsla(${color.hue}, ${color.sat}%, 70%, ${0.4 * weather.intensity * brightness})`
      ctx.lineWidth = 1
      ctx.stroke()
    }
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
