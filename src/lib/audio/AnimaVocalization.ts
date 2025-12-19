/**
 * VAEL - Anima Vocalization System
 *
 * Sistema di vocalizzazione evolutiva per le Animae.
 * I suoni NON sono programmati - emergono dalla rete neurale NEAT!
 *
 * Ogni Anima ha 4 output neurali per i segnali:
 *   signal_1 → pitch/frequenza
 *   signal_2 → durata
 *   signal_3 → intensità/volume
 *   signal_4 → modulazione/vibrato
 *
 * Col tempo, attraverso selezione naturale, le Animae che producono
 * suoni "utili" (attirano partner, avvisano di pericolo) avranno
 * più discendenti → linguaggio emergente!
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
  frequency: number    // Hz (50-200 range, ambient)
  duration: number     // seconds (0.5-4)
  volume: number       // 0-0.03 (very soft, ambient)
  modulation: number   // LFO rate 0-2 Hz
  shouldVocalize: boolean  // Solo se segnali abbastanza forti
}

export interface AnimaVoice {
  animaId: string
  position: { x: number; y: number }
  hue: number
  generation: number
  signals: VocalSignals
}

// ============================================================================
// CONSTANTS - Tuned for ambient, not notifications!
// ============================================================================

// Frequency range - sub-bass to bass (ambient, not notification)
const MIN_FREQ = 55    // A1 - molto basso
const MAX_FREQ = 165   // E3 - ancora basso

// Duration range
const MIN_DURATION = 1.0  // minimo 1 sec (no clicks!)
const MAX_DURATION = 5.0  // massimo 5 sec (pad lungo)

// Volume - MOLTO basso per essere ambient
const MAX_VOLUME = 0.02

// Modulation (vibrato) rate
const MIN_MOD = 0.05   // quasi statico
const MAX_MOD = 0.5    // vibrato lento

// Threshold per decidere se vocalizzare
// LOWERED: was 0.8, now 0.4 to make vocalization more frequent
const VOCALIZE_THRESHOLD = 0.4

// Maximum concurrent voices - INCREASED for richer soundscape
const MAX_CONCURRENT_VOICES = 5

// Cooldown tra vocalizzazioni della stessa Anima (ms) - REDUCED for more activity
const VOCALIZE_COOLDOWN = 2000

// ============================================================================
// SIGNAL TO AUDIO MAPPING
// ============================================================================

/**
 * Converte i segnali neurali in parametri audio.
 * I segnali sono output raw dalla rete NEAT (-1 a 1, normalizzati a 0-1).
 */
export function mapSignalsToAudio(signals: VocalSignals): VocalOutput {
  // Normalizza segnali a 0-1 (potrebbero venire da tanh quindi -1 a 1)
  const s1 = Math.max(0, Math.min(1, (signals.signal1 + 1) / 2))
  const s2 = Math.max(0, Math.min(1, (signals.signal2 + 1) / 2))
  const s3 = Math.max(0, Math.min(1, (signals.signal3 + 1) / 2))
  const s4 = Math.max(0, Math.min(1, (signals.signal4 + 1) / 2))

  // Calcola se deve vocalizzare
  const signalStrength = s1 + s2 + s3 + s4
  const shouldVocalize = signalStrength > VOCALIZE_THRESHOLD

  // Mappa a parametri audio
  // Usiamo curve non-lineari per più espressività
  return {
    frequency: MIN_FREQ + (MAX_FREQ - MIN_FREQ) * s1,
    duration: MIN_DURATION + (MAX_DURATION - MIN_DURATION) * s2 * s2, // quadratic per durate più lunghe
    volume: MAX_VOLUME * s3 * signalStrength / 4, // scala con forza totale segnale
    modulation: MIN_MOD + (MAX_MOD - MIN_MOD) * s4,
    shouldVocalize,
  }
}

// ============================================================================
// VOCALIZATION MANAGER
// ============================================================================

/**
 * Gestisce le vocalizzazioni delle Animae.
 * Tiene traccia di chi sta vocalizzando per evitare sovrapposizioni.
 */
class VocalizationManager {
  private activeVoices = 0
  private lastVocalization = new Map<string, number>()

  /**
   * Controlla se un'Anima può vocalizzare.
   */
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

  /**
   * Registra inizio vocalizzazione.
   */
  startVocalization(animaId: string, duration: number) {
    this.activeVoices++
    this.lastVocalization.set(animaId, Date.now())

    // Decrementa dopo la durata
    setTimeout(() => {
      this.activeVoices = Math.max(0, this.activeVoices - 1)
    }, duration * 1000 + 500) // +500ms buffer
  }

