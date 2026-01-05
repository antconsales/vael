/**
 * VAEL - World Audio System
 *
 * Il battito cardiaco dell'universo VAEL.
 * Questo sistema audio è SEMPRE VIVO - non si ferma mai, può solo essere mutato.
 *
 * Come un pittore che vede colori ovunque,
 * come un musicista che sente armonie nel vento,
 * questo sistema trasforma lo stato del mondo in suono.
 *
 * LAYERS:
 * 1. COSMIC DRONE - Il respiro dell'universo (frequenze sub-bass)
 * 2. NATURE - Vento, pioggia, fenomeni atmosferici
 * 3. CHORUS - Le voci collettive delle Animae (pad ambient)
 * 4. EVENTS - Nascite, morti, scoperte (punteggiatura sonora)
 * 5. VOICES - Voci EVOLUTE delle Animae (emergenti da rete NEAT!)
 *
 * L'audio non si ferma MAI - è solo mutato.
 * L'universo canta sempre, anche quando nessuno ascolta.
 */

import {
  synthesizeAnimaVoice,
  type AnimaVoice,
  type VocalSignals,
} from './AnimaVocalization'

// ============================================================================
// TYPES
// ============================================================================

export interface WorldState {
  tick: number
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  cycleProgress: number // 0-1 within current cycle
  population: number
  averageEnergy: number
  averageEmotion: number // -1 (tense) to 1 (peaceful)
  births: number // recent births
  deaths: number // recent deaths
  weatherEvents: Array<{
    type: string
    intensity: number
    position: { x: number; y: number }
  }>
  animae: Array<{
    id: string
    state: string
    energy: number
    position: { x: number; y: number }
    hue: number
    generation: number
    // Segnali neurali per voci evolute (opzionali)
    signals?: {
      signal1: number  // Output NEAT: pitch
      signal2: number  // Output NEAT: duration
      signal3: number  // Output NEAT: volume
      signal4: number  // Output NEAT: modulation
    }
  }>
}

interface LayerGains {
  cosmic: GainNode
  nature: GainNode
  chorus: GainNode
  events: GainNode
  voices: GainNode  // Voci evolute delle Animae (da rete NEAT)
}

// Musical scales for harmonic coherence
const SCALES = {
  // Pentatonic scale ratios (peaceful, universal)
  peaceful: [1, 9/8, 5/4, 3/2, 5/3],
  // Minor scale ratios (melancholic, introspective)
  melancholic: [1, 9/8, 6/5, 4/3, 3/2, 8/5, 9/5],
  // Lydian mode ratios (dreamy, otherworldly)
  ethereal: [1, 9/8, 5/4, 45/32, 3/2, 27/16, 15/8],
}

// Base frequency for the universe (A = 432Hz for natural resonance)
const UNIVERSE_FREQ = 432 / 8 // 54Hz - sub-bass foundation

// Binaural frequencies for pleasant, meditative states
const BINAURAL_OFFSET = 4 // 4Hz = Theta waves (relaxation, meditation)

// ============================================================================
// WORLD AUDIO CLASS
// ============================================================================

export class WorldAudio {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private reverb: ConvolverNode | null = null
  private layers: LayerGains | null = null

  // Layer oscillators and nodes
  private cosmicOsc: OscillatorNode | null = null
  private cosmicOsc2: OscillatorNode | null = null
  private cosmicOsc3: OscillatorNode | null = null  // Third harmonic for warmth
  private cosmicBinauralL: OscillatorNode | null = null  // Binaural left
  private cosmicBinauralR: OscillatorNode | null = null  // Binaural right
  private cosmicLFO: OscillatorNode | null = null
  private shimmerOsc: OscillatorNode | null = null  // High sparkle layer
  private natureNoise: AudioBufferSourceNode | null = null
  private natureFilter: BiquadFilterNode | null = null
  private chorusVoices: Map<string, { osc: OscillatorNode; gain: GainNode; lfo: OscillatorNode }> = new Map()
  private stereoPanner: StereoPannerNode | null = null

