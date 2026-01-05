/**
 * VAEL - Audio Hook
 *
 * Sistema audio completo per feedback sonoro degli eventi nel mondo VAEL.
 * Include:
 * - Suoni eventi (nascite, morti, legami)
 * - Suoni meteo (integrazione con WeatherSound)
 * - Ambience basata su bioma/ciclo
 */

'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import {
  WEATHER_SOUND_PARAMS,
  createWeatherSoundState,
  updateWeatherSounds,
  calculateSpatialAudio,
  type WeatherSoundState,
} from '@/lib/audio/WeatherSound'
import type { WeatherEvent, Vector2D, WeatherType } from '@/lib/types'

export type SoundEvent =
  | 'birth'
  | 'transcendence'
  | 'bond_formed'
  | 'glyph_created'
  | 'glyph_shared'
  | 'user_action'
  | 'ambient'
  | 'weather_start'
  | 'weather_end'
  | 'pattern_detected'
  | 'era_change'

interface AudioState {
  enabled: boolean
  volume: number
  audioContext: AudioContext | null
  weatherEnabled: boolean
  ambienceEnabled: boolean
}

// Frequenze base per ogni tipo di evento
const EVENT_FREQUENCIES: Record<SoundEvent, number[]> = {
  birth: [392, 523, 659],        // G4, C5, E5 - accordo gioioso
  transcendence: [196, 247, 294], // G3, B3, D4 - accordo solenne
  bond_formed: [349, 440],        // F4, A4 - due note armoniose
  glyph_created: [523, 659],      // C5, E5 - note creative
  glyph_shared: [440, 523],       // A4, C5 - scambio
  user_action: [330],             // E4 - singola nota
  ambient: [110, 138, 165],       // A2, C#3, E3 - drone basso
  weather_start: [220, 277, 330], // A3, C#4, E4 - alert
  weather_end: [330, 277, 220],   // E4, C#4, A3 - dissolve
  pattern_detected: [523, 659, 784], // C5, E5, G5 - triade maggiore
  era_change: [110, 220, 330, 440], // A2, A3, E4, A4 - fanfara
}

