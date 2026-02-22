/**
 * VAEL - useEmergentAudio Hook
 *
 * Hook React per integrare il sistema audio emergente nei componenti.
 * Gestisce automaticamente inizializzazione e cleanup.
 */

'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { getEmergentAudio, AudioEvent, WorldSoundscape } from './EmergentAudio'

interface AnimaForAudio {
  id: string
  generation: number
  size: number
  hue: number
  energy: number
  emotion: string
  state: string
  position: { x: number; y: number }
}

interface UseEmergentAudioOptions {
  enabled?: boolean
  volume?: number
  autoStartAmbient?: boolean
}

export function useEmergentAudio(options: UseEmergentAudioOptions = {}) {
  const {
    enabled = true,
    volume = 0.3,
    autoStartAmbient = true,
  } = options

  const [isInitialized, setIsInitialized] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const audioRef = useRef(getEmergentAudio())
  const lastSoundscapeRef = useRef<WorldSoundscape | null>(null)

  // Inizializza audio al primo click/interazione utente
  const initialize = useCallback(async () => {
    if (!enabled || isInitialized) return false

    const audio = audioRef.current
    const success = await audio.init()

    if (success) {
      audio.setVolume(isMuted ? 0 : volume)
      setIsInitialized(true)

      // Avvia ambiente se richiesto
      if (autoStartAmbient && lastSoundscapeRef.current) {
        audio.startAmbient(lastSoundscapeRef.current)
        setIsPlaying(true)
      }
    }

    return success
  }, [enabled, isInitialized, isMuted, volume, autoStartAmbient])

  // Aggiorna soundscape
  const updateSoundscape = useCallback((soundscape: WorldSoundscape) => {
    lastSoundscapeRef.current = soundscape

    if (!isInitialized) return

    const audio = audioRef.current

    if (!isPlaying && autoStartAmbient) {
      audio.startAmbient(soundscape)
      setIsPlaying(true)
    } else {
      audio.updateSoundscape(soundscape)
    }
  }, [isInitialized, isPlaying, autoStartAmbient])

  // Suona un'Anima
  const playAnimaSound = useCallback((anima: AnimaForAudio) => {
    if (!isInitialized || isMuted) return
    audioRef.current.playAnimaSound(anima)
  }, [isInitialized, isMuted])

  // Suona evento
  const playEvent = useCallback((event: AudioEvent) => {
    if (!isInitialized || isMuted) return
    audioRef.current.playEvent(event)
  }, [isInitialized, isMuted])

  // Toggle mute
  const toggleMute = useCallback(() => {
    const newMuted = !isMuted
    setIsMuted(newMuted)
    audioRef.current.setVolume(newMuted ? 0 : volume)
    return newMuted
  }, [isMuted, volume])

  // Imposta volume
  const setVolume = useCallback((newVolume: number) => {
    if (!isMuted) {
      audioRef.current.setVolume(newVolume)
    }
  }, [isMuted])

  // Stop audio
  const stop = useCallback(() => {
    audioRef.current.stop()
    setIsPlaying(false)
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      audioRef.current.stop()
    }
  }, [])

  // Update volume when prop changes
  useEffect(() => {
    if (isInitialized && !isMuted) {
      audioRef.current.setVolume(volume)
    }
  }, [isInitialized, isMuted, volume])

  return {
    isInitialized,
    isPlaying,
    isMuted,
    initialize,
    updateSoundscape,
    playAnimaSound,
    playEvent,
    toggleMute,
    setVolume,
    stop,
  }
}

/**
 * Snapshot meteo leggero per il calcolo audio
 */
interface WeatherForAudio {
  type: string
  intensity: number
  radius: number
  position: { x: number; y: number }
}

/**
 * Helper per calcolare il soundscape dal mondo
 */
export function calculateSoundscape(worldInfo: {
  tick: number
  population: number
  cycle: string
  animae?: AnimaForAudio[]
  weather?: WeatherForAudio[]
}): WorldSoundscape {
  // Fase del ciclo giorno/notte
  const cyclePhases: Record<string, number> = {
    dawn: 0.25,
    day: 0.5,
    dusk: 0.75,
    night: 0,
  }
  const cyclePhase = cyclePhases[worldInfo.cycle] ?? 0.5

  // Densità popolazione (normalizzata)
  const populationDensity = Math.min(1, worldInfo.population / 50)

  // Tono emotivo medio
  let emotionalTone = 0
  if (worldInfo.animae && worldInfo.animae.length > 0) {
    const emotionValues: Record<string, number> = {
      joyful: 1, peaceful: 0.8, content: 0.6,
      curious: 0.3, neutral: 0,
      lonely: -0.3, anxious: -0.6, angry: -0.9,
    }
    const sum = worldInfo.animae.reduce((acc, a) => {
      return acc + (emotionValues[a.emotion] ?? 0)
    }, 0)
    emotionalTone = sum / worldInfo.animae.length
  }

  // Intensità meteo reale: media pesata dalle intensità degli eventi attivi
  // Esclude 'clear' perché non produce effetti sonori
  let weatherIntensity = 0
  if (worldInfo.weather && worldInfo.weather.length > 0) {
    const activeWeather = worldInfo.weather.filter(w => w.type !== 'clear')
    if (activeWeather.length > 0) {
      const totalIntensity = activeWeather.reduce((acc, w) => acc + w.intensity, 0)
      weatherIntensity = Math.min(1, totalIntensity / activeWeather.length)
    }
  }

  return {
    ambientLevel: 0.5 + populationDensity * 0.3,
    cyclePhase,
    weatherIntensity,
    populationDensity,
    emotionalTone,
  }
}

export default useEmergentAudio
