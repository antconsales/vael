/**
 * VAEL - Anima Vocalization System v2
 *
 * Redesigned for pleasant, ambient soundscape.
 * Uses layered sine waves with harmonics for warm, organic tones.
 * No more harsh beeps - everything sounds like a peaceful choir.
 *
 * Sound design:
 * - Base: Soft sine waves in pleasant frequency ranges
 * - Harmonics: Add warmth with subtle overtones
 * - Envelope: Very slow attack/release for pad-like sounds
 * - Detuning: Slight variations for organic feel
 */

// ============================================================================
// TYPES
// ============================================================================

export interface VocalSignals {
  signal1: number  // 0-1: pitch
  signal2: number  // 0-1: duration
  signal3: number  // 0-1: volume
  signal4: number  // 0-1: modulation
}

export interface VocalOutput {
  frequency: number
  duration: number
  volume: number
  modulation: number
  shouldVocalize: boolean
}

export interface AnimaVoice {
  animaId: string
  position: { x: number; y: number }
  hue: number
  generation: number
  signals: VocalSignals
}

// ============================================================================
// CONSTANTS - Tuned for pleasant ambient sounds
// ============================================================================

// Musical frequencies - pentatonic scale for pleasant harmonies
// C3, D3, E3, G3, A3, C4, D4, E4, G4, A4
const PLEASANT_FREQUENCIES = [
  130.81, 146.83, 164.81, 196.00, 220.00,  // Lower octave
  261.63, 293.66, 329.63, 392.00, 440.00,  // Higher octave
]

// Duration range - long pads
const MIN_DURATION = 3.0   // 3 seconds minimum
const MAX_DURATION = 8.0   // 8 seconds maximum

// Volume - soft ambient
const MAX_VOLUME = 0.06    // Very soft

// Threshold for vocalization
const VOCALIZE_THRESHOLD = 1.5

// Limits
const MAX_CONCURRENT_VOICES = 5
const VOCALIZE_COOLDOWN = 8000  // 8 seconds between same anima

// ============================================================================
// SIGNAL TO AUDIO MAPPING
// ============================================================================

export function mapSignalsToAudio(signals: VocalSignals): VocalOutput {
  const s1 = Math.max(0, Math.min(1, (signals.signal1 + 1) / 2))
  const s2 = Math.max(0, Math.min(1, (signals.signal2 + 1) / 2))
  const s3 = Math.max(0, Math.min(1, (signals.signal3 + 1) / 2))
  const s4 = Math.max(0, Math.min(1, (signals.signal4 + 1) / 2))

  const signalStrength = s1 + s2 + s3 + s4
  const shouldVocalize = signalStrength > VOCALIZE_THRESHOLD

  // Pick from pleasant frequencies based on signal
  const freqIndex = Math.floor(s1 * (PLEASANT_FREQUENCIES.length - 1))
  const frequency = PLEASANT_FREQUENCIES[freqIndex]

  return {
    frequency,
    duration: MIN_DURATION + (MAX_DURATION - MIN_DURATION) * s2,
    volume: MAX_VOLUME * s3 * 0.7,  // Keep it soft
    modulation: 0.5 + s4 * 1.5,     // Slow LFO 0.5-2 Hz
    shouldVocalize,
  }
}

// ============================================================================
// VOCALIZATION MANAGER
// ============================================================================

class VocalizationManager {
  private activeVoices = 0
  private lastVocalization = new Map<string, number>()

  canVocalize(animaId: string): boolean {
    if (this.activeVoices >= MAX_CONCURRENT_VOICES) {
      return false
    }

    const lastTime = this.lastVocalization.get(animaId) || 0
    if (Date.now() - lastTime < VOCALIZE_COOLDOWN) {
      return false
    }

    return true
  }

  startVocalization(animaId: string, duration: number) {
    this.activeVoices++
    this.lastVocalization.set(animaId, Date.now())

    setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1)
    }, duration * 1000 + 1000)
  }

  reset() {
    this.activeVoices = 0
    this.lastVocalization.clear()
  }
}

export const vocalizationManager = new VocalizationManager()

// ============================================================================
// PLEASANT VOICE SYNTHESIS
// ============================================================================

/**
 * Create a warm, layered pad sound for an Anima.
 * Uses multiple detuned oscillators for rich, organic texture.
 */
