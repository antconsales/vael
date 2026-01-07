/**
 * VAEL - Sound Engine
 *
 * Sistema di sintesi sonora proceduale per le Animae.
 * Usa Web Audio API per generare suoni unici basati sulla Neural Network.
 *
 * Ogni Anima ha una "voce" unica derivata dai pesi della sua rete neurale.
 * I suoni evolvono con le generazioni: da semplici pulsazioni a "parole".
 */

import { Voice, SoundType, SoundEmission, Brain, AnimaId, Vector2D, GlyphMeaning } from '../types'
import { generateId } from './utils'

// ============================================================================
// AUDIO CONTEXT MANAGEMENT
// ============================================================================

let audioContext: AudioContext | null = null
let masterGain: GainNode | null = null
let isInitialized = false

/**
 * Inizializza l'AudioContext.
 * DEVE essere chiamato dopo un'interazione utente (click).
 */
export function initAudioContext(): boolean {
  // Skip on server-side (no window object)
  if (typeof window === 'undefined') return false

  if (isInitialized && audioContext) return true

  try {
    audioContext = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    masterGain = audioContext.createGain()
    masterGain.gain.value = 0.3 // Volume master
    masterGain.connect(audioContext.destination)
    isInitialized = true
    console.log('[SoundEngine] Audio context inizializzato')
    return true
  } catch (e) {
    console.error('[SoundEngine] Errore inizializzazione audio:', e)
    return false
  }
}

/**
 * Resume audio context (necessario dopo standby browser)
 */
export async function resumeAudio(): Promise<void> {
  if (audioContext?.state === 'suspended') {
    await audioContext.resume()
  }
}

/**
 * Imposta volume master (0-1)
 */
export function setMasterVolume(volume: number): void {
  if (masterGain) {
    masterGain.gain.value = Math.max(0, Math.min(1, volume))
  }
}

/**
 * Chiudi audio context
 */
export function closeAudio(): void {
  if (audioContext) {
    audioContext.close()
    audioContext = null
    masterGain = null
    isInitialized = false
  }
}

// ============================================================================
// VOICE GENERATION FROM NEURAL NETWORK
// ============================================================================

/**
 * Genera una Voice unica dalla Neural Network dell'Anima.
 * I pesi della rete determinano il timbro vocale.
 */