  /**
   * Reset manager (per cleanup).
   */
  reset() {
    this.activeVoices = 0
    this.lastVocalization.clear()
  }
}

// Singleton
export const vocalizationManager = new VocalizationManager()

// ============================================================================
// EVOLVED VOICE SYNTHESIS
// ============================================================================

/**
 * Crea un suono unico per un'Anima basato sui suoi segnali neurali.
 * Il suono è completamente emergente dalla rete NEAT!
 */
export function synthesizeAnimaVoice(
  ctx: AudioContext,
  destination: AudioNode,
  voice: AnimaVoice
): void {
  // Mappa segnali a parametri audio
  const params = mapSignalsToAudio(voice.signals)

  // Non vocalizzare se segnali troppo deboli
  if (!params.shouldVocalize) {
    return
  }

  // Check cooldown e limiti
  if (!vocalizationManager.canVocalize(voice.animaId)) {
    return
  }

  vocalizationManager.startVocalization(voice.animaId, params.duration)

  const now = ctx.currentTime

  // === OSCILLATORE PRINCIPALE ===
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  // Tipo onda basato su generazione (evoluzione timbrica)
  // Generazioni più vecchie → suoni più complessi
  if (voice.generation > 20) {
    osc.type = 'triangle'
  } else if (voice.generation > 10) {
    // Mix con armoniche (simulato con frequenza)
    osc.type = 'sine'
  } else {
    osc.type = 'sine'
  }

  // Frequenza base + micro-detuning basato su hue (identità)
  const hueDetune = (voice.hue / 360) * 10 - 5 // ±5 Hz
  osc.frequency.value = params.frequency + hueDetune

  // === LFO PER MODULAZIONE (vibrato evoluto) ===
  if (params.modulation > 0.1) {
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()

    lfo.type = 'sine'
    lfo.frequency.value = params.modulation
    lfoGain.gain.value = params.frequency * 0.02 // 2% frequency modulation

    lfo.connect(lfoGain)
    lfoGain.connect(osc.frequency)
    lfo.start(now)
    lfo.stop(now + params.duration + 1)
  }

  // === ENVELOPE (fade in/out lentissimi per ambient) ===
  const attackTime = params.duration * 0.3  // 30% attack
  const releaseTime = params.duration * 0.5 // 50% release
  const sustainTime = params.duration * 0.2 // 20% sustain

  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(params.volume, now + attackTime)
  gain.gain.setValueAtTime(params.volume, now + attackTime + sustainTime)
  gain.gain.exponentialRampToValueAtTime(0.001, now + params.duration)

  // === SPATIAL PANNING (posizione nel mondo) ===
  // Semplice: x < 40 = sinistra, x > 40 = destra
  // Per ora skip panning per semplicità

  // === CONNECT & PLAY ===
  osc.connect(gain)
  gain.connect(destination)

  osc.start(now)
  osc.stop(now + params.duration + 0.5)
}

// ============================================================================
// BATCH PROCESSING
// ============================================================================

/**
 * Processa un batch di Animae e le fa vocalizzare se i segnali sono forti.
 * Chiamato dal simulation loop.
 */
export function processAnimaeVocalizations(
  ctx: AudioContext,
  destination: AudioNode,
  animae: AnimaVoice[]
): number {
  let vocalized = 0

  // Processa solo le prime N animae con segnali più forti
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
// DEBUG/VISUALIZATION
// ============================================================================

/**
 * Descrizione testuale della voce evoluta (per debug/UI).
 */
export function describeVoice(signals: VocalSignals): string {
  const params = mapSignalsToAudio(signals)

  if (!params.shouldVocalize) {
    return 'Silenzio'
  }

  const pitchDesc = params.frequency < 80 ? 'basso profondo'
    : params.frequency < 120 ? 'basso'
    : 'medio-basso'

  const durationDesc = params.duration < 2 ? 'breve'
    : params.duration < 3.5 ? 'medio'
    : 'lungo'

  const modDesc = params.modulation < 0.15 ? 'statico'
    : params.modulation < 0.3 ? 'leggero vibrato'
    : 'vibrato'

  return `${pitchDesc}, ${durationDesc}, ${modDesc}`
}

export default {
  mapSignalsToAudio,
  synthesizeAnimaVoice,
  processAnimaeVocalizations,
  describeVoice,
  vocalizationManager,
}
