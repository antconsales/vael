/**
 * EmergentPhonemes.ts
 *
 * Sistema di fonemi emergenti per VAEL.
 * Gli Anima producono suoni simili a vocali e consonanti controllati dai neuroni NEAT.
 * Col tempo, questi fonemi si combinano in "sillabe" e pattern che emergono come proto-linguaggio.
 *
 * Architettura:
 * - Vocali: formanti (filtri passa-banda su rumore/oscillatori)
 * - Consonanti: noise filtrato + transienti
 * - Prosodia: pitch, durata, intensità controllati dai segnali neurali
 */

// Formant frequencies for vowels (Hz) - based on human vocal tract
// Each vowel has 2-3 formants (F1, F2, F3)
export const VOWEL_FORMANTS = {
  // Open vowels
  'a': { f1: 800, f2: 1200, f3: 2500 },   // "ah" - open, central
  'æ': { f1: 700, f2: 1800, f3: 2500 },   // "ae" - open, front

  // Mid vowels
  'e': { f1: 400, f2: 2200, f3: 2800 },   // "eh" - mid, front
  'ə': { f1: 500, f2: 1500, f3: 2500 },   // schwa - mid, central
  'o': { f1: 450, f2: 800, f3: 2500 },    // "oh" - mid, back

  // Close vowels
  'i': { f1: 270, f2: 2300, f3: 3000 },   // "ee" - close, front
  'u': { f1: 300, f2: 700, f3: 2500 },    // "oo" - close, back
}

// Consonant types with their characteristics
export const CONSONANT_TYPES = {
  // Fricatives (continuous noise)
  's': { type: 'fricative', freq: 6000, bandwidth: 4000, duration: 0.15 },
  'sh': { type: 'fricative', freq: 3500, bandwidth: 2500, duration: 0.15 },
  'f': { type: 'fricative', freq: 8000, bandwidth: 5000, duration: 0.12 },
  'h': { type: 'fricative', freq: 1500, bandwidth: 3000, duration: 0.1 },

  // Plosives (burst + silence)
  'p': { type: 'plosive', freq: 400, burst: 0.02, silence: 0.05 },
  't': { type: 'plosive', freq: 3000, burst: 0.015, silence: 0.04 },
  'k': { type: 'plosive', freq: 1500, burst: 0.025, silence: 0.05 },

  // Nasals (resonant)
  'm': { type: 'nasal', freq: 250, bandwidth: 100, duration: 0.12 },
  'n': { type: 'nasal', freq: 350, bandwidth: 150, duration: 0.1 },

  // Approximants (vowel-like)
  'l': { type: 'approximant', freq: 350, bandwidth: 200, duration: 0.08 },
  'r': { type: 'approximant', freq: 450, bandwidth: 300, duration: 0.08 },
  'w': { type: 'approximant', freq: 300, bandwidth: 100, duration: 0.06 },
  'y': { type: 'approximant', freq: 280, bandwidth: 150, duration: 0.06 },
}

export type VowelType = keyof typeof VOWEL_FORMANTS
export type ConsonantType = keyof typeof CONSONANT_TYPES

// Cached noise buffer to avoid recreating on every consonant synthesis
const noiseBufferCache = new WeakMap<AudioContext, AudioBuffer>()

function getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
  let buffer = noiseBufferCache.get(ctx)
  if (!buffer) {
    const bufferSize = ctx.sampleRate * 0.5
    buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1
    }
    noiseBufferCache.set(ctx, buffer)
  }
  return buffer
}

/**
 * Parametri fonetici derivati dai segnali neurali NEAT
 */
export interface PhoneticParams {
  // Pitch base (Hz) - dalla generazione e hue dell'Anima
  basePitch: number

  // Segnali neurali normalizzati [0-1]
  vowelBlend: number      // signal1: quale vocale (interpolazione)
  consonantProb: number   // signal2: probabilità di consonante
  duration: number        // signal3: durata sillaba
  expressiveness: number  // signal4: variazione/vibrato

  // Contesto
  generation: number
  hue: number
  energy: number
}

/**
 * Una sillaba emergente: opzionale consonante + vocale + opzionale consonante
 */
export interface EmergentSyllable {
  onset?: ConsonantType     // Consonante iniziale (opzionale)
  vowel: VowelType          // Vocale centrale (sempre presente)
  coda?: ConsonantType      // Consonante finale (opzionale)
  duration: number          // Durata totale in secondi
  pitch: number             // Pitch in Hz
  intensity: number         // Volume 0-1
}

/**
 * Genera sillabe emergenti dai parametri neurali
 */
