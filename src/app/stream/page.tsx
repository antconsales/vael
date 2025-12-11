'use client'

/**
 * VAEL - Stream Page
 *
 * Mirror esatto di /interactive per OBS/streaming.
 * Stessa canvas, stesso audio, ma fullscreen senza UI.
 *
 * L'universo canta sempre - audio sempre attivo.
 */

import { useEffect, useRef } from 'react'
import { useVael } from '@/hooks/useVael'
import { useWorldAudioAutoStart } from '@/hooks/useWorldAudio'
import { WorldState } from '@/lib/audio/WorldAudio'
import WorldCanvas from '@/components/WorldCanvas'
import { LayerVisibility } from '@/components/MapLegend'

export default function StreamPage() {
  const {
    snapshot,
    stats,
    isLoading,
  } = useVael()

  // World Audio - sempre vivo
  const worldAudio = useWorldAudioAutoStart()

  // Track population changes for audio events
  const lastStatsRef = useRef<{ population: number; era: number } | null>(null)

  // All layers visible
  const layerVisibility: LayerVisibility = {
    animae: true,
    resourcesOrganic: true,
    resourcesInorganic: true,
    resourcesAlien: true,
    weather: true,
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
        />
      )}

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
    </div>
  )
}
