/**
 * VAEL - World Resonance System
 *
 * Come la Terra ha la sua Risonanza di Schumann (~7.83Hz),
 * VAEL ha una frequenza fondamentale che risuona continuamente.
 *
 * La risonanza muta in base a:
 * - Ciclo (alba/giorno/tramonto/notte)
 * - Popolazione (più Animae = più armoniche)
 * - Era (ogni era ha una tonalità diversa)
 * - Stagione (modula il timbro)
 * - Energia disponibile (intensità)
 *
 * Basato su sintesi additiva con oscillatori multipli.
 */

'use client'

import { useCallback, useRef, useEffect, useState } from 'react'

// ============================================================================
// CONSTANTS
// ============================================================================

// Frequenza base di VAEL (simile a Schumann ma udibile)
// 7.83Hz * 8 = 62.64Hz ~ B1 (basso profondo)
const VAEL_BASE_FREQUENCY = 62.64

// Moltiplicatori per le armoniche
const HARMONICS = [1, 2, 3, 4, 5, 6, 7, 8]

// Frequenze per ciclo (moltiplicatore della base)
const CYCLE_MODIFIERS = {
  dawn: { pitch: 1.0, brightness: 0.6, warmth: 0.8 },
  day: { pitch: 1.05, brightness: 1.0, warmth: 0.5 },
  dusk: { pitch: 0.98, brightness: 0.4, warmth: 0.9 },
  night: { pitch: 0.95, brightness: 0.2, warmth: 1.0 },
}

// Intervalli per era (semitoni dalla base)
const ERA_INTERVALS = [0, 2, 4, 5, 7, 9, 11] // Scala maggiore

// Frequenze per stagione (modifica il filtro)
const SEASON_FILTERS = {
  growth: { frequency: 800, Q: 1.5 },    // Più brillante
  peak: { frequency: 1200, Q: 2.0 },     // Massima apertura
  harvest: { frequency: 600, Q: 1.0 },   // Medio
  dormant: { frequency: 300, Q: 0.8 },   // Più scuro, ovattato
}

// ============================================================================
// TYPES
// ============================================================================

interface WorldState {
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  season: 'growth' | 'peak' | 'harvest' | 'dormant'
  era: number
  population: number
  maxPopulation: number
  averageEnergy: number
  availableEnergy?: number
}

interface ResonanceNodes {
  oscillators: OscillatorNode[]
  gains: GainNode[]
  filter: BiquadFilterNode
  masterGain: GainNode
  lfo: OscillatorNode
  lfoGain: GainNode
  reverb: ConvolverNode | null
}

// ============================================================================
// HOOK
// ============================================================================