export function useAudio() {
  const [state, setState] = useState<AudioState>({
    enabled: false,
    volume: 0.3,
    audioContext: null,
    weatherEnabled: true,
    ambienceEnabled: true,
  })

  const audioContextRef = useRef<AudioContext | null>(null)
  const ambientIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const weatherStateRef = useRef<WeatherSoundState>(createWeatherSoundState())
  const activeWeatherOscillatorsRef = useRef<Map<string, OscillatorNode[]>>(new Map())
  const masterGainRef = useRef<GainNode | null>(null)

  // Inizializza AudioContext al primo toggle
  const initAudioContext = useCallback(() => {
    if (!audioContextRef.current && typeof window !== 'undefined') {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      // Crea master gain
      masterGainRef.current = audioContextRef.current.createGain()
      masterGainRef.current.connect(audioContextRef.current.destination)
      masterGainRef.current.gain.value = state.volume
    }
    return audioContextRef.current
  }, [state.volume])

  // Stop all weather sounds
  const stopAllWeatherSounds = useCallback(() => {
    for (const [, oscillators] of activeWeatherOscillatorsRef.current) {
      for (const osc of oscillators) {
        try {
          osc.stop()
          osc.disconnect()
        } catch {
          // Already stopped
        }
      }
    }
    activeWeatherOscillatorsRef.current.clear()
  }, [])

  // Ambient background (drone sottile)
  const startAmbient = useCallback(() => {
    if (!state.ambienceEnabled) return

    // IMPORTANTE: Pulisce qualsiasi interval esistente prima di crearne uno nuovo
    // Previene race condition e interval multipli
    if (ambientIntervalRef.current) {
      clearInterval(ambientIntervalRef.current)
      ambientIntervalRef.current = null
    }

    const playAmbientNote = () => {
      if (!state.enabled || !audioContextRef.current) return

      const ctx = audioContextRef.current
      const freqs = EVENT_FREQUENCIES.ambient
      const freq = freqs[Math.floor(Math.random() * freqs.length)]

      const oscillator = ctx.createOscillator()
      const gainNode = ctx.createGain()

      oscillator.connect(gainNode)
      gainNode.connect(masterGainRef.current || ctx.destination)

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(freq * (Math.random() * 0.1 + 0.95), ctx.currentTime)

      const now = ctx.currentTime
      gainNode.gain.setValueAtTime(0, now)
      gainNode.gain.linearRampToValueAtTime(0.03 * state.volume, now + 0.5)
      gainNode.gain.linearRampToValueAtTime(0, now + 2)

      oscillator.start(now)
      oscillator.stop(now + 2)
    }

    // Play ambient note every 5-10 seconds (intervallo fisso per evitare drift)
    ambientIntervalRef.current = setInterval(() => {
      if (Math.random() > 0.5) {
        playAmbientNote()
      }
    }, 7000) // Intervallo fisso invece di random per evitare problemi
  }, [state.enabled, state.ambienceEnabled, state.volume])

  // Toggle audio on/off
  const toggleAudio = useCallback(() => {
    const ctx = initAudioContext()
    if (!ctx) return

    setState(prev => {
      const newEnabled = !prev.enabled

      if (newEnabled) {
        // Resume context if suspended
        if (ctx.state === 'suspended') {
          ctx.resume()
        }
        // Start ambient sound
        if (prev.ambienceEnabled) {
          setTimeout(startAmbient, 100)
        }
      } else {
        // Stop ambient
        if (ambientIntervalRef.current) {
          clearInterval(ambientIntervalRef.current)
          ambientIntervalRef.current = null
        }
        // Stop weather sounds
        stopAllWeatherSounds()
      }

      return { ...prev, enabled: newEnabled, audioContext: ctx }
    })
  }, [initAudioContext, startAmbient, stopAllWeatherSounds])

  // Set volume
  const setVolume = useCallback((volume: number) => {
    const clampedVolume = Math.max(0, Math.min(1, volume))
    setState(prev => ({ ...prev, volume: clampedVolume }))
    if (masterGainRef.current && audioContextRef.current) {
      masterGainRef.current.gain.setValueAtTime(clampedVolume, audioContextRef.current.currentTime)
    }
  }, [])

  // Play a simple tone
  const playTone = useCallback((frequency: number, duration: number = 0.2, gain: number = 0.1) => {
    const ctx = audioContextRef.current
    if (!ctx || !state.enabled) return

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(masterGainRef.current || ctx.destination)

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, ctx.currentTime)

    // Envelope ADSR semplice
    const now = ctx.currentTime
    const attackTime = 0.02
    const decayTime = 0.1
    const sustainLevel = gain * state.volume * 0.5
    const releaseTime = 0.1

    gainNode.gain.setValueAtTime(0, now)
    gainNode.gain.linearRampToValueAtTime(gain * state.volume, now + attackTime)
    gainNode.gain.linearRampToValueAtTime(sustainLevel, now + attackTime + decayTime)
    gainNode.gain.setValueAtTime(sustainLevel, now + duration - releaseTime)
    gainNode.gain.linearRampToValueAtTime(0, now + duration)

    oscillator.start(now)
    oscillator.stop(now + duration)
  }, [state.enabled, state.volume])

  // Play event sound
  const playEventSound = useCallback((event: SoundEvent, customFrequency?: number) => {
    if (!state.enabled) return

    const frequencies = customFrequency ? [customFrequency] : EVENT_FREQUENCIES[event]
    if (!frequencies) return

    // Suona ogni frequenza in sequenza con leggero delay
    frequencies.forEach((freq, i) => {
      setTimeout(() => {
        playTone(freq, 0.15 + i * 0.05, 0.15)
      }, i * 80)
    })
  }, [state.enabled, playTone])

  // Play glyph sound (basato sulla frequenza del glifo)
  const playGlyphSound = useCallback((frequency: number) => {
    if (!state.enabled) return
    playTone(frequency, 0.3, 0.2)
  }, [state.enabled, playTone])

  // ============================================================================
  // WEATHER SOUNDS
  // ============================================================================

  const playWeatherSound = useCallback((weatherType: WeatherType, intensity: number, position: Vector2D, listenerPosition: Vector2D) => {
    const ctx = audioContextRef.current
    if (!ctx || !state.enabled || !state.weatherEnabled) return

    const params = WEATHER_SOUND_PARAMS[weatherType]
    if (!params) return

    // Calcola spatial audio
    const spatial = calculateSpatialAudio(listenerPosition, position, 30)
    if (spatial.volume < 0.05) return // Troppo lontano

    const weatherId = `${weatherType}_${Math.floor(position.x)}_${Math.floor(position.y)}`

    // Se già attivo, non ricreare
    if (activeWeatherOscillatorsRef.current.has(weatherId)) return

    const oscillators: OscillatorNode[] = []
    const now = ctx.currentTime

    // Crea oscillatori per questo weather
    params.frequencies.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gainNode = ctx.createGain()
      const filterNode = ctx.createBiquadFilter()
      const panNode = ctx.createStereoPanner()

      // Setup chain
      osc.connect(filterNode)
      filterNode.connect(gainNode)
      gainNode.connect(panNode)
      panNode.connect(masterGainRef.current || ctx.destination)

      // Configure
      osc.type = params.waveforms[i] || 'sine'
      osc.frequency.setValueAtTime(freq, now)

      // Filter
      filterNode.type = params.filter.type
      filterNode.frequency.setValueAtTime(params.filter.frequency, now)
      filterNode.Q.setValueAtTime(params.filter.q, now)

      // Gain con intensità
      const baseGain = (params.volume * intensity * spatial.volume) / params.frequencies.length
      gainNode.gain.setValueAtTime(0, now)
      gainNode.gain.linearRampToValueAtTime(baseGain * state.volume, now + 0.5)

      // Pan
      panNode.pan.setValueAtTime(spatial.pan, now)

      // Modulazione
      if (params.modulation.depth > 0) {
        const lfo = ctx.createOscillator()
        const lfoGain = ctx.createGain()
        lfo.frequency.setValueAtTime(params.modulation.rate, now)
        lfoGain.gain.setValueAtTime(freq * params.modulation.depth, now)
        lfo.connect(lfoGain)
        lfoGain.connect(osc.frequency)
        lfo.start(now)
      }

      osc.start(now)
      oscillators.push(osc)
    })

    activeWeatherOscillatorsRef.current.set(weatherId, oscillators)
  }, [state.enabled, state.weatherEnabled, state.volume])

  const stopWeatherSound = useCallback((weatherType: WeatherType, position: Vector2D) => {
    const ctx = audioContextRef.current
    if (!ctx) return

    const weatherId = `${weatherType}_${Math.floor(position.x)}_${Math.floor(position.y)}`
    const oscillators = activeWeatherOscillatorsRef.current.get(weatherId)

    if (oscillators) {
      const now = ctx.currentTime
      for (const osc of oscillators) {
        try {
          osc.stop(now + 0.5)
        } catch {
          // Already stopped
        }
      }
      activeWeatherOscillatorsRef.current.delete(weatherId)
    }
  }, [])

  const updateWeatherAudio = useCallback((
    weatherEvents: WeatherEvent[],
    listenerPosition: Vector2D
  ) => {
    if (!state.enabled || !state.weatherEnabled) return

    // Aggiorna stato weather sounds
    weatherStateRef.current = updateWeatherSounds(
      weatherStateRef.current,
      weatherEvents,
      listenerPosition
    )

    // Gestisci suoni attivi
    const activeIds = new Set<string>()

    for (const event of weatherEvents) {
      const weatherId = `${event.type}_${Math.floor(event.position.x)}_${Math.floor(event.position.y)}`
      activeIds.add(weatherId)

      // Avvia se non attivo
      if (!activeWeatherOscillatorsRef.current.has(weatherId)) {
        playWeatherSound(event.type, event.intensity, event.position, listenerPosition)
      }
    }

    // Ferma suoni per weather non più attivi
    for (const [id] of activeWeatherOscillatorsRef.current) {
      if (!activeIds.has(id)) {
        const parts = id.split('_')
        const type = parts[0] as WeatherType
        const x = parseFloat(parts[1])
        const y = parseFloat(parts[2])
        stopWeatherSound(type, { x, y })
      }
    }
  }, [state.enabled, state.weatherEnabled, playWeatherSound, stopWeatherSound])

  // Toggle weather sounds
  const toggleWeatherSounds = useCallback(() => {
    setState(prev => {
      if (prev.weatherEnabled) {
        stopAllWeatherSounds()
      }
      return { ...prev, weatherEnabled: !prev.weatherEnabled }
    })
  }, [stopAllWeatherSounds])

  // Toggle ambience
  const toggleAmbience = useCallback(() => {
    setState(prev => {
      if (prev.ambienceEnabled && ambientIntervalRef.current) {
        clearInterval(ambientIntervalRef.current)
        ambientIntervalRef.current = null
      } else if (!prev.ambienceEnabled && prev.enabled) {
        setTimeout(startAmbient, 100)
      }
      return { ...prev, ambienceEnabled: !prev.ambienceEnabled }
    })
  }, [startAmbient])

  // ============================================================================
  // SPECIAL SOUNDS
  // ============================================================================

  // Play era change fanfare
  const playEraChangeFanfare = useCallback((eraNumber: number) => {
    if (!state.enabled) return

    const baseFreq = 110 * (1 + (eraNumber % 5) * 0.1)
    const frequencies = [baseFreq, baseFreq * 2, baseFreq * 3, baseFreq * 4]

    frequencies.forEach((freq, i) => {
      setTimeout(() => {
        playTone(freq, 0.4, 0.2)
      }, i * 150)
    })
  }, [state.enabled, playTone])

  // Play pattern detection sound
  const playPatternDetected = useCallback((patternType: string) => {
    if (!state.enabled) return

    let frequencies: number[]
    switch (patternType) {
      case 'cluster':
        frequencies = [440, 554, 659]
        break
      case 'migration':
        frequencies = [330, 440, 523, 659]
        break
      case 'synchronization':
        frequencies = [440, 440, 880]
        break
      default:
        frequencies = EVENT_FREQUENCIES.pattern_detected
    }

    frequencies.forEach((freq, i) => {
      setTimeout(() => {
        playTone(freq, 0.2, 0.15)
      }, i * 100)
    })
  }, [state.enabled, playTone])

  // Cleanup
  useEffect(() => {
    return () => {
      if (ambientIntervalRef.current) {
        clearInterval(ambientIntervalRef.current)
      }
      stopAllWeatherSounds()
      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
    }
  }, [stopAllWeatherSounds])

  return {
    enabled: state.enabled,
    volume: state.volume,
    weatherEnabled: state.weatherEnabled,
    ambienceEnabled: state.ambienceEnabled,
    toggleAudio,
    setVolume,
    playEventSound,
    playGlyphSound,
    toggleWeatherSounds,
    toggleAmbience,
    updateWeatherAudio,
    playEraChangeFanfare,
    playPatternDetected,
  }
}

export default useAudio
