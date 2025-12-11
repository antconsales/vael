/**
 * VAEL - World Resonance System
 *
 * Il mondo ha una frequenza che pulsa, evolve e risuona con tutto l'ecosistema.
 * Non è solo audio di sottofondo - è parte integrante della simulazione.
 *
 * La frequenza del mondo dipende da:
 * - Ciclo giorno/notte
 * - Popolazione e densità
 * - Eventi (nascite, morti, conflitti)
 * - Meteo
 * - Armonia/disarmonia collettiva
 * - Era evolutiva
 */

import type { CyclePhase, Season, WeatherType, Anima } from '../types'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Stato della risonanza mondiale
 */
export interface WorldResonanceState {
  /** Frequenza base del mondo (Hz) */
  baseFrequency: number
  /** Armoniche attive [ratio, amplitude][] */
  harmonics: [number, number][]
  /** Volume globale (0-1) */
  volume: number
  /** Riverbero/eco (0-1) */
  reverb: number
  /** Dissonanza (0 = armonia perfetta, 1 = caos totale) */
  dissonance: number
  /** Densità sonora (quanti layer) */
  density: number
  /** Mood corrente */
  mood: ResonanceMood
  /** Eventi sonori recenti */
  recentEvents: SonicEvent[]
  /** Ultimo tick */
  lastTick: number
}

export type ResonanceMood =
  | 'peaceful'     // Armonia, poca attività
  | 'vibrant'      // Molta attività positiva
  | 'tense'        // Conflitti in corso
  | 'mysterious'   // Notte profonda, depths
  | 'triumphant'   // Nascite, traguardi
  | 'mournful'     // Molte morti
  | 'chaotic'      // Tempeste, eventi estremi

export interface SonicEvent {
  type: 'birth' | 'death' | 'bond' | 'conflict' | 'creation' | 'weather' | 'era_change'
  intensity: number
  frequency: number
  timestamp: number
}

/**
 * Parametri del mondo per calcolare risonanza
 */
export interface WorldResonanceInput {
  tick: number
  cycle: CyclePhase
  season: Season
  era: number
  population: number
  maxPopulation: number
  animae: Anima[]
  activeWeather: WeatherType[]
  recentBirths: number
  recentDeaths: number
  recentConflicts: number
  averageEnergy: number
  averageHarmony: number  // 0-1, quanto le animae sono in armonia
}

// ============================================================================
// CONSTANTS
// ============================================================================

/** Frequenze base per ciclo */
const CYCLE_FREQUENCIES: Record<CyclePhase, number> = {
  dawn: 196,    // Sol2 - risveglio
  day: 261.63,  // Do3 - attività
  dusk: 220,    // La2 - tramonto
  night: 146.83, // Re2 - quiete notturna
}

/** Modificatori stagionali */
const SEASON_MODIFIERS: Record<Season, { freqMult: number; harmonic: [number, number] }> = {
  growth: { freqMult: 1.05, harmonic: [3, 0.4] },   // Più brillante
  peak: { freqMult: 1.1, harmonic: [5, 0.3] },      // Pieno
  harvest: { freqMult: 0.95, harmonic: [4, 0.35] }, // Ricco
  dormant: { freqMult: 0.85, harmonic: [2, 0.5] },  // Profondo
}

