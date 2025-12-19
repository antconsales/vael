'use client'

/**
 * VAEL - Interactive Mode (Client-Side Rendering)
 *
 * Pagina originale con rendering client-side completo.
 * Per chi preferisce l'esperienza interattiva completa.
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useVael, AnimaSnapshot } from '@/hooks/useVael'
import { useWorldAudioAutoStart } from '@/hooks/useWorldAudio'
import { WorldState } from '@/lib/audio/WorldAudio'
import useSemanticZoom from '@/hooks/useSemanticZoom'
import WorldCanvas from '@/components/WorldCanvas'
import Sidebar from '@/components/Sidebar'
import StimuliPanel from '@/components/StimuliPanel'
import MetricsPanel from '@/components/MetricsPanel'
import MapLegend, { LayerVisibility } from '@/components/MapLegend'
import { DirectMessagePanel, PhaseIndicator, DirectMessageToast } from '@/components/DirectMessagePanel'
import NeatVizPanel from '@/components/NeatVizPanel'
import CosmoHUD, { useCosmoUI } from '@/components/CosmoHUD'
import { getCosmoUIBridge } from '@/lib/cosmo/CosmoUIBridge'
import { useGeminiNarrator } from '@/hooks/useGeminiNarrator'
import { useNarratorVoice } from '@/hooks/useNarratorVoice'
import { WORLD } from '@/lib/engine/constants'
import { getUnreadMessages, type DirectMessage } from '@/lib/engine'

// Icons
const VolumeOnIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
  </svg>
)

const VolumeOffIcon = () => (
  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
  </svg>
)

type PanelType = 'info' | 'stimuli' | 'metrics'

export default function InteractivePage() {
  const {
    snapshot,
    stats,
    isConnected,
    isLoading,
    error,
    selectedAnima,
    selectAnima,
  } = useVael()

  // World Audio - sempre vivo, l'universo canta sempre
  const worldAudio = useWorldAudioAutoStart()

  const { patterns, updateZoom } = useSemanticZoom()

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
  const { rateLimitStats, triggerNarration } = useGeminiNarrator(geminiStats, {
    enabled: true,
    language: 'en',  // English narrations
    onNarration: narratorVoice.speak,
  })

  const [showSidebar, setShowSidebar] = useState(true)
  const [activePanel, setActivePanel] = useState<PanelType>('info')
  const [neatPanelExpanded, setNeatPanelExpanded] = useState(true)

  // Fourth Wall System state
  const [showDirectMessages, setShowDirectMessages] = useState(false)
  const [activeToast, setActiveToast] = useState<DirectMessage | null>(null)

  // Track population changes for audio events
  const lastStatsRef = useRef<{ population: number; era: number } | null>(null)

  // Check for new messages periodically
  useEffect(() => {
    const checkMessages = () => {
      const unread = getUnreadMessages()
      if (unread.length > 0 && !activeToast && !showDirectMessages) {
        const urgent = unread.find(m => m.requiresResponse || m.tone === 'dark' || m.tone === 'desperate')
        if (urgent) {
          setActiveToast(urgent)
        }
      }
    }
    const interval = setInterval(checkMessages, 5000)
    return () => clearInterval(interval)
  }, [activeToast, showDirectMessages])

  // Layer visibility state
  const [layerVisibility, setLayerVisibility] = useState<LayerVisibility>({
    // Core layers
    animae: true,
    resourcesOrganic: true,
    resourcesInorganic: true,
    resourcesAlien: true,
    weather: true,
    // Advanced layers (PR #6)
    cognition: false,
    culture: false,
    narrative: true,
  })

  const handleLayerToggle = useCallback((layer: keyof LayerVisibility) => {
    setLayerVisibility(prev => ({
      ...prev,
      [layer]: !prev[layer],
    }))
  }, [])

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

  // Update semantic zoom when snapshot changes
  useEffect(() => {
    if (snapshot && snapshot.animae.length > 0) {
      updateZoom(null, snapshot.animae as unknown as Parameters<typeof updateZoom>[1], snapshot.time.tick)
    }
  }, [snapshot, updateZoom])

  // Update Cosmo UI Bridge with world state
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

  // Welcome notification on first load
  const welcomeShownRef = useRef(false)
  useEffect(() => {
    if (!snapshot || welcomeShownRef.current) return
    welcomeShownRef.current = true

    const bridge = getCosmoUIBridge()
    bridge.addHudCard({
      title: 'Benvenuto in VAEL',
      content: 'Osserva le Animae vivere, evolvere, formare legami. Click su un\'Anima per saperne di più.',
      variant: 'info',
      icon: 'star',
      position: 'bottom-right',
      autoHideAfterSeconds: 8,
      dismissible: true,
    })
  }, [snapshot])

  const handleAnimaClick = useCallback(
    (anima: AnimaSnapshot) => {
      const isNewSelection = anima.id !== selectedAnima?.id
      selectAnima(isNewSelection ? anima : null)

      if (isNewSelection) {
        worldAudio.playDiscovery(anima.position)

        // Show Anima info via CosmoUI
        const bridge = getCosmoUIBridge()
        bridge.addHudCard({
          title: anima.name,
          content: `Gen ${anima.generation} • ${anima.state} • ${Math.round(anima.energy)}% energia`,
          variant: anima.energy < 30 ? 'warning' : 'success',
          icon: 'star',
          position: 'center-right',
          autoHideAfterSeconds: 5,
          dismissible: true,
        })

        // Update Anima-specific progress ring
        bridge.setProgressRing({
          id: `anima-${anima.id}-energy`,
          value: anima.energy,
          variant: anima.energy < 20 ? 'error' :
                   anima.energy < 50 ? 'warning' : 'success',
          size: 48,
          showValue: true,
          label: anima.name,
          position: 'center-right',
        })
      }
    },
    [selectAnima, selectedAnima, worldAudio]
  )

  // Loading state
  if (isLoading && !snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0f]">
        <div className="text-center">
          <div className="mb-4 text-4xl">~</div>
          <div className="text-lg text-white">Connessione a VAEL...</div>
          <div className="mt-2 text-sm text-white/50">
            Un mondo sta prendendo forma
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-[#0a0a0f] overflow-hidden">
      {/* Main content */}
      <div className="flex flex-1 flex-col min-h-0">
        {/* Header */}
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-white">VAEL</h1>
            <span className="text-xs text-white/30 bg-white/10 px-2 py-0.5 rounded">Interactive</span>
            {stats && (
              <div className="hidden items-center gap-4 text-sm text-white/50 md:flex">
                <span>Era: {stats.eraName}</span>
                <span>-</span>
                <span>Pop: {stats.population}</span>
                <span>-</span>
                <span>Gen: {stats.maxGeneration}</span>
                {patterns.length > 0 && (
                  <>
                    <span>-</span>
                    <span className="text-yellow-400" title={patterns.map(p => p.type).join(', ')}>
                      {patterns.length} pattern{patterns.length > 1 ? 's' : ''}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {error && (
              <span className="text-sm text-red-400">{error}</span>
            )}

            {/* Fourth Wall - Phase Indicator */}
            <button
              onClick={() => setShowDirectMessages(true)}
              className="transition-transform hover:scale-105"
              title="Messaggi dalle Animae"
            >
              <PhaseIndicator />
            </button>

            {/* World Audio toggle - mute/unmute */}
            <button
              onClick={worldAudio.toggleMute}
              className={`rounded-lg p-2 transition-colors ${
                !worldAudio.isMuted
                  ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                  : 'bg-white/10 text-white/50 hover:bg-white/20 hover:text-white'
              }`}
              title={worldAudio.isMuted ? 'Audio Muted' : 'Audio ON'}
            >
              {!worldAudio.isMuted ? <VolumeOnIcon /> : <VolumeOffIcon />}
            </button>

            <button
              onClick={() => setShowSidebar(!showSidebar)}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white hover:bg-white/20"
            >
              {showSidebar ? 'Nascondi' : 'Mostra'} pannello
            </button>
          </div>
        </header>

        {/* Canvas area - fills remaining space */}
        <div className="relative flex-1 min-h-0">
          {snapshot && (
            <>
              <WorldCanvas
                animae={snapshot.animae}
                islands={snapshot.islands}
                bounds={snapshot.bounds}
                resources={snapshot.resources}
                weather={snapshot.weather}
                cycle={snapshot.time.cycle}
                selectedAnimaId={selectedAnima?.id || null}
                onAnimaClick={handleAnimaClick}
                layerVisibility={layerVisibility}
                pseudo3DEnabled={true}
                currentTick={stats?.tick || 0}
              />
              {/* Cosmo UI HUD Overlay */}
              <CosmoHUD />
              <MapLegend
                activeWeather={snapshot.weather || []}
                layerVisibility={layerVisibility}
                onLayerToggle={handleLayerToggle}
              />
            </>
          )}
        </div>

        {/* Footer */}
        <footer className="border-t border-white/10 px-4 py-2">
          <div className="flex items-center justify-between text-xs text-white/30">
            <div>
              {snapshot && (
                <>
                  Tick {snapshot.time.tick.toLocaleString()} - {snapshot.animae.length} Animae visibili
                </>
              )}
            </div>
            <div className="flex items-center gap-4">
              <Link href="/stream" className="hover:text-white/50">
                Stream
              </Link>
              <Link href="/dev/kronos" className="hover:text-white/50">
                Dev
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {/* Sidebar */}
      {showSidebar && (
        <div className="flex w-80 flex-col border-l border-white/10">
          {/* Panel Tabs */}
          <div className="flex border-b border-white/10">
            <button
              onClick={() => setActivePanel('info')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'info'
                  ? 'bg-white/10 text-white'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Info
            </button>
            <button
              onClick={() => setActivePanel('stimuli')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'stimuli'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Stimoli
            </button>
            <button
              onClick={() => setActivePanel('metrics')}
              className={`flex-1 px-3 py-2 text-sm transition-colors ${
                activePanel === 'metrics'
                  ? 'bg-blue-500/20 text-blue-300'
                  : 'text-white/50 hover:bg-white/5 hover:text-white'
              }`}
            >
              Metriche
            </button>
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-hidden">
            {activePanel === 'info' && (
              <Sidebar
                stats={stats}
                selectedAnima={selectedAnima}
                isConnected={isConnected}
              />
            )}
            {activePanel === 'stimuli' && <StimuliPanel />}
            {activePanel === 'metrics' && <MetricsPanel />}
          </div>

          {/* NEAT Visualization - mostra quando un'Anima è selezionata */}
          {selectedAnima && (
            <div className="border-t border-white/10 p-2">
              <NeatVizPanel
                genome={selectedAnima.genome}
                animaName={selectedAnima.name}
                generation={selectedAnima.generation}
                isExpanded={neatPanelExpanded}
                onToggle={() => setNeatPanelExpanded(!neatPanelExpanded)}
              />
            </div>
          )}
        </div>
      )}

      {/* Fourth Wall System - Direct Messages Panel */}
      {showDirectMessages && snapshot && (
        <DirectMessagePanel
          onClose={() => setShowDirectMessages(false)}
          tick={snapshot.time.tick}
        />
      )}

      {/* Fourth Wall System - Toast Notifications */}
      {activeToast && (
        <DirectMessageToast
          message={activeToast}
          onDismiss={() => {
            setActiveToast(null)
            setShowDirectMessages(true)
          }}
        />
      )}
    </div>
  )
}
