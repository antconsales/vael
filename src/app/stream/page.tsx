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
  }[]>([])

  // Track previous state for change detection
  const lastWeatherRef = useRef<string[]>([])
  const lastGenerationRef = useRef<number>(0)
  const populationMilestonesHit = useRef<Set<number>>(new Set())

  // Cinematic camera state
  const [cameraState, setCameraState] = useState({
    x: 0,
    y: 0,
    zoom: 1,
    mode: 'overview' as CameraMode,
  })
  const cameraTickRef = useRef<number>(0)

  // Try immediate init for stream mode
  useEffect(() => {
    const tryAutoInit = async () => {
      await new Promise(r => setTimeout(r, 500))
      await worldAudio.init()
    }
    tryAutoInit()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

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

  // Cinematic Camera System
  useEffect(() => {
    if (!snapshot || !stats) return

    // Update world bounds for camera
    if (snapshot.bounds) {
      updateWorldBounds(snapshot.bounds)
    }

    // Prepare animae data for camera
    const animaeForCamera = snapshot.animae.slice(0, 50).map(a => ({
      id: a.id,
      x: a.position.x,
      y: a.position.y,
      energy: a.energy,
      age: a.age || 0,
      generation: a.generation,
    }))

    // Tick the cinematic camera
    const newCameraState = tickCamera(animaeForCamera, cameraTickRef.current)
    cameraTickRef.current++

    setCameraState({
      x: newCameraState.x,
      y: newCameraState.y,
      zoom: newCameraState.zoom,
      mode: newCameraState.mode,
    })
  }, [snapshot, stats])

  // Register interest points for camera
  useEffect(() => {
    if (!stats) return

    const lastStats = lastStatsRef.current
    if (!lastStats) return

    // Birth = interesting event
    if (stats.population > lastStats.population) {
      const births = stats.population - lastStats.population
      if (births > 0 && snapshot?.animae.length) {
        const randomAnima = snapshot.animae[Math.floor(Math.random() * snapshot.animae.length)]
        registerInterest('birth', randomAnima.position.x, randomAnima.position.y, stats.tick || 0, { count: births })
      }
    }

    // Death = interesting event
    if (stats.population < lastStats.population) {
      const deaths = lastStats.population - stats.population
      if (deaths > 0 && snapshot?.animae.length) {
        const randomAnima = snapshot.animae[Math.floor(Math.random() * snapshot.animae.length)]
        registerInterest('death', randomAnima.position.x, randomAnima.position.y, stats.tick || 0, { count: deaths })
      }
    }

    // Era change = very interesting
    if (stats.era > lastStats.era) {
      registerInterest('discovery', 0, 0, stats.tick || 0, { isFirst: true })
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
      // Add visual indicator for births
      const birthCount = stats.population - lastStats.population
      if (birthCount > 0) {
        const newIndicator = {
          id: `birth-${Date.now()}`,
          type: 'birth' as const,
          count: birthCount,
          timestamp: Date.now(),
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        // Auto-remove after 4 seconds
        setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 4000)
      }
    } else if (stats.population < lastStats.population) {
      const deaths = Math.min(lastStats.population - stats.population, 3)
      for (let i = 0; i < deaths; i++) {
        worldAudio.playDeath({ x: 40, y: 30 })
      }
      // Add visual indicator for deaths/transcendences
      const deathCount = lastStats.population - stats.population
      if (deathCount > 0) {
        const newIndicator = {
          id: `death-${Date.now()}`,
          type: 'death' as const,
          count: deathCount,
          timestamp: Date.now(),
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        // Auto-remove after 4 seconds
        setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 4000)
      }
    }

    if (stats.era > lastStats.era) {
      worldAudio.playTranscendence({ x: 40, y: 30 })
      // Add visual indicator for era change
      const newIndicator = {
        id: `transcendence-${Date.now()}`,
        type: 'transcendence' as const,
        count: 1,
        timestamp: Date.now(),
      }
      setEventIndicators(prev => [...prev.slice(-5), newIndicator])
      // Auto-remove after 6 seconds (era change is more significant)
      setTimeout(() => {
        setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
      }, 6000)
    }

    lastStatsRef.current = { population: stats.population, era: stats.era }
  }, [stats, worldAudio])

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
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 5000)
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
      }
      setEventIndicators(prev => [...prev.slice(-5), newIndicator])
      setTimeout(() => {
        setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
      }, 5000)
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
        const newIndicator = {
          id: `milestone-${Date.now()}-${milestone}`,
          type: 'population_milestone' as const,
          count: milestone,
          timestamp: Date.now(),
          detail: `${milestone} Animae!`,
        }
        setEventIndicators(prev => [...prev.slice(-5), newIndicator])
        setTimeout(() => {
          setEventIndicators(prev => prev.filter(e => e.id !== newIndicator.id))
        }, 6000)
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
    <div className="fixed inset-0 bg-[#0a0a0f] overflow-hidden">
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
        />
      )}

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
          <div className="bg-black/30 backdrop-blur-md rounded-lg px-4 py-2 border border-white/10">
            <div className="flex items-center gap-4">
              {/* Cycle indicator */}
              <div className="flex items-center gap-2">
                <div className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                  snapshot.time.cycle === 'day' ? 'bg-yellow-400' :
                  snapshot.time.cycle === 'dawn' ? 'bg-orange-400' :
                  snapshot.time.cycle === 'dusk' ? 'bg-purple-400' :
                  'bg-blue-400'
                } shadow-[0_0_8px_currentColor]`} />
                <span className="text-white/60 text-xs uppercase tracking-wider">
                  {CYCLE_NAMES[snapshot.time.cycle] || snapshot.time.cycle}
                </span>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Era number */}
              <div className="text-center">
                <div className="text-white/80 text-lg font-light tabular-nums">{stats.era}</div>
                <div className="text-white/30 text-[9px] uppercase tracking-wider">Era</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Population */}
              <div className="text-center">
                <div className="text-white/80 text-lg font-light tabular-nums">{stats.population}</div>
                <div className="text-white/30 text-[9px] uppercase tracking-wider">Animae</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Generation */}
              <div className="text-center">
                <div className="text-white/80 text-lg font-light tabular-nums">{stats.maxGeneration}</div>
                <div className="text-white/30 text-[9px] uppercase tracking-wider">Gen</div>
              </div>

              <div className="w-px h-4 bg-white/20" />

              {/* Energy */}
              <div className="text-center">
                <div className={`text-lg font-light tabular-nums ${
                  stats.averageEnergy > 60 ? 'text-green-400/80' :
                  stats.averageEnergy > 30 ? 'text-yellow-400/80' :
                  'text-red-400/80'
                }`}>{stats.averageEnergy.toFixed(0)}%</div>
                <div className="text-white/30 text-[9px] uppercase tracking-wider">Energy</div>
              </div>
            </div>
          </div>

          {/* Event Indicators (births, deaths, transcendences, weather, etc.) */}
          {eventIndicators.length > 0 && (
            <div className="mt-3 flex flex-col items-end gap-2">
              {eventIndicators.map((event) => {
                // Define styles and content for each event type
                const eventConfig: Record<string, { bg: string; icon: string; text: string }> = {
                  birth: {
                    bg: 'bg-green-500/20 border-green-400/30 text-green-300',
                    icon: '✦',
                    text: `+${event.count} ${event.count === 1 ? 'Anima Born' : 'Animae Born'}`,
                  },
                  death: {
                    bg: 'bg-purple-500/20 border-purple-400/30 text-purple-300',
                    icon: '✧',
                    text: `${event.count} Transcended`,
                  },
                  transcendence: {
                    bg: 'bg-amber-500/20 border-amber-400/30 text-amber-300',
                    icon: '✴',
                    text: 'New Era Dawns',
                  },
                  weather: {
                    bg: 'bg-cyan-500/20 border-cyan-400/30 text-cyan-300',
                    icon: '☁',
                    text: event.detail || 'Weather Change',
                  },
                  generation: {
                    bg: 'bg-pink-500/20 border-pink-400/30 text-pink-300',
                    icon: '⬆',
                    text: event.detail || `Gen ${event.count}`,
                  },
                  population_milestone: {
                    bg: 'bg-yellow-500/20 border-yellow-400/30 text-yellow-300',
                    icon: '🎯',
                    text: event.detail || `${event.count} Animae`,
                  },
                  discovery: {
                    bg: 'bg-indigo-500/20 border-indigo-400/30 text-indigo-300',
                    icon: '💡',
                    text: event.detail || 'Discovery',
                  },
                }

                const config = eventConfig[event.type] || eventConfig.birth

                return (
                  <div
                    key={event.id}
                    className={`px-3 py-1.5 rounded-lg backdrop-blur-md border animate-fade-in ${config.bg}`}
                    style={{
                      animation: 'fadeInUp 0.3s ease-out, fadeOut 0.5s ease-in 3.5s forwards',
                    }}
                  >
                    <div className="flex items-center gap-2 text-sm font-light">
                      <span className="text-base">{config.icon}</span>
                      <span>{config.text}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Bottom Left: Tick counter */}
      {stats && snapshot && (
        <div className="absolute bottom-4 left-4 pointer-events-none">
          <div className="text-white/20 text-xs font-mono tracking-wider">
            <span className="opacity-50">Tick </span>
            <span className="tabular-nums">{snapshot.time.tick.toLocaleString()}</span>
          </div>
        </div>
      )}

      {/* Bottom Center: Narrator Subtitles */}
      {currentSubtitle && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 pointer-events-none max-w-3xl w-full px-8">
          <div className="bg-black/60 backdrop-blur-md rounded-xl px-6 py-4 border border-white/10 animate-fade-in">
            <p className="text-white/90 text-center text-lg font-light leading-relaxed italic">
              "{currentSubtitle}"
            </p>
          </div>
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

      {/* Audio enable hint - click anywhere to start */}
      {!worldAudio.isInitialized && (
        <div
          className="absolute inset-0 flex items-center justify-center cursor-pointer z-50"
          onClick={() => worldAudio.init()}
        >
          <div className="bg-black/70 backdrop-blur-md rounded-2xl px-8 py-6 border border-white/20 text-center animate-pulse">
            <div className="text-4xl mb-3">🔊</div>
            <p className="text-white/80 text-lg font-light">Click anywhere to enable audio</p>
            <p className="text-white/40 text-sm mt-2">Ambient sounds & creature voices</p>
          </div>
        </div>
      )}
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
