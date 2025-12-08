/**
 * VAEL - Anima Voice Hook
 *
 * Hook React per riprodurre le voci delle Animae.
 * Integra con il SoundEngine per generare suoni unici
 * basati sulla Neural Network di ogni Anima.
 *
 * Le Animae "parlano" durante:
 * - Socializzazione (incontro con altre Animae)
 * - Creazione (espressione creativa)
 * - Bonding (formazione legami)
 * - Eventi significativi (nascita, trascendenza)
 */

'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import type { Voice, SoundEmission, Anima, SoundType } from '../lib/types'
import {
  initAudioContext,
  resumeAudio,
  playSound,
  playSoundEmission,
  createSoundEmission,
  setMasterVolume,
  isAudioInitialized,
  getAudioState,
  getAvailableSoundType,
} from '../lib/engine/SoundEngine'

interface AnimaVoiceState {
  enabled: boolean
  volume: number
  isInitialized: boolean
  recentEmissions: SoundEmission[]
}

interface AnimaVoiceHook {
  enabled: boolean
  volume: number
  isInitialized: boolean
  recentEmissions: SoundEmission[]
  toggleAudio: () => void
  setVolume: (volume: number) => void
  playAnimaVoice: (anima: Anima, intensity?: number) => void
  playAnimaEmission: (anima: Anima, tick: number) => SoundEmission | null
  playInteractionSound: (anima1: Anima, anima2: Anima, tick: number) => void
  playBirthSound: (anima: Anima) => void
  playTranscendenceSound: (anima: Anima) => void
}

export function useAnimaVoice(): AnimaVoiceHook {
  const [state, setState] = useState<AnimaVoiceState>({
    enabled: false,
    volume: 0.3,
    isInitialized: false,
    recentEmissions: [],
  })

  const emissionHistoryRef = useRef<SoundEmission[]>([])
  const maxEmissionHistory = 50

  // Inizializza audio (richiede interazione utente)
  const initAudio = useCallback(() => {
    if (state.isInitialized) return true

    const success = initAudioContext()
    if (success) {
      setState(prev => ({ ...prev, isInitialized: true }))
    }
    return success
  }, [state.isInitialized])

  // Toggle audio on/off
  const toggleAudio = useCallback(() => {
    if (!state.enabled) {
      // Attiva audio
      const success = initAudio()
      if (success) {
        resumeAudio()
        setState(prev => ({ ...prev, enabled: true }))
      }
    } else {
      // Disattiva audio
      setState(prev => ({ ...prev, enabled: false }))
    }
  }, [state.enabled, initAudio])

  // Imposta volume
  const setVolume = useCallback((volume: number) => {
    const clampedVolume = Math.max(0, Math.min(1, volume))
    setMasterVolume(clampedVolume)
    setState(prev => ({ ...prev, volume: clampedVolume }))
  }, [])

  // Riproduce la voce di un'Anima
  const playAnimaVoice = useCallback((anima: Anima, intensity: number = 0.5) => {
    if (!state.enabled || !anima.voice) return

    const soundType = getAvailableSoundType(anima.generation)
    playSound(anima.voice, soundType, intensity)
  }, [state.enabled])

  // Crea e riproduce un'emissione sonora
  const playAnimaEmission = useCallback((anima: Anima, tick: number): SoundEmission | null => {
    if (!state.enabled || !anima.voice) return null

    const emission = createSoundEmission(
      anima.id,
      anima.voice,
      anima.generation,
      anima.position,
      tick
    )

    // Riproduci
    playSoundEmission(emission, anima.voice)

    // Aggiungi alla storia
    emissionHistoryRef.current = [
      emission,
      ...emissionHistoryRef.current.slice(0, maxEmissionHistory - 1)
    ]
    setState(prev => ({
      ...prev,
      recentEmissions: emissionHistoryRef.current.slice(0, 10)
    }))

    return emission
  }, [state.enabled])

  // Suono di interazione tra due Animae (dialogo)
  const playInteractionSound = useCallback((anima1: Anima, anima2: Anima, tick: number) => {
    if (!state.enabled) return
    if (!anima1.voice || !anima2.voice) return

    // Prima Anima "parla"
    const soundType1 = getAvailableSoundType(anima1.generation)
    playSound(anima1.voice, soundType1, 0.4)

    // Seconda Anima "risponde" dopo un breve delay
    setTimeout(() => {
      const soundType2 = getAvailableSoundType(anima2.generation)
      playSound(anima2.voice, soundType2, 0.4)
    }, 200 + Math.random() * 200)

    // Se entrambe hanno generazione >= 3, fanno un "dialogo" più complesso
    if (anima1.generation >= 3 && anima2.generation >= 3) {
      setTimeout(() => {
        playSound(anima1.voice, 'warble', 0.3)
      }, 600)
      setTimeout(() => {
        playSound(anima2.voice, 'warble', 0.3)
      }, 900)
    }
  }, [state.enabled])

  // Suono di nascita (speciale, armonioso)
  const playBirthSound = useCallback((anima: Anima) => {
    if (!state.enabled || !anima.voice) return

    // Suono di nascita: sequenza ascendente
    const baseFreq = anima.voice.baseFrequency

    // Nota bassa iniziale
    playSound({
      ...anima.voice,
      baseFrequency: baseFreq * 0.5,
    }, 'pulse', 0.3)

    // Glissando verso l'alto
    setTimeout(() => {
      playSound(anima.voice, 'chirp', 0.5)
    }, 150)

    // Nota finale (la voce vera dell'Anima)
    setTimeout(() => {
      playSound(anima.voice, 'tone', 0.6)
    }, 400)
  }, [state.enabled])

  // Suono di trascendenza (solenne, discendente)
  const playTranscendenceSound = useCallback((anima: Anima) => {
    if (!state.enabled || !anima.voice) return

    // Suono di trascendenza: sequenza discendente con eco
    const baseFreq = anima.voice.baseFrequency

    // Nota alta iniziale
    playSound({
      ...anima.voice,
      baseFrequency: baseFreq * 1.5,
    }, 'tone', 0.6)

    // Discesa graduale
    setTimeout(() => {
      playSound(anima.voice, 'warble', 0.4)
    }, 300)

    setTimeout(() => {
      playSound({
        ...anima.voice,
        baseFrequency: baseFreq * 0.75,
      }, 'tone', 0.3)
    }, 600)

    // Eco finale (si dissolve)
    setTimeout(() => {
      playSound({
        ...anima.voice,
        baseFrequency: baseFreq * 0.5,
        roughness: anima.voice.roughness * 0.3,
      }, 'pulse', 0.15)
    }, 900)
  }, [state.enabled])

  // Cleanup
  useEffect(() => {
    return () => {
      // Il SoundEngine gestisce il cleanup dell'AudioContext
    }
  }, [])

  return {
    enabled: state.enabled,
    volume: state.volume,
    isInitialized: state.isInitialized,
    recentEmissions: state.recentEmissions,
    toggleAudio,
    setVolume,
    playAnimaVoice,
    playAnimaEmission,
    playInteractionSound,
    playBirthSound,
    playTranscendenceSound,
  }
}

export default useAnimaVoice