export function generateVoiceFromBrain(brain: Brain): Voice {
  const nn = brain.neuralNetwork

  if (!nn) {
    // Fallback: voce "base" senza rete neurale
    return {
      baseFrequency: 220,
      harmonics: [[2, 0.5], [3, 0.3], [4, 0.2]],
      frequencyModulation: 0.1,
      amplitudeModulation: 0.1,
      attackSpeed: 0.5,
      decaySpeed: 0.5,
      roughness: 0.1,
      warmth: 0.5,
    }
  }

  // Estrai statistiche dai pesi per determinare la voce
  const allWeights: number[] = []
  for (const row of nn.weightsInputHidden) {
    allWeights.push(...row)
  }
  for (const row of nn.weightsHiddenOutput) {
    allWeights.push(...row)
  }

  // Statistiche
  const mean = allWeights.reduce((a, b) => a + b, 0) / allWeights.length
  const variance = allWeights.reduce((sum, w) => sum + Math.pow(w - mean, 2), 0) / allWeights.length
  const stdDev = Math.sqrt(variance)

  // Somma bias per caratteristiche aggiuntive
  const biasSum = nn.biasHidden.reduce((a, b) => a + b, 0)
  const outputBiasSum = nn.biasOutput.reduce((a, b) => a + b, 0)

  // === FREQUENZA BASE ===
  // Range: 200-600 Hz (frequenze più dolci e armoniose)
  // Evita i bassi troppo profondi e gli acuti stridenti
  const baseFrequency = 200 + (sigmoid(stdDev * 3) * 400)

  // === ARMONICHE (timbro) ===
  // Le prime 6 armoniche, ampiezze determinate da sezioni diverse della rete
  const harmonics: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    const ratio = i + 2 // 2, 3, 4, 5, 6, 7
    // Amplitude dalla sezione corrispondente dei pesi
    const sectionStart = Math.floor((i / 6) * allWeights.length)
    const sectionEnd = Math.floor(((i + 1) / 6) * allWeights.length)
    const sectionMean = allWeights.slice(sectionStart, sectionEnd).reduce((a, b) => a + Math.abs(b), 0) / (sectionEnd - sectionStart)
    const amplitude = sigmoid(sectionMean * 2) * 0.5
    if (amplitude > 0.05) {
      harmonics.push([ratio, amplitude])
    }
  }

  // Assicura almeno 2 armoniche
  if (harmonics.length < 2) {
    harmonics.push([2, 0.4], [3, 0.2])
  }

  // === MODULAZIONE ===
  // Modulazione ridotta per suoni più puri e armonici
  const frequencyModulation = sigmoid(Math.abs(biasSum) * 0.3) * 0.15  // Max 15% (era 30%)
  const amplitudeModulation = sigmoid(Math.abs(outputBiasSum) * 0.3) * 0.1  // Max 10% (era 20%)

  // === ENVELOPE ===
  // Attacco veloce = rete "reattiva", decadimento lungo = rete "stabile"
  const attackSpeed = 0.1 + sigmoid(mean + 0.5) * 0.8
  const decaySpeed = 0.2 + sigmoid(-mean + 0.5) * 0.6

  // === CARATTERE ===
  // Roughness dalla dispersione dei pesi - inizialmente molto bassa per suoni delicati
  // Evolve con le generazioni (stdDev aumenta con mutazioni)
  const roughness = Math.min(0.15, stdDev * 0.2)  // Max 0.15 (era 0.5), più dolce

  // Warmth dal bias medio - bias verso suoni caldi (più sinusoidi pure)
  // Range 0.6-0.95 invece di 0-1, favorisce toni morbidi
  const rawWarmth = sigmoid(biasSum / nn.biasHidden.length + 0.5)
  const warmth = 0.6 + rawWarmth * 0.35  // Sempre abbastanza caldo

  return {
    baseFrequency,
    harmonics,
    frequencyModulation,
    amplitudeModulation,
    attackSpeed,
    decaySpeed,
    roughness,
    warmth,
  }
}

/**
 * Eredita voce con mutazioni
 */
export function inheritVoice(parentVoice: Voice, otherParentVoice?: Voice, mutationRate: number = 0.15): Voice {
  const mutate = (v: number, range: number = 0.2) => {
    const mutation = (Math.random() - 0.5) * 2 * range * mutationRate
    return Math.max(0, Math.min(1, v + mutation))
  }

  const base = otherParentVoice
    ? {
        baseFrequency: (parentVoice.baseFrequency + otherParentVoice.baseFrequency) / 2,
        frequencyModulation: (parentVoice.frequencyModulation + otherParentVoice.frequencyModulation) / 2,
        amplitudeModulation: (parentVoice.amplitudeModulation + otherParentVoice.amplitudeModulation) / 2,
        attackSpeed: (parentVoice.attackSpeed + otherParentVoice.attackSpeed) / 2,
        decaySpeed: (parentVoice.decaySpeed + otherParentVoice.decaySpeed) / 2,
        roughness: (parentVoice.roughness + otherParentVoice.roughness) / 2,
        warmth: (parentVoice.warmth + otherParentVoice.warmth) / 2,
      }
    : { ...parentVoice }

  // Muta frequenza base (±50 Hz)
  const freqMutation = (Math.random() - 0.5) * 100 * mutationRate
  const newBaseFrequency = Math.max(80, Math.min(800, base.baseFrequency + freqMutation))

  // Eredita armoniche con possibile mutazione
  const newHarmonics: [number, number][] = parentVoice.harmonics.map(([ratio, amp]) => {
    const newAmp = mutate(amp, 0.3)
    return [ratio, newAmp] as [number, number]
  })

  // Piccola chance di nuova armonica
  if (Math.random() < mutationRate * 0.5 && newHarmonics.length < 8) {
    const newRatio = Math.floor(Math.random() * 6) + 2
    if (!newHarmonics.some(([r]) => r === newRatio)) {
      newHarmonics.push([newRatio, Math.random() * 0.3])
    }
  }

  return {
    baseFrequency: newBaseFrequency,
    harmonics: newHarmonics,
    frequencyModulation: mutate(base.frequencyModulation),
    amplitudeModulation: mutate(base.amplitudeModulation),
    attackSpeed: mutate(base.attackSpeed),
    decaySpeed: mutate(base.decaySpeed),
    roughness: mutate(base.roughness),
    warmth: mutate(base.warmth),
  }
}

