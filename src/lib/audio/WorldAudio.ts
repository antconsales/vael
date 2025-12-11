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
 * 3. CHORUS - Le voci collettive delle Animae
 * 4. EVENTS - Nascite, morti, scoperte (punteggiatura sonora)
 *
 * L'audio non si ferma MAI - è solo mutato.
 * L'universo canta sempre, anche quando nessuno ascolta.
 */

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
  }>
}

interface LayerGains {
  cosmic: GainNode
  nature: GainNode
  chorus: GainNode
  events: GainNode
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
  private cosmicLFO: OscillatorNode | null = null
  private natureNoise: AudioBufferSourceNode | null = null
  private natureFilter: BiquadFilterNode | null = null
  private chorusVoices: Map<string, { osc: OscillatorNode; gain: GainNode }> = new Map()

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
    }

    // Set initial volumes
    this.layers.cosmic.gain.value = 0.3   // Always present, subtle
    this.layers.nature.gain.value = 0.2   // Weather dependent
    this.layers.chorus.gain.value = 0.25  // Population dependent
    this.layers.events.gain.value = 0.4   // Punctuation

    // Connect all layers to reverb
    Object.values(this.layers).forEach(layer => {
      layer.connect(this.reverb!)
    })
  }

  private createReverbImpulse() {
    if (!this.ctx || !this.reverb) return

    const sampleRate = this.ctx.sampleRate
    const length = sampleRate * 3 // 3 seconds of reverb tail
    const impulse = this.ctx.createBuffer(2, length, sampleRate)

    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        // Exponential decay with diffusion
        const decay = Math.pow(1 - i / length, 1.5)
        const diffusion = (Math.random() * 2 - 1) * decay
        // Add some early reflections
        const earlyReflection = i < sampleRate * 0.1
          ? Math.sin(i * 0.01) * decay * 0.3
          : 0
        data[i] = diffusion * 0.6 + earlyReflection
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
  // LAYER 1: COSMIC DRONE
  // ============================================================================

  private createCosmicDrone() {
    if (!this.ctx || !this.layers) return

    // Primary oscillator - deep sine wave
    this.cosmicOsc = this.ctx.createOscillator()
    this.cosmicOsc.type = 'sine'
    this.cosmicOsc.frequency.value = UNIVERSE_FREQ

    // Secondary oscillator - fifth above (harmonic)
    this.cosmicOsc2 = this.ctx.createOscillator()
    this.cosmicOsc2.type = 'sine'
    this.cosmicOsc2.frequency.value = UNIVERSE_FREQ * 1.5 // Perfect fifth

    // LFO for subtle movement
    this.cosmicLFO = this.ctx.createOscillator()
    this.cosmicLFO.type = 'sine'
    this.cosmicLFO.frequency.value = 0.05 // Very slow modulation

    const lfoGain = this.ctx.createGain()
    lfoGain.gain.value = 3 // Modulation depth in Hz

    // Connect LFO to both oscillators
    this.cosmicLFO.connect(lfoGain)
    lfoGain.connect(this.cosmicOsc.frequency)
    lfoGain.connect(this.cosmicOsc2.frequency)

    // Gains for mixing
    const osc1Gain = this.ctx.createGain()
    const osc2Gain = this.ctx.createGain()
    osc1Gain.gain.value = 0.6
    osc2Gain.gain.value = 0.3

    this.cosmicOsc.connect(osc1Gain)
    this.cosmicOsc2.connect(osc2Gain)
    osc1Gain.connect(this.layers.cosmic)
    osc2Gain.connect(this.layers.cosmic)
  }

  private startCosmicDrone() {
    if (!this.cosmicOsc || !this.cosmicOsc2 || !this.cosmicLFO) return

    this.cosmicOsc.start()
    this.cosmicOsc2.start()
    this.cosmicLFO.start()

    console.log('[WorldAudio] Cosmic drone started - the universe breathes')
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

    // Get scale based on cycle
    const scale = cycle === 'night' ? SCALES.melancholic
      : cycle === 'dawn' || cycle === 'dusk' ? SCALES.ethereal
      : SCALES.peaceful

    // Sample up to 8 animae for the chorus
    const sampledAnimae = animae
      .filter(a => a.state === 'socializing' || a.state === 'creating' || a.state === 'exploring')
      .slice(0, 8)

    // Remove voices for animae no longer in chorus
    const activeIds = new Set(sampledAnimae.map(a => a.id))
    for (const [id, voice] of this.chorusVoices) {
      if (!activeIds.has(id)) {
        voice.gain.gain.setTargetAtTime(0, now, 0.5)
        setTimeout(() => {
          voice.osc.stop()
          voice.osc.disconnect()
          voice.gain.disconnect()
          this.chorusVoices.delete(id)
        }, 1000)
      }
    }

    // Add or update voices
    sampledAnimae.forEach((anima, index) => {
      if (!this.chorusVoices.has(anima.id)) {
        // Create new voice
        const osc = this.ctx!.createOscillator()
        const gain = this.ctx!.createGain()

        // Frequency based on hue and scale position
        const scaleIndex = index % scale.length
        const baseFreq = UNIVERSE_FREQ * 4 * scale[scaleIndex]
        const hueOffset = (anima.hue / 360) * 20 - 10 // ±10 Hz variation

        osc.type = anima.generation > 5 ? 'triangle' : 'sine'
        osc.frequency.value = baseFreq + hueOffset

        gain.gain.value = 0
        gain.gain.setTargetAtTime(0.05 * (anima.energy / 100), now, 0.3)

        osc.connect(gain)
        gain.connect(this.layers!.chorus)
        osc.start()

        this.chorusVoices.set(anima.id, { osc, gain })
      } else {
        // Update existing voice
        const voice = this.chorusVoices.get(anima.id)!
        const targetGain = 0.05 * (anima.energy / 100)
        voice.gain.gain.setTargetAtTime(targetGain, now, 0.3)
      }
    })
  }

  // ============================================================================
  // LAYER 4: EVENTS
  // ============================================================================

  playBirth(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Ascending arpeggio - new life emerging
    const notes = [1, 5/4, 3/2, 2] // Major chord ascending
    notes.forEach((ratio, i) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()

      osc.type = 'sine'
      osc.frequency.value = 440 * ratio

      const startTime = now + i * 0.1
      gain.gain.setValueAtTime(0, startTime)
      gain.gain.linearRampToValueAtTime(0.15, startTime + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4)

      osc.connect(gain)
      gain.connect(this.layers!.events)

      osc.start(startTime)
      osc.stop(startTime + 0.5)
    })
  }

  playDeath(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Descending minor - farewell
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'triangle'
    osc.frequency.setValueAtTime(330, now)
    osc.frequency.exponentialRampToValueAtTime(110, now + 1.5)

    gain.gain.setValueAtTime(0.12, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2)

    osc.connect(gain)
    gain.connect(this.layers.events)

    osc.start(now)
    osc.stop(now + 2.5)
  }

  playDiscovery(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Two sparkle notes
    const sparkleNotes: number[] = [660, 880]
    sparkleNotes.forEach((freq: number, i: number) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()

      osc.type = 'sine'
      osc.frequency.value = freq

      const start = now + i * 0.12
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.1, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3)

      osc.connect(gain)
      gain.connect(this.layers!.events)

      osc.start(start)
      osc.stop(start + 0.4)
    })
  }

  playTranscendence(position: { x: number; y: number }) {
    if (!this.ctx || !this.layers) return

    const now = this.ctx.currentTime

    // Ethereal ascending harmonics
    for (let i = 1; i <= 6; i++) {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(220 * i, now + i * 0.15)
      osc.frequency.exponentialRampToValueAtTime(220 * i * 2, now + i * 0.15 + 2)

      gain.gain.setValueAtTime(0, now + i * 0.15)
      gain.gain.linearRampToValueAtTime(0.08 / i, now + i * 0.15 + 0.2)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 3)

      osc.connect(gain)
      gain.connect(this.layers.events)

      osc.start(now + i * 0.15)
      osc.stop(now + i * 0.15 + 3.5)
    }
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

    // Update chorus
    this.updateChorus(state.animae, state.cycle)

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
