/**
 * VAEL - Video Encoder
 *
 * FFmpeg-based video encoding for RTMP streaming to Twitch.
 * Handles raw frame input, encoding, and stream output.
 *
 * Supports:
 * - RTMP output to Twitch/YouTube
 * - HLS output for web playback
 * - Adaptive bitrate
 * - Audio mixing
 */

import { spawn, ChildProcess } from 'child_process'
import { EventEmitter } from 'events'
import * as path from 'path'
import * as fs from 'fs'

// ============================================================================
// TYPES
// ============================================================================

export interface HLSVariant {
  name: string
  width: number
  height: number
  videoBitrate: number        // kbps
  audioBitrate: number        // kbps
}

export interface EncoderConfig {
  // Video settings
  width: number
  height: number
  fps: number
  videoBitrate: number        // kbps
  videoPreset: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium'

  // Audio settings
  audioEnabled: boolean
  audioBitrate: number        // kbps
  audioSampleRate: number

  // Output settings
  rtmpUrl?: string            // e.g., rtmp://live.twitch.tv/app/STREAM_KEY
  hlsEnabled: boolean
  hlsPath?: string            // Directory for HLS segments
  hlsSegmentDuration: number  // seconds per segment
  hlsPlaylistSize: number     // max segments in playlist
  hlsAdaptive: boolean        // enable adaptive bitrate variants
  hlsVariants: HLSVariant[]   // quality variants for ABR

  // Buffer settings
  bufferSize: number          // KB
  maxrate: number             // kbps (usually 1.5x bitrate)
}

export interface EncoderStats {
  isRunning: boolean
  framesEncoded: number
  droppedFrames: number
  currentBitrate: number
  encoderFps: number
  uptime: number
  lastError: string | null
  hlsEnabled: boolean
  hlsVariantCount: number
  hlsSegmentsWritten: number
}

export type EncoderState = 'stopped' | 'starting' | 'running' | 'error' | 'stopping'

// ============================================================================
// CONSTANTS
// ============================================================================

const HLS_DEFAULT_VARIANTS: HLSVariant[] = [
  { name: '720p', width: 1280, height: 720, videoBitrate: 4500, audioBitrate: 128 },
  { name: '480p', width: 854,  height: 480, videoBitrate: 2000, audioBitrate: 96  },
  { name: '360p', width: 640,  height: 360, videoBitrate: 1000, audioBitrate: 64  },
]

const DEFAULT_CONFIG: EncoderConfig = {
  width: 1280,
  height: 720,
  fps: 30,
  videoBitrate: 4500,
  videoPreset: 'veryfast',
  audioEnabled: true,
  audioBitrate: 128,
  audioSampleRate: 44100,
  rtmpUrl: undefined,
  hlsEnabled: false,
  hlsPath: './output/hls',
  hlsSegmentDuration: 2,
  hlsPlaylistSize: 10,
  hlsAdaptive: true,
  hlsVariants: HLS_DEFAULT_VARIANTS,
  bufferSize: 10000,
  maxrate: 6000,
}

// ============================================================================
// VIDEO ENCODER CLASS
// ============================================================================

export class VideoEncoder extends EventEmitter {
  private config: EncoderConfig
  private process: ChildProcess | null = null
  private state: EncoderState = 'stopped'
  private stats: EncoderStats
  private startTime: number = 0
  private frameBuffer: Buffer[] = []
  private maxBufferSize: number = 10  // Max frames to buffer
  private writeReady: boolean = true
  private hlsSegmentsWritten: number = 0
  private hlsMasterPlaylistWritten: boolean = false

