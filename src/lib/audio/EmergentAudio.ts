/**
 * VAEL - Emergent Audio System
 *
 * Sistema audio procedurale che genera suoni emergenti basati sullo
 * stato delle Animae e del mondo. Ogni Anima ha una "voce" unica
 * derivata dal suo DNA e rete neurale.
 *
 * Funziona solo lato client (browser).
 */

// ============================================================================
// TYPES
// ============================================================================

export interface AnimaSoundProfile {
  baseFrequency: number      // 80-800 Hz - dimensione/età
  harmonicRatio: number      // 1-4 - complessità
  modulationSpeed: number    // 0.1-5 Hz - "personalità"
  filterQ: number            // 0.5-20 - risonanza
  attackTime: number         // 0.01-0.5s
  releaseTime: number        // 0.1-2s
  waveform: OscillatorType   // sine, square, sawtooth, triangle
}

export interface WorldSoundscape {
  ambientLevel: number       // 0-1 overall volume
  cyclePhase: number         // 0-1 day/night cycle
  weatherIntensity: number   // 0-1
  populationDensity: number  // basato su clustering
  emotionalTone: number      // -1 (teso) a 1 (pacifico)
}

export interface AudioEvent {
  type: 'birth' | 'death' | 'transcendence' | 'interaction' | 'creation' | 'discovery'
  position: { x: number; y: number }
  intensity: number
  animaId?: string
}

// ============================================================================
// EMERGENT AUDIO CLASS
// ============================================================================

export class EmergentAudio {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private reverb: ConvolverNode | null = null
  private ambientOsc: OscillatorNode | null = null
  private ambientGain: GainNode | null = null
  private animaOscillators: Map<string, OscillatorNode> = new Map()
  private animaGains: Map<string, GainNode> = new Map()
  private isPlaying: boolean = false
  private worldWidth: number = 80
  private worldHeight: number = 60

  // Sound profiles cache
  private profiles: Map<string, AnimaSoundProfile> = new Map()

  constructor() {
    // Inizializza solo se siamo nel browser
    if (typeof window !== 'undefined') {
      this.initContext()
    }
  }

  /**
   * Inizializza AudioContext (richiede interazione utente)
   */
  async init(): Promise<boolean> {
    if (!this.ctx) {
      this.initContext()
    }

    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume()
    }

