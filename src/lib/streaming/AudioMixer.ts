/**
 * VAEL - Audio Mixer for Server-Side Streaming
 *
 * Generates and mixes audio for the stream.
 * Creates ambient soundscapes, event sounds, and TTS for chat.
 *
 * Audio Layers:
 * - Ambient drone (continuous)
 * - Weather effects (rain, wind, etc.)
 * - Event sounds (births, deaths, discoveries)
 * - Cosmic event sounds (aurora, meteor, etc.)
 */

import { EventEmitter } from 'events'

// ============================================================================
// TYPES
// ============================================================================

export interface AudioMixerConfig {
  sampleRate: number
  channels: number
  bitDepth: number
  masterVolume: number
  ambientVolume: number
  eventVolume: number
}

export interface AudioState {
  // World state affecting audio
  population: number
  energy: number
  weatherType: string
  weatherIntensity: number
  cosmicEvent: string | null
  time: number
}

interface ActiveSound {
  id: string
  type: 'ambient' | 'event' | 'cosmic' | 'weather'
  generator: Generator<number, void, number>
  volume: number
  startTime: number
  duration: number // -1 for infinite
  fadeIn: number
  fadeOut: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: AudioMixerConfig = {
  sampleRate: 44100,
  channels: 2,
  bitDepth: 16,
  masterVolume: 0.8,
  ambientVolume: 0.4,
  eventVolume: 0.6,
}

// Musical scales for procedural audio
const SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  pentatonic: [0, 2, 4, 7, 9],
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
}

// ============================================================================
// AUDIO MIXER CLASS
// ============================================================================

export class AudioMixer extends EventEmitter {
  private config: AudioMixerConfig
  private activeSounds: Map<string, ActiveSound> = new Map()
  private sampleIndex: number = 0
  private soundIdCounter: number = 0
  private currentState: AudioState | null = null

  // Persistent ambient generators
  private dronePhase: number = 0
  private weatherPhase: number = 0

  constructor(config: Partial<AudioMixerConfig> = {}) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Update world state for audio generation
   */
  updateState(state: AudioState): void {
    this.currentState = state
  }

  /**
   * Generate a buffer of audio samples for the stream
   * Called by the VideoEncoder/StreamManager at regular intervals
   */
  generateBuffer(durationMs: number): Buffer {
    const numSamples = Math.floor(this.config.sampleRate * durationMs / 1000)
    const buffer = Buffer.alloc(numSamples * this.config.channels * 2) // 16-bit

    for (let i = 0; i < numSamples; i++) {
      let leftSample = 0
      let rightSample = 0

      // Generate ambient layer
      const ambient = this.generateAmbientSample()
      leftSample += ambient.left * this.config.ambientVolume
      rightSample += ambient.right * this.config.ambientVolume

      // Generate weather layer
      if (this.currentState && this.currentState.weatherIntensity > 0) {
        const weather = this.generateWeatherSample()
        leftSample += weather.left * this.currentState.weatherIntensity
        rightSample += weather.right * this.currentState.weatherIntensity
      }

      // Mix active sounds
      for (const [id, sound] of this.activeSounds) {
        const result = sound.generator.next(this.sampleIndex)
        if (result.done) {
          this.activeSounds.delete(id)
          continue
        }

        const elapsed = this.sampleIndex - sound.startTime
        const totalSamples = sound.duration * this.config.sampleRate

        // Calculate envelope
        let envelope = 1.0
        if (sound.fadeIn > 0) {
          const fadeInSamples = sound.fadeIn * this.config.sampleRate
          if (elapsed < fadeInSamples) {
            envelope = elapsed / fadeInSamples
          }
        }
        if (sound.fadeOut > 0 && sound.duration > 0) {
          const fadeOutSamples = sound.fadeOut * this.config.sampleRate
          const remaining = totalSamples - elapsed
          if (remaining < fadeOutSamples) {
            envelope *= remaining / fadeOutSamples
          }
        }

        const sample = result.value * sound.volume * envelope
        leftSample += sample
        rightSample += sample
      }

      // Apply master volume and clipping
      leftSample = Math.max(-1, Math.min(1, leftSample * this.config.masterVolume))
      rightSample = Math.max(-1, Math.min(1, rightSample * this.config.masterVolume))

      // Convert to 16-bit
      const leftInt = Math.floor(leftSample * 32767)
      const rightInt = Math.floor(rightSample * 32767)

      buffer.writeInt16LE(leftInt, i * 4)
      buffer.writeInt16LE(rightInt, i * 4 + 2)

      this.sampleIndex++
    }

    return buffer
  }

  /**
   * Trigger a birth sound
   */
  playBirth(tier: number = 1): void {
    const id = `birth_${this.soundIdCounter++}`
    this.activeSounds.set(id, {
      id,
      type: 'event',
      generator: this.birthSoundGenerator(tier),
      volume: this.config.eventVolume * (0.3 + tier * 0.2),
      startTime: this.sampleIndex,
      duration: 0.5 + tier * 0.2,
      fadeIn: 0.05,
      fadeOut: 0.2,
    })
  }

