/**
 * VAEL - Weather Sound System
 *
 * Ogni fenomeno meteorologico ha una firma sonora unica.
 * Il meteo non è solo visivo - si SENTE.
 *
 * Fenomeni:
 * - clear: silenzio con sottile hum
 * - wind: whoosh dinamico
 * - rain: pattern ritmico, gocce
 * - gravityStorm: drone profondo pulsante
 * - timeRipple: glitch audio, reverse, delay
 * - voidBreeze: silenzio con sussurri, reverse reverb
 * - crystalShower: tintinnii armonici, chimes
 * - dreamFog: pad eterei, voci lontane
 * - quantumFlicker: static, granular, glitch
 */

import type { WeatherType, WeatherEvent, Vector2D } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface WeatherSoundParams {
  /** Frequenze principali */
  frequencies: number[]
  /** Tipi d'onda */
  waveforms: OscillatorType[]
  /** Volume base (0-1) */
  volume: number
  /** Pattern ritmico (durate relative) */
  rhythm: number[]
  /** Modulazione (rate, depth) */
  modulation: { rate: number; depth: number }
  /** Filtro */
  filter: { type: BiquadFilterType; frequency: number; q: number }
  /** Effetti */
  effects: {
    reverb: number
    delay: number
    distortion: number
  }
  /** Caratteristiche speciali */
  special: string[]
}

export interface WeatherSoundState {
  activeWeather: Map<string, WeatherSoundInstance>
  masterVolume: number
  lastUpdate: number
}

export interface WeatherSoundInstance {
  weatherId: string
  type: WeatherType
  params: WeatherSoundParams
  intensity: number
  position: Vector2D
  radius: number
  startTime: number
}

// ============================================================================
// WEATHER SOUND PARAMETERS
// ============================================================================

/**
 * Parametri sonori per ogni tipo di meteo
 */
export const WEATHER_SOUND_PARAMS: Record<WeatherType, WeatherSoundParams> = {
  clear: {
    frequencies: [60, 120],
    waveforms: ['sine', 'sine'],
    volume: 0.05,
    rhythm: [4, 4, 4, 4],
    modulation: { rate: 0.1, depth: 0.02 },
    filter: { type: 'lowpass', frequency: 200, q: 0.5 },
    effects: { reverb: 0.8, delay: 0, distortion: 0 },
    special: ['ambient_hum'],
  },

  wind: {
    frequencies: [80, 160, 320],
    waveforms: ['sawtooth', 'triangle', 'sine'],
    volume: 0.3,
    rhythm: [0.5, 1, 0.5, 2, 1],
    modulation: { rate: 2, depth: 0.3 },
    filter: { type: 'bandpass', frequency: 400, q: 2 },
    effects: { reverb: 0.4, delay: 0.1, distortion: 0.05 },
    special: ['whoosh', 'gusts'],
  },

  rain: {
    frequencies: [1000, 2000, 4000, 8000],
    waveforms: ['sine', 'sine', 'sine', 'sine'],
    volume: 0.25,
    rhythm: [0.1, 0.1, 0.2, 0.1, 0.15, 0.1],
    modulation: { rate: 8, depth: 0.5 },
    filter: { type: 'highpass', frequency: 800, q: 1 },
    effects: { reverb: 0.6, delay: 0.3, distortion: 0 },
    special: ['drops', 'patter'],
  },

  gravityStorm: {
    frequencies: [30, 45, 60, 90],
    waveforms: ['sine', 'sine', 'triangle', 'sine'],
    volume: 0.5,
    rhythm: [2, 2, 1, 2, 1],
    modulation: { rate: 0.5, depth: 0.4 },
    filter: { type: 'lowpass', frequency: 150, q: 3 },
    effects: { reverb: 0.9, delay: 0.4, distortion: 0.2 },
    special: ['drone', 'pulse', 'subharmonic'],
  },

  timeRipple: {
    frequencies: [440, 554, 659, 880],
    waveforms: ['sine', 'triangle', 'sine', 'square'],
    volume: 0.35,
    rhythm: [0.25, 0.5, 0.25, 1, 0.5, 0.25],
    modulation: { rate: 6, depth: 0.6 },
    filter: { type: 'bandpass', frequency: 600, q: 4 },
    effects: { reverb: 0.7, delay: 0.8, distortion: 0.1 },
    special: ['reverse', 'stutter', 'timestretch'],
  },

  voidBreeze: {
    frequencies: [40, 80, 120],
    waveforms: ['sine', 'sine', 'triangle'],
    volume: 0.15,
    rhythm: [4, 2, 4, 3],
    modulation: { rate: 0.2, depth: 0.15 },
    filter: { type: 'lowpass', frequency: 100, q: 0.5 },
    effects: { reverb: 1, delay: 0.6, distortion: 0 },
    special: ['whisper', 'reverse_reverb', 'silence_gaps'],
  },

  crystalShower: {
    frequencies: [523, 659, 784, 1047, 1319],
    waveforms: ['sine', 'sine', 'sine', 'sine', 'sine'],
    volume: 0.3,
    rhythm: [0.2, 0.3, 0.15, 0.25, 0.1],
    modulation: { rate: 4, depth: 0.2 },
    filter: { type: 'highpass', frequency: 400, q: 2 },
    effects: { reverb: 0.8, delay: 0.5, distortion: 0 },
    special: ['chimes', 'sparkle', 'harmonic'],
  },

  dreamFog: {
    frequencies: [110, 165, 220, 330],
    waveforms: ['sine', 'triangle', 'sine', 'sine'],
    volume: 0.2,
    rhythm: [3, 2, 4, 3, 2],
    modulation: { rate: 0.3, depth: 0.25 },
    filter: { type: 'lowpass', frequency: 300, q: 1 },
    effects: { reverb: 1, delay: 0.7, distortion: 0 },
    special: ['pad', 'voices', 'ethereal'],
  },

  quantumFlicker: {
    frequencies: [200, 400, 800, 1600],
    waveforms: ['square', 'sawtooth', 'square', 'triangle'],
    volume: 0.25,
    rhythm: [0.05, 0.1, 0.05, 0.2, 0.05, 0.1, 0.3],
    modulation: { rate: 20, depth: 0.8 },
    filter: { type: 'bandpass', frequency: 1000, q: 5 },
    effects: { reverb: 0.3, delay: 0.2, distortion: 0.4 },
    special: ['static', 'granular', 'glitch', 'random'],
  },
}

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