export function generateSyllables(params: PhoneticParams, count: number = 1): EmergentSyllable[] {
  const syllables: EmergentSyllable[] = []
  const vowels = Object.keys(VOWEL_FORMANTS) as VowelType[]
  const consonants = Object.keys(CONSONANT_TYPES) as ConsonantType[]

  for (let i = 0; i < count; i++) {
    // Seleziona vocale basandosi su vowelBlend + variazione
    const vowelIndex = Math.floor(params.vowelBlend * (vowels.length - 0.01) +
                                   (params.expressiveness - 0.5) * 0.5)
    const vowel = vowels[Math.max(0, Math.min(vowelIndex, vowels.length - 1))]

    // Consonante iniziale basata su consonantProb
    let onset: ConsonantType | undefined
    if (params.consonantProb > 0.3) {
      const onsetIndex = Math.floor((params.consonantProb * params.vowelBlend * 10) % consonants.length)
      onset = consonants[onsetIndex]
    }

    // Consonante finale (meno probabile)
    let coda: ConsonantType | undefined
    if (params.consonantProb > 0.6 && params.expressiveness > 0.5) {
      const codaIndex = Math.floor((params.expressiveness * 7) % consonants.length)
      coda = consonants[codaIndex]
    }

    // Pitch varia con generazione e espressività
    const pitchVariation = 1 + (params.expressiveness - 0.5) * 0.3
    const pitch = params.basePitch * pitchVariation * (1 + i * 0.05)

    // Durata dalla neural signal
    const duration = 0.2 + params.duration * 0.6  // 0.2 - 0.8 secondi

    syllables.push({
      onset,
      vowel,
      coda,
      duration,
      pitch,
      intensity: 0.3 + params.energy * 0.4  // 0.3 - 0.7
    })
  }

  return syllables
}

/**
 * Sintetizza una vocale usando formanti
 */
export function synthesizeVowel(
  ctx: AudioContext,
  destination: AudioNode,
  vowel: VowelType,
  pitch: number,
  duration: number,
  intensity: number,
  startTime: number
): { nodes: AudioNode[], endTime: number } {
  const formants = VOWEL_FORMANTS[vowel]
  const nodes: AudioNode[] = []

  // Sorgente: oscillatore con armoniche (più ricco di sine pura)
  const fundamental = ctx.createOscillator()
  fundamental.type = 'sawtooth'  // Ricco di armoniche
  fundamental.frequency.value = pitch

  // Filtro passa-basso per ammorbidire
  const lpf = ctx.createBiquadFilter()
  lpf.type = 'lowpass'
  lpf.frequency.value = 2000
  lpf.Q.value = 0.5

  // Formant filters (passa-banda)
  const f1 = ctx.createBiquadFilter()
  f1.type = 'bandpass'
  f1.frequency.value = formants.f1
  f1.Q.value = 10

  const f2 = ctx.createBiquadFilter()
  f2.type = 'bandpass'
  f2.frequency.value = formants.f2
  f2.Q.value = 12

  const f3 = ctx.createBiquadFilter()
  f3.type = 'bandpass'
  f3.frequency.value = formants.f3
  f3.Q.value = 15

  // Gain nodes per mixare i formanti
  const f1Gain = ctx.createGain()
  const f2Gain = ctx.createGain()
  const f3Gain = ctx.createGain()
  f1Gain.gain.value = 1.0    // F1 dominante
  f2Gain.gain.value = 0.7    // F2 caratterizza la vocale
  f3Gain.gain.value = 0.3    // F3 sottile

  // Master gain con envelope
  const masterGain = ctx.createGain()
  const attackTime = duration * 0.15
  const releaseTime = duration * 0.3

  masterGain.gain.setValueAtTime(0, startTime)
  masterGain.gain.linearRampToValueAtTime(intensity * 0.08, startTime + attackTime)
  masterGain.gain.setValueAtTime(intensity * 0.08, startTime + duration - releaseTime)
  masterGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)

  // Routing
  fundamental.connect(lpf)

  lpf.connect(f1)
  lpf.connect(f2)
  lpf.connect(f3)

  f1.connect(f1Gain)
  f2.connect(f2Gain)
  f3.connect(f3Gain)

  f1Gain.connect(masterGain)
  f2Gain.connect(masterGain)
  f3Gain.connect(masterGain)

  masterGain.connect(destination)

  // Start/stop
  fundamental.start(startTime)
  fundamental.stop(startTime + duration + 0.1)

  nodes.push(fundamental, lpf, f1, f2, f3, f1Gain, f2Gain, f3Gain, masterGain)

  return { nodes, endTime: startTime + duration }
}

/**
 * Sintetizza una consonante
 */