export function useWorldResonance() {
  const [enabled, setEnabled] = useState(false)
  const [volume, setVolume] = useState(0.15) // Volume basso per il drone

  const audioContextRef = useRef<AudioContext | null>(null)
  const nodesRef = useRef<ResonanceNodes | null>(null)
  const currentStateRef = useRef<WorldState | null>(null)

  // Crea un impulso di riverbero semplice
  const createImpulseResponse = useCallback((ctx: AudioContext, duration: number = 3, decay: number = 2): AudioBuffer => {
    const sampleRate = ctx.sampleRate
    const length = sampleRate * duration
    const impulse = ctx.createBuffer(2, length, sampleRate)

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel)
      for (let i = 0; i < length; i++) {
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay)
      }
    }

    return impulse
  }, [])

  // Inizializza il sistema audio
  const initAudio = useCallback((): boolean => {
    if (audioContextRef.current) return true

    try {
      audioContextRef.current = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)()
      return true
    } catch (e) {
      console.error('[RESONANCE] Failed to create AudioContext:', e)
      return false
    }
  }, [])

  // Crea i nodi audio per la risonanza
  const createNodes = useCallback((ctx: AudioContext): ResonanceNodes => {
    // Master gain (volume finale)
    const masterGain = ctx.createGain()
    masterGain.gain.value = 0 // Inizia silenzioso
    masterGain.connect(ctx.destination)

    // Riverbero
    let reverb: ConvolverNode | null = null
    try {
      reverb = ctx.createConvolver()
      reverb.buffer = createImpulseResponse(ctx, 4, 2.5)
      reverb.connect(masterGain)
    } catch (e) {
      console.warn('[RESONANCE] Reverb not supported')
    }

    // Filtro passa-basso per il timbro
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 600
    filter.Q.value = 1
    if (reverb) {
      filter.connect(reverb)
    }
    filter.connect(masterGain) // Anche direct per bilanciare

    // LFO per modulazione lenta (respiro del mondo)
    const lfo = ctx.createOscillator()
    const lfoGain = ctx.createGain()
    lfo.type = 'sine'
    lfo.frequency.value = 0.08 // ~5 secondi per ciclo (respiro lento)
    lfoGain.gain.value = 0.1
    lfo.connect(lfoGain)
    lfo.start()

    // Crea oscillatori per ogni armonica
    const oscillators: OscillatorNode[] = []
    const gains: GainNode[] = []

    HARMONICS.forEach((harmonic, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      // Tipo di onda varia per armonica (più armoniche alte = più "aria")
      osc.type = i < 3 ? 'sine' : i < 5 ? 'triangle' : 'sine'
      osc.frequency.value = VAEL_BASE_FREQUENCY * harmonic

      // Volume decresce per armoniche alte (serie naturale)
      gain.gain.value = 0.3 / (i + 1)

      // LFO modula il gain leggermente
      lfoGain.connect(gain.gain)

      osc.connect(gain)
      gain.connect(filter)

      oscillators.push(osc)
      gains.push(gain)

      osc.start()
    })

    return {
      oscillators,
      gains,
      filter,
      masterGain,
      lfo,
      lfoGain,
      reverb,
    }
  }, [createImpulseResponse])

  // Aggiorna la risonanza in base allo stato del mondo
  const updateResonance = useCallback((worldState: WorldState) => {
    const ctx = audioContextRef.current
    const nodes = nodesRef.current
    if (!ctx || !nodes || !enabled) return

    currentStateRef.current = worldState

    const now = ctx.currentTime
    const transitionTime = 3 // Transizioni lente e fluide

    // 1. Calcola la frequenza base modificata per era
    const eraInterval = ERA_INTERVALS[worldState.era % ERA_INTERVALS.length]
    const eraMultiplier = Math.pow(2, eraInterval / 12) // Semitoni a rapporto frequenza

    // 2. Applica modificatore del ciclo
    const cycleModifier = CYCLE_MODIFIERS[worldState.cycle]
    const baseFreq = VAEL_BASE_FREQUENCY * eraMultiplier * cycleModifier.pitch

    // 3. Aggiorna frequenze oscillatori
    nodes.oscillators.forEach((osc, i) => {
      const harmonic = HARMONICS[i]
      // Leggera detuning per "battimenti" organici
      const detune = Math.sin(i * 0.7) * 3
      osc.frequency.linearRampToValueAtTime(
        baseFreq * harmonic + detune,
        now + transitionTime
      )
    })

    // 4. Aggiorna guadagni basati su popolazione
    const populationRatio = Math.min(1, worldState.population / worldState.maxPopulation)
    const numActiveHarmonics = Math.floor(3 + populationRatio * 5) // 3-8 armoniche attive

    nodes.gains.forEach((gain, i) => {
      const isActive = i < numActiveHarmonics
      const baseGain = isActive ? 0.25 / (i + 1) : 0

      // Modifica per "brightness" del ciclo
      const brightnessMultiplier = i > 3 ? cycleModifier.brightness : 1

      gain.gain.linearRampToValueAtTime(
        baseGain * brightnessMultiplier,
        now + transitionTime
      )
    })

    // 5. Aggiorna filtro per stagione
    const seasonFilter = SEASON_FILTERS[worldState.season]
    nodes.filter.frequency.linearRampToValueAtTime(
      seasonFilter.frequency,
      now + transitionTime
    )
    nodes.filter.Q.linearRampToValueAtTime(
      seasonFilter.Q,
      now + transitionTime
    )

    // 6. Intensità basata su energia media
    const energyFactor = worldState.averageEnergy / 100
    const intensity = 0.5 + energyFactor * 0.5 // 0.5-1.0

    // 7. LFO speed basata su popolazione (più animae = più "vivo")
    const lfoSpeed = 0.05 + populationRatio * 0.1 // 0.05-0.15 Hz
    nodes.lfo.frequency.linearRampToValueAtTime(lfoSpeed, now + transitionTime)

    // 8. Volume master
    nodes.masterGain.gain.linearRampToValueAtTime(
      volume * intensity * cycleModifier.warmth,
      now + transitionTime
    )

  }, [enabled, volume])

  // Start resonance
  const startResonance = useCallback(() => {
    if (!initAudio()) return

    const ctx = audioContextRef.current!

    if (ctx.state === 'suspended') {
      ctx.resume()
    }

    if (!nodesRef.current) {
      nodesRef.current = createNodes(ctx)
    }

    // Fade in
    const now = ctx.currentTime
    nodesRef.current.masterGain.gain.linearRampToValueAtTime(volume, now + 2)

    setEnabled(true)
  }, [initAudio, createNodes, volume])

  // Stop resonance
  const stopResonance = useCallback(() => {
    const ctx = audioContextRef.current
    const nodes = nodesRef.current

    if (ctx && nodes) {
      const now = ctx.currentTime
      // Fade out
      nodes.masterGain.gain.linearRampToValueAtTime(0, now + 1)

      // Cleanup after fadeout
      setTimeout(() => {
        nodes.oscillators.forEach(osc => {
          try { osc.stop() } catch (e) { /* ignore */ }
        })
        try { nodes.lfo.stop() } catch (e) { /* ignore */ }
        nodesRef.current = null
      }, 1500)
    }

    setEnabled(false)
  }, [])

  // Toggle
  const toggleResonance = useCallback(() => {
    if (enabled) {
      stopResonance()
    } else {
      startResonance()
    }
  }, [enabled, startResonance, stopResonance])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (nodesRef.current) {
        nodesRef.current.oscillators.forEach(osc => {
          try { osc.stop() } catch (e) { /* ignore */ }
        })
        try { nodesRef.current.lfo.stop() } catch (e) { /* ignore */ }
      }
      if (audioContextRef.current) {
        audioContextRef.current.close()
      }
    }
  }, [])

  return {
    enabled,
    volume,
    setVolume,
    toggleResonance,
    updateResonance,
    startResonance,
    stopResonance,
  }
}

export default useWorldResonance
