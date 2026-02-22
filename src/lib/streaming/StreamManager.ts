/**
 * VAEL - Stream Manager
 *
 * The master orchestrator for 24/7 Twitch streaming.
 * Coordinates simulation, rendering, encoding, and streaming.
 *
 * Architecture:
 *   Simulation (tick) → ServerRenderer (frame) → VideoEncoder (stream) → Twitch
 *
 * Features:
 * - Automatic reconnection on stream drops
 * - Adaptive quality based on CPU load
 * - Memory management and cleanup cycles
 * - Health monitoring and metrics
 * - Graceful shutdown handling
 */

import { EventEmitter } from 'events'
import { ServerRenderer, WorldSnapshot } from './ServerRenderer'
import { VideoEncoder, EncoderState } from './VideoEncoder'

// ============================================================================
// TYPES
// ============================================================================

export interface StreamConfig {
  // Stream target
  rtmpUrl: string
  streamKey?: string

  // Quality settings
  width: number
  height: number
  fps: number
  videoBitrate: number

  // Behavior
  autoReconnect: boolean
  reconnectDelay: number        // ms
  maxReconnectAttempts: number
  adaptiveQuality: boolean

  // Memory management
  cleanupIntervalMs: number
  memoryThresholdMb: number

  // HLS (optional web preview)
  hlsEnabled: boolean
  hlsPath?: string
}

export interface StreamStats {
  // Status
  state: StreamState
  uptime: number
  reconnectCount: number

  // Performance
  fps: number
  targetFps: number
  frameTime: number
  droppedFrames: number

  // Encoding
  encoderFps: number
  bitrate: number
  framesEncoded: number

  // Memory
  heapUsedMb: number
  heapTotalMb: number
  lastCleanup: number

  // Simulation
  simulationTick: number
  animaeCount: number
  resourceCount: number
}

export type StreamState =
  | 'stopped'
  | 'starting'
  | 'running'
  | 'reconnecting'
  | 'error'
  | 'stopping'

export interface SimulationState {
  tick: number
  animae: AnimaRenderData[]
  resources: ResourceRenderData[]
  weather: WeatherData
  cosmicEvents: CosmicEventData[]
  time: number
}

export interface AnimaRenderData {
  id: string
  x: number
  y: number
  radius: number
  color: string
  energy: number
  age: number
  state: string
  name?: string
}

export interface ResourceRenderData {
  id: string
  x: number
  y: number
  type: string
  amount: number
  color: string
}

export interface WeatherData {
  type: 'clear' | 'rain' | 'snow' | 'storm' | 'fog'
  intensity: number
  windDirection: number
  windSpeed: number
}

export interface CosmicEventData {
  type: 'aurora' | 'meteor' | 'eclipse' | 'supernova'
  progress: number
  data: Record<string, unknown>
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_STREAM_CONFIG: StreamConfig = {
  rtmpUrl: '',
  streamKey: undefined,
  width: 1280,
  height: 720,
  fps: 30,
  videoBitrate: 4500,
  autoReconnect: true,
  reconnectDelay: 5000,
  maxReconnectAttempts: 10,
  adaptiveQuality: true,
  cleanupIntervalMs: 60000,   // Every minute
  memoryThresholdMb: 512,
  hlsEnabled: false,
  hlsPath: './output/hls',
}

// ============================================================================
// STREAM MANAGER CLASS
// ============================================================================

export class StreamManager extends EventEmitter {
  private config: StreamConfig
  private renderer: ServerRenderer | null = null
  private encoder: VideoEncoder | null = null

  private state: StreamState = 'stopped'
  private startTime: number = 0
  private reconnectCount: number = 0
  private reconnectTimer: NodeJS.Timeout | null = null
  private cleanupTimer: NodeJS.Timeout | null = null

  // Render loop
  private renderLoopId: NodeJS.Timeout | null = null
  private lastFrameTime: number = 0
  private frameInterval: number = 0
  private frameCount: number = 0
  private droppedFrames: number = 0

  // Current simulation state
  private simulationState: SimulationState | null = null

  // Stats
  private lastCleanupTime: number = 0

  // Auto-recovery: FPS health monitoring
  private healthCheckTimer: NodeJS.Timeout | null = null
  private fpsHistory: number[] = []
  private autoRestartCount: number = 0
  private readonly MAX_AUTO_RESTARTS = 3
  private readonly FPS_CHECK_INTERVAL = 5000    // Check every 5s
  private readonly FPS_LOW_THRESHOLD_SECONDS = 30  // 30s of low FPS before restart