/**
 * Crea stato iniziale del sistema suoni meteo
 */
export function createWeatherSoundState(): WeatherSoundState {
  return {
    activeWeather: new Map(),
    masterVolume: 0.5,
    lastUpdate: Date.now(),
  }
}

/**
 * Aggiorna i suoni meteo attivi
 */
export function updateWeatherSounds(
  state: WeatherSoundState,
  weatherEvents: WeatherEvent[],
  listenerPosition: Vector2D
): WeatherSoundState {
  const now = Date.now()
  const newActiveWeather = new Map<string, WeatherSoundInstance>()

  for (const event of weatherEvents) {
    // Calcola distanza dal listener
    const dx = event.position.x - listenerPosition.x
    const dy = event.position.y - listenerPosition.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    // Solo se entro il raggio
    if (distance <= event.radius * 1.5) {
      const params = WEATHER_SOUND_PARAMS[event.type]

      // Intensità basata su distanza
      const distanceFactor = 1 - (distance / (event.radius * 1.5))
      const intensity = event.intensity * distanceFactor

      newActiveWeather.set(event.id, {
        weatherId: event.id,
        type: event.type,
        params,
        intensity,
        position: event.position,
        radius: event.radius,
        startTime: state.activeWeather.get(event.id)?.startTime || now,
      })
    }
  }

  return {
    ...state,
    activeWeather: newActiveWeather,
    lastUpdate: now,
  }
}

// ============================================================================
// SOUND GENERATION (Web Audio API helpers)
// ============================================================================

/**
 * Genera la configurazione audio per un evento meteo
 */
export function generateWeatherAudioConfig(instance: WeatherSoundInstance): {
  oscillators: Array<{ frequency: number; type: OscillatorType; gain: number }>
  modulators: Array<{ rate: number; depth: number; target: 'frequency' | 'gain' }>
  filter: { type: BiquadFilterType; frequency: number; q: number }
  envelope: { attack: number; decay: number; sustain: number; release: number }
} {
  const { params, intensity } = instance

  // Oscillatori
  const oscillators = params.frequencies.map((freq, i) => ({
    frequency: freq,
    type: params.waveforms[i] || 'sine',
    gain: (params.volume * intensity) / params.frequencies.length,
  }))

  // Modulatori
  const modulators: Array<{ rate: number; depth: number; target: 'frequency' | 'gain' }> = [
    {
      rate: params.modulation.rate,
      depth: params.modulation.depth * intensity,
      target: 'frequency',
    },
  ]

  // Aggiungi tremolo per alcuni tipi
  if (params.special.includes('pulse') || params.special.includes('gusts')) {
    modulators.push({
      rate: params.modulation.rate * 0.5,
      depth: params.modulation.depth * 0.5,
      target: 'gain' as const,
    })
  }

  // Filtro
  const filter = {
    ...params.filter,
    frequency: params.filter.frequency * (0.8 + intensity * 0.4),
  }

  // Envelope
  const envelope = {
    attack: params.special.includes('pad') ? 2 : 0.1,
    decay: 0.3,
    sustain: 0.7,
    release: params.special.includes('ethereal') ? 3 : 0.5,
  }

  return { oscillators, modulators, filter, envelope }
}

