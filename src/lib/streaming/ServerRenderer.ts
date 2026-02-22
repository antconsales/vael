/**
 * VAEL - Server-Side Renderer
 *
 * Renders the VAEL world to raw frames for FFmpeg encoding.
 * Uses node-canvas for server-side 2D rendering.
 *
 * Output: Raw RGBA frames at specified resolution and framerate
 */

import { createCanvas, Canvas, CanvasRenderingContext2D } from 'canvas'
// Types only - no runtime imports needed
import type { World, Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface RenderConfig {
  width: number
  height: number
  fps: number
  quality: 'low' | 'medium' | 'high'
}

export interface RenderStats {
  frameCount: number
  avgRenderTime: number
  lastRenderTime: number
  droppedFrames: number
}

export interface WorldSnapshot {
  tick: number
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  animae: AnimaRenderData[]
  resources: ResourceRenderData[]
  weather: WeatherRenderData[]
  cosmicEvents: CosmicEventRenderData[]
  stats: {
    population: number
    era: number
    eraName: string
    energy: number
  }
}

export interface AnimaRenderData {
  id: string
  x: number
  y: number
  size: number
  hue: number
  energy: number
  state: string
  generation: number
  name?: string
  isSubscriber?: boolean
}

export interface ResourceRenderData {
  x: number
  y: number
  type: string
  amount: number
}

export interface WeatherRenderData {
  type: string
  intensity: number
  x: number
  y: number
  radius: number
}

export interface CosmicEventRenderData {
  type: string
  progress: number
  intensity: number
  data: Record<string, unknown>
}

// ============================================================================
// CONSTANTS
// ============================================================================

import { WORLD } from '@/lib/engine/constants'

const WORLD_WIDTH = WORLD.WIDTH
const WORLD_HEIGHT = WORLD.HEIGHT

const CYCLE_COLORS = {
  dawn: { bg: '#1a1a2e', accent: '#e8a4b8' },
  day: { bg: '#1e2a3a', accent: '#a4c4e8' },
  dusk: { bg: '#2a1a2e', accent: '#e8c4a4' },
  night: { bg: '#0a0a12', accent: '#b8a4e8' },
}

const DEFAULT_CONFIG: RenderConfig = {
  width: 1280,
  height: 720,
  fps: 30,
  quality: 'medium',
}

// ============================================================================
// SERVER RENDERER CLASS
// ============================================================================

export class ServerRenderer {
  private canvas: Canvas
  private ctx: CanvasRenderingContext2D
  private config: RenderConfig
  private stats: RenderStats
  private time: number = 0
  private isRunning: boolean = false

  constructor(config: Partial<RenderConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.canvas = createCanvas(this.config.width, this.config.height)
    this.ctx = this.canvas.getContext('2d')
    this.stats = {
      frameCount: 0,
      avgRenderTime: 0,
      lastRenderTime: 0,
      droppedFrames: 0,
    }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Render a single frame from world snapshot
   * Returns raw RGBA buffer
   */
  renderFrame(snapshot: WorldSnapshot): Buffer {
    const startTime = Date.now()
    this.time++

    const { width, height } = this.config
    const ctx = this.ctx

    // Clear canvas
    ctx.fillStyle = CYCLE_COLORS[snapshot.cycle].bg
    ctx.fillRect(0, 0, width, height)

    // Render layers in order
    this.renderStarfield(ctx, snapshot.cycle)
    this.renderCosmicEvents(ctx, snapshot.cosmicEvents)
    this.renderWeather(ctx, snapshot.weather)
    this.renderResources(ctx, snapshot.resources)
    this.renderAnimae(ctx, snapshot.animae, snapshot.cycle)
    this.renderUI(ctx, snapshot)

    // Update stats
    const renderTime = Date.now() - startTime
    this.stats.frameCount++
    this.stats.lastRenderTime = renderTime
    this.stats.avgRenderTime = (this.stats.avgRenderTime * 0.9) + (renderTime * 0.1)

    // Return raw buffer
    return this.canvas.toBuffer('raw')
  }

  /**
   * Get current render statistics
   */
  getStats(): RenderStats {
    return { ...this.stats }
  }

  /**
   * Get frame dimensions
   */
  getDimensions(): { width: number; height: number } {
    return { width: this.config.width, height: this.config.height }
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<RenderConfig>): void {
    const needsResize = config.width !== undefined || config.height !== undefined

    this.config = { ...this.config, ...config }

    if (needsResize) {
      this.canvas = createCanvas(this.config.width, this.config.height)
      this.ctx = this.canvas.getContext('2d')
    }
  }

  // ============================================================================
  // RENDER LAYERS
  // ============================================================================

  private renderStarfield(ctx: CanvasRenderingContext2D, cycle: string): void {
    const { width, height } = this.config
    const brightness = cycle === 'night' ? 0.8 : cycle === 'dusk' ? 0.5 : 0.2

    // Distant stars
    ctx.fillStyle = `rgba(255, 255, 255, ${brightness * 0.4})`
    for (let i = 0; i < 100; i++) {
      const hash = (i * 16807 + 12345) % 100000
      const x = (hash % 1000) / 1000 * width
      const y = Math.floor(hash / 1000) / 100 * height
      const size = 0.5 + (hash % 50) / 100
      const twinkle = Math.sin(this.time * 0.05 + hash * 0.01) * 0.3 + 0.7

      ctx.globalAlpha = brightness * twinkle
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private renderCosmicEvents(ctx: CanvasRenderingContext2D, events: CosmicEventRenderData[]): void {
    const { width, height } = this.config

    for (const event of events) {
      switch (event.type) {
        case 'aurora':
          this.renderAurora(ctx, event, width, height)
          break
        case 'eclipse':
          this.renderEclipse(ctx, event, width, height)
          break
        case 'nebula':
          this.renderNebula(ctx, event, width, height)
          break
        case 'star_shower':
          this.renderStarShower(ctx, event, width, height)
          break
      }
    }
  }

  private renderAurora(
    ctx: CanvasRenderingContext2D,
    event: CosmicEventRenderData,
    width: number,
    height: number
  ): void {
    const colors = ['rgba(100, 200, 150, 0.15)', 'rgba(100, 180, 220, 0.12)', 'rgba(180, 100, 200, 0.10)']
    const marginX = width * 0.2
    const auroraWidth = width - marginX * 2

    colors.forEach((color, i) => {
      ctx.beginPath()
      ctx.moveTo(marginX, 0)

      for (let x = marginX; x <= width - marginX; x += 10) {
        const progress = (x - marginX) / auroraWidth
        const edgeFade = Math.sin(progress * Math.PI)
        const wave = Math.sin(x * 0.02 + this.time * 0.02 + i) * 30 * event.intensity * edgeFade
        const y = height * 0.1 + wave
        ctx.lineTo(x, y)
      }

      ctx.lineTo(width - marginX, 0)
      ctx.closePath()
      ctx.fillStyle = color.replace('0.15', String(0.15 * event.intensity))
      ctx.fill()
    })
  }

  private renderEclipse(
    ctx: CanvasRenderingContext2D,
    event: CosmicEventRenderData,
    width: number,
    height: number
  ): void {
    const coverage = (event.data.coverage as number) || event.progress
    ctx.fillStyle = `rgba(0, 0, 20, ${coverage * 0.7 * event.intensity})`
    ctx.fillRect(0, 0, width, height)

    // Corona ring
    const ringRadius = 40 * event.intensity
    ctx.beginPath()
    ctx.arc(width / 2, height * 0.15, ringRadius, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 200, 100, ${0.5 * event.intensity})`
    ctx.lineWidth = 3
    ctx.stroke()
  }

  private renderNebula(
    ctx: CanvasRenderingContext2D,
    event: CosmicEventRenderData,
    width: number,
    height: number
  ): void {
    const clouds = (event.data.clouds as Array<{ x: number; y: number; radius: number; color: string }>) || []

    for (const cloud of clouds) {
      const gradient = ctx.createRadialGradient(
        cloud.x * width / WORLD_WIDTH,
        cloud.y * height / WORLD_HEIGHT,
        0,
        cloud.x * width / WORLD_WIDTH,
        cloud.y * height / WORLD_HEIGHT,
        cloud.radius * 10
      )
      gradient.addColorStop(0, cloud.color || 'rgba(150, 100, 200, 0.2)')
      gradient.addColorStop(1, 'transparent')

      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, width, height)
    }
  }

  private renderStarShower(
    ctx: CanvasRenderingContext2D,
    event: CosmicEventRenderData,
    width: number,
    height: number
  ): void {
    const particles = (event.data.particles as Array<{ x: number; y: number; size: number; brightness: number }>) || []

    ctx.fillStyle = 'rgba(255, 220, 150, 0.8)'
    for (const p of particles) {
      ctx.globalAlpha = p.brightness * event.intensity
      ctx.beginPath()
      ctx.arc(
        p.x * width / WORLD_WIDTH,
        p.y * height / WORLD_HEIGHT,
        p.size * 2,
        0,
        Math.PI * 2
      )
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  private renderWeather(ctx: CanvasRenderingContext2D, weather: WeatherRenderData[]): void {
    const { width, height } = this.config

    for (const w of weather) {
      const x = w.x * width / WORLD_WIDTH
      const y = w.y * height / WORLD_HEIGHT
      const radius = w.radius * Math.min(width, height) / WORLD_WIDTH

      switch (w.type) {
        case 'rain':
          this.renderRain(ctx, x, y, radius, w.intensity)
          break
        case 'wind':
          this.renderWind(ctx, x, y, radius, w.intensity)
          break
        case 'gravityStorm':
          this.renderGravityStorm(ctx, x, y, radius, w.intensity)
          break
      }
    }
  }

  private renderRain(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, intensity: number): void {
    ctx.strokeStyle = `rgba(100, 150, 255, ${0.3 * intensity})`
    ctx.lineWidth = 1

    for (let i = 0; i < 20 * intensity; i++) {
      const rx = x + (Math.random() - 0.5) * radius * 2
      const ry = y + (Math.random() - 0.5) * radius * 2
      const len = 5 + Math.random() * 10

      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.lineTo(rx - 2, ry + len)
      ctx.stroke()
    }
  }

  private renderWind(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, intensity: number): void {
    ctx.strokeStyle = `rgba(200, 200, 255, ${0.2 * intensity})`
    ctx.lineWidth = 1

    for (let i = 0; i < 10 * intensity; i++) {
      const rx = x + (Math.random() - 0.5) * radius * 2
      const ry = y + (Math.random() - 0.5) * radius * 2

      ctx.beginPath()
      ctx.moveTo(rx, ry)
      ctx.bezierCurveTo(rx + 20, ry - 5, rx + 40, ry + 5, rx + 60, ry)
      ctx.stroke()
    }
  }

  private renderGravityStorm(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, intensity: number): void {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, `rgba(80, 0, 120, ${0.4 * intensity})`)
    gradient.addColorStop(0.5, `rgba(40, 0, 80, ${0.2 * intensity})`)
    gradient.addColorStop(1, 'transparent')

    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  private renderResources(ctx: CanvasRenderingContext2D, resources: ResourceRenderData[]): void {
    const { width, height } = this.config

    for (const r of resources) {
      const x = r.x * width / WORLD_WIDTH
      const y = r.y * height / WORLD_HEIGHT
      const size = 2 + Math.min(r.amount / 20, 3)

      // Resource glow
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, size * 3)

      let color: string
      switch (r.type) {
        case 'energy':
          color = 'rgba(255, 220, 100, 0.4)'
          break
        case 'matter':
          color = 'rgba(100, 200, 255, 0.4)'
          break
        case 'organic':
          color = 'rgba(100, 255, 150, 0.4)'
          break
        default:
          color = 'rgba(200, 200, 200, 0.3)'
      }

      gradient.addColorStop(0, color)
      gradient.addColorStop(1, 'transparent')

      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(x, y, size * 3, 0, Math.PI * 2)
      ctx.fill()

      // Core
      ctx.fillStyle = color.replace('0.4', '0.8')
      ctx.beginPath()
      ctx.arc(x, y, size, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  private renderAnimae(ctx: CanvasRenderingContext2D, animae: AnimaRenderData[], cycle: string): void {
    const { width, height } = this.config
    const scaleX = width / WORLD_WIDTH
    const scaleY = height / WORLD_HEIGHT

    // Sort by y for depth effect
    const sorted = [...animae].sort((a, b) => a.y - b.y)

    for (const anima of sorted) {
      const x = anima.x * scaleX
      const y = anima.y * scaleY
      const baseRadius = (3 + anima.size * 2) * Math.min(scaleX, scaleY) / 8

      // Pulse effect
      const pulse = 1 + Math.sin(this.time * 0.1 + anima.x + anima.y) * 0.1
      const radius = baseRadius * pulse

      // Glow
      const glowRadius = radius * 3
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowRadius)
      gradient.addColorStop(0, `hsla(${anima.hue}, 70%, 60%, 0.5)`)
      gradient.addColorStop(0.5, `hsla(${anima.hue}, 60%, 50%, 0.2)`)
      gradient.addColorStop(1, 'transparent')

      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(x, y, glowRadius, 0, Math.PI * 2)
      ctx.fill()

      // Core
      ctx.fillStyle = `hsl(${anima.hue}, 70%, ${50 + anima.energy / 5}%)`
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()

      // Subscriber badge
      if (anima.isSubscriber) {
        ctx.fillStyle = 'rgba(255, 215, 0, 0.8)'
        ctx.beginPath()
        ctx.arc(x + radius, y - radius, 3, 0, Math.PI * 2)
        ctx.fill()
      }

      // Name for subscribers
      if (anima.name && anima.isSubscriber) {
        ctx.font = '10px monospace'
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
        ctx.textAlign = 'center'
        ctx.fillText(anima.name.slice(0, 12), x, y - radius - 5)
      }
    }
  }

  private renderUI(ctx: CanvasRenderingContext2D, snapshot: WorldSnapshot): void {
    const { width, height } = this.config

    // Title
    ctx.font = 'bold 24px monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
    ctx.textAlign = 'left'
    ctx.fillText('V A E L', 20, 35)

    // Era name
    ctx.font = '14px monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
    ctx.fillText(snapshot.stats.eraName, 120, 35)

    // Stats bar (top right)
    const stats = [
      { label: 'ANIMAE', value: snapshot.stats.population.toString() },
      { label: 'GEN', value: snapshot.animae.length > 0
        ? Math.max(...snapshot.animae.map(a => a.generation)).toString()
        : '0'
      },
      { label: 'ENERGY', value: `${Math.round(snapshot.stats.energy)}%` },
    ]

    ctx.font = '12px monospace'
    ctx.textAlign = 'right'
    let xOffset = width - 20

    for (const stat of stats.reverse()) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.fillText(stat.value, xOffset, 30)

      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)'
      ctx.fillText(stat.label, xOffset, 45)

      xOffset -= 80
    }

    // Cycle indicator
    const cycleColor = CYCLE_COLORS[snapshot.cycle].accent
    ctx.fillStyle = cycleColor
    ctx.beginPath()
    ctx.arc(width - 30, 35, 8, 0, Math.PI * 2)
    ctx.fill()

    ctx.font = '10px monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
    ctx.textAlign = 'right'
    ctx.fillText(snapshot.cycle.toUpperCase(), width - 45, 38)

    // Tick counter (bottom left)
    ctx.font = '10px monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'
    ctx.textAlign = 'left'
    ctx.fillText(`Tick ${snapshot.tick.toLocaleString()}`, 20, height - 15)

    // Watermark
    ctx.font = '10px monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)'
    ctx.textAlign = 'right'
    ctx.fillText('twitch.tv/your_channel', width - 20, height - 15)
  }
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Create a world snapshot from World instance
 */
export function createWorldSnapshot(world: World): WorldSnapshot {
  const animae: AnimaRenderData[] = world.animae.map((a: Anima) => ({
    id: a.id,
    x: a.position.x,
    y: a.position.y,
    size: a.size,
    hue: a.hue,
    energy: a.energy,
    state: a.state,
    generation: a.generation,
    name: (a as any).subscriberName,
    isSubscriber: !!(a as any).subscriberName,
  }))

  const resources: ResourceRenderData[] = world.resources.map((r: any) => ({
    x: r.position.x,
    y: r.position.y,
    type: r.type,
    amount: r.quantity || r.amount || 1,
  }))

  const weather: WeatherRenderData[] = (world.weather || []).map((w: any) => ({
    type: w.type,
    intensity: w.intensity || 0.5,
    x: w.position?.x || 40,
    y: w.position?.y || 30,
    radius: w.radius || 15,
  }))

  return {
    tick: world.time.tick,
    cycle: world.time.cycle,
    animae,
    resources,
    weather,
    cosmicEvents: [], // Will be populated separately
    stats: {
      population: world.animae.length,
      era: world.time.era,
      eraName: world.time.eraName || `Era ${world.time.era}`,
      energy: world.availableEnergy,
    },
  }
}

// Export singleton creator
let rendererInstance: ServerRenderer | null = null

export function getServerRenderer(config?: Partial<RenderConfig>): ServerRenderer {
  if (!rendererInstance) {
    rendererInstance = new ServerRenderer(config)
  }
  return rendererInstance
}

export default ServerRenderer