  constructor(config: Partial<StreamConfig> = {}) {
    super()
    this.config = { ...DEFAULT_STREAM_CONFIG, ...config }
    this.frameInterval = 1000 / this.config.fps
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Start streaming to the configured RTMP endpoint
   */
  async start(): Promise<boolean> {
    if (this.state === 'running' || this.state === 'starting') {
      console.warn('[StreamManager] Already running')
      return false
    }

    if (!this.config.rtmpUrl) {
      console.error('[StreamManager] No RTMP URL configured')
      this.setState('error')
      return false
    }

    this.setState('starting')
    console.log('[StreamManager] Starting stream...')

    try {
      // Initialize renderer
      this.renderer = new ServerRenderer({
        width: this.config.width,
        height: this.config.height,
        fps: this.config.fps,
        quality: 'medium',
      })

      // Initialize encoder
      const rtmpTarget = this.config.streamKey
        ? `${this.config.rtmpUrl}/${this.config.streamKey}`
        : this.config.rtmpUrl

      this.encoder = new VideoEncoder({
        width: this.config.width,
        height: this.config.height,
        fps: this.config.fps,
        videoBitrate: this.config.videoBitrate,
        videoPreset: 'veryfast',
        audioEnabled: true,
        audioBitrate: 128,
        audioSampleRate: 44100,
        rtmpUrl: rtmpTarget,
        hlsEnabled: this.config.hlsEnabled,
        hlsPath: this.config.hlsPath,
        bufferSize: 10000,
        maxrate: Math.floor(this.config.videoBitrate * 1.5),
      })

      // Setup encoder event handlers
      this.setupEncoderHandlers()

      // Start encoder
      const encoderStarted = await this.encoder.start()
      if (!encoderStarted) {
        throw new Error('Failed to start encoder')
      }

      // Start render loop
      this.startRenderLoop()

      // Start cleanup cycle
      this.startCleanupCycle()

      // Start FPS health monitoring
      this.startHealthCheck()

      this.startTime = Date.now()
      this.setState('running')
      this.emit('started')
      console.log('[StreamManager] Stream started successfully')

      return true
    } catch (error) {
      console.error('[StreamManager] Failed to start:', error)
      this.setState('error')
      this.emit('error', error)

      if (this.config.autoReconnect) {
        this.scheduleReconnect()
      }

      return false
    }
  }

  /**
   * Stop streaming gracefully
   */
  async stop(): Promise<void> {
    if (this.state === 'stopped' || this.state === 'stopping') {
      return
    }

    this.setState('stopping')
    console.log('[StreamManager] Stopping stream...')

    // Cancel any pending reconnect
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }

    // Stop cleanup cycle
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer)
      this.cleanupTimer = null
    }