// ============================================================================
// SOUND SYNTHESIS
// ============================================================================

/**
 * Determina il tipo di suono disponibile per una generazione
 */
export function getAvailableSoundType(generation: number): SoundType {
  if (generation === 0) return 'pulse'
  if (generation === 1) return 'chirp'
  if (generation === 2) return 'tone'
  if (generation === 3) return 'warble'
  if (generation <= 5) return 'call'
  if (generation <= 7) return 'phrase'
  return 'word'
}

/**
 * Riproduce un suono usando Web Audio API
 */
export function playSound(
  voice: Voice,
  soundType: SoundType,
  intensity: number = 0.5,
  duration?: number
): void {
  if (!audioContext || !masterGain) {
    console.warn('[SoundEngine] Audio non inizializzato')
    return
  }

  const now = audioContext.currentTime

  // Durata base dipende dal tipo
  const baseDuration = duration ?? getSoundDuration(soundType)

  // Crea oscillatore principale
  const oscillator = audioContext.createOscillator()
  const gainNode = audioContext.createGain()

  // Tipo d'onda basato su warmth
  if (voice.warmth > 0.7) {
    oscillator.type = 'sine'
  } else if (voice.warmth > 0.4) {
    oscillator.type = 'triangle'
  } else {
    oscillator.type = 'sawtooth'
  }

  oscillator.frequency.value = voice.baseFrequency

  // Connetti
  oscillator.connect(gainNode)
  gainNode.connect(masterGain)

  // === ENVELOPE - Molto più lento per suoni ambient ===
  // Attack lungo: 30-50% della durata
  const attackTime = baseDuration * (0.3 + (1 - voice.attackSpeed) * 0.2)
  // Sustain: 20% della durata
  const sustainTime = baseDuration * 0.2
  // Release: resto della durata
  const releaseTime = baseDuration - attackTime - sustainTime
  // Volume basso per blend con ambiente
  const peakLevel = intensity * 0.15  // Era 1.0, ora 0.15
  const sustainLevel = peakLevel * 0.7

  gainNode.gain.setValueAtTime(0, now)
  gainNode.gain.linearRampToValueAtTime(peakLevel, now + attackTime)
  gainNode.gain.setValueAtTime(sustainLevel, now + attackTime + sustainTime)
  gainNode.gain.exponentialRampToValueAtTime(0.001, now + baseDuration)

  // === MODULAZIONE FREQUENZA ===
  if (voice.frequencyModulation > 0.05) {
    applyFrequencyModulation(oscillator, voice, soundType, now, baseDuration)
  }

  // === ARMONICHE ===
  const harmonicOscillators: OscillatorNode[] = []
  const harmonicGains: GainNode[] = []

  for (const [ratio, amplitude] of voice.harmonics) {
    if (amplitude < 0.05) continue

    const harmOsc = audioContext.createOscillator()
    const harmGain = audioContext.createGain()

    harmOsc.type = oscillator.type
    harmOsc.frequency.value = voice.baseFrequency * ratio

    harmGain.gain.setValueAtTime(0, now)
    harmGain.gain.linearRampToValueAtTime(amplitude * peakLevel, now + attackTime)
    harmGain.gain.setValueAtTime(amplitude * sustainLevel, now + attackTime + sustainTime)
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + baseDuration)

    harmOsc.connect(harmGain)
    harmGain.connect(masterGain)

    harmonicOscillators.push(harmOsc)
    harmonicGains.push(harmGain)

    harmOsc.start(now)
    harmOsc.stop(now + baseDuration + 0.1)
  }

  // === RUMORE (roughness) ===
  // Solo se roughness sufficientemente alta (soglia aumentata per suoni più puliti)
  if (voice.roughness > 0.08) {
    addNoise(voice, intensity * 0.5, now, baseDuration)  // Intensità rumore dimezzata
  }

  // Avvia e ferma
  oscillator.start(now)
  oscillator.stop(now + baseDuration + 0.1)
}