export function synthesizeConsonant(
  ctx: AudioContext,
  destination: AudioNode,
  consonant: ConsonantType,
  intensity: number,
  startTime: number
): { nodes: AudioNode[], endTime: number } {
  const spec = CONSONANT_TYPES[consonant]
  const nodes: AudioNode[] = []
  let endTime = startTime

  if (spec.type === 'fricative' || spec.type === 'nasal' || spec.type === 'approximant') {
    // Noise-based consonants (reuse cached buffer)
    const noiseBuffer = getOrCreateNoiseBuffer(ctx)

    const noise = ctx.createBufferSource()
    noise.buffer = noiseBuffer

    // Filter the noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 'freq' in spec ? spec.freq : 1000
    filter.Q.value = ('bandwidth' in spec && spec.bandwidth) ? 1000 / spec.bandwidth : 5

    const gain = ctx.createGain()
    const duration = 'duration' in spec ? spec.duration : 0.1

    gain.gain.setValueAtTime(0, startTime)
    gain.gain.linearRampToValueAtTime(intensity * 0.03, startTime + 0.01)
    gain.gain.setValueAtTime(intensity * 0.03, startTime + duration - 0.02)
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)

    noise.connect(filter)
    filter.connect(gain)
    gain.connect(destination)

    noise.start(startTime)
    noise.stop(startTime + duration + 0.05)

    nodes.push(noise, filter, gain)
    endTime = startTime + duration

  } else if (spec.type === 'plosive') {
    // Burst-based consonants
    const burst = 'burst' in spec ? spec.burst : 0.02

    const osc = ctx.createOscillator()
    osc.type = 'square'
    osc.frequency.value = 'freq' in spec ? spec.freq : 1000

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0, startTime)
    gain.gain.linearRampToValueAtTime(intensity * 0.05, startTime + 0.005)
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + burst)

    osc.connect(gain)
    gain.connect(destination)

    osc.start(startTime)
    osc.stop(startTime + burst + 0.01)

    nodes.push(osc, gain)
    endTime = startTime + burst + ('silence' in spec ? spec.silence : 0.03)
  }

  return { nodes, endTime }
}

/**
 * Sintetizza una sillaba completa (consonante + vocale + consonante)
 */
export function synthesizeSyllable(
  ctx: AudioContext,
  destination: AudioNode,
  syllable: EmergentSyllable,
  startTime: number
): { nodes: AudioNode[], endTime: number } {
  const allNodes: AudioNode[] = []
  let currentTime = startTime

  // Consonante iniziale (onset)
  if (syllable.onset) {
    const { nodes, endTime } = synthesizeConsonant(
      ctx, destination, syllable.onset, syllable.intensity, currentTime
    )
    allNodes.push(...nodes)
    currentTime = endTime
  }

  // Vocale centrale
  const vowelDuration = syllable.duration * (syllable.onset ? 0.7 : 0.85)
  const { nodes: vowelNodes, endTime: vowelEnd } = synthesizeVowel(
    ctx, destination, syllable.vowel, syllable.pitch, vowelDuration, syllable.intensity, currentTime
  )
  allNodes.push(...vowelNodes)
  currentTime = vowelEnd

  // Consonante finale (coda)
  if (syllable.coda) {
    const { nodes, endTime } = synthesizeConsonant(
      ctx, destination, syllable.coda, syllable.intensity * 0.7, currentTime
    )
    allNodes.push(...nodes)
    currentTime = endTime
  }

  return { nodes: allNodes, endTime: currentTime }
}

/**
 * Sintetizza una sequenza di sillabe (una "parola" emergente)
 */
export function synthesizeUtterance(
  ctx: AudioContext,
  destination: AudioNode,
  syllables: EmergentSyllable[],
  startTime: number,
  gapBetweenSyllables: number = 0.05
): { nodes: AudioNode[], endTime: number } {
  const allNodes: AudioNode[] = []
  let currentTime = startTime

  for (const syllable of syllables) {
    const { nodes, endTime } = synthesizeSyllable(ctx, destination, syllable, currentTime)
    allNodes.push(...nodes)
    currentTime = endTime + gapBetweenSyllables
  }

  return { nodes: allNodes, endTime: currentTime }
}

/**
 * Mappa i segnali NEAT ai parametri fonetici
 */
export function mapNEATToPhonetics(
  signals: { signal1: number; signal2: number; signal3: number; signal4: number },
  generation: number,
  hue: number,
  energy: number
): PhoneticParams {
  // Normalizza segnali da [-1,1] a [0,1]
  const s1 = (signals.signal1 + 1) / 2
  const s2 = (signals.signal2 + 1) / 2
  const s3 = (signals.signal3 + 1) / 2
  const s4 = (signals.signal4 + 1) / 2

  // Base pitch dipende da generazione (più vecchi = più profondi)
  // e hue (colore = "voce" unica)
  const generationFactor = Math.max(0.7, 1 - generation * 0.02)  // Gen alte = pitch più basso
  const hueFactor = 0.9 + (hue / 360) * 0.2  // Hue aggiunge variazione
  const basePitch = 180 * generationFactor * hueFactor  // ~120-200 Hz range

  return {
    basePitch,
    vowelBlend: s1,
    consonantProb: s2,
    duration: s3,
    expressiveness: s4,
    generation,
    hue,
    energy: Math.max(0, Math.min(1, energy / 100))
  }
}