    // Stop health check
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer)
      this.healthCheckTimer = null
    }

    // Stop render loop
    this.stopRenderLoop()

    // Stop encoder
    if (this.encoder) {
      await this.encoder.stop()
      this.encoder = null
    }

    // Cleanup renderer
    this.renderer = null

    this.setState('stopped')
    this.emit('stopped')
    console.log('[StreamManager] Stream stopped')
  }

  /**
   * Update simulation state - called from simulation tick
   */
  updateSimulation(state: SimulationState): void {
    this.simulationState = state
  }

  /**
   * Get current stream statistics
   */
  getStats(): StreamStats {
    const encoderStats = this.encoder?.getStats()
    const memoryUsage = process.memoryUsage()

    const uptime = this.state === 'running' ? Date.now() - this.startTime : 0
    const avgFps = uptime > 0 ? (this.frameCount / (uptime / 1000)) : 0

    return {
      state: this.state,
      uptime,
      reconnectCount: this.reconnectCount,

      fps: avgFps,
      targetFps: this.config.fps,
      frameTime: this.lastFrameTime,
      droppedFrames: this.droppedFrames + (encoderStats?.droppedFrames || 0),

      encoderFps: encoderStats?.encoderFps || 0,
      bitrate: encoderStats?.currentBitrate || 0,
      framesEncoded: encoderStats?.framesEncoded || 0,

      heapUsedMb: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      heapTotalMb: Math.round(memoryUsage.heapTotal / 1024 / 1024),
      lastCleanup: this.lastCleanupTime,

      simulationTick: this.simulationState?.tick || 0,
      animaeCount: this.simulationState?.animae.length || 0,
      resourceCount: this.simulationState?.resources.length || 0,
    }
  }

  /**
   * Get current state
   */
  getState(): StreamState {
    return this.state
  }

  /**
   * Update configuration (requires restart to take effect)
   */
  updateConfig(config: Partial<StreamConfig>): void {
    this.config = { ...this.config, ...config }
    this.frameInterval = 1000 / this.config.fps
  }

  /**
   * Force a memory cleanup
   */
  forceCleanup(): void {
    this.performCleanup()
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private setState(state: StreamState): void {
    const prevState = this.state
    this.state = state
    this.emit('stateChange', state, prevState)
  }

  private setupEncoderHandlers(): void {
    if (!this.encoder) return

    this.encoder.on('error', (error: Error) => {
      console.error('[StreamManager] Encoder error:', error)
      this.emit('encoderError', error)
    })

    this.encoder.on('unexpectedExit', (code: number) => {
      console.error('[StreamManager] Encoder exited unexpectedly:', code)

      if (this.state === 'running' && this.config.autoReconnect) {
        this.setState('reconnecting')
        this.scheduleReconnect()
      }
    })

    this.encoder.on('stateChange', (state: EncoderState) => {
      this.emit('encoderStateChange', state)
    })
  }

  private startRenderLoop(): void {
    if (this.renderLoopId) return

    this.lastFrameTime = Date.now()

    const renderFrame = () => {
      if (this.state !== 'running') return

      const now = Date.now()
      const elapsed = now - this.lastFrameTime

      // Check if we should render this frame
      if (elapsed >= this.frameInterval) {
        const frameStart = now

        // Render frame if we have simulation state
        if (this.renderer && this.encoder && this.simulationState) {
          const snapshot = this.toWorldSnapshot(this.simulationState)
          const frameBuffer = this.renderer.renderFrame(snapshot)

          if (frameBuffer) {
            const written = this.encoder.writeFrame(frameBuffer)
            if (!written) {
              this.droppedFrames++
            } else {
              this.frameCount++
            }
          }
        } else if (this.renderer && this.encoder) {
          // Render placeholder frame if no simulation state
          const placeholderState = this.createPlaceholderState()
          const frameBuffer = this.renderer.renderFrame(placeholderState)

          if (frameBuffer) {
            this.encoder.writeFrame(frameBuffer)
            this.frameCount++
          }
        }

        this.lastFrameTime = now - (elapsed % this.frameInterval)

        // Track frame time for adaptive quality
        const frameTime = Date.now() - frameStart
        if (this.config.adaptiveQuality && frameTime > this.frameInterval * 0.8) {
          this.adjustQuality(frameTime)
        }
      }

      // Schedule next frame
      this.renderLoopId = setTimeout(renderFrame, Math.max(1, this.frameInterval - elapsed))
    }

    renderFrame()
    console.log('[StreamManager] Render loop started')
  }

  private stopRenderLoop(): void {
    if (this.renderLoopId) {
      clearTimeout(this.renderLoopId)
      this.renderLoopId = null
    }
  }

  private createPlaceholderState(): WorldSnapshot {
    return {
      tick: 0,
      cycle: 'day',
      animae: [],
      resources: [],
      weather: [],
      cosmicEvents: [],
      stats: {
        population: 0,
        era: 1,
        eraName: 'Genesis',
        energy: 0,
      },
    }
  }

  /**
   * Convert SimulationState to WorldSnapshot for renderer
   */
  private toWorldSnapshot(state: SimulationState): WorldSnapshot {
    // Determine cycle from time
    const hour = (state.tick % 2400) / 100
    let cycle: 'dawn' | 'day' | 'dusk' | 'night' = 'day'
    if (hour < 6) cycle = 'night'
    else if (hour < 8) cycle = 'dawn'
    else if (hour < 18) cycle = 'day'
    else if (hour < 20) cycle = 'dusk'
    else cycle = 'night'

    return {
      tick: state.tick,
      cycle,
      animae: state.animae.map(a => ({
        id: a.id,
        x: a.x,
        y: a.y,
        size: a.radius * 2,
        hue: this.colorToHue(a.color),
        energy: a.energy,
        state: a.state,
        generation: Math.floor(a.age / 1000),
        name: a.name,
      })),
      resources: state.resources.map(r => ({
        x: r.x,
        y: r.y,
        type: r.type,
        amount: r.amount,
      })),
      weather: state.weather.intensity > 0 ? [{
        type: state.weather.type,
        intensity: state.weather.intensity,
        x: 40,
        y: 30,
        radius: 100,
      }] : [],
      cosmicEvents: state.cosmicEvents.map(e => ({
        type: e.type,
        progress: e.progress,
        intensity: 1,
        data: e.data,
      })),
      stats: {
        population: state.animae.length,
        era: Math.floor(state.tick / 10000) + 1,
        eraName: this.getEraName(state.tick),
        energy: state.animae.reduce((sum, a) => sum + a.energy, 0) / Math.max(1, state.animae.length),
      },
    }
  }

  private colorToHue(color: string): number {
    // Simple color to hue conversion (for hex colors)
    if (color.startsWith('#')) {
      const r = parseInt(color.slice(1, 3), 16) / 255
      const g = parseInt(color.slice(3, 5), 16) / 255
      const b = parseInt(color.slice(5, 7), 16) / 255
      const max = Math.max(r, g, b)
      const min = Math.min(r, g, b)
      if (max === min) return 0
      let h = 0
      if (max === r) h = (g - b) / (max - min)
      else if (max === g) h = 2 + (b - r) / (max - min)
      else h = 4 + (r - g) / (max - min)
      h *= 60
      if (h < 0) h += 360
      return h
    }
    return 180 // Default cyan
  }

  private getEraName(tick: number): string {
    const era = Math.floor(tick / 10000) + 1
    const names = ['Genesis', 'Awakening', 'Expansion', 'Harmony', 'Transcendence', 'Eternity']
    return names[Math.min(era - 1, names.length - 1)]
  }

  private adjustQuality(currentFrameTime: number): void {
    // Simple adaptive quality - reduce bitrate if frame times are too long
    const targetFrameTime = this.frameInterval * 0.7
    const ratio = targetFrameTime / currentFrameTime

    if (ratio < 0.8 && this.config.videoBitrate > 2000) {
      // Reduce bitrate by 10%
      this.config.videoBitrate = Math.floor(this.config.videoBitrate * 0.9)
      this.encoder?.updateConfig({ videoBitrate: this.config.videoBitrate })
      console.log(`[StreamManager] Adaptive quality: reduced bitrate to ${this.config.videoBitrate}`)
      this.emit('qualityAdjusted', this.config.videoBitrate)
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectCount >= this.config.maxReconnectAttempts) {
      console.error('[StreamManager] Max reconnect attempts reached')
      this.setState('error')
      this.emit('maxReconnectsReached')
      return
    }

    this.reconnectCount++
    const delay = this.config.reconnectDelay * Math.min(this.reconnectCount, 5) // Backoff

    console.log(`[StreamManager] Reconnecting in ${delay}ms (attempt ${this.reconnectCount})`)

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null

      // Cleanup before reconnecting
      if (this.encoder) {
        await this.encoder.stop()
        this.encoder = null
      }
      this.stopRenderLoop()

      // Try to start again
      const success = await this.start()
      if (success) {
        console.log('[StreamManager] Reconnection successful')
        this.emit('reconnected', this.reconnectCount)
        this.reconnectCount = 0 // Reset on success
      }
    }, delay)
  }

  private startCleanupCycle(): void {
    if (this.cleanupTimer) return

    this.cleanupTimer = setInterval(() => {
      this.performCleanup()
    }, this.config.cleanupIntervalMs)

    console.log('[StreamManager] Cleanup cycle started')
  }

  private performCleanup(): void {
    const memoryBefore = process.memoryUsage()

    // Force garbage collection if available (--expose-gc flag)
    if (global.gc) {
      global.gc()
    }

    // Clear internal buffers
    this.renderer = this.renderer // No-op, but keeps reference

    const memoryAfter = process.memoryUsage()
    this.lastCleanupTime = Date.now()

    const freedMb = Math.round((memoryBefore.heapUsed - memoryAfter.heapUsed) / 1024 / 1024)
    console.log(`[StreamManager] Cleanup completed. Freed ${freedMb}MB`)

    // Check if we're still over threshold
    const currentMb = Math.round(memoryAfter.heapUsed / 1024 / 1024)
    if (currentMb > this.config.memoryThresholdMb) {
      console.warn(`[StreamManager] Memory still high: ${currentMb}MB / ${this.config.memoryThresholdMb}MB threshold`)
      this.emit('memoryWarning', currentMb)
    }

    this.emit('cleanup', { freedMb, currentMb })
  }

  // ============================================================================
  // HEALTH-CHECK AUTO-RECOVERY
  // ============================================================================

  private startHealthCheck(): void {
    if (this.healthCheckTimer) return

    this.fpsHistory = []
    this.autoRestartCount = 0

    this.healthCheckTimer = setInterval(() => {
      this.checkFpsHealth()
    }, this.FPS_CHECK_INTERVAL)

    console.log('[StreamManager] FPS health monitoring started')
  }

  /**
   * Checks if FPS is below 50% of target consistently.
   * If low for FPS_LOW_THRESHOLD_SECONDS, auto-restarts the encoder.
   * If MAX_AUTO_RESTARTS reached, degrades to lower quality instead.
   */
  private checkFpsHealth(): void {
    if (this.state !== 'running') return

    const stats = this.getStats()
    const fpsRatio = stats.fps / Math.max(1, stats.targetFps)

    // Record sample
    this.fpsHistory.push(fpsRatio)

    // Keep only enough samples to cover the threshold window
    const maxSamples = Math.ceil(this.FPS_LOW_THRESHOLD_SECONDS / (this.FPS_CHECK_INTERVAL / 1000))
    if (this.fpsHistory.length > maxSamples) {
      this.fpsHistory = this.fpsHistory.slice(-maxSamples)
    }

    // Need enough samples before deciding
    if (this.fpsHistory.length < maxSamples) return

    // Check if ALL samples in the window are below 50%
    const allLow = this.fpsHistory.every(r => r < 0.5)
    if (!allLow) return

    const avgFpsRatio = this.fpsHistory.reduce((a, b) => a + b, 0) / this.fpsHistory.length
    console.warn(`[StreamManager] FPS critically low: ${(avgFpsRatio * 100).toFixed(0)}% of target for ${this.FPS_LOW_THRESHOLD_SECONDS}s`)

    if (this.autoRestartCount < this.MAX_AUTO_RESTARTS) {
      this.autoRestartEncoder()
    } else {
      this.degradeQuality()
    }
  }

  private async autoRestartEncoder(): Promise<void> {
    this.autoRestartCount++
    console.log(`[StreamManager] Auto-restarting encoder (attempt ${this.autoRestartCount}/${this.MAX_AUTO_RESTARTS})`)
    this.emit('autoRestart', this.autoRestartCount)

    // Reset FPS history to give the restart a clean window
    this.fpsHistory = []

    // Stop and restart encoder
    if (this.encoder) {
      await this.encoder.stop()

      const rtmpTarget = this.config.streamKey
        ? `${this.config.rtmpUrl}/${this.config.streamKey}`
        : this.config.rtmpUrl

      this.encoder = new VideoEncoder({
        width: this.config.width,
        height: this.config.height,
        fps: this.config.fps,
        videoBitrate: this.config.videoBitrate,
        videoPreset: 'veryfast',
        audioEnabled: true,
        audioBitrate: 128,
        audioSampleRate: 44100,
        rtmpUrl: rtmpTarget,
        hlsEnabled: this.config.hlsEnabled,
        hlsPath: this.config.hlsPath,
        bufferSize: 10000,
        maxrate: Math.floor(this.config.videoBitrate * 1.5),
      })

      this.setupEncoderHandlers()

      const started = await this.encoder.start()
      if (!started) {
        console.error('[StreamManager] Encoder restart failed')
        this.emit('autoRestartFailed', this.autoRestartCount)
      }
    }
  }

  private degradeQuality(): void {
    // Reduce resolution and bitrate as a last resort
    const newBitrate = Math.max(1500, Math.floor(this.config.videoBitrate * 0.6))

    console.warn(`[StreamManager] Auto-restart limit reached (${this.MAX_AUTO_RESTARTS}), degrading quality: bitrate ${this.config.videoBitrate} → ${newBitrate}`)

    this.config.videoBitrate = newBitrate
    this.encoder?.updateConfig({ videoBitrate: newBitrate })

    // Reset counters so it can try restarts again at the new quality level
    this.autoRestartCount = 0
    this.fpsHistory = []

    this.emit('qualityDegraded', { bitrate: newBitrate })
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let streamManagerInstance: StreamManager | null = null

export function getStreamManager(config?: Partial<StreamConfig>): StreamManager {
  if (!streamManagerInstance) {
    streamManagerInstance = new StreamManager(config)
  }
  return streamManagerInstance
}

export function resetStreamManager(): void {
  if (streamManagerInstance) {
    streamManagerInstance.stop()
    streamManagerInstance = null
  }
}

export default StreamManager
