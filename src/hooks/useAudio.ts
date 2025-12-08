/**
 * VAEL - Audio Hook
 *
 * Sistema audio per feedback sonoro degli eventi nel mondo VAEL.
 * Le Animae "parlano" attraverso toni basati sulle frequenze dei loro glifi.
 */

'use client'

import { useState, useCallback, useRef, useEffect } from 'react'

export type SoundEvent =
  | 'birth'
  | 'transcendence'
  | 'bond_formed'
  | 'glyph_created'
  | 'glyph_shared'
  | 'user_action'
  | 'ambient'

interface AudioState {
  enabled: boolean
  volume: number
  audioContext: AudioContext | null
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
}

export function useAudio() {
  const [state, setState] = useState<AudioState>({
    enabled: false,
    volume: 0.3,
    audioContext: null,
  })

  const audioContextRef = useRef<AudioContext | null>(null)
  const ambientIntervalRef = useRef<NodeJS.Timeout | null>(null)

  // Inizializza AudioContext al primo toggle
  const initAudioContext = useCallback(() => {
    if (!audioContextRef.current && typeof window !== 'undefined') {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
    }
    return audioContextRef.current
  }, [])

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
        startAmbient()
      } else {
        // Stop ambient
        if (ambientIntervalRef.current) {
          clearInterval(ambientIntervalRef.current)
          ambientIntervalRef.current = null
        }
      }

      return { ...prev, enabled: newEnabled, audioContext: ctx }
    })
  }, [initAudioContext])

  // Set volume
  const setVolume = useCallback((volume: number) => {
    setState(prev => ({ ...prev, volume: Math.max(0, Math.min(1, volume)) }))
  }, [])

  // Play a simple tone
  const playTone = useCallback((frequency: number, duration: number = 0.2, gain: number = 0.1) => {
    const ctx = audioContextRef.current
    if (!ctx || !state.enabled) return

    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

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

  // Ambient background (drone sottile)
  const startAmbient = useCallback(() => {
    if (ambientIntervalRef.current) return

    const playAmbientNote = () => {
      if (!state.enabled) return

      const freqs = EVENT_FREQUENCIES.ambient
      const freq = freqs[Math.floor(Math.random() * freqs.length)]
      playTone(freq * (Math.random() * 0.1 + 0.95), 2, 0.03)
    }

    // Play ambient note every 5-10 seconds
    ambientIntervalRef.current = setInterval(() => {
      if (Math.random() > 0.5) {
        playAmbientNote()
      }
    }, 5000 + Math.random() * 5000)
  }, [state.enabled, playTone])

  // Cleanup
  useEffect(() => {
    return () => {
      if (ambientIntervalRef.current) {
        clearInterval(ambientIntervalRef.current)
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
    }
  }, [])

  return {
    enabled: state.enabled,
    volume: state.volume,
    toggleAudio,
    setVolume,
    playEventSound,
    playGlyphSound,
  }
}

export default useAudio