  /**
   * Trigger a death sound
   */
  playDeath(): void {
    const id = `death_${this.soundIdCounter++}`
    this.activeSounds.set(id, {
      id,
      type: 'event',
      generator: this.deathSoundGenerator(),
      volume: this.config.eventVolume * 0.25,
      startTime: this.sampleIndex,
      duration: 0.8,
      fadeIn: 0.02,
      fadeOut: 0.4,
    })
  }

  /**
   * Trigger a discovery sound
   */
  playDiscovery(): void {
    const id = `discovery_${this.soundIdCounter++}`
    this.activeSounds.set(id, {
      id,
      type: 'event',
      generator: this.discoverySoundGenerator(),
      volume: this.config.eventVolume * 0.4,
      startTime: this.sampleIndex,
      duration: 1.0,
      fadeIn: 0.1,
      fadeOut: 0.3,
    })
  }

  /**
   * Trigger aurora sound (long, ethereal)
   */
  playAurora(duration: number = 10): void {
    const id = `aurora_${this.soundIdCounter++}`
    this.activeSounds.set(id, {
      id,
      type: 'cosmic',
      generator: this.auroraSoundGenerator(duration),
      volume: this.config.eventVolume * 0.5,
      startTime: this.sampleIndex,
      duration,
      fadeIn: 2.0,
      fadeOut: 3.0,
    })
  }

  /**
   * Trigger resource shower sound
   */
  playResourceShower(intensity: number = 1): void {
    const id = `resource_${this.soundIdCounter++}`
    this.activeSounds.set(id, {
      id,
      type: 'event',
      generator: this.resourceShowerGenerator(intensity),
      volume: this.config.eventVolume * 0.35 * intensity,
      startTime: this.sampleIndex,
      duration: 2.0 + intensity,
      fadeIn: 0.2,
      fadeOut: 0.5,
    })
  }

  /**
   * Set master volume
   */
  setVolume(volume: number): void {
    this.config.masterVolume = Math.max(0, Math.min(1, volume))
  }

  /**
   * Clear all active sounds
   */
  clear(): void {
    this.activeSounds.clear()
  }

  // ============================================================================
  // SOUND GENERATORS
  // ============================================================================

  /**
   * Generate ambient drone sample
   */
  private generateAmbientSample(): { left: number; right: number } {
    const t = this.sampleIndex / this.config.sampleRate
    const baseFreq = 55 // A1

    // Population affects base drone frequency
    const popMod = this.currentState
      ? 1 + (this.currentState.population / 100) * 0.1
      : 1

    // Layered sine waves for rich drone
    let sample = 0

    // Fundamental
    sample += Math.sin(2 * Math.PI * baseFreq * popMod * t) * 0.3

    // Octave above
    sample += Math.sin(2 * Math.PI * baseFreq * 2 * popMod * t) * 0.15

    // Fifth
    sample += Math.sin(2 * Math.PI * baseFreq * 1.5 * t) * 0.1

    // Very slow LFO for organic feel
    const lfo = Math.sin(2 * Math.PI * 0.05 * t)
    sample *= 0.7 + lfo * 0.3

    // Slight stereo width
    const pan = Math.sin(2 * Math.PI * 0.02 * t) * 0.3

    return {
      left: sample * (0.5 + pan),
      right: sample * (0.5 - pan),
    }
  }

  /**
   * Generate weather-based audio
   */
  private generateWeatherSample(): { left: number; right: number } {
    if (!this.currentState) return { left: 0, right: 0 }

    const weatherType = this.currentState.weatherType
    const intensity = this.currentState.weatherIntensity
    this.weatherPhase += 1 / this.config.sampleRate

    let sample = 0

    switch (weatherType) {
      case 'rain':
        // Rain: filtered noise with varying droplets
        sample = this.generateNoise() * 0.2 * intensity
        // Add occasional louder drops
        if (Math.random() < 0.001 * intensity) {
          sample += this.generateNoise() * 0.5
        }
        break

      case 'storm':
        // Storm: deeper rumble with occasional thunder
        sample = this.generateNoise() * 0.15
        sample += Math.sin(2 * Math.PI * 30 * this.weatherPhase) * 0.1 * intensity
        // Thunder
        if (Math.random() < 0.0001 * intensity) {
          sample += this.generateNoise() * 0.8
        }
        break

      case 'wind':
        // Wind: modulated filtered noise
        const windMod = Math.sin(2 * Math.PI * 0.3 * this.weatherPhase)
        sample = this.generateNoise() * 0.1 * (0.5 + windMod * 0.5) * intensity
        break

      case 'snow':
        // Snow: very soft, high-passed noise
        sample = this.generateNoise() * 0.05 * intensity
        break
    }

    return { left: sample, right: sample }
  }