  constructor(config: Partial<EncoderConfig> = {}) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
    this.stats = {
      isRunning: false,
      framesEncoded: 0,
      droppedFrames: 0,
      currentBitrate: 0,
      encoderFps: 0,
      uptime: 0,
      lastError: null,
      hlsEnabled: this.config.hlsEnabled,
      hlsVariantCount: this.config.hlsAdaptive ? this.config.hlsVariants.length : (this.config.hlsEnabled ? 1 : 0),
      hlsSegmentsWritten: 0,
    }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Start the encoder with optional RTMP URL
   */
  async start(rtmpUrl?: string): Promise<boolean> {
    if (this.state === 'running' || this.state === 'starting') {
      console.warn('[VideoEncoder] Already running')
      return false
    }

    this.state = 'starting'
    this.emit('stateChange', this.state)

    if (rtmpUrl) {
      this.config.rtmpUrl = rtmpUrl
    }

    // Ensure HLS directories exist
    if (this.config.hlsEnabled && this.config.hlsPath) {
      await this.ensureDir(this.config.hlsPath)
      if (this.config.hlsAdaptive) {
        for (const variant of this.config.hlsVariants) {
          await this.ensureDir(path.join(this.config.hlsPath, variant.name))
        }
      }
      // Write master playlist for adaptive streams
      if (this.config.hlsAdaptive && !this.hlsMasterPlaylistWritten) {
        await this.writeMasterPlaylist()
        this.hlsMasterPlaylistWritten = true
      }
    }

    try {
      await this.spawnFFmpeg()
      this.state = 'running'
      this.stats.isRunning = true
      this.startTime = Date.now()
      this.emit('stateChange', this.state)
      this.emit('started')
      console.log('[VideoEncoder] Started successfully')
      return true
    } catch (error) {
      this.state = 'error'
      this.stats.lastError = (error as Error).message
      this.emit('stateChange', this.state)
      this.emit('error', error)
      console.error('[VideoEncoder] Failed to start:', error)
      return false
    }
  }

  /**
   * Stop the encoder gracefully
   */
  async stop(): Promise<void> {
    if (this.state === 'stopped' || this.state === 'stopping') {
      return
    }

    this.state = 'stopping'
    this.emit('stateChange', this.state)

    return new Promise((resolve) => {
      if (this.process) {
        // Send quit signal to FFmpeg
        this.process.stdin?.write('q')

        const timeout = setTimeout(() => {
          // Force kill if not stopped
          this.process?.kill('SIGKILL')
        }, 5000)

        this.process.on('close', () => {
          clearTimeout(timeout)
          this.cleanup()
          resolve()
        })
      } else {
        this.cleanup()
        resolve()
      }
    })
  }

  /**
   * Write a raw RGBA frame to the encoder
   */
  writeFrame(frameData: Buffer): boolean {
    if (this.state !== 'running' || !this.process?.stdin?.writable) {
      return false
    }

    // Buffer management
    if (!this.writeReady) {
      this.frameBuffer.push(frameData)

      if (this.frameBuffer.length > this.maxBufferSize) {
        // Drop oldest frame
        this.frameBuffer.shift()
        this.stats.droppedFrames++
      }

      return false
    }

    // Write frame
    this.writeReady = false
    const success = this.process.stdin.write(frameData, () => {
      this.writeReady = true
      this.stats.framesEncoded++

      // Drain buffer
      if (this.frameBuffer.length > 0) {
        const bufferedFrame = this.frameBuffer.shift()
        if (bufferedFrame) {
          this.writeFrame(bufferedFrame)
        }
      }
    })

    if (!success) {
      // Backpressure - wait for drain
      this.process.stdin.once('drain', () => {
        this.writeReady = true
      })
    }

    return true
  }

  /**
   * Get current encoder statistics
   */
  getStats(): EncoderStats {
    return {
      ...this.stats,
      uptime: this.state === 'running' ? Date.now() - this.startTime : 0,
      encoderFps: this.stats.framesEncoded / Math.max(1, (Date.now() - this.startTime) / 1000),
      hlsEnabled: this.config.hlsEnabled,
      hlsVariantCount: this.config.hlsAdaptive ? this.config.hlsVariants.length : (this.config.hlsEnabled ? 1 : 0),
      hlsSegmentsWritten: this.hlsSegmentsWritten,
    }
  }

  /**
   * Get current state
   */
  getState(): EncoderState {
    return this.state
  }

