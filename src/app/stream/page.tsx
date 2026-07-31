'use client'

/**
 * VAEL - Stream Page (Fluid Zen Edition)
 *
 * Optimized for 24/7 Twitch/YouTube streaming:
 * - Fluid, hypnotic particle visuals (lofi aesthetic)
 * - Auto-start audio (no user interaction needed)
 * - Narrator with subtitles (English)
 * - Cinematic auto-camera system
 * - Error boundaries for crash protection
 * - Date & world uptime display
 *
 * Visual Style: Soft glowing particles, gentle trails, muted pastels
 */

import { useEffect, useRef, useState, useCallback } from 'react'
import { useVael } from '@/hooks/useVael'
import { useWorldAudioAutoStart } from '@/hooks/useWorldAudio'
import { WorldState } from '@/lib/audio/WorldAudio'
import WorldCanvas from '@/components/WorldCanvas'
import { LayerVisibility } from '@/components/MapLegend'
import { useGeminiNarrator } from '@/hooks/useGeminiNarrator'
import { useNarratorVoice } from '@/hooks/useNarratorVoice'
import { ErrorBoundary, SimulationErrorBoundary } from '@/components/ErrorBoundary'
import {
  tickCamera,
  registerInterest,
  updateWorldBounds,
  resetCamera,
  configureCamera,
  type CameraMode,
} from '@/lib/visual/CinematicCamera'

// World creation timestamp (persisted)
const WORLD_BIRTH_DATE = new Date('2024-12-01T00:00:00Z')

