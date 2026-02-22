'use client'

/**
 * VAEL - Interactive Mode (Client-Side Rendering)
 *
 * Pagina originale con rendering client-side completo.
 * Per chi preferisce l'esperienza interattiva completa.
 */

import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useVael, useVaelActions, AnimaSnapshot } from '@/hooks/useVael'
import { useWorldAudioAutoStart } from '@/hooks/useWorldAudio'
import { WorldState } from '@/lib/audio/WorldAudio'
import useSemanticZoom from '@/hooks/useSemanticZoom'
import WorldCanvas from '@/components/WorldCanvas'
import Sidebar from '@/components/Sidebar'
// StimuliPanel and MetricsPanel removed - consolidated into Sidebar
import MapLegend, { LayerVisibility } from '@/components/MapLegend'
import { DirectMessagePanel, PhaseIndicator, DirectMessageToast } from '@/components/DirectMessagePanel'
import NeatVizPanel from '@/components/NeatVizPanel'
// CosmoHUD removed - was causing UI clutter with floating badges
import { useGeminiNarrator } from '@/hooks/useGeminiNarrator'
import { useNarratorVoice } from '@/hooks/useNarratorVoice'
import MuseumPanel from '@/components/MuseumPanel'
import DeepZoomOverlay from '@/components/DeepZoomOverlay'
import { useDeepZoom } from '@/hooks/useDeepZoom'
import { WORLD } from '@/lib/engine/constants'
import { getUnreadMessages, type DirectMessage } from '@/lib/engine'
import type { CameraDirectorBackend } from '@/hooks/useSmartCamera'
import type { CameraDirectorStatus, AnimaContextAction } from '@/components/WorldCanvas'
import type { CameraShot } from '@/lib/kronos/CameraDirectorAI'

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
  const [neatPanelExpanded, setNeatPanelExpanded] = useState(false) // Start collapsed
  const [cameraBackend, setCameraBackend] = useState<CameraDirectorBackend>('functiongemma')
  const [cameraStatus, setCameraStatus] = useState<CameraDirectorStatus | null>(null)
  const [cameraHistory, setCameraHistory] = useState<Array<CameraShot & { timestamp: number }>>([])

  // Fourth Wall System state
  const [showDirectMessages, setShowDirectMessages] = useState(false)
  const [activeToast, setActiveToast] = useState<DirectMessage | null>(null)

  // Museum of Eras
  const [showMuseum, setShowMuseum] = useState(false)

  // Deep Zoom
  const deepZoom = useDeepZoom()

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

  // REMOVED: Cosmo UI badges - were causing "random spawning" effect
  // Stats are now shown only in the header bar, not duplicated as floating badges

  // Welcome state - shown as inline tooltip, not floating card
  const [showWelcome, setShowWelcome] = useState(true)

  const handleAnimaClick = useCallback(
    (anima: AnimaSnapshot) => {
      const isNewSelection = anima.id !== selectedAnima?.id
      selectAnima(isNewSelection ? anima : null)

      if (isNewSelection) {
        worldAudio.playDiscovery(anima.position)
        // Info shown in sidebar, not as floating cards
        setShowWelcome(false) // Hide welcome when user starts interacting
        if (!showSidebar) setShowSidebar(true) // Auto-show sidebar on selection
      }
    },
    [selectAnima, selectedAnima, worldAudio, showSidebar]
  )

  // Handler per eventi cosmici (aurora, eclipse, etc.) - trigger suoni
  const handleCameraShot = useCallback((shot: CameraShot) => {
    setCameraHistory(prev => [{ ...shot, timestamp: Date.now() }, ...prev.slice(0, 9)])
  }, [])

  const handleCosmicEvent = useCallback(
    (eventType: string, durationSec: number) => {
      if (eventType === 'aurora') {
        worldAudio.playAurora(durationSec)
      }
      // Altri eventi cosmici possono avere suoni in futuro
    },
    [worldAudio]
  )

  // Anima context menu actions (right-click / long-press)
  const vaelActions = useVaelActions()
  const handleAnimaContextAction = useCallback(
    (anima: AnimaSnapshot, action: AnimaContextAction) => {
      switch (action) {
        case 'focus':
          selectAnima(anima)
          break
        case 'details':
          selectAnima(anima)
          if (!showSidebar) setShowSidebar(true)
          break
        case 'gift':
          vaelActions.giftEnergy(anima.position.x < 40 ? 'grove' : 'nexus', 10)
          break
        case 'communicate':
          selectAnima(anima)
          if (!showSidebar) setShowSidebar(true)
          // Switch to interact tab by triggering selection first
          break
      }
    },
    [selectAnima, showSidebar, vaelActions]
  )

  // Camera auto-mode pause state
  const [cameraPaused, setCameraPaused] = useState(false)

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore when typing in inputs
      const tag = document.activeElement?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      switch (e.key) {
        case 'Escape': // ESC: exit deep zoom
          if (deepZoom.isActive) {
            deepZoom.exit()
          }
          break
        case ' ': // Space: pause/resume camera auto-mode
          e.preventDefault()
          setCameraPaused(prev => !prev)
          break
        case '1':
        case '2':
        case '3':
          // 1=Smart, 2=FunctionGemma, 3=Gemini
          {
            const backends: CameraDirectorBackend[] = ['smart', 'functiongemma', 'gemini']
            setCameraBackend(backends[Number(e.key) - 1])
          }
          break
        case 'f':
        case 'F': // F: toggle fullscreen
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.()
          } else {
            document.exitFullscreen?.()
          }
          break
        case 'm':
        case 'M': // M: toggle mute
          worldAudio.toggleMute()
          break
        case 'Tab': // Tab: toggle sidebar
          e.preventDefault()
          setShowSidebar(prev => !prev)
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [worldAudio, deepZoom])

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

            {/* Camera Backend Toggle */}
            <div className="hidden md:flex items-center gap-0.5 bg-white/5 rounded-lg p-0.5" title="Camera Director Backend">
              {([
                { id: 'smart' as const, label: 'Smart', icon: '⚡' },
                { id: 'functiongemma' as const, label: 'FG', icon: '🧠' },
                { id: 'gemini' as const, label: 'Gemini', icon: '✦' },
              ]).map(({ id, label, icon }) => (
                <button
                  key={id}
                  onClick={() => setCameraBackend(id)}
                  className={`px-2 py-1 text-xs rounded-md transition-all ${
                    cameraBackend === id
                      ? 'bg-white/15 text-white shadow-sm'
                      : 'text-white/40 hover:text-white/70 hover:bg-white/5'
                  }`}
                  title={`Camera: ${id === 'smart' ? 'Rule-based only' : id === 'functiongemma' ? 'FunctionGemma (offline AI)' : 'Gemini (cloud API)'}`}
                >
                  <span className="mr-1">{icon}</span>{label}
                </button>
              ))}
            </div>

            {/* FunctionGemma Status Indicator */}
            {cameraBackend === 'functiongemma' && cameraStatus && (
              <div
                className="hidden md:flex items-center gap-1.5 text-xs"
                title={
                  cameraStatus.online
                    ? `FunctionGemma online via ${cameraStatus.backend}${cameraStatus.modelLoaded ? '' : ' (model not loaded)'}` +
                      `\nLatency: ${cameraStatus.latencyMs}ms` +
                      `\nAI calls: ${cameraStatus.aiCalls} | Fallback: ${cameraStatus.fallbackCalls}`
                    : 'FunctionGemma offline — using rule-based fallback'
                }
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    cameraStatus.online
                      ? cameraStatus.modelLoaded
                        ? 'bg-emerald-400 shadow-[0_0_4px_rgba(52,211,153,0.5)]'
                        : 'bg-yellow-400 shadow-[0_0_4px_rgba(250,204,21,0.5)]'
                      : 'bg-white/30'
                  }`}
                />
                <span className={cameraStatus.online ? 'text-white/60' : 'text-white/30'}>
                  {cameraStatus.online ? 'FG' : 'Fallback'}
                </span>
                {cameraStatus.online && cameraStatus.latencyMs > 0 && (
                  <span className="text-white/30">{cameraStatus.latencyMs}ms</span>
                )}
              </div>
            )}

            {/* Museum of Eras */}
            <button
              onClick={() => setShowMuseum(true)}
              className="hidden md:flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/5 text-white/40 hover:text-amber-300 hover:bg-amber-500/10 transition-colors text-xs"
              title="Museum of Eras"
            >
              <span>🏛</span>
              <span>Museo</span>
            </button>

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
                onAnimaContextAction={handleAnimaContextAction}
                layerVisibility={layerVisibility}
                pseudo3DEnabled={true}
                currentTick={stats?.tick || 0}
                onCosmicEvent={handleCosmicEvent}
                smartCameraEnabled={!cameraPaused}
                cameraBackend={cameraBackend}
                onCameraStatus={setCameraStatus}
                onCameraShot={handleCameraShot}
                onDeepZoomEnter={(animaId) => deepZoom.enter(animaId)}
              />
              {/* Welcome tooltip - inline, non-intrusive */}
              {showWelcome && (
                <div className="absolute bottom-20 right-4 z-20 max-w-xs animate-fade-in">
                  <div className="bg-black/80 backdrop-blur-sm rounded-lg p-3 border border-white/20 shadow-lg">
                    <button
                      onClick={() => setShowWelcome(false)}
                      className="absolute top-1 right-2 text-white/40 hover:text-white text-lg"
                    >
                      ×
                    </button>
                    <div className="text-sm text-white/90 pr-4">
                      Click su un'Anima per vedere i dettagli nella sidebar.
                    </div>
                  </div>
                </div>
              )}
              {/* Deep Zoom Overlay */}
              {deepZoom.isActive && selectedAnima && (
                <DeepZoomOverlay
                  level={deepZoom.level}
                  levelIndex={deepZoom.levelIndex}
                  data={deepZoom.data}
                  progress={deepZoom.progress}
                  transitioning={deepZoom.transitioning}
                  animaName={selectedAnima.name}
                  animaHue={selectedAnima.hue}
                  onDeeper={deepZoom.goDeeper}
                  onShallower={deepZoom.goShallower}
                  onExit={deepZoom.exit}
                />
              )}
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
            <div className="flex items-center gap-3">
              {snapshot && (
                <span>
                  Tick {snapshot.time.tick.toLocaleString()} - {snapshot.animae.length} Animae visibili
                </span>
              )}
              {cameraPaused && (
                <span className="text-amber-400/70">⏸ Camera pausa</span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <span className="hidden md:inline text-white/20" title="Space:pausa M:mute F:fullscreen Tab:sidebar 1-3:camera">
                ⌨ Space·M·F·Tab·1-3
              </span>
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

      {/* Sidebar - simplified, single panel */}
      {showSidebar && (
        <div className="flex w-72 flex-col border-l border-white/10">
          <Sidebar
            stats={stats}
            selectedAnima={selectedAnima}
            isConnected={isConnected}
            onClose={() => setShowSidebar(false)}
            cameraHistory={cameraHistory}
          />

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

      {/* Museum of Eras */}
      {showMuseum && (
        <MuseumPanel onClose={() => setShowMuseum(false)} />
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