  /**
   * Update configuration (requires restart)
   */
  updateConfig(config: Partial<EncoderConfig>): void {
    this.config = { ...this.config, ...config }
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private async spawnFFmpeg(): Promise<void> {
    const args = this.buildFFmpegArgs()

    console.log('[VideoEncoder] Spawning FFmpeg with args:', args.join(' '))

    return new Promise((resolve, reject) => {
      this.process = spawn('ffmpeg', args, {
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      this.process.stderr?.on('data', (data: Buffer) => {
        const output = data.toString()

        // Parse FFmpeg progress
        const fpsMatch = output.match(/fps=\s*([\d.]+)/)
        const bitrateMatch = output.match(/bitrate=\s*([\d.]+)kbits/)

        if (fpsMatch) {
          this.stats.encoderFps = parseFloat(fpsMatch[1])
        }
        if (bitrateMatch) {
          this.stats.currentBitrate = parseFloat(bitrateMatch[1])
        }

        // Track HLS segment writes
        if (output.includes('.ts\'') || output.includes('segment_')) {
          this.hlsSegmentsWritten++
          this.stats.hlsSegmentsWritten = this.hlsSegmentsWritten
        }

        // Check for errors (skip "Opening" lines that contain .ts paths)
        if ((output.includes('Error') || output.includes('error')) && !output.includes('Opening')) {
          console.error('[VideoEncoder] FFmpeg error:', output)
          this.stats.lastError = output.slice(0, 200)
          this.emit('ffmpegError', output)
        }
      })

      this.process.on('error', (error) => {
        console.error('[VideoEncoder] Process error:', error)
        this.stats.lastError = error.message
        reject(error)
      })

      this.process.on('close', (code) => {
        console.log('[VideoEncoder] FFmpeg exited with code:', code)

        if (this.state === 'running') {
          // Unexpected exit
          this.state = 'error'
          this.stats.lastError = `FFmpeg exited unexpectedly with code ${code}`
          this.emit('stateChange', this.state)
          this.emit('unexpectedExit', code)
        }
      })

      // Give FFmpeg a moment to start
      setTimeout(() => {
        if (this.process && !this.process.killed) {
          resolve()
        } else {
          reject(new Error('FFmpeg failed to start'))
        }
      }, 500)
    })
  }

  private buildFFmpegArgs(): string[] {
    const { config } = this
    const args: string[] = []

    // Overwrite output files
    args.push('-y')

    // Input settings (raw video)
    args.push(
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${config.width}x${config.height}`,
      '-r', config.fps.toString(),
      '-i', 'pipe:0'  // stdin
    )

    // Audio input (silent if no audio)
    if (config.audioEnabled) {
      args.push(
        '-f', 'lavfi',
        '-i', `anullsrc=r=${config.audioSampleRate}:cl=stereo`  // Silent audio
      )
    }

    // Output(s)
    const outputs: string[] = []
    let outputIndex = 0

    // RTMP output
    if (config.rtmpUrl) {
      args.push(
        '-map', '0:v', '-map', '1:a',
        '-c:v', 'libx264',
        '-preset', config.videoPreset,
        '-tune', 'zerolatency',
        '-b:v', `${config.videoBitrate}k`,
        '-maxrate', `${config.maxrate}k`,
        '-bufsize', `${config.bufferSize}k`,
        '-pix_fmt', 'yuv420p',
        '-g', (config.fps * 2).toString(),
        '-keyint_min', config.fps.toString(),
      )
      if (config.audioEnabled) {
        args.push(
          '-c:a', 'aac',
          '-b:a', `${config.audioBitrate}k`,
          '-ar', config.audioSampleRate.toString(),
        )
      }
      args.push('-f', 'flv', config.rtmpUrl)
      outputIndex++
    }

    // HLS output(s)
    if (config.hlsEnabled && config.hlsPath) {
      if (config.hlsAdaptive && config.hlsVariants.length > 0) {
        // Adaptive bitrate: one output per variant using filter_complex for scaling
        this.buildAdaptiveHLSArgs(args, config)
      } else {
        // Single-quality HLS
        this.buildSingleHLSArgs(args, config, outputIndex === 0)
      }
    }

    // If no outputs specified, encode to null (for testing)
    if (!config.rtmpUrl && !(config.hlsEnabled && config.hlsPath)) {
      console.warn('[VideoEncoder] No output specified, encoding to null')
      args.push(
        '-c:v', 'libx264', '-preset', config.videoPreset,
        '-pix_fmt', 'yuv420p',
        '-f', 'null', '-',
      )
    }

    return args
  }

  private buildSingleHLSArgs(args: string[], config: EncoderConfig, isPrimary: boolean): void {
    const hlsPlaylist = path.join(config.hlsPath!, 'live.m3u8')
    const hlsSegment = path.join(config.hlsPath!, 'segment_%03d.ts')

    if (isPrimary) {
      args.push(
        '-c:v', 'libx264',
        '-preset', config.videoPreset,
        '-tune', 'zerolatency',
        '-b:v', `${config.videoBitrate}k`,
        '-maxrate', `${config.maxrate}k`,
        '-bufsize', `${config.bufferSize}k`,
        '-pix_fmt', 'yuv420p',
        '-g', (config.fps * 2).toString(),
        '-keyint_min', config.fps.toString(),
      )
      if (config.audioEnabled) {
        args.push(
          '-c:a', 'aac',
          '-b:a', `${config.audioBitrate}k`,
          '-ar', config.audioSampleRate.toString(),
        )
      }
    }

    args.push(
      '-f', 'hls',
      '-hls_time', config.hlsSegmentDuration.toString(),
      '-hls_list_size', config.hlsPlaylistSize.toString(),
      '-hls_flags', 'delete_segments+append_list+independent_segments',
      '-hls_segment_filename', hlsSegment,
      hlsPlaylist,
    )
  }

  private buildAdaptiveHLSArgs(args: string[], config: EncoderConfig): void {
    // Build filter_complex for scaling to multiple resolutions
    const filters: string[] = []
    const mapArgs: string[] = []

    for (let i = 0; i < config.hlsVariants.length; i++) {
      const v = config.hlsVariants[i]
      const variantDir = path.join(config.hlsPath!, v.name)
      const hlsPlaylist = path.join(variantDir, 'stream.m3u8')
      const hlsSegment = path.join(variantDir, 'segment_%03d.ts')

      // Scale filter for each variant
      filters.push(`[0:v]scale=${v.width}:${v.height}[v${i}]`)

      // Map and encode each variant
      mapArgs.push(
        `-map`, `[v${i}]`,
        ...(config.audioEnabled ? ['-map', '1:a'] : []),
        `-c:v:${i}`, 'libx264',
        `-preset`, config.videoPreset,
        `-b:v:${i}`, `${v.videoBitrate}k`,
        `-maxrate:v:${i}`, `${Math.floor(v.videoBitrate * 1.5)}k`,
        `-bufsize:v:${i}`, `${Math.floor(v.videoBitrate * 2)}k`,
        `-pix_fmt`, 'yuv420p',
        `-g`, (config.fps * 2).toString(),
        `-keyint_min`, config.fps.toString(),
      )

      if (config.audioEnabled) {
        mapArgs.push(
          `-c:a:${i}`, 'aac',
          `-b:a:${i}`, `${v.audioBitrate}k`,
          `-ar`, config.audioSampleRate.toString(),
        )
      }

      mapArgs.push(
        '-f', 'hls',
        '-hls_time', config.hlsSegmentDuration.toString(),
        '-hls_list_size', config.hlsPlaylistSize.toString(),
        '-hls_flags', 'delete_segments+append_list+independent_segments',
        '-hls_segment_filename', hlsSegment,
        hlsPlaylist,
      )
    }

    if (filters.length > 0) {
      args.push('-filter_complex', filters.join(';'))
    }
    args.push(...mapArgs)
  }

  /**
   * Write HLS master playlist for adaptive bitrate switching
   */
  private async writeMasterPlaylist(): Promise<void> {
    if (!this.config.hlsPath || !this.config.hlsAdaptive) return

    let playlist = '#EXTM3U\n#EXT-X-VERSION:3\n'

    for (const variant of this.config.hlsVariants) {
      const bandwidth = variant.videoBitrate * 1000 + variant.audioBitrate * 1000
      playlist += `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${variant.width}x${variant.height},NAME="${variant.name}"\n`
      playlist += `${variant.name}/stream.m3u8\n`
    }

    const masterPath = path.join(this.config.hlsPath, 'master.m3u8')
    await fs.promises.writeFile(masterPath, playlist, 'utf-8')
    console.log(`[VideoEncoder] HLS master playlist written: ${masterPath}`)
  }

  private cleanup(): void {
    this.process = null
    this.state = 'stopped'
    this.stats.isRunning = false
    this.frameBuffer = []
    this.writeReady = true
    this.hlsMasterPlaylistWritten = false
    this.emit('stateChange', this.state)
    this.emit('stopped')
    console.log('[VideoEncoder] Cleaned up')
  }

  private async ensureDir(dirPath: string): Promise<void> {
    try {
      await fs.promises.mkdir(dirPath, { recursive: true })
    } catch {
      // Directory might already exist
    }
  }
}

// ============================================================================
// AUDIO GENERATOR
// ============================================================================

/**
 * Generate PCM audio data for mixing with video.
 * This creates ambient sounds procedurally.
 */
export class AudioGenerator {
  private sampleRate: number
  private channels: number = 2

  constructor(sampleRate: number = 44100) {
    this.sampleRate = sampleRate
  }

  /**
   * Generate ambient drone sound for a given duration
   */
  generateAmbient(durationMs: number, baseFreq: number = 60): Buffer {
    const numSamples = Math.floor(this.sampleRate * durationMs / 1000)
    const buffer = Buffer.alloc(numSamples * this.channels * 2)  // 16-bit stereo

    for (let i = 0; i < numSamples; i++) {
      const t = i / this.sampleRate

      // Base drone
      let sample = Math.sin(2 * Math.PI * baseFreq * t) * 0.2

      // Harmonics
      sample += Math.sin(2 * Math.PI * baseFreq * 2 * t) * 0.1
      sample += Math.sin(2 * Math.PI * baseFreq * 3 * t) * 0.05

      // LFO modulation
      const lfo = Math.sin(2 * Math.PI * 0.1 * t)
      sample *= 0.8 + lfo * 0.2

      // Convert to 16-bit
      const value = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)))

      // Write stereo (left and right same)
      buffer.writeInt16LE(value, i * 4)
      buffer.writeInt16LE(value, i * 4 + 2)
    }

    return buffer
  }

  /**
   * Generate a birth sound effect
   */
  generateBirthSound(): Buffer {
    const duration = 500  // ms
    const numSamples = Math.floor(this.sampleRate * duration / 1000)
    const buffer = Buffer.alloc(numSamples * this.channels * 2)

    for (let i = 0; i < numSamples; i++) {
      const t = i / this.sampleRate
      const progress = i / numSamples

      // Rising frequency
      const freq = 200 + progress * 400

      // Envelope
      const envelope = Math.sin(progress * Math.PI)

      let sample = Math.sin(2 * Math.PI * freq * t) * 0.3 * envelope

      const value = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)))
      buffer.writeInt16LE(value, i * 4)
      buffer.writeInt16LE(value, i * 4 + 2)
    }

    return buffer
  }

  /**
   * Generate a death sound effect
   */
  generateDeathSound(): Buffer {
    const duration = 800  // ms
    const numSamples = Math.floor(this.sampleRate * duration / 1000)
    const buffer = Buffer.alloc(numSamples * this.channels * 2)

    for (let i = 0; i < numSamples; i++) {
      const t = i / this.sampleRate
      const progress = i / numSamples

      // Falling frequency
      const freq = 300 - progress * 200

      // Decay envelope
      const envelope = Math.exp(-progress * 3)

      let sample = Math.sin(2 * Math.PI * freq * t) * 0.25 * envelope

      const value = Math.max(-32768, Math.min(32767, Math.floor(sample * 32767)))
      buffer.writeInt16LE(value, i * 4)
      buffer.writeInt16LE(value, i * 4 + 2)
    }

    return buffer
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let encoderInstance: VideoEncoder | null = null

export function getVideoEncoder(config?: Partial<EncoderConfig>): VideoEncoder {
  if (!encoderInstance) {
    encoderInstance = new VideoEncoder(config)
  }
  return encoderInstance
}

export default VideoEncoder