// Format uptime as human-readable string
function formatUptime(startDate: Date): string {
  const now = new Date()
  const diff = now.getTime() - startDate.getTime()

  const days = Math.floor(diff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))

  if (days > 0) {
    return `${days}d ${hours}h`
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m`
}

// Format current date
function formatDate(): string {
  const now = new Date()
  return now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  })
}

// Cycle names in English
const CYCLE_NAMES: Record<string, string> = {
  dawn: 'Dawn',
  day: 'Day',
  dusk: 'Dusk',
  night: 'Night',
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t


function StreamPageContent() {
  const {
    snapshot,
    stats,
    isLoading,
  } = useVael()

  // World Audio - aggressive auto-start for streaming
  const worldAudio = useWorldAudioAutoStart()

  // Narrator subtitles state
  const [currentSubtitle, setCurrentSubtitle] = useState<string | null>(null)
  const subtitleTimeoutRef = useRef<NodeJS.Timeout | null>(null)

  // Event indicators state (births, deaths, transcendences, weather, discoveries)
  const [eventIndicators, setEventIndicators] = useState<{
    id: string
    type: 'birth' | 'death' | 'transcendence' | 'weather' | 'discovery' | 'generation' | 'population_milestone'
    count: number
    timestamp: number
    detail?: string // Extra info like weather type or milestone number
    position?: { x: number; y: number }
  }[]>([])
  const indicatorTimeoutsRef = useRef<NodeJS.Timeout[]>([])

  // Track previous state for change detection
  const lastWeatherRef = useRef<string[]>([])
  const lastGenerationRef = useRef<number>(0)
  const populationMilestonesHit = useRef<Set<number>>(new Set())
  // Track animae positions for birth/death notifications
  const previousAnimaeRef = useRef<Map<string, { x: number; y: number }>>(new Map())

  // Cinematic camera state
  const [cameraState, setCameraState] = useState({
    x: 0,
    y: 0,
    zoom: 1,
    mode: 'overview' as CameraMode,
  })
  const cameraTickRef = useRef<number>(0)
  const containerRef = useRef<HTMLDivElement>(null)
  // Store latest animae data for camera tick loop (decoupled from snapshot rate)
  const animaeForCameraRef = useRef<{ id: string; x: number; y: number; energy: number; age: number; generation: number }[]>([])
  const worldScaleFactorRef = useRef<number>(1)

  const projectPosition = useCallback((pos?: { x: number; y: number }) => {
    if (!pos || !snapshot?.bounds) return null
    const { minX, maxX, minY, maxY } = snapshot.bounds
    const worldWidth = maxX - minX || 1
    const worldHeight = maxY - minY || 1

    // Account for camera position - notifications should follow the camera
    const camX = cameraState.x
    const camY = cameraState.y
    const zoom = cameraState.zoom

    // World center
    const worldCenterX = (minX + maxX) / 2
    const worldCenterY = (minY + maxY) / 2

    // Position relative to camera (centered on camera position)
    const relX = pos.x - camX
    const relY = pos.y - camY

    // Apply zoom and convert to percentage (50% = center of screen)
    const xPerc = 50 + (relX / worldWidth) * 100 * zoom
    const yPerc = 50 + (relY / worldHeight) * 100 * zoom

    return {
      left: Math.min(96, Math.max(4, xPerc)),
      top: Math.min(92, Math.max(8, yPerc)),
    }
  }, [snapshot?.bounds, cameraState.x, cameraState.y, cameraState.zoom])

  const eventCallouts = eventIndicators.filter(e => e.position)

  // Try immediate init for stream mode
  useEffect(() => {
    const tryAutoInit = async () => {
      await new Promise(r => setTimeout(r, 500))
      await worldAudio.init()
    }
    tryAutoInit()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup pending indicator timeouts on unmount
  useEffect(() => {
    return () => {
      indicatorTimeoutsRef.current.forEach(clearTimeout)
      indicatorTimeoutsRef.current = []
    }
  }, [])

  // Handle narration with subtitles
  const handleNarration = useCallback((text: string) => {
    // Clear previous timeout
    if (subtitleTimeoutRef.current) {
      clearTimeout(subtitleTimeoutRef.current)
    }

    // Show subtitle
    setCurrentSubtitle(text)

    // Calculate display duration based on text length (min 5s, max 15s)
    const duration = Math.min(15000, Math.max(5000, text.length * 80))

    // Auto-hide subtitle
    subtitleTimeoutRef.current = setTimeout(() => {
      setCurrentSubtitle(null)
    }, duration)
  }, [])

  // Narrator Voice - ElevenLabs AI (high quality)
  // Falls back to browser TTS if no API key
  const narratorVoice = useNarratorVoice({
    language: 'en',
    rate: 0.85,
    pitch: 0.7,
    volume: 0.9,
    enabled: true,  // ENABLED - uses ElevenLabs if API key present
  })

  // Combined narration handler: TTS + subtitles
  const speakWithSubtitles = useCallback((text: string) => {
    narratorVoice.speak(text)  // ElevenLabs or fallback
    handleNarration(text)      // Show subtitles
  }, [narratorVoice, handleNarration])

  // Gemini LLM Narrator (ENGLISH)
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
    language: 'en',
    onNarration: speakWithSubtitles,
  })

  // Track population changes for audio events
  const lastStatsRef = useRef<{ population: number; era: number } | null>(null)

  // Layer visibility - only what's intuitive and beautiful
  const layerVisibility: LayerVisibility = {
    animae: true,
    resourcesOrganic: true,
    resourcesInorganic: false,  // Confusing, hide it
    resourcesAlien: false,
    weather: false,  // Current weather not impressive, disable
    cognition: false,
    culture: false,
    narrative: false,
  }

  // Reset CinematicCamera on mount and configure for high-frequency ticking.
  // CinematicCamera is a module-level singleton - must reset when entering stream page.
  useEffect(() => {
    resetCamera()
    // Configure durations for ~10fps tick rate (100ms interval).
    // Default durations are tuned for ~2-3fps; multiply by 5x for 10fps.
    configureCamera({
      overviewInterval: 600,   // ~60 seconds between overviews
      overviewDuration: 75,    // ~7.5 seconds for overview
      minFocusDuration: 100,   // ~10 seconds min on a subject
      maxFocusDuration: 250,   // ~25 seconds max before switching
    })
  }, [])

  // Update animae data ref whenever snapshot changes (decoupled from camera tick rate)
  useEffect(() => {
    if (!snapshot) return

    animaeForCameraRef.current = snapshot.animae
      .filter(a => a.energy > 0 && a.position && a.position.x != null && a.position.y != null)
      .map(a => ({
        id: a.id,
        x: a.position.x,
        y: a.position.y,
        energy: a.energy,
        age: a.age || 0,
        generation: a.generation,
      }))

    // Update world scale factor for zoom compensation
    const worldWidth = (snapshot.bounds?.maxX ?? 50) - (snapshot.bounds?.minX ?? -50)
    const REFERENCE_WORLD_SIZE = 80
    worldScaleFactorRef.current = Math.max(1, worldWidth / REFERENCE_WORLD_SIZE)
  }, [snapshot])

  // High-frequency camera tick loop (~10fps) - decoupled from snapshot rate.
  // CinematicCamera's smoothStep uses momentum (DAMPING=0.85, ACCEL=0.035) and needs
  // many iterations per second to produce visible movement.
  useEffect(() => {
    const interval = setInterval(() => {
      const animaeData = animaeForCameraRef.current
      if (animaeData.length === 0) return

      const newCameraState = tickCamera(animaeData, cameraTickRef.current)
      cameraTickRef.current++

      const finalZoom = Math.min(newCameraState.zoom * worldScaleFactorRef.current, 40)
      setCameraState({
        x: newCameraState.x,
        y: newCameraState.y,
        zoom: finalZoom,
        mode: newCameraState.mode,
      })
    }, 100) // 10fps - good balance of smooth movement and CPU usage

    return () => clearInterval(interval)
  }, [])

  // Register interest points for camera
  useEffect(() => {
    if (!stats) return

    const lastStats = lastStatsRef.current
    if (!lastStats) return

    // Birth: find youngest anima (the newborn) and focus camera there
    if (stats.population > lastStats.population) {
      const births = stats.population - lastStats.population
      if (births > 0 && snapshot?.animae.length) {
        const youngest = [...snapshot.animae]
          .filter(a => a.age !== undefined && a.position)
          .sort((a, b) => (a.age || 0) - (b.age || 0))
        const newborn = youngest[0] || snapshot.animae[0]
        if (newborn?.position) {
          registerInterest('birth', newborn.position.x, newborn.position.y, stats.tick || 0, {
            count: births,
            isFirst: lastStats.population === 0,
          })
        }
      }
    }

    // Death: find oldest/lowest-energy anima as proxy for the deceased
    if (stats.population < lastStats.population) {
      const deaths = lastStats.population - stats.population
      if (deaths > 0 && snapshot?.animae.length) {
        const weakest = [...snapshot.animae]
          .filter(a => a.position)
          .sort((a, b) => (a.energy || 0) - (b.energy || 0))
        const dying = weakest[0] || snapshot.animae[0]
        if (dying?.position) {
          registerInterest('death', dying.position.x, dying.position.y, stats.tick || 0, { count: deaths })
        }
      }
    }

    // Era change = very interesting - center on population
    if (stats.era > lastStats.era) {
      const centerAnima = snapshot?.animae[0]
      const cx = centerAnima?.position?.x ?? 0
      const cy = centerAnima?.position?.y ?? 0
      registerInterest('discovery', cx, cy, stats.tick || 0, { isFirst: true })
    }
  }, [stats, snapshot])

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
        signals: a.signals,
      })),
    }

    worldAudio.updateWorld(audioState)
  }, [snapshot, stats, worldAudio])

  // Detect births/deaths for audio events + visual indicators
  useEffect(() => {
    if (!stats || !snapshot?.animae) return

    const lastStats = lastStatsRef.current
    const previousAnimae = previousAnimaeRef.current
    const currentAnimaeMap = new Map<string, { x: number; y: number }>()

    // Build current animae position map
    for (const anima of snapshot.animae) {
      currentAnimaeMap.set(anima.id, { x: anima.position.x, y: anima.position.y })
    }

    if (!lastStats) {
      lastStatsRef.current = { population: stats.population, era: stats.era }
      previousAnimaeRef.current = currentAnimaeMap
      return
    }

    if (stats.population > lastStats.population) {
      const births = Math.min(stats.population - lastStats.population, 3)
      for (let i = 0; i < births; i++) {
        worldAudio.playBirth({ x: 40, y: 30 })
      }

      // Find newly born Animae (in current but not in previous)
      const newAnimae = snapshot.animae.filter(a => !previousAnimae.has(a.id))
      const birthCount = stats.population - lastStats.population

      if (birthCount > 0) {
        // Create indicator for each new birth at their actual position
        for (const newborn of newAnimae.slice(0, 3)) { // Max 3 indicators
          const newIndicator = {
            id: `birth-${Date.now()}-${newborn.id}`,
            type: 'birth' as const,
            count: 1,
            timestamp: Date.now(),
            detail: `+1 birth`,
            position: { x: newborn.position.x, y: newborn.position.y },
          }
          setEventIndicators(prev => [...prev.slice(-5), newIndicator])
          const timeout = setTimeout(() => {
            setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
          }, 4000)
          indicatorTimeoutsRef.current.push(timeout)
        }
      }
    } else if (stats.population < lastStats.population) {
      const deaths = Math.min(lastStats.population - stats.population, 3)
      for (let i = 0; i < deaths; i++) {
        worldAudio.playDeath({ x: 40, y: 30 })
      }

      // Find deceased Animae (in previous but not in current) - use their last known position
      const currentIds = new Set(snapshot.animae.map(a => a.id))
      const deceasedIds = Array.from(previousAnimae.keys()).filter(id => !currentIds.has(id))

      if (deceasedIds.length > 0) {
        // Create indicator for each death at their last known position
        for (const deceasedId of deceasedIds.slice(0, 3)) { // Max 3 indicators
          const lastPos = previousAnimae.get(deceasedId)
          if (lastPos) {
            const newIndicator = {
              id: `death-${Date.now()}-${deceasedId}`,
              type: 'death' as const,
              count: 1,
              timestamp: Date.now(),
              detail: `1 transcendence`,
              position: lastPos,
            }
            setEventIndicators(prev => [...prev.slice(-5), newIndicator])
            const timeout = setTimeout(() => {
              setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
            }, 4000)
            indicatorTimeoutsRef.current.push(timeout)
          }
        }
      }
    }

    if (stats.era > lastStats.era) {
      worldAudio.playTranscendence({ x: 40, y: 30 })
      // Add visual indicator for era change at center
      const centerX = snapshot.animae.reduce((sum, a) => sum + a.position.x, 0) / snapshot.animae.length
      const centerY = snapshot.animae.reduce((sum, a) => sum + a.position.y, 0) / snapshot.animae.length
      const newIndicator = {
        id: `transcendence-${Date.now()}`,
        type: 'transcendence' as const,
        count: 1,
        timestamp: Date.now(),
        detail: 'New Era',
        position: { x: centerX || 40, y: centerY || 30 },
      }
      setEventIndicators(prev => [...prev.slice(-5), newIndicator])
      const timeout = setTimeout(() => {
        setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
      }, 6000)
      indicatorTimeoutsRef.current.push(timeout)
    }

    lastStatsRef.current = { population: stats.population, era: stats.era }
    previousAnimaeRef.current = currentAnimaeMap
  }, [stats, snapshot, worldAudio])

  // Track weather events
  useEffect(() => {
    if (!snapshot?.weather) return

    const currentWeatherTypes = snapshot.weather.map(w => w.type)
    const previousWeather = lastWeatherRef.current

    // Find new weather events
    for (const weatherType of currentWeatherTypes) {
      if (!previousWeather.includes(weatherType)) {
        const weatherNames: Record<string, string> = {
          storm: 'Storm Brewing',
          rain: 'Rain Falls',
          drought: 'Drought Begins',
          aurora: 'Aurora Appears',
          fog: 'Fog Descends',
          wind: 'Winds Rise',
          cosmic: 'Cosmic Event',
          blessing: 'Divine Blessing',
        }
        const newIndicator = {
          id: `weather-${Date.now()}-${weatherType}`,
          type: 'weather' as const,
          count: 1,
          timestamp: Date.now(),
          detail: weatherNames[weatherType] || weatherType,
          position: snapshot.weather.find(w => w.type === weatherType)?.position,
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        const timeout = setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 5000)
        indicatorTimeoutsRef.current.push(timeout)
      }
    }

    lastWeatherRef.current = currentWeatherTypes
  }, [snapshot?.weather])

  // Track new generation records
  useEffect(() => {
    if (!stats) return

    if (stats.maxGeneration > lastGenerationRef.current && lastGenerationRef.current > 0) {
      const newIndicator = {
        id: `generation-${Date.now()}`,
        type: 'generation' as const,
        count: stats.maxGeneration,
        timestamp: Date.now(),
        detail: `Generation ${stats.maxGeneration}`,
        position: snapshot?.animae[Math.floor(Math.random() * snapshot.animae.length)]?.position,
      }
      setEventIndicators(prev => [...prev.slice(-5), newIndicator])
      const timeout = setTimeout(() => {
        setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
      }, 5000)
      indicatorTimeoutsRef.current.push(timeout)
    }

    lastGenerationRef.current = stats.maxGeneration
  }, [stats?.maxGeneration])

  // Track population milestones
  useEffect(() => {
    if (!stats) return

    const milestones = [10, 25, 50, 100, 150, 200, 300, 500, 750, 1000]

    for (const milestone of milestones) {
      if (stats.population >= milestone && !populationMilestonesHit.current.has(milestone)) {
        populationMilestonesHit.current.add(milestone)
        const avgPosition = snapshot?.animae.reduce((acc, a) => {
          return { x: acc.x + a.position.x, y: acc.y + a.position.y }
        }, { x: 0, y: 0 })
        const centerPos = avgPosition && snapshot?.animae.length
          ? { x: avgPosition.x / snapshot.animae.length, y: avgPosition.y / snapshot.animae.length }
          : undefined

        const newIndicator = {
          id: `milestone-${Date.now()}-${milestone}`,
          type: 'population_milestone' as const,
          count: milestone,
          timestamp: Date.now(),
          detail: `${milestone} Animae!`,
          position: centerPos,
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        const timeout = setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 6000)
        indicatorTimeoutsRef.current.push(timeout)
      }
    }
  }, [stats?.population])

  // Loading state
  if (isLoading && !snapshot) {
    return (
      <div className="fixed inset-0 bg-[#0a0a0f] flex items-center justify-center">
        <div className="text-center">
          <div className="mb-4 text-6xl animate-pulse opacity-30">~</div>
          <div className="text-2xl text-white font-light tracking-widest">
            VAEL
          </div>
          <div className="mt-4 text-sm text-white/30">
            Awakening...
          </div>
        </div>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="fixed inset-0 bg-[#0a0a0f] overflow-hidden">
      {/* Animated cosmic background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Nebula gradients for depth */}
        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(ellipse at 20% 30%, rgba(138, 43, 226, 0.12) 0%, transparent 50%),
              radial-gradient(ellipse at 80% 70%, rgba(65, 105, 225, 0.10) 0%, transparent 50%),
              radial-gradient(ellipse at 50% 90%, rgba(75, 0, 130, 0.08) 0%, transparent 60%)
            `,
          }}
        />
        {/* Slow pulsing nebula */}
        <div
          className="absolute inset-0 animate-pulse"
          style={{
            animationDuration: '10s',
            background: `
              radial-gradient(ellipse at 30% 60%, rgba(255, 105, 180, 0.05) 0%, transparent 40%),
              radial-gradient(ellipse at 70% 40%, rgba(0, 191, 255, 0.05) 0%, transparent 40%)
            `,
          }}
        />
      </div>

      {/* World Canvas - fullscreen with all living elements */}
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
          zoomOverride={cameraState.zoom}
          cameraPositionOverride={{ x: cameraState.x, y: cameraState.y }}
        />
      )}

      {/* ========== DEBUG OVERLAY - MINIMALE ========== */}
      {snapshot && (() => {
        const alive = snapshot.animae.filter(a => a.energy > 0 && a.position);
        const avgX = alive.length > 0 ? alive.reduce((sum, a) => sum + a.position.x, 0) / alive.length : 0;
        const avgY = alive.length > 0 ? alive.reduce((sum, a) => sum + a.position.y, 0) / alive.length : 0;

        return (
          <div className="absolute top-4 right-4 bg-black/80 text-white p-3 rounded font-mono text-xs z-[9999]">
            <div>Cam: ({cameraState.x.toFixed(0)}, {cameraState.y.toFixed(0)}) z={cameraState.zoom.toFixed(1)}</div>
            <div>Mode: {cameraState.mode} | tick {cameraTickRef.current}</div>
            <div>Avg: ({avgX.toFixed(0)}, {avgY.toFixed(0)})</div>
            <div>Pop: {alive.length}</div>
          </div>
        );
      })()}

      {/* ========== STREAM OVERLAY ========== */}

      {/* Top Left: VAEL branding + Era + Date */}
      <div className="absolute top-4 left-4 pointer-events-none">
        <div className="flex items-center gap-3">
          {/* Logo */}
          <div className="relative">
            <span className="text-white/70 text-2xl font-extralight tracking-[0.5em] drop-shadow-[0_0_12px_rgba(255,255,255,0.4)]">
              VAEL
            </span>
            <span className="absolute -bottom-1 left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          </div>
          {/* Era badge */}
          {stats && (
            <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-white/70 text-sm font-light border border-white/15">
              {stats.eraName}
            </span>
          )}
        </div>
        {/* Date & Uptime */}
        <div className="mt-2 text-[10px] text-white/30 font-light tracking-wider">
          {formatDate()} · World Age: {formatUptime(WORLD_BIRTH_DATE)}
        </div>
      </div>

      {/* Top Right: Stats panel */}
      {stats && snapshot && (
        <div className="absolute top-4 right-4 pointer-events-none">
          <div className="bg-black/45 backdrop-blur-lg rounded-xl px-5 py-3 border border-white/12 shadow-[0_10px_30px_rgba(0,0,0,0.35)]">
            <div className="flex items-center gap-5">
              {/* Cycle indicator */}
              <div className="flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full animate-pulse shadow-[0_0_10px_currentColor] ${
                  snapshot.time.cycle === 'day' ? 'bg-yellow-400' :
                  snapshot.time.cycle === 'dawn' ? 'bg-orange-400' :
                  snapshot.time.cycle === 'dusk' ? 'bg-purple-400' :
                  'bg-blue-400'
                }`} />
                <span className="text-white/70 text-sm uppercase tracking-[0.2em]">
                  {CYCLE_NAMES[snapshot.time.cycle] || snapshot.time.cycle}
                </span>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Era number */}
              <div className="text-center">
                <div className="text-white/90 text-xl font-light tabular-nums">{stats.era}</div>
                <div className="text-white/40 text-[10px] uppercase tracking-wider">Era</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Population */}
              <div className="text-center">
                <div className="text-white/90 text-xl font-light tabular-nums">{stats.population}</div>
                <div className="text-white/40 text-[10px] uppercase tracking-wider">Animae</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Generation */}
              <div className="text-center">
                <div className="text-white/90 text-xl font-light tabular-nums">{stats.maxGeneration}</div>
                <div className="text-white/40 text-[10px] uppercase tracking-wider">Gen</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Energy */}
              <div className="text-center">
                <div className={`text-xl font-semibold tabular-nums ${
                  stats.averageEnergy > 60 ? 'text-green-400/80' :
                  stats.averageEnergy > 30 ? 'text-yellow-400/80' :
                  'text-red-400/80'
                }`}>{stats.averageEnergy.toFixed(0)}%</div>
                <div className="text-white/40 text-[10px] uppercase tracking-wider">Energy</div>
              </div>
            </div>
          </div>

          {/* Event Indicators (births, deaths, transcendences, weather, etc.) */}
        </div>
      )}

      {/* Bottom Center: Narrator Subtitles */}
      {currentSubtitle && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 pointer-events-none max-w-3xl w-full px-8">
          <div className="bg-gradient-to-r from-black/75 via-black/70 to-black/60 backdrop-blur-lg rounded-xl px-6 py-4 border border-white/12 shadow-[0_10px_25px_rgba(0,0,0,0.45)] animate-fade-in">
            <p className="text-white/90 text-center text-lg font-light leading-relaxed italic">
              "{currentSubtitle}"
            </p>
          </div>
        </div>
      )}

      {/* Event Callouts near their approximate positions */}
      {snapshot && eventCallouts.length > 0 && (
        <div className="absolute inset-0 pointer-events-none">
          {eventCallouts.slice(-5).map(event => {
            const pos = projectPosition(event.position)
            if (!pos) return null

            const eventConfig: Record<string, { color: string; label: string }> = {
              birth: { color: 'text-green-300', label: `+${event.count} birth` },
              death: { color: 'text-purple-300', label: `${event.count} transcendence` },
              transcendence: { color: 'text-amber-200', label: 'New Era' },
              weather: { color: 'text-cyan-200', label: event.detail || 'Weather' },
              generation: { color: 'text-pink-200', label: event.detail || `Gen ${event.count}` },
              population_milestone: { color: 'text-yellow-200', label: event.detail || `${event.count}` },
              discovery: { color: 'text-indigo-200', label: event.detail || 'Discovery' },
            }
            const cfg = eventConfig[event.type] || eventConfig.birth

            return (
              <div
                key={event.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 animate-fade-in"
                style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
              >
                <div className="bg-black/70 border border-white/12 rounded-lg px-3 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.35)]">
                  <div className={`text-sm font-light ${cfg.color}`}>{cfg.label}</div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Camera mode indicator - subtle, only shows briefly */}
      {cameraState.mode !== 'overview' && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="text-white/15 text-xs font-extralight tracking-[0.3em] uppercase">
            {cameraState.mode === 'follow' ? '◉' : '✧'}
          </div>
        </div>
      )}

      {/* Audio auto-init on any interaction - no visible popup for streaming */}
    </div>
  )
}

// Wrap with Error Boundary for 24/7 stability
export default function StreamPage() {
  return (
    <ErrorBoundary
      maxRetries={5}
      retryDelay={3000}
      onError={(error, info) => {
        console.error('[StreamPage] Error caught by boundary:', error.message)
      }}
      onReset={() => {
        console.log('[StreamPage] Recovered from error')
      }}
    >
      <SimulationErrorBoundary>
        <StreamPageContent />
      </SimulationErrorBoundary>
    </ErrorBoundary>
  )
}