    return this.ctx?.state === 'running' || false
  }

  private initContext() {
    if (typeof window === 'undefined') return

    try {
      this.ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()

      // Master gain
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0.3

      // Compressor per evitare clipping
      this.compressor = this.ctx.createDynamicsCompressor()
      this.compressor.threshold.value = -24
      this.compressor.knee.value = 30
      this.compressor.ratio.value = 12
      this.compressor.attack.value = 0.003
      this.compressor.release.value = 0.25

      // Reverb (impulse response sintetico)
      this.reverb = this.ctx.createConvolver()
      this.createReverbImpulse()

      // Routing: sources -> reverb -> compressor -> master -> output
      this.reverb.connect(this.compressor)
      this.compressor.connect(this.masterGain)
      this.masterGain.connect(this.ctx.destination)

      console.log('[EmergentAudio] Audio context initialized')
    } catch (err) {
      console.error('[EmergentAudio] Failed to init:', err)
    }
  }

  /**
   * Crea impulse response per reverb
   */
  private createReverbImpulse() {
    if (!this.ctx || !this.reverb) return

    const sampleRate = this.ctx.sampleRate
    const length = sampleRate * 2 // 2 secondi
    const impulse = this.ctx.createBuffer(2, length, sampleRate)

    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        // Decay esponenziale con rumore
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2)
      }
    }

    this.reverb.buffer = impulse
  }

  /**
   * Genera profilo sonoro unico per un'Anima basato sul suo stato
   */
  generateSoundProfile(anima: {
    id: string
    generation: number
    size: number
    hue: number
    energy: number
    emotion: string
  }): AnimaSoundProfile {
    // Usa ID come seed per consistenza
    const seed = this.hashString(anima.id)

    // Frequenza base: Animae più grandi = più basse
    const baseFrequency = 100 + (1 - anima.size / 100) * 400 + (seed % 100)

    // Complessità armonica: generazioni più alte = più armoniche
    const harmonicRatio = 1 + Math.min(anima.generation / 10, 3)

    // Velocità modulazione: basata su hue (colore = personalità)
    const modulationSpeed = 0.5 + (anima.hue / 360) * 3

    // Risonanza: energia
    const filterQ = 1 + (anima.energy / 100) * 15

    // Tempi di attacco/rilascio: emozione
    const emotionTimes = this.getEmotionTiming(anima.emotion)

    // Forma d'onda: basata su generazione
    const waveforms: OscillatorType[] = ['sine', 'triangle', 'sawtooth', 'square']
    const waveform = waveforms[Math.floor(anima.generation / 3) % waveforms.length]

    return {
      baseFrequency,
      harmonicRatio,
      modulationSpeed,
      filterQ,
      attackTime: emotionTimes.attack,
      releaseTime: emotionTimes.release,
      waveform,
    }
  }

  private getEmotionTiming(emotion: string): { attack: number; release: number } {
    // Tempi MOLTO più lunghi per suoni ambient, tipo pad
    const timings: Record<string, { attack: number; release: number }> = {
      joyful: { attack: 1.5, release: 3.0 },      // Era 0.02/0.3
      peaceful: { attack: 2.5, release: 5.0 },    // Era 0.1/1.0
      curious: { attack: 1.0, release: 2.5 },     // Era 0.05/0.4
      anxious: { attack: 0.8, release: 2.0 },     // Era 0.01/0.2
      lonely: { attack: 3.0, release: 6.0 },      // Era 0.2/1.5
      angry: { attack: 0.5, release: 1.5 },       // Era 0.005/0.15
      creative: { attack: 2.0, release: 4.0 },    // Era 0.08/0.8
      affectionate: { attack: 2.0, release: 4.5 },// Era 0.1/0.7
    }
    return timings[emotion] || { attack: 1.5, release: 3.5 }
  }

  /**
   * Avvia il soundscape ambientale
   */
  startAmbient(soundscape: WorldSoundscape) {
    if (!this.ctx || !this.reverb || this.isPlaying) return

    this.isPlaying = true

    // Drone ambientale di base
    this.ambientOsc = this.ctx.createOscillator()
    this.ambientGain = this.ctx.createGain()

    // Frequenza base del ciclo
    const baseFreq = 40 + soundscape.cyclePhase * 20 // 40-60 Hz
    this.ambientOsc.frequency.value = baseFreq
    this.ambientOsc.type = 'sine'

    // Volume molto basso
    this.ambientGain.gain.value = 0.05 * soundscape.ambientLevel

    // Aggiungi LFO per modulazione
    const lfo = this.ctx.createOscillator()
    const lfoGain = this.ctx.createGain()
    lfo.frequency.value = 0.1 + soundscape.emotionalTone * 0.05
    lfo.type = 'sine'
    lfoGain.gain.value = 5

    lfo.connect(lfoGain)
    lfoGain.connect(this.ambientOsc.frequency)

    this.ambientOsc.connect(this.ambientGain)
    this.ambientGain.connect(this.reverb)

    lfo.start()
    this.ambientOsc.start()

    console.log('[EmergentAudio] Ambient started')
  }

  /**
   * Aggiorna il soundscape basato sullo stato del mondo
   */
  updateSoundscape(soundscape: WorldSoundscape) {
    if (!this.ambientOsc || !this.ambientGain || !this.ctx) return

    const now = this.ctx.currentTime

    // Aggiorna frequenza base gradualmente
    const baseFreq = 40 + soundscape.cyclePhase * 20
    this.ambientOsc.frequency.setTargetAtTime(baseFreq, now, 0.5)

    // Aggiorna volume
    const volume = 0.05 * soundscape.ambientLevel * (0.5 + soundscape.populationDensity * 0.5)
    this.ambientGain.gain.setTargetAtTime(volume, now, 0.3)
  }

  /**
   * Suona un'Anima (breve burst sonoro)
   */
  playAnimaSound(anima: {
    id: string
    generation: number
    size: number
    hue: number
    energy: number
    emotion: string
    state: string
    position: { x: number; y: number }
  }) {
    if (!this.ctx || !this.reverb) return

    // Ottieni o genera profilo
    let profile = this.profiles.get(anima.id)
    if (!profile) {
      profile = this.generateSoundProfile(anima)
      this.profiles.set(anima.id, profile)
    }

    // Crea oscillatore per questa nota
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    const panner = this.ctx.createStereoPanner()

    // Configurazione base
    osc.type = profile.waveform
    osc.frequency.value = this.getStateFrequency(profile.baseFrequency, anima.state)

    // Filtro
    filter.type = 'bandpass'
    filter.frequency.value = profile.baseFrequency * 2
    filter.Q.value = profile.filterQ

    // Panning stereo basato su posizione
    panner.pan.value = (anima.position.x / this.worldWidth) * 2 - 1

    // Inviluppo - molto morbido tipo pad
    const now = this.ctx.currentTime
    const peakVolume = 0.04  // Era 0.1, più soft
    gain.gain.setValueAtTime(0.001, now)  // Evita click iniziale
    gain.gain.exponentialRampToValueAtTime(peakVolume, now + profile.attackTime)
    gain.gain.setValueAtTime(peakVolume * 0.8, now + profile.attackTime + 0.5)  // Piccolo sustain
    gain.gain.exponentialRampToValueAtTime(0.001, now + profile.attackTime + profile.releaseTime)

    // Connetti
    osc.connect(filter)
    filter.connect(gain)
    gain.connect(panner)
    panner.connect(this.reverb)

    // Suona
    osc.start(now)
    osc.stop(now + profile.attackTime + profile.releaseTime + 0.1)

    // Cleanup
    osc.onended = () => {
      osc.disconnect()
      gain.disconnect()
      filter.disconnect()
      panner.disconnect()
    }
  }

  /**
   * Modifica frequenza basata sullo stato
   */
  private getStateFrequency(base: number, state: string): number {
    const stateMultipliers: Record<string, number> = {
      resting: 0.5,
      dreaming: 0.7,
      wandering: 1.0,
      exploring: 1.1,
      socializing: 1.2,
      creating: 1.5,
      fighting: 1.8,
      eating: 0.9,
      dying: 0.3,
    }
    return base * (stateMultipliers[state] || 1.0)
  }

  /**
   * Suona evento speciale (nascita, morte, etc)
   */
  playEvent(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    switch (event.type) {
      case 'birth':
        this.playBirthSound(event)
        break
      case 'death':
        this.playDeathSound(event)
        break
      case 'transcendence':
        this.playTranscendenceSound(event)
        break
      case 'creation':
        this.playCreationSound(event)
        break
      case 'discovery':
        this.playDiscoverySound(event)
        break
      case 'interaction':
        this.playInteractionSound(event)
        break
    }
  }

  private playBirthSound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Suono crescente, luminoso
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'sine'
    const now = this.ctx.currentTime

    osc.frequency.setValueAtTime(200, now)
    osc.frequency.exponentialRampToValueAtTime(800, now + 0.5)

    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.15 * event.intensity, now + 0.1)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8)

    osc.connect(gain)
    gain.connect(this.reverb)

    osc.start(now)
    osc.stop(now + 1)
  }

  private playDeathSound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Suono discendente, triste
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'triangle'
    const now = this.ctx.currentTime

    osc.frequency.setValueAtTime(400, now)
    osc.frequency.exponentialRampToValueAtTime(80, now + 1.5)

    gain.gain.setValueAtTime(0.1 * event.intensity, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2)

    osc.connect(gain)
    gain.connect(this.reverb)

    osc.start(now)
    osc.stop(now + 2.5)
  }

  private playTranscendenceSound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Accordo ascendente con armoniche
    const now = this.ctx.currentTime
    const baseFreq = 220

    for (let i = 0; i < 5; i++) {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(baseFreq * (i + 1), now + i * 0.1)
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (i + 1) * 2, now + i * 0.1 + 2)

      gain.gain.setValueAtTime(0, now + i * 0.1)
      gain.gain.linearRampToValueAtTime(0.08 * event.intensity / (i + 1), now + i * 0.1 + 0.2)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 3)

      osc.connect(gain)
      gain.connect(this.reverb)

      osc.start(now + i * 0.1)
      osc.stop(now + i * 0.1 + 3.5)
    }
  }

  private playCreationSound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Suono scintillante
    const now = this.ctx.currentTime

    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()

      osc.type = 'sine'
      osc.frequency.value = 800 + Math.random() * 800

      gain.gain.setValueAtTime(0, now + i * 0.15)
      gain.gain.linearRampToValueAtTime(0.05 * event.intensity, now + i * 0.15 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.3)

      osc.connect(gain)
      gain.connect(this.reverb)

      osc.start(now + i * 0.15)
      osc.stop(now + i * 0.15 + 0.5)
    }
  }

  private playDiscoverySound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Due note ascendenti
    const now = this.ctx.currentTime
    const notes = [440, 554.37] // A4 e C#5 (terza maggiore)

    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()

      osc.type = 'triangle'
      osc.frequency.value = freq

      gain.gain.setValueAtTime(0, now + i * 0.15)
      gain.gain.linearRampToValueAtTime(0.08 * event.intensity, now + i * 0.15 + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.15 + 0.4)

      osc.connect(gain)
      gain.connect(this.reverb!)

      osc.start(now + i * 0.15)
      osc.stop(now + i * 0.15 + 0.6)
    })
  }

  private playInteractionSound(event: AudioEvent) {
    if (!this.ctx || !this.reverb) return

    // Breve suono di interazione
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()

    osc.type = 'sine'
    const now = this.ctx.currentTime

    osc.frequency.setValueAtTime(300 + Math.random() * 200, now)
    osc.frequency.setValueAtTime(400 + Math.random() * 200, now + 0.05)

    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(0.06 * event.intensity, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)

    osc.connect(gain)
    gain.connect(this.reverb)

    osc.start(now)
    osc.stop(now + 0.3)
  }

  /**
   * Imposta volume master
   */
  setVolume(volume: number) {
    if (this.masterGain) {
      this.masterGain.gain.value = Math.max(0, Math.min(1, volume))
    }
  }

  /**
   * Ferma tutto l'audio
   */
  stop() {
    this.isPlaying = false

    if (this.ambientOsc) {
      this.ambientOsc.stop()
      this.ambientOsc.disconnect()
      this.ambientOsc = null
    }

    if (this.ambientGain) {
      this.ambientGain.disconnect()
      this.ambientGain = null
    }

    // Ferma tutti gli oscillatori delle Animae
    this.animaOscillators.forEach((osc) => {
      osc.stop()
      osc.disconnect()
    })
    this.animaOscillators.clear()
    this.animaGains.clear()

    console.log('[EmergentAudio] Audio stopped')
  }

  /**
   * Cleanup completo
   */
  dispose() {
    this.stop()

    if (this.ctx) {
      this.ctx.close()
      this.ctx = null
    }

    this.masterGain = null
    this.compressor = null
    this.reverb = null
    this.profiles.clear()
  }

  /**
   * Hash semplice per consistenza
   */
  private hashString(str: string): number {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = (hash << 5) - hash + char
      hash = hash & hash
    }
    return Math.abs(hash)
  }

  /**
   * Verifica se l'audio è attivo
   */
  get isActive(): boolean {
    return this.isPlaying && this.ctx?.state === 'running'
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let audioInstance: EmergentAudio | null = null

export function getEmergentAudio(): EmergentAudio {
  if (!audioInstance) {
    audioInstance = new EmergentAudio()
  }
  return audioInstance
}

export default EmergentAudio
