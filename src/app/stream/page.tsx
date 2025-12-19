'use client'

/**
 * VAEL - Stream Page
 *
 * Exact mirror of /interactive for OBS/streaming.
 * Same canvas, same audio, but fullscreen without UI.
 *
 * The universe always sings - audio always active.
 */

import { useEffect, useRef, useState } from 'react'
import { useVael } from '@/hooks/useVael'
import { useWorldAudio } from '@/hooks/useWorldAudio'
import { WorldState } from '@/lib/audio/WorldAudio'
import WorldCanvas from '@/components/WorldCanvas'
import { LayerVisibility } from '@/components/MapLegend'
import CosmoHUD from '@/components/CosmoHUD'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'
import { useGeminiNarrator } from '@/hooks/useGeminiNarrator'
import { useNarratorVoice } from '@/hooks/useNarratorVoice'

export default function StreamPage() {
  const {
    snapshot,
    stats,
    isLoading,
  } = useVael()

  // Audio state - visible to user
  const [showAudioPrompt, setShowAudioPrompt] = useState(true)

  // World Audio - manual control for button
  const worldAudio = useWorldAudio()

  // Narrator Voice - Gandalf-style TTS for LLM narrations (ENGLISH)
  const narratorVoice = useNarratorVoice({
    language: 'en',
    rate: 0.8,    // Slightly slow for dramatic effect
    pitch: 0.65,  // Deep voice like a wise narrator
    volume: 0.95,
    enabled: true,
  })

  // Gemini LLM Narrator - generates poetic narrations (ENGLISH)
  const geminiStats = stats ? {
    population: stats.population,
    era: stats.era,
    eraName: stats.eraName,
    tick: stats.tick,
    averageEnergy: stats.averageEnergy,
    maxGeneration: stats.maxGeneration,
    cycle: snapshot?.time.cycle,
  } : null
  useGeminiNarrator(geminiStats, {
    enabled: true,
    language: 'en',  // English narrations
    onNarration: narratorVoice.speak,
  })

  // Handle audio activation - enables BOTH world audio AND narrator voice
  const handleEnableAudio = async () => {
    const success = await worldAudio.init()
    if (success) {
      setShowAudioPrompt(false)
      // Test narrator voice with a dramatic welcome message
      setTimeout(() => {
        narratorVoice.speak('VAEL. The world of Animae welcomes you... to witness life itself.')
      }, 1000)
    }
  }

  // Track population changes for audio events
  const lastStatsRef = useRef<{ population: number; era: number } | null>(null)

  // All layers visible
  const layerVisibility: LayerVisibility = {
    // Core layers
    animae: true,
    resourcesOrganic: true,
    resourcesInorganic: true,
    resourcesAlien: true,
    weather: true,
    // Advanced layers (PR #6) - narrative on for stream
    cognition: false,
    culture: false,
    narrative: true,
  }

  // Update WorldAudio with world state
  useEffect(() => {
    if (!snapshot || !stats) return

    const audioState: WorldState = {
      tick: snapshot.time.tick,
      cycle: snapshot.time.cycle as 'dawn' | 'day' | 'dusk' | 'night',
      cycleProgress: (snapshot.time as { cycleProgress?: number }).cycleProgress || 0.5,
      population: stats.population,
      averageEnergy: stats.averageEnergy,
      averageEmotion: stats.averageEnergy > 50 ? 0.5 : -0.3,
      births: 0,
      deaths: 0,
      weatherEvents: snapshot.weather?.map(w => ({
        type: w.type,
        intensity: w.intensity || 0.5,
        position: w.position || { x: 0, y: 0 },
      })) || [],
      animae: snapshot.animae.slice(0, 20).map(a => ({
        id: a.id,
        state: a.state || 'exploring',
        energy: a.energy,
        position: a.position,
        hue: a.hue,
        generation: a.generation,
        // Neural signals for evolved voices (from NEAT network)
        signals: a.signals,
      })),
    }

    worldAudio.updateWorld(audioState)
  }, [snapshot, stats, worldAudio])

  // Detect births/deaths for audio events
  useEffect(() => {
    if (!stats) return

    const lastStats = lastStatsRef.current
    if (!lastStats) {
      lastStatsRef.current = { population: stats.population, era: stats.era }
      return
    }

    if (stats.population > lastStats.population) {
      const births = Math.min(stats.population - lastStats.population, 3)
      for (let i = 0; i < births; i++) {
        worldAudio.playBirth({ x: 40, y: 30 })
      }
    } else if (stats.population < lastStats.population) {
      const deaths = Math.min(lastStats.population - stats.population, 3)
      for (let i = 0; i < deaths; i++) {
        worldAudio.playDeath({ x: 40, y: 30 })
      }
    }

    if (stats.era > lastStats.era) {
      worldAudio.playTranscendence({ x: 40, y: 30 })
    }

    lastStatsRef.current = { population: stats.population, era: stats.era }
  }, [stats, worldAudio])

  // Update Cosmo UI Bridge with world state (same as interactive)
  useEffect(() => {
    if (!snapshot || !stats) return

    const bridge = getCosmoUIBridge()

    // Update world stats badges
    bridge.addBadge({
      id: 'world-population',
      label: `${stats.population} Animae`,
      variant: 'info',
      icon: 'user',
      position: 'top-left',
    })

    bridge.addBadge({
      id: 'world-era',
      label: stats.eraName,
      variant: 'neutral',
      icon: 'clock',
      position: 'top-center',
    })

    // Average energy ring
    bridge.setProgressRing({
      id: 'world-avg-energy',
      value: stats.averageEnergy,
      variant: stats.averageEnergy < 30 ? 'error' :
               stats.averageEnergy < 60 ? 'warning' : 'success',
      size: 40,
      showValue: true,
      label: 'Avg Energy',
      position: 'bottom-left',
    })
  }, [snapshot, stats])

  // Loading state
  if (isLoading && !snapshot) {
    return (
      <div className="fixed inset-0 bg-[#0a0a0f] flex items-center justify-center">
        <div className="text-center">
          <div className="mb-4 text-6xl animate-pulse opacity-30">~</div>
          <div className="text-2xl text-white font-light tracking-widest">
            VAEL
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-[#0a0a0f] overflow-hidden">
      {/* Canvas fullscreen - same as interactive */}
      {snapshot && (
        <WorldCanvas
          animae={snapshot.animae}
          islands={snapshot.islands}
          bounds={snapshot.bounds}
          resources={snapshot.resources}
          weather={snapshot.weather}
          cycle={snapshot.time.cycle}
          selectedAnimaId={null}
          onAnimaClick={() => {}}
          layerVisibility={layerVisibility}
          smartCameraEnabled={true}
          pseudo3DEnabled={true}
          currentTick={stats?.tick || 0}
        />
      )}

      {/* Cosmo UI HUD Overlay */}
      <CosmoHUD />

      {/* Minimal overlay for stats */}
      {stats && (
        <div className="absolute bottom-4 left-4 text-xs text-white/30 font-mono">
          <div>{stats.eraName}</div>
          <div>{stats.population} Animae · Era {stats.era}</div>
        </div>
      )}

      {/* VAEL watermark */}
      <div className="absolute top-4 left-4 text-white/20 text-sm tracking-widest">
        VAEL
      </div>

      {/* Audio activation button - only show if audio not active */}
      {showAudioPrompt && !worldAudio.isInitialized && (
        <button
          onClick={handleEnableAudio}
          className="absolute top-4 right-4 px-4 py-2 bg-white/10 hover:bg-white/20
                     border border-white/20 rounded-lg text-white/70 hover:text-white
                     transition-all duration-300 backdrop-blur-sm flex items-center gap-2"
        >
          <span className="text-lg">♪</span>
          <span className="text-sm">Enable Audio</span>
        </button>
      )}

      {/* Audio indicator when active */}
      {worldAudio.isInitialized && (
        <button
          onClick={worldAudio.toggleMute}
          className="absolute top-4 right-4 p-2 bg-white/5 hover:bg-white/10
                     border border-white/10 rounded-lg text-white/50 hover:text-white/70
                     transition-all duration-300"
          title={worldAudio.isMuted ? 'Unmute' : 'Mute'}
        >
          <span className="text-lg">{worldAudio.isMuted ? '🔇' : '🔊'}</span>
        </button>
      )}
    </div>
  )
}