/** Impatto meteo sulla frequenza */
const WEATHER_IMPACT: Partial<Record<WeatherType, { freqShift: number; dissonance: number }>> = {
  wind: { freqShift: 20, dissonance: 0.1 },
  rain: { freqShift: -10, dissonance: 0.05 },
  gravityStorm: { freqShift: -50, dissonance: 0.6 },
  timeRipple: { freqShift: 100, dissonance: 0.4 },
  voidBreeze: { freqShift: -80, dissonance: 0.3 },
  crystalShower: { freqShift: 60, dissonance: 0.1 },
  dreamFog: { freqShift: -30, dissonance: 0.2 },
  quantumFlicker: { freqShift: 0, dissonance: 0.8 },
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato di risonanza iniziale
 */
export function createWorldResonanceState(): WorldResonanceState {
  return {
    baseFrequency: 220, // La2
    harmonics: [[2, 0.5], [3, 0.3], [5, 0.2]],
    volume: 0.5,
    reverb: 0.3,
    dissonance: 0,
    density: 3,
    mood: 'peaceful',
    recentEvents: [],
    lastTick: 0,
  }
}

// ============================================================================
// RESONANCE CALCULATION
// ============================================================================

/**
 * Aggiorna la risonanza del mondo
 */
export function updateWorldResonance(
  state: WorldResonanceState,
  input: WorldResonanceInput
): WorldResonanceState {
  const {
    tick,
    cycle,
    season,
    era,
    population,
    maxPopulation,
    animae,
    activeWeather,
    recentBirths,
    recentDeaths,
    recentConflicts,
    averageEnergy,
    averageHarmony,
  } = input

  // === FREQUENZA BASE ===
  let baseFrequency = CYCLE_FREQUENCIES[cycle]

  // Modifica stagionale
  const seasonMod = SEASON_MODIFIERS[season]
  baseFrequency *= seasonMod.freqMult

  // Era aumenta lentamente la frequenza (evoluzione)
  baseFrequency *= 1 + (era * 0.02)

  // Popolazione influenza (più animae = più complesso)
  const populationRatio = population / maxPopulation
  baseFrequency *= 1 + (populationRatio * 0.1)

  // === ARMONICHE ===
  const harmonics: [number, number][] = [
    [2, 0.4],  // Ottava
    seasonMod.harmonic,
  ]

  // Aggiungi armoniche basate su popolazione
  if (population > 20) harmonics.push([3, 0.25])
  if (population > 50) harmonics.push([5, 0.15])
  if (population > 100) harmonics.push([7, 0.1])

  // Armoniche dalle ere
  if (era > 1) harmonics.push([4, 0.2 * Math.min(era / 5, 1)])

  // === DISSONANZA ===
  let dissonance = 0

  // Conflitti aumentano dissonanza
  dissonance += Math.min(0.4, recentConflicts * 0.1)

  // Meteo
  for (const weather of activeWeather) {
    const impact = WEATHER_IMPACT[weather]
    if (impact) {
      baseFrequency += impact.freqShift
      dissonance += impact.dissonance
    }
  }

  // Bassa armonia = più dissonanza
  dissonance += (1 - averageHarmony) * 0.3

  // Bassa energia media = più dissonanza
  if (averageEnergy < 30) {
    dissonance += 0.2
  }

  // Clamp dissonanza
  dissonance = Math.max(0, Math.min(1, dissonance))

  // === VOLUME ===
  let volume = 0.4

  // Più attività = più volume
  volume += populationRatio * 0.2

  // Eventi recenti aumentano volume
  const totalEvents = recentBirths + recentDeaths + recentConflicts
  volume += Math.min(0.3, totalEvents * 0.05)

  // Notte = volume più basso
  if (cycle === 'night') volume *= 0.7

  volume = Math.max(0.1, Math.min(1, volume))

  // === REVERB ===
  let reverb = 0.3

  // Notte = più riverbero (più spazio)
  if (cycle === 'night') reverb += 0.3
  if (cycle === 'dusk') reverb += 0.15

  // Bassa popolazione = più riverbero (vuoto)
  reverb += (1 - populationRatio) * 0.2

  // Profondità/mistero
  if (activeWeather.includes('dreamFog') || activeWeather.includes('voidBreeze')) {
    reverb += 0.3
  }

  reverb = Math.max(0, Math.min(1, reverb))

  // === DENSITÀ ===
  let density = 2

  // Popolazione aumenta densità
  density += Math.floor(populationRatio * 5)

  // Eventi aggiungono layer
  if (recentBirths > 0) density++
  if (recentDeaths > 0) density++
  if (recentConflicts > 0) density++

  // Meteo aggiunge layer
  density += activeWeather.length

  density = Math.min(10, density)

  // === MOOD ===
  let mood: ResonanceMood = 'peaceful'

  if (dissonance > 0.6) {
    mood = 'chaotic'
  } else if (recentConflicts > 3) {
    mood = 'tense'
  } else if (recentDeaths > recentBirths * 2) {
    mood = 'mournful'
  } else if (recentBirths > 5) {
    mood = 'triumphant'
  } else if (cycle === 'night' || activeWeather.includes('dreamFog')) {
    mood = 'mysterious'
  } else if (populationRatio > 0.5 && averageHarmony > 0.6) {
    mood = 'vibrant'
  }

  // === EVENTI SONICI ===
  const newEvents: SonicEvent[] = []
  const now = Date.now()

  // Nascite = note alte, gioiose
  for (let i = 0; i < recentBirths; i++) {
    newEvents.push({
      type: 'birth',
      intensity: 0.7,
      frequency: baseFrequency * 2 + Math.random() * 100,
      timestamp: now,
    })
  }

  // Morti = note basse, lunghe
  for (let i = 0; i < recentDeaths; i++) {
    newEvents.push({
      type: 'death',
      intensity: 0.5,
      frequency: baseFrequency * 0.5 - Math.random() * 50,
      timestamp: now,
    })
  }

  // Conflitti = dissonanze
  for (let i = 0; i < recentConflicts; i++) {
    newEvents.push({
      type: 'conflict',
      intensity: 0.8,
      frequency: baseFrequency * (1 + Math.random() * 0.5),
      timestamp: now,
    })
  }

  // Mantieni solo eventi recenti (ultimi 5 secondi)
  const recentEvents = [...state.recentEvents, ...newEvents]
    .filter(e => now - e.timestamp < 5000)
    .slice(-20)

  return {
    baseFrequency,
    harmonics,
    volume,
    reverb,
    dissonance,
    density,
    mood,
    recentEvents,
    lastTick: tick,
  }
}

// ============================================================================
// SONIC SIGNATURE
// ============================================================================

/**
 * Genera la "firma sonora" del mondo per un dato momento.
 * Usata per generare l'audio effettivo.
 */
export interface SonicSignature {
  frequencies: number[]
  amplitudes: number[]
  waveforms: ('sine' | 'triangle' | 'sawtooth' | 'square')[]
  modulations: { rate: number; depth: number }[]
  envelope: { attack: number; decay: number; sustain: number; release: number }
  effects: {
    reverb: number
    delay: number
    distortion: number
    filter: { type: 'lowpass' | 'highpass' | 'bandpass'; frequency: number; q: number }
  }
}

/**
 * Genera la firma sonora dal stato di risonanza
 */
export function generateSonicSignature(state: WorldResonanceState): SonicSignature {
  const frequencies: number[] = [state.baseFrequency]
  const amplitudes: number[] = [state.volume]
  const waveforms: SonicSignature['waveforms'] = ['sine']
  const modulations: SonicSignature['modulations'] = []

  // Aggiungi armoniche
  for (const [ratio, amp] of state.harmonics) {
    frequencies.push(state.baseFrequency * ratio)
    amplitudes.push(state.volume * amp)

    // Waveform dipende dal ratio
    if (ratio === 2) waveforms.push('sine')
    else if (ratio === 3 || ratio === 5) waveforms.push('triangle')
    else waveforms.push('sawtooth')
  }

  // Modulazioni basate su mood
  switch (state.mood) {
    case 'vibrant':
      modulations.push({ rate: 4, depth: 0.1 })
      break
    case 'mysterious':
      modulations.push({ rate: 0.5, depth: 0.2 })
      break
    case 'tense':
      modulations.push({ rate: 8, depth: 0.15 })
      break
    case 'chaotic':
      modulations.push({ rate: 12, depth: 0.3 })
      modulations.push({ rate: 7, depth: 0.2 })
      break
    case 'mournful':
      modulations.push({ rate: 1, depth: 0.25 })
      break
    case 'triumphant':
      modulations.push({ rate: 6, depth: 0.1 })
      break
    default:
      modulations.push({ rate: 2, depth: 0.05 })
  }

  // Envelope basata su densità
  const envelope = {
    attack: 0.1 + (1 - state.density / 10) * 0.3,
    decay: 0.2,
    sustain: 0.6 + state.volume * 0.2,
    release: 0.3 + state.reverb * 0.5,
  }

  // Effetti
  const effects: SonicSignature['effects'] = {
    reverb: state.reverb,
    delay: state.mood === 'mysterious' ? 0.4 : 0.1,
    distortion: state.dissonance * 0.3,
    filter: {
      type: state.mood === 'mournful' ? 'lowpass' : state.mood === 'vibrant' ? 'highpass' : 'bandpass',
      frequency: state.baseFrequency * (state.mood === 'mournful' ? 2 : 4),
      q: 1 + state.dissonance * 2,
    },
  }

  return {
    frequencies,
    amplitudes,
    waveforms,
    modulations,
    envelope,
    effects,
  }
}

// ============================================================================
// BIOME SOUNDSCAPES
// ============================================================================

/**
 * Genera il paesaggio sonoro per un bioma specifico
 */
export interface BiomeSoundscape {
  baseFrequency: number
  texture: 'smooth' | 'granular' | 'crystalline' | 'fluid' | 'ethereal'
  ambientDensity: number
  rhythmicPattern: number[] // Durate relative
}

export function getBiomeSoundscape(biome: string): BiomeSoundscape {
  switch (biome) {
    case 'water':
      return {
        baseFrequency: 180,
        texture: 'fluid',
        ambientDensity: 0.6,
        rhythmicPattern: [1, 0.5, 1, 0.5, 0.5, 1],
      }
    case 'depths':
      return {
        baseFrequency: 100,
        texture: 'ethereal',
        ambientDensity: 0.3,
        rhythmicPattern: [2, 1, 2, 1],
      }
    case 'shallows':
      return {
        baseFrequency: 220,
        texture: 'granular',
        ambientDensity: 0.5,
        rhythmicPattern: [0.5, 0.5, 1, 0.5, 0.5, 0.5, 1],
      }
    case 'land':
      return {
        baseFrequency: 260,
        texture: 'smooth',
        ambientDensity: 0.4,
        rhythmicPattern: [1, 1, 0.5, 0.5, 1],
      }
    case 'air':
      return {
        baseFrequency: 350,
        texture: 'crystalline',
        ambientDensity: 0.2,
        rhythmicPattern: [0.5, 1, 0.5, 0.5, 1, 1],
      }
    case 'canopy':
      return {
        baseFrequency: 300,
        texture: 'granular',
        ambientDensity: 0.5,
        rhythmicPattern: [0.5, 0.5, 0.5, 1, 0.5, 1],
      }
    default:
      return {
        baseFrequency: 220,
        texture: 'smooth',
        ambientDensity: 0.4,
        rhythmicPattern: [1, 1, 1, 1],
      }
  }
}

// ============================================================================
// COLLECTIVE HARMONY
// ============================================================================

/**
 * Calcola l'armonia collettiva delle Animae
 * Usata per determinare quanto il "coro" è in sintonia
 */
export function calculateCollectiveHarmony(animae: Anima[]): number {
  if (animae.length < 2) return 1

  let harmonyScore = 0
  let comparisons = 0

  // Confronta voci di animae vicine
  for (let i = 0; i < animae.length; i++) {
    for (let j = i + 1; j < animae.length; j++) {
      const a1 = animae[i]
      const a2 = animae[j]

      // Distanza
      const dx = a1.position.x - a2.position.x
      const dy = a1.position.y - a2.position.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      // Solo animae vicine (entro 15 unità)
      if (dist > 15) continue

      // Confronta frequenze vocali
      const f1 = a1.voice?.baseFrequency || 220
      const f2 = a2.voice?.baseFrequency || 220
      const freqRatio = Math.min(f1, f2) / Math.max(f1, f2)

      // Rapporti armonici (1, 0.5, 0.666, 0.75, 0.8) sono in armonia
      const harmonicRatios = [1, 0.5, 0.666, 0.75, 0.8, 0.333]
      const closestHarmonic = harmonicRatios.reduce((best, r) =>
        Math.abs(r - freqRatio) < Math.abs(best - freqRatio) ? r : best
      )
      const harmonicDistance = Math.abs(freqRatio - closestHarmonic)

      // Armonia: 1 se perfetto, 0 se dissonante
      const harmony = Math.max(0, 1 - harmonicDistance * 5)

      // Peso per distanza (vicini contano di più)
      const weight = 1 - dist / 15

      harmonyScore += harmony * weight
      comparisons++
    }
  }

  return comparisons > 0 ? harmonyScore / comparisons : 1
}