  /**
   * Birth sound generator
   */
  private *birthSoundGenerator(tier: number): Generator<number, void, number> {
    const duration = (0.5 + tier * 0.2) * this.config.sampleRate
    const baseFreq = 220 + tier * 110

    for (let i = 0; i < duration; i++) {
      const progress = i / duration
      const t = i / this.config.sampleRate

      // Rising frequency
      const freq = baseFreq + progress * 200

      // Harmonic content
      let sample = Math.sin(2 * Math.PI * freq * t) * 0.5
      sample += Math.sin(2 * Math.PI * freq * 2 * t) * 0.25
      sample += Math.sin(2 * Math.PI * freq * 3 * t) * 0.125

      // Subtle sparkle
      sample += Math.sin(2 * Math.PI * freq * 5 * t) * 0.05 * (1 - progress)

      yield sample
    }
  }

  /**
   * Death sound generator
   */
  private *deathSoundGenerator(): Generator<number, void, number> {
    const duration = 0.8 * this.config.sampleRate
    const baseFreq = 200

    for (let i = 0; i < duration; i++) {
      const progress = i / duration
      const t = i / this.config.sampleRate

      // Falling frequency
      const freq = baseFreq * (1 - progress * 0.6)

      // Somber tone
      let sample = Math.sin(2 * Math.PI * freq * t) * 0.4
      sample += Math.sin(2 * Math.PI * freq * 0.5 * t) * 0.2 // Sub

      // Add gentle noise as fade
      sample += this.generateNoise() * 0.05 * progress

      yield sample
    }
  }

  /**
   * Discovery sound generator
   */
  private *discoverySoundGenerator(): Generator<number, void, number> {
    const duration = 1.0 * this.config.sampleRate
    const baseFreq = 440

    for (let i = 0; i < duration; i++) {
      const progress = i / duration
      const t = i / this.config.sampleRate

      // Arpeggio effect
      const noteIndex = Math.floor(progress * 4) % SCALES.pentatonic.length
      const noteOffset = SCALES.pentatonic[noteIndex]
      const freq = baseFreq * Math.pow(2, noteOffset / 12)

      // Clear, bell-like tone
      let sample = Math.sin(2 * Math.PI * freq * t) * 0.4
      sample += Math.sin(2 * Math.PI * freq * 2 * t) * 0.3
      sample += Math.sin(2 * Math.PI * freq * 3 * t) * 0.15
      sample += Math.sin(2 * Math.PI * freq * 4 * t) * 0.08

      // Slight vibrato
      const vibrato = Math.sin(2 * Math.PI * 5 * t) * 0.02
      sample *= (1 + vibrato)

      yield sample
    }
  }

  /**
   * Aurora sound generator (ethereal, pad-like)
   */
  private *auroraSoundGenerator(durationSec: number): Generator<number, void, number> {
    const duration = durationSec * this.config.sampleRate
    const baseFreq = 110 // A2

    for (let i = 0; i < duration; i++) {
      const progress = i / duration
      const t = i / this.config.sampleRate

      // Slowly evolving frequencies
      const freq1 = baseFreq * (1 + Math.sin(2 * Math.PI * 0.05 * t) * 0.1)
      const freq2 = baseFreq * 1.5 * (1 + Math.sin(2 * Math.PI * 0.03 * t) * 0.1)
      const freq3 = baseFreq * 2 * (1 + Math.sin(2 * Math.PI * 0.07 * t) * 0.1)

      // Layered harmonics
      let sample = Math.sin(2 * Math.PI * freq1 * t) * 0.3
      sample += Math.sin(2 * Math.PI * freq2 * t) * 0.2
      sample += Math.sin(2 * Math.PI * freq3 * t) * 0.15

      // Shimmer (high frequency modulation)
      const shimmer = Math.sin(2 * Math.PI * 2000 * t) * Math.sin(2 * Math.PI * 0.5 * t)
      sample += shimmer * 0.02

      // Gentle LFO panning would be in the mixer

      yield sample
    }
  }

  /**
   * Resource shower generator (sparkly, magical)
   */
  private *resourceShowerGenerator(intensity: number): Generator<number, void, number> {
    const duration = (2.0 + intensity) * this.config.sampleRate
    const baseFreq = 880 // A5

    for (let i = 0; i < duration; i++) {
      const progress = i / duration
      const t = i / this.config.sampleRate

      // Multiple sparkle frequencies
      let sample = 0

      // Rapid arpeggio
      for (let j = 0; j < 5; j++) {
        const noteOffset = SCALES.major[(Math.floor(progress * 20) + j) % SCALES.major.length]
        const freq = baseFreq * Math.pow(2, noteOffset / 12) * (1 + j * 0.25)
        sample += Math.sin(2 * Math.PI * freq * t) * 0.15 / (j + 1)
      }

      // Add gentle noise for shimmer
      sample += this.generateNoise() * 0.03 * intensity

      yield sample
    }
  }

  /**
   * Generate pink-ish noise
   */
  private generateNoise(): number {
    return (Math.random() * 2 - 1) * 0.5 + (Math.random() * 2 - 1) * 0.3 + (Math.random() * 2 - 1) * 0.2
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let audioMixerInstance: AudioMixer | null = null

export function getAudioMixer(config?: Partial<AudioMixerConfig>): AudioMixer {
  if (!audioMixerInstance) {
    audioMixerInstance = new AudioMixer(config)
  }
  return audioMixerInstance
}

export default AudioMixer