/**
 * Applica modulazione di frequenza per suoni più complessi
 */
function applyFrequencyModulation(
  oscillator: OscillatorNode,
  voice: Voice,
  soundType: SoundType,
  startTime: number,
  duration: number
): void {
  if (!audioContext) return

  const modAmount = voice.frequencyModulation * 50 // ±50 Hz max

  switch (soundType) {
    case 'pulse':
      // Nessuna modulazione per pulse
      break

    case 'chirp':
      // Glide verso l'alto
      oscillator.frequency.setValueAtTime(voice.baseFrequency * 0.8, startTime)
      oscillator.frequency.exponentialRampToValueAtTime(voice.baseFrequency * 1.2, startTime + duration * 0.5)
      break

    case 'tone':
      // Leggero vibrato
      const vibratoFreq = 5
      const lfo = audioContext.createOscillator()
      const lfoGain = audioContext.createGain()
      lfo.frequency.value = vibratoFreq
      lfoGain.gain.value = modAmount
      lfo.connect(lfoGain)
      lfoGain.connect(oscillator.frequency)
      lfo.start(startTime)
      lfo.stop(startTime + duration)
      break

    case 'warble':
      // Modulazione più pronunciata
      oscillator.frequency.setValueAtTime(voice.baseFrequency, startTime)
      const steps = 4
      for (let i = 0; i < steps; i++) {
        const t = startTime + (i / steps) * duration
        const freq = voice.baseFrequency * (1 + Math.sin(i * Math.PI) * 0.1)
        oscillator.frequency.linearRampToValueAtTime(freq, t)
      }
      break

    case 'call':
    case 'phrase':
    case 'word':
      // Pattern complesso
      oscillator.frequency.setValueAtTime(voice.baseFrequency, startTime)
      oscillator.frequency.linearRampToValueAtTime(voice.baseFrequency * 1.1, startTime + duration * 0.2)
      oscillator.frequency.linearRampToValueAtTime(voice.baseFrequency * 0.95, startTime + duration * 0.5)
      oscillator.frequency.linearRampToValueAtTime(voice.baseFrequency * 1.05, startTime + duration * 0.8)
      break
  }
}

/**
 * Aggiunge componente rumore per voci "ruvide"
 */
function addNoise(voice: Voice, intensity: number, startTime: number, duration: number): void {
  if (!audioContext || !masterGain) return

  const bufferSize = audioContext.sampleRate * duration
  const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate)
  const output = noiseBuffer.getChannelData(0)

  // Rumore filtrato
  for (let i = 0; i < bufferSize; i++) {
    output[i] = (Math.random() * 2 - 1) * voice.roughness
  }

  const noise = audioContext.createBufferSource()
  const noiseGain = audioContext.createGain()
  const filter = audioContext.createBiquadFilter()

  noise.buffer = noiseBuffer
  filter.type = 'bandpass'
  filter.frequency.value = voice.baseFrequency
  filter.Q.value = 1

  noiseGain.gain.setValueAtTime(0, startTime)
  noiseGain.gain.linearRampToValueAtTime(intensity * voice.roughness * 0.3, startTime + duration * 0.1)
  noiseGain.gain.linearRampToValueAtTime(0, startTime + duration)

  noise.connect(filter)
  filter.connect(noiseGain)
  noiseGain.connect(masterGain)

  noise.start(startTime)
  noise.stop(startTime + duration)
}