  // State
  private isInitialized = false
  private isRunning = false
  private isMuted = false
  private currentVolume = 0.4
  private lastWorldState: WorldState | null = null

  // Timing
  private updateInterval: number | null = null
  private noiseBuffer: AudioBuffer | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      this.prepareContext()
    }
  }

  // ============================================================================
  // INITIALIZATION
  // ============================================================================

  private prepareContext() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      this.ctx = new AudioCtx()
      console.log('[WorldAudio] Context prepared (state:', this.ctx.state, ')')
    } catch (e) {
      console.error('[WorldAudio] Failed to create context:', e)
    }
  }

  /**
   * Initialize and start the eternal audio.
   * Must be called after user interaction (browser policy).
   */
  async init(): Promise<boolean> {
    if (this.isInitialized) {
      // Resume if suspended
      if (this.ctx?.state === 'suspended') {
        await this.ctx.resume()
      }
      return true
    }

    if (!this.ctx) {
      this.prepareContext()
    }

    if (!this.ctx) return false

    // Resume if needed
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }

    // Create audio graph
    this.createMasterChain()
    this.createLayers()
    this.createCosmicDrone()
    this.createNatureLayer()
    this.createNoiseBuffer()

    this.isInitialized = true
    this.isRunning = true

    // Start the cosmic drone immediately
    this.startCosmicDrone()

    console.log('[WorldAudio] Initialized - The universe begins to sing')
    return true
  }

  // ============================================================================
  // AUDIO GRAPH CREATION
  // ============================================================================

  private createMasterChain() {
    if (!this.ctx) return

    // Master gain (affected by mute/volume)
    this.masterGain = this.ctx.createGain()
    this.masterGain.gain.value = this.currentVolume

    // Compressor for dynamics
    this.compressor = this.ctx.createDynamicsCompressor()
    this.compressor.threshold.value = -20
    this.compressor.knee.value = 20
    this.compressor.ratio.value = 8
    this.compressor.attack.value = 0.005
    this.compressor.release.value = 0.2

    // Reverb for space
    this.reverb = this.ctx.createConvolver()
    this.createReverbImpulse()

    // Chain: reverb -> compressor -> master -> output
    this.reverb.connect(this.compressor)
    this.compressor.connect(this.masterGain)
    this.masterGain.connect(this.ctx.destination)
  }

  private createLayers() {
    if (!this.ctx || !this.reverb) return

    // Create gain nodes for each layer
    this.layers = {
      cosmic: this.ctx.createGain(),
      nature: this.ctx.createGain(),
      chorus: this.ctx.createGain(),
      events: this.ctx.createGain(),
      voices: this.ctx.createGain(),  // Evolved Anima voices from NEAT
    }

    // Set initial volumes - more balanced for pleasant sound
    this.layers.cosmic.gain.value = 0.35  // Main foundation - warm and present
    this.layers.nature.gain.value = 0.15  // Weather - subtle texture
    this.layers.chorus.gain.value = 0.2   // Animae chorus - ambient pad
    this.layers.events.gain.value = 0.25  // Events - gentle punctuation
    this.layers.voices.gain.value = 0.2   // Evolved voices - background texture

    // Connect all layers to reverb
    Object.values(this.layers).forEach(layer => {
      layer.connect(this.reverb!)
    })
  }

  private createReverbImpulse() {
    if (!this.ctx || !this.reverb) return

    const sampleRate = this.ctx.sampleRate
    const length = sampleRate * 6 // 6 seconds - long, dreamy tail
    const impulse = this.ctx.createBuffer(2, length, sampleRate)

    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        const t = i / length
        // Slower, more natural exponential decay
        const decay = Math.pow(1 - t, 2.2)
        // Rich diffusion with slight modulation
        const modulation = Math.sin(i * 0.0001) * 0.3 + 1
        const diffusion = (Math.random() * 2 - 1) * decay * modulation
        // Early reflections - more complex pattern
        let earlyReflection = 0
        if (i < sampleRate * 0.15) {
          earlyReflection = Math.sin(i * 0.008) * decay * 0.4
          // Add some subtle echoes
          if (i > sampleRate * 0.03 && i < sampleRate * 0.08) {
            earlyReflection += Math.sin(i * 0.012) * decay * 0.2
          }
        }
        // Stereo width - slight difference per channel
        const stereoOffset = channel === 0 ? 0.02 : -0.02
        data[i] = (diffusion * 0.5 + earlyReflection) * (1 + stereoOffset)
      }
    }

    this.reverb.buffer = impulse
  }

  private createNoiseBuffer() {
    if (!this.ctx) return

    const sampleRate = this.ctx.sampleRate
    const length = sampleRate * 2
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate)
    const data = this.noiseBuffer.getChannelData(0)

    // Pink noise (1/f noise) - more natural sounding
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
      b6 = white * 0.115926
    }
  }

  // ============================================================================
  // LAYER 1: COSMIC DRONE - Warm, enveloping, meditative
  // ============================================================================

  private createCosmicDrone() {
    if (!this.ctx || !this.layers) return

    // Primary oscillator - deep, warm sine wave
    this.cosmicOsc = this.ctx.createOscillator()
    this.cosmicOsc.type = 'sine'
    this.cosmicOsc.frequency.value = UNIVERSE_FREQ // 54Hz base

    // Second oscillator - perfect fifth above (warm harmony)
    this.cosmicOsc2 = this.ctx.createOscillator()
    this.cosmicOsc2.type = 'sine'
    this.cosmicOsc2.frequency.value = UNIVERSE_FREQ * 1.5 // 81Hz - fifth

    // Third oscillator - octave above (adds brightness without harshness)
    this.cosmicOsc3 = this.ctx.createOscillator()
    this.cosmicOsc3.type = 'sine'
    this.cosmicOsc3.frequency.value = UNIVERSE_FREQ * 2 // 108Hz - octave

    // BINAURAL BEATS - creates theta waves for relaxation (4Hz)
    // Left ear gets base frequency, right ear gets base + 4Hz
    const merger = this.ctx.createChannelMerger(2)

    this.cosmicBinauralL = this.ctx.createOscillator()
    this.cosmicBinauralL.type = 'sine'
    this.cosmicBinauralL.frequency.value = 110 // A2 - pleasant mid-bass

    this.cosmicBinauralR = this.ctx.createOscillator()
    this.cosmicBinauralR.type = 'sine'
    this.cosmicBinauralR.frequency.value = 110 + BINAURAL_OFFSET // 114Hz for 4Hz binaural

    const binauralGainL = this.ctx.createGain()
    const binauralGainR = this.ctx.createGain()
    binauralGainL.gain.value = 0.08 // Very subtle
    binauralGainR.gain.value = 0.08

    this.cosmicBinauralL.connect(binauralGainL)
    this.cosmicBinauralR.connect(binauralGainR)
    binauralGainL.connect(merger, 0, 0) // Left channel
    binauralGainR.connect(merger, 0, 1) // Right channel
    merger.connect(this.layers.cosmic)

    // SHIMMER layer - very high, very soft sparkle
    this.shimmerOsc = this.ctx.createOscillator()
    this.shimmerOsc.type = 'sine'
    this.shimmerOsc.frequency.value = UNIVERSE_FREQ * 8 // 432Hz - A4

    const shimmerGain = this.ctx.createGain()
    shimmerGain.gain.value = 0.015 // Barely audible shimmer

    // Shimmer LFO for gentle pulsing
    const shimmerLFO = this.ctx.createOscillator()
    shimmerLFO.type = 'sine'
    shimmerLFO.frequency.value = 0.15 // Gentle pulse
    const shimmerLFOGain = this.ctx.createGain()
    shimmerLFOGain.gain.value = 0.01
    shimmerLFO.connect(shimmerLFOGain)
    shimmerLFOGain.connect(shimmerGain.gain)
    shimmerLFO.start()

    this.shimmerOsc.connect(shimmerGain)
    shimmerGain.connect(this.layers.cosmic)

    // LFO for organic breathing movement
    this.cosmicLFO = this.ctx.createOscillator()
    this.cosmicLFO.type = 'sine'
    this.cosmicLFO.frequency.value = 0.03 // Very slow - like breathing

    const lfoGain = this.ctx.createGain()
    lfoGain.gain.value = 2 // Subtle pitch modulation

    // Connect LFO to oscillators for gentle movement
    this.cosmicLFO.connect(lfoGain)
    lfoGain.connect(this.cosmicOsc.frequency)
    lfoGain.connect(this.cosmicOsc2.frequency)
    lfoGain.connect(this.cosmicOsc3.frequency)

    // Gains for warm mixing - emphasize mid frequencies
    const osc1Gain = this.ctx.createGain()
    const osc2Gain = this.ctx.createGain()
    const osc3Gain = this.ctx.createGain()
    osc1Gain.gain.value = 0.4  // Sub bass - present but not overwhelming
    osc2Gain.gain.value = 0.25 // Fifth - warmth
    osc3Gain.gain.value = 0.15 // Octave - gentle brightness

    // Low-pass filter for warmth (removes any harshness)
    const warmthFilter = this.ctx.createBiquadFilter()
    warmthFilter.type = 'lowpass'
    warmthFilter.frequency.value = 300 // Keep it warm and muffled
    warmthFilter.Q.value = 0.5

    this.cosmicOsc.connect(osc1Gain)
    this.cosmicOsc2.connect(osc2Gain)
    this.cosmicOsc3.connect(osc3Gain)

    osc1Gain.connect(warmthFilter)
    osc2Gain.connect(warmthFilter)
    osc3Gain.connect(warmthFilter)
    warmthFilter.connect(this.layers.cosmic)
  }

  private startCosmicDrone() {
    if (!this.cosmicOsc || !this.cosmicOsc2 || !this.cosmicLFO) return

    this.cosmicOsc.start()
    this.cosmicOsc2.start()
    this.cosmicOsc3?.start()
    this.cosmicBinauralL?.start()
    this.cosmicBinauralR?.start()
    this.shimmerOsc?.start()
    this.cosmicLFO.start()

    console.log('[WorldAudio] Cosmic drone started - the universe breathes with warmth')
  }

  // ============================================================================
  // LAYER 2: NATURE
  // ============================================================================

  private createNatureLayer() {
    if (!this.ctx || !this.layers) return

    this.natureFilter = this.ctx.createBiquadFilter()
    this.natureFilter.type = 'lowpass'
    this.natureFilter.frequency.value = 800
    this.natureFilter.Q.value = 1

    this.natureFilter.connect(this.layers.nature)
  }

  private startNatureNoise() {
    if (!this.ctx || !this.noiseBuffer || !this.natureFilter) return

    // Stop existing noise if any
    if (this.natureNoise) {
      try { this.natureNoise.stop() } catch {}
    }

    this.natureNoise = this.ctx.createBufferSource()
    this.natureNoise.buffer = this.noiseBuffer
    this.natureNoise.loop = true

    const noiseGain = this.ctx.createGain()
    noiseGain.gain.value = 0.15

    this.natureNoise.connect(noiseGain)
    noiseGain.connect(this.natureFilter)
    this.natureNoise.start()
  }

  // ============================================================================
  // LAYER 3: CHORUS (Collective Animae Voices)
  // ============================================================================

  private updateChorus(animae: WorldState['animae'], cycle: string) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Get scale based on cycle - usando ottave MOLTO più basse per ambient pad
    const scale = cycle === 'night' ? SCALES.melancholic
      : cycle === 'dawn' || cycle === 'dusk' ? SCALES.ethereal
      : SCALES.peaceful

    // Sample up to 4 animae for the chorus (meno voci = più pulito)
    const sampledAnimae = animae
      .filter(a => a.state === 'socializing' || a.state === 'creating' || a.state === 'dreaming')
      .slice(0, 4)

    // Remove voices for animae no longer in chorus
    const activeIds = new Set(sampledAnimae.map(a => a.id))
    for (const [id, voice] of this.chorusVoices) {
      if (!activeIds.has(id)) {
        // Fade out molto lento - 3 secondi
        voice.gain.gain.setTargetAtTime(0, now, 3)
        setTimeout(() => {
          try {
            voice.osc.stop()
            voice.lfo.stop()
          } catch {}
          voice.osc.disconnect()
          voice.lfo.disconnect()
          voice.gain.disconnect()
          this.chorusVoices.delete(id)
        }, 8000)
      }
    }

    // Add or update voices - lush ambient pad, not notifications!
    sampledAnimae.forEach((anima, index) => {
      if (!this.chorusVoices.has(anima.id)) {
        // Create new ambient pad voice with detuning for lushness
        const osc = this.ctx!.createOscillator()
        const gain = this.ctx!.createGain()

        // LFO for organic tremolo
        const lfo = this.ctx!.createOscillator()
        const lfoGain = this.ctx!.createGain()

        // Pleasant mid-bass frequencies (110-220 Hz range)
        const scaleIndex = index % scale.length
        const baseFreq = 110 * scale[scaleIndex] // A2 base - warm and pleasant
        const hueOffset = (anima.hue / 360) * 3 - 1.5 // ±1.5 Hz - micro variation
        const detuning = (Math.random() - 0.5) * 10 // ±5 cents detuning for width

        // Sine wave for warm, soft sound
        osc.type = 'sine'
        osc.frequency.value = baseFreq + hueOffset
        osc.detune.value = detuning

        // Very slow LFO for gentle breathing
        lfo.type = 'sine'
        lfo.frequency.value = 0.08 + Math.random() * 0.04 // 0.08-0.12 Hz
        lfoGain.gain.value = 0.008 // Very subtle volume variation

        lfo.connect(lfoGain)
        lfoGain.connect(gain.gain)
        lfo.start()

        // Slow fade in - 5 seconds for ethereal emergence
        gain.gain.value = 0
        const targetVol = 0.025 * (anima.energy / 100) // Soft volume
        gain.gain.setTargetAtTime(targetVol, now, 5)

        osc.connect(gain)
        gain.connect(this.layers!.chorus)
        osc.start()

        this.chorusVoices.set(anima.id, { osc, gain, lfo })
      } else {
        // Update existing voice - slow transitions
        const voice = this.chorusVoices.get(anima.id)!
        const targetGain = 0.025 * (anima.energy / 100)
        voice.gain.gain.setTargetAtTime(targetGain, now, 2.5)
      }
    })
  }

  // ============================================================================
  // LAYER 4: EVENTS - Ambient, non-intrusive sounds
  // Tutto deve sembrare parte del paesaggio sonoro, non notifiche
  // ============================================================================

  playBirth(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Gentle pad swell - come un respiro che nasce
    // Frequenza molto bassa, fade lentissimo
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'sine'
    // Frequenza bassa (110 Hz) - caldo e profondo
    osc.frequency.value = 110 + Math.random() * 20

    // Fade in lento (2 sec), hold, fade out lento (3 sec)
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.15, now + 2) // Increased from 0.04 for audibility
    gain.gain.setValueAtTime(0.15, now + 3)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 6)

    osc.connect(gain)
    gain.connect(this.layers.events)

    osc.start(now)
    osc.stop(now + 7)
  }

  playDeath(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Soft fading drone - come un sospiro che svanisce
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'sine'
    // Frequenza molto bassa, scende ancora più giù
    osc.frequency.setValueAtTime(80, now)
    osc.frequency.exponentialRampToValueAtTime(40, now + 4)

    // Volume increased for audibility
    gain.gain.setValueAtTime(0.12, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 5)

    osc.connect(gain)
    gain.connect(this.layers.events)

    osc.start(now)
    osc.stop(now + 6)
  }

  playDiscovery(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Subtle shimmer - appena percettibile, come un brillio lontano
    // Frequenze più alte ma MOLTO più soft e lente
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'sine'
    // Frequenza media-bassa con leggera variazione
    osc.frequency.value = 220 + Math.random() * 40

    // Fade in lento, volume increased for audibility
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.1, now + 0.5) // Increased from 0.02
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2)

    osc.connect(gain)
    gain.connect(this.layers.events)

    osc.start(now)
    osc.stop(now + 2.5)
  }

  playTranscendence(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Evento raro - può essere più presente ma sempre ambient
    // Accordo armonico che emerge lentamente
    const harmonics = [1, 2, 3, 4, 5] // Serie armonica naturale
    harmonics.forEach((harmonic, i) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()

      osc.type = 'sine'
      // Base frequency bassa (55 Hz = La0)
      const baseFreq = 55 * harmonic
      osc.frequency.value = baseFreq

      // Staggered fade in per effetto corale - increased volume for audibility
      const startDelay = i * 0.8
      gain.gain.setValueAtTime(0, now + startDelay)
      gain.gain.linearRampToValueAtTime(0.12 / harmonic, now + startDelay + 2)
      gain.gain.setValueAtTime(0.12 / harmonic, now + startDelay + 4)
      gain.gain.exponentialRampToValueAtTime(0.001, now + startDelay + 8)

      osc.connect(gain)
      gain.connect(this.layers!.events)

      osc.start(now + startDelay)
      osc.stop(now + startDelay + 9)
    })
  }

  /**
   * Aurora boreale - suono etereo e scintillante
   * Come il vento solare che accarezza l'atmosfera
   */
  playAurora(duration: number = 10) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Layer 1: Drone etereo di base (frequenze alte, molto soft)
    const droneOsc = this.ctx.createOscillator()
    const droneGain = this.ctx.createGain()
    const droneFilter = this.ctx.createBiquadFilter()

    droneOsc.type = 'sine'
    droneOsc.frequency.value = 880  // La5 - alto ed etereo

    droneFilter.type = 'lowpass'
    droneFilter.frequency.value = 2000
    droneFilter.Q.value = 2

    // Fade in molto lento, sustain, fade out
    droneGain.gain.setValueAtTime(0, now)
    droneGain.gain.linearRampToValueAtTime(0.06, now + duration * 0.2)
    droneGain.gain.setValueAtTime(0.06, now + duration * 0.7)
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

    droneOsc.connect(droneFilter)
    droneFilter.connect(droneGain)
    droneGain.connect(this.layers.events)

    droneOsc.start(now)
    droneOsc.stop(now + duration + 1)

    // Layer 2: Shimmer armonico (5a e 8va sopra)
    const shimmerFreqs = [880 * 1.5, 880 * 2, 880 * 2.5]  // 5a, ottava, 10a
    shimmerFreqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()
      const lfo = this.ctx!.createOscillator()
      const lfoGain = this.ctx!.createGain()

      osc.type = 'sine'
      osc.frequency.value = freq

      // LFO per tremolo lento
      lfo.type = 'sine'
      lfo.frequency.value = 0.3 + i * 0.15  // Frequenze diverse per movimento
      lfoGain.gain.value = 0.02

      lfo.connect(lfoGain)
      lfoGain.connect(gain.gain)

      // Volume molto basso, sfasato
      const startDelay = i * 0.5
      gain.gain.setValueAtTime(0, now + startDelay)
      gain.gain.linearRampToValueAtTime(0.03 / (i + 1), now + startDelay + duration * 0.3)
      gain.gain.setValueAtTime(0.03 / (i + 1), now + startDelay + duration * 0.6)
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration)

      osc.connect(gain)
      gain.connect(this.layers!.events)

      lfo.start(now + startDelay)
      osc.start(now + startDelay)
      osc.stop(now + duration + 1)
      lfo.stop(now + duration + 1)
    })

    // Layer 3: Wind-like noise molto filtrato
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource()
      const noiseGain = this.ctx.createGain()
      const noiseFilter = this.ctx.createBiquadFilter()

      noise.buffer = this.noiseBuffer
      noise.loop = true

      noiseFilter.type = 'bandpass'
      noiseFilter.frequency.value = 3000
      noiseFilter.Q.value = 5

      noiseGain.gain.setValueAtTime(0, now)
      noiseGain.gain.linearRampToValueAtTime(0.015, now + duration * 0.3)
      noiseGain.gain.setValueAtTime(0.015, now + duration * 0.6)
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

      noise.connect(noiseFilter)
      noiseFilter.connect(noiseGain)
      noiseGain.connect(this.layers.events)

      noise.start(now)
      noise.stop(now + duration + 1)
    }
  }

  // ============================================================================
  // LAYER 5: EVOLVED VOICES - Voci che emergono dalla rete NEAT!
  // ============================================================================

  /**
   * Processa le vocalizzazioni evolute delle Animae.
   * I suoni NON sono programmati - emergono dalla rete neurale!
   *
   * @param voices Array di AnimaVoice con i segnali neurali
   */
  processEvolvedVoices(voices: AnimaVoice[]) {
    if (!this.ctx || !this.layers) return

    // Processa ogni voce che ha segnali abbastanza forti
    for (const voice of voices) {
      synthesizeAnimaVoice(this.ctx, this.layers.voices, voice)
    }
  }

  /**
   * Fa vocalizzare una singola Anima basandosi sui suoi segnali neurali.
   */
  playEvolvedVoice(
    animaId: string,
    position: { x: number; y: number },
    hue: number,
    generation: number,
    signals: VocalSignals
  ) {
    if (!this.ctx || !this.layers) return

    const voice: AnimaVoice = {
      animaId,
      position,
      hue,
      generation,
      signals,
    }

    synthesizeAnimaVoice(this.ctx, this.layers.voices, voice)
  }

  // ============================================================================
  // STATE UPDATES
  // ============================================================================

  /**
   * Update the audio based on world state.
   * Call this every tick or on significant changes.
   */
  update(state: WorldState) {
    if (!this.isInitialized || !this.ctx || !this.layers) return

    this.lastWorldState = state
    const now = this.ctx.currentTime

    // Update cosmic drone based on cycle
    this.updateCosmicForCycle(state.cycle, state.cycleProgress, now)

    // Update nature layer based on weather
    this.updateNatureForWeather(state.weatherEvents, now)

    // Update chorus (ambient pad)
    this.updateChorus(state.animae, state.cycle)

    // Process evolved voices - voci che emergono dalla rete NEAT!
    const animaeWithSignals = state.animae.filter(a => a.signals)
    if (animaeWithSignals.length > 0) {
      const voices: AnimaVoice[] = animaeWithSignals.map(a => ({
        animaId: a.id,
        position: a.position,
        hue: a.hue,
        generation: a.generation,
        signals: a.signals!,
      }))
      this.processEvolvedVoices(voices)
    }

    // Adjust layer volumes based on state
    const populationFactor = Math.min(state.population / 100, 1)
    this.layers.chorus.gain.setTargetAtTime(0.15 + populationFactor * 0.15, now, 0.5)

    // Emotional tone affects cosmic intensity
    const emotionFactor = (state.averageEmotion + 1) / 2 // 0-1
    this.layers.cosmic.gain.setTargetAtTime(0.2 + emotionFactor * 0.15, now, 1)
  }

  private updateCosmicForCycle(
    cycle: string,
    progress: number,
    now: number
  ) {
    if (!this.cosmicOsc || !this.cosmicOsc2 || !this.cosmicLFO) return

    // Frequency shifts with cycle
    const cycleFreqMultiplier: Record<string, number> = {
      dawn: 1.0,
      day: 1.1,
      dusk: 0.95,
      night: 0.85,
    }

    const baseFreq = UNIVERSE_FREQ * (cycleFreqMultiplier[cycle] || 1)
    this.cosmicOsc.frequency.setTargetAtTime(baseFreq, now, 2)
    this.cosmicOsc2.frequency.setTargetAtTime(baseFreq * 1.5, now, 2)

    // LFO speed changes with cycle
    const lfoSpeed: Record<string, number> = {
      dawn: 0.08,
      day: 0.1,
      dusk: 0.06,
      night: 0.03,
    }
    this.cosmicLFO.frequency.setTargetAtTime(lfoSpeed[cycle] || 0.05, now, 1)
  }

  private updateNatureForWeather(
    weather: WorldState['weatherEvents'],
    now: number
  ) {
    if (!this.natureFilter || !this.layers) return

    // If no weather, keep quiet nature
    if (!weather || weather.length === 0) {
      this.layers.nature.gain.setTargetAtTime(0.05, now, 0.5)
      this.natureFilter.frequency.setTargetAtTime(400, now, 0.3)
      return
    }

    // Find strongest weather
    const strongest = weather.reduce((a, b) =>
      a.intensity > b.intensity ? a : b
    )

    // Adjust filter and volume based on weather type
    const weatherParams: Record<string, { freq: number; vol: number }> = {
      wind: { freq: 1200, vol: 0.3 },
      rain: { freq: 2000, vol: 0.35 },
      gravityStorm: { freq: 200, vol: 0.4 },
      crystalShower: { freq: 3000, vol: 0.25 },
      dreamFog: { freq: 600, vol: 0.2 },
      clear: { freq: 500, vol: 0.1 },
    }

    const params = weatherParams[strongest.type] || weatherParams.clear
    this.natureFilter.frequency.setTargetAtTime(params.freq, now, 0.5)
    this.layers.nature.gain.setTargetAtTime(
      params.vol * strongest.intensity,
      now,
      0.5
    )

    // Ensure noise is playing
    if (!this.natureNoise) {
      this.startNatureNoise()
    }
  }

  // ============================================================================
  // CONTROLS (Never stops, only mutes)
  // ============================================================================

  /**
   * Set the master volume (0-1).
   * This controls the audible output but audio never stops.
   */
  setVolume(volume: number) {
    this.currentVolume = Math.max(0, Math.min(1, volume))
    if (this.masterGain && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(
        this.currentVolume,
        this.ctx?.currentTime || 0,
        0.1
      )
    }
  }

  /**
   * Mute the audio (but it keeps running internally).
   */
  mute() {
    this.isMuted = true
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx?.currentTime || 0, 0.1)
    }
    console.log('[WorldAudio] Muted - the universe still sings, unheard')
  }

  /**
   * Unmute the audio.
   */
  unmute() {
    this.isMuted = false
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.currentVolume,
        this.ctx?.currentTime || 0,
        0.1
      )
    }
    console.log('[WorldAudio] Unmuted - you can hear the universe again')
  }

  /**
   * Toggle mute state.
   */
  toggleMute(): boolean {
    if (this.isMuted) {
      this.unmute()
    } else {
      this.mute()
    }
    return !this.isMuted
  }

  /**
   * Resume audio context if suspended (browser policy).
   */
  async resume() {
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume()
      return true
    }
    return this.ctx?.state === 'running'
  }

  // ============================================================================
  // STATE GETTERS
  // ============================================================================

  get isActive(): boolean {
    return this.isRunning && this.ctx?.state === 'running'
  }

  get muted(): boolean {
    return this.isMuted
  }

  get volume(): number {
    return this.currentVolume
  }

  get state(): 'running' | 'suspended' | 'closed' | 'uninitialized' | 'interrupted' {
    if (!this.ctx) return 'uninitialized'
    return this.ctx.state as 'running' | 'suspended' | 'closed' | 'interrupted'
  }
}

// ============================================================================
// SINGLETON - The universe has only one heartbeat
// ============================================================================

let worldAudioInstance: WorldAudio | null = null

export function getWorldAudio(): WorldAudio {
  if (!worldAudioInstance) {
    worldAudioInstance = new WorldAudio()
  }
  return worldAudioInstance
}

export default WorldAudio