/**
 * Genera pattern ritmico per effetti puntati (gocce, scintille)
 */
export function generateRhythmicPattern(
  params: WeatherSoundParams,
  duration: number
): Array<{ time: number; frequency: number; duration: number; velocity: number }> {
  const events: Array<{ time: number; frequency: number; duration: number; velocity: number }> = []

  let currentTime = 0
  let rhythmIndex = 0

  while (currentTime < duration) {
    const rhythmValue = params.rhythm[rhythmIndex % params.rhythm.length]
    const frequency = params.frequencies[Math.floor(Math.random() * params.frequencies.length)]

    events.push({
      time: currentTime,
      frequency: frequency * (0.9 + Math.random() * 0.2), // Leggera variazione
      duration: rhythmValue * 0.1,
      velocity: 0.5 + Math.random() * 0.5,
    })

    currentTime += rhythmValue * 0.2 // Scala temporale
    rhythmIndex++
  }

  return events
}

// ============================================================================
// SPATIAL AUDIO
// ============================================================================

/**
 * Calcola panning e volume basato su posizione
 */
export function calculateSpatialAudio(
  listenerPosition: Vector2D,
  sourcePosition: Vector2D,
  sourceRadius: number
): { pan: number; volume: number; distance: number } {
  const dx = sourcePosition.x - listenerPosition.x
  const dy = sourcePosition.y - listenerPosition.y
  const distance = Math.sqrt(dx * dx + dy * dy)

  // Pan: -1 (sinistra) a 1 (destra)
  const pan = Math.max(-1, Math.min(1, dx / 30))

  // Volume: diminuisce con la distanza
  const normalizedDistance = distance / sourceRadius
  const volume = Math.max(0, 1 - normalizedDistance * 0.5)

  return { pan, volume, distance }
}

// ============================================================================
// MIXING
// ============================================================================

/**
 * Mixa tutti i suoni meteo attivi
 */
export function mixWeatherSounds(
  state: WeatherSoundState,
  listenerPosition: Vector2D
): Array<{
  type: WeatherType
  config: ReturnType<typeof generateWeatherAudioConfig>
  spatial: ReturnType<typeof calculateSpatialAudio>
}> {
  const mixed: Array<{
    type: WeatherType
    config: ReturnType<typeof generateWeatherAudioConfig>
    spatial: ReturnType<typeof calculateSpatialAudio>
  }> = []

  for (const instance of state.activeWeather.values()) {
    const config = generateWeatherAudioConfig(instance)
    const spatial = calculateSpatialAudio(
      listenerPosition,
      instance.position,
      instance.radius
    )

    // Applica volume master
    config.oscillators = config.oscillators.map(osc => ({
      ...osc,
      gain: osc.gain * state.masterVolume * spatial.volume,
    }))

    mixed.push({
      type: instance.type,
      config,
      spatial,
    })
  }

  return mixed
}

// ============================================================================
// UTILITY
// ============================================================================

/**
 * Ottieni descrizione testuale del suono meteo
 */
export function getWeatherSoundDescription(type: WeatherType): string {
  const descriptions: Record<WeatherType, string> = {
    clear: 'Un sottile ronzio ambientale pervade l\'aria',
    wind: 'Raffiche di vento sibilano tra le forme',
    rain: 'Gocce ritmiche tamburellano ovunque',
    gravityStorm: 'Un drone profondo pulsa nel vuoto',
    timeRipple: 'Glitch sonori e echi invertiti distorcono il tempo',
    voidBreeze: 'Sussurri emergono dal silenzio',
    crystalShower: 'Tintinnii cristallini riempiono l\'aria',
    dreamFog: 'Voci eteree fluttuano nella nebbia',
    quantumFlicker: 'Static e granelli sonori pulsano casualmente',
  }

  return descriptions[type] || 'Silenzio'
}