/**
 * Ottiene durata in secondi per tipo di suono
 */
function getSoundDuration(soundType: SoundType): number {
  // Durate MOLTO più lunghe per suoni ambient, non bip
  switch (soundType) {
    case 'pulse': return 2.0      // Era 0.1 - ora 2 secondi
    case 'chirp': return 2.5      // Era 0.15 - ora 2.5 secondi
    case 'tone': return 3.5       // Era 0.3 - ora 3.5 secondi
    case 'warble': return 4.0     // Era 0.4 - ora 4 secondi
    case 'call': return 5.0       // Era 0.6 - ora 5 secondi
    case 'phrase': return 6.0     // Era 0.8 - ora 6 secondi
    case 'word': return 8.0       // Era 1.0 - ora 8 secondi
    default: return 3.0           // Era 0.2 - ora 3 secondi
  }
}

// ============================================================================
// SOUND EMISSION
// ============================================================================

/**
 * Crea un'emissione sonora
 */
export function createSoundEmission(
  emitterId: AnimaId,
  voice: Voice,
  generation: number,
  position: Vector2D,
  tick: number,
  meaning?: GlyphMeaning
): SoundEmission {
  const soundType = getAvailableSoundType(generation)
  const duration = getSoundDuration(soundType) * 1000 // in ms

  // Intensità basata sulla generazione (più esperienza = più potenza)
  const intensity = Math.min(1, 0.3 + generation * 0.1)

  // Raggio di propagazione
  const radius = 50 + generation * 10

  // Pattern ritmico (evolve con le generazioni)
  const rhythmPattern = generateRhythmPattern(soundType, generation)

  return {
    id: generateId(),
    emitterId,
    tick,
    soundType,
    frequency: voice.baseFrequency,
    duration,
    intensity,
    rhythmPattern,
    meaning,
    position: { ...position },
    radius,
  }
}

/**
 * Genera pattern ritmico basato su tipo e generazione
 */
function generateRhythmPattern(soundType: SoundType, generation: number): number[] {
  switch (soundType) {
    case 'pulse':
      return [1] // Singolo impulso

    case 'chirp':
      return [0.5, 0.5] // Due note veloci

    case 'tone':
      return [1] // Nota sostenuta

    case 'warble':
      return [0.3, 0.4, 0.3] // Tre note

    case 'call':
      return [0.2, 0.3, 0.2, 0.3] // Pattern di richiamo

    case 'phrase':
      // Pattern più complesso
      const phraseLen = 3 + Math.floor(generation / 2)
      return Array.from({ length: phraseLen }, () => 0.1 + Math.random() * 0.3)

    case 'word':
      // "Parola" con sillabe
      const syllables = 2 + Math.floor(generation / 3)
      return Array.from({ length: syllables }, () => 0.15 + Math.random() * 0.2)

    default:
      return [1]
  }
}

/**
 * Riproduce un'emissione sonora completa
 */
export function playSoundEmission(emission: SoundEmission, voice: Voice): void {
  if (!audioContext) {
    initAudioContext()
    if (!audioContext) return
  }

  const now = audioContext.currentTime
  let offset = 0

  // Riproduci ogni "sillaba" del pattern ritmico
  for (const relativeDuration of emission.rhythmPattern) {
    const noteDuration = (emission.duration / 1000) * relativeDuration

    setTimeout(() => {
      playSound(voice, emission.soundType, emission.intensity, noteDuration)
    }, offset * 1000)

    offset += noteDuration + 0.05 // piccola pausa tra note
  }
}

// ============================================================================
// UTILITIES
// ============================================================================

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x))
}

/**
 * Verifica se l'audio è inizializzato
 */
export function isAudioInitialized(): boolean {
  return isInitialized && audioContext !== null
}

/**
 * Ottiene lo stato dell'AudioContext
 */
export function getAudioState(): AudioContextState | 'uninitialized' {
  return audioContext?.state ?? 'uninitialized'
}