export function synthesizeAnimaVoice(
  ctx: AudioContext,
  destination: AudioNode,
  voice: AnimaVoice
): void {
  const params = mapSignalsToAudio(voice.signals)

  if (!params.shouldVocalize) {
    return
  }

  if (!vocalizationManager.canVocalize(voice.animaId)) {
    return
  }

  vocalizationManager.startVocalization(voice.animaId, params.duration)

  const now = ctx.currentTime

  // Master gain for this voice
  const masterGain = ctx.createGain()
  masterGain.gain.setValueAtTime(0, now)
  masterGain.connect(destination)

  // === CREATE LAYERED OSCILLATORS ===
  const oscillators: OscillatorNode[] = []
  const gains: GainNode[] = []

  // Base frequency with slight detune variations
  const baseFreq = params.frequency
  const detuneAmounts = [0, -5, 5, -10, 10]  // cents
  const volumeWeights = [1.0, 0.5, 0.5, 0.25, 0.25]  // Relative volumes

  for (let i = 0; i < 3; i++) {  // Only 3 layers for efficiency
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()

    // All sine waves for smoothness
    osc.type = 'sine'
    osc.frequency.value = baseFreq
    osc.detune.value = detuneAmounts[i] + (voice.hue / 360) * 5 - 2.5  // Hue adds character

    // Add harmonic for older generations
    if (voice.generation > 15 && i === 0) {
      // Create subtle upper harmonic
      const harmonic = ctx.createOscillator()
      const harmonicGain = ctx.createGain()
      harmonic.type = 'sine'
      harmonic.frequency.value = baseFreq * 2  // Octave up
      harmonicGain.gain.value = 0.1  // Very subtle

      harmonic.connect(harmonicGain)
      harmonicGain.connect(masterGain)
      harmonic.start(now)
      harmonic.stop(now + params.duration + 2)
    }

    gain.gain.value = params.volume * volumeWeights[i]

    osc.connect(gain)
    gain.connect(masterGain)

    oscillators.push(osc)
    gains.push(gain)
  }

  // === SLOW LFO FOR GENTLE TREMOLO ===
  const lfo = ctx.createOscillator()
  const lfoGain = ctx.createGain()

  lfo.type = 'sine'
  lfo.frequency.value = params.modulation * 0.3  // Very slow: 0.15-0.6 Hz
  lfoGain.gain.value = 0.15  // Subtle volume modulation

  lfo.connect(lfoGain)
  lfoGain.connect(masterGain.gain)

  // === VERY SLOW ENVELOPE (pad-like) ===
  const attackTime = params.duration * 0.4   // 40% fade in
  const sustainTime = params.duration * 0.2  // 20% sustain
  const releaseTime = params.duration * 0.4  // 40% fade out

  masterGain.gain.setValueAtTime(0, now)
  masterGain.gain.linearRampToValueAtTime(params.volume, now + attackTime)
  masterGain.gain.setValueAtTime(params.volume, now + attackTime + sustainTime)
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + params.duration)

  // === START AND SCHEDULE STOP ===
  lfo.start(now)
  lfo.stop(now + params.duration + 1)

  for (const osc of oscillators) {
    osc.start(now)
    osc.stop(now + params.duration + 1)
  }
}

// ============================================================================
// BATCH PROCESSING
// ============================================================================

export function processAnimaeVocalizations(
  ctx: AudioContext,
  destination: AudioNode,
  animae: AnimaVoice[]
): number {
  let vocalized = 0

  // Sort by signal strength, only process top candidates
  const sorted = [...animae].sort((a, b) => {
    const strengthA = a.signals.signal1 + a.signals.signal2 + a.signals.signal3 + a.signals.signal4
    const strengthB = b.signals.signal1 + b.signals.signal2 + b.signals.signal3 + b.signals.signal4
    return strengthB - strengthA
  })

  for (const voice of sorted.slice(0, MAX_CONCURRENT_VOICES * 2)) {
    const params = mapSignalsToAudio(voice.signals)
    if (params.shouldVocalize && vocalizationManager.canVocalize(voice.animaId)) {
      synthesizeAnimaVoice(ctx, destination, voice)
      vocalized++

      if (vocalized >= MAX_CONCURRENT_VOICES) break
    }
  }

  return vocalized
}

// ============================================================================
// DEBUG
// ============================================================================

export function describeVoice(signals: VocalSignals): string {
  const params = mapSignalsToAudio(signals)

  if (!params.shouldVocalize) {
    return 'Silent'
  }

  const pitchDesc = params.frequency < 200 ? 'low hum'
    : params.frequency < 300 ? 'warm tone'
    : 'gentle chime'

  const durationDesc = params.duration < 4 ? 'brief'
    : params.duration < 6 ? 'sustained'
    : 'long pad'

  return `${pitchDesc}, ${durationDesc}`
}

export default {
  mapSignalsToAudio,
  synthesizeAnimaVoice,
  processAnimaeVocalizations,
  describeVoice,
  vocalizationManager,
}
