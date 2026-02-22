'use client'

/**
 * VAEL - Stream Overlay
 *
 * Overlay per streaming con:
 * - Stats in alto a sinistra
 * - Eventi mondo in basso a sinistra
 * - Donazioni/boost in alto a destra
 * - Chat commands feedback in basso a destra
 * - Camera info: shot type, backend, protagonist (Phase 4)
 */

import { useEffect, useState, useRef } from 'react'
import { SimulationStats } from '@/hooks/useVael'

// ============================================================================
// TYPES
// ============================================================================

interface ChatMessage {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok' | 'system'
  username: string
  message: string
  timestamp: number
  isCommand: boolean
  commandResult?: string
}

interface BoostEvent {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok'
  username: string
  type: 'donation' | 'subscription' | 'bits' | 'superchat' | 'gift'
  amount: number
  message?: string
  timestamp: number
}

interface WorldEvent {
  id: string
  type: 'birth' | 'transcendence' | 'bond' | 'expansion' | 'era_change' | 'boost'
  message: string
  timestamp: number
  animaName?: string
}

/** Camera shot info for stream display */
interface CameraInfo {
  shotType: string
  reason: string
  backend: string
  protagonistName?: string
}

interface StreamOverlayProps {
  stats: SimulationStats
  worldEvents: WorldEvent[]
  chatMessages: ChatMessage[]
  boostEvents: BoostEvent[]
  totalBoost: number
  isConnected: boolean
  animaeCount: number
  /** Current camera shot info for stream display */
  cameraInfo?: CameraInfo
}

// ============================================================================
// SHOT TYPE DISPLAY
// ============================================================================

const SHOT_DISPLAY: Record<string, { icon: string; label: string }> = {
  panoramic: { icon: '🌅', label: 'PANORAMIC' },
  aerial: { icon: '🦅', label: 'AERIAL' },
  tracking: { icon: '🎯', label: 'TRACKING' },
  group: { icon: '👥', label: 'GROUP' },
  close_up: { icon: '🔍', label: 'CLOSE-UP' },
  wander: { icon: '🌀', label: 'WANDER' },
  sweeping: { icon: '🎬', label: 'SWEEPING' },
}

const BACKEND_LABELS: Record<string, { label: string; color: string }> = {
  ollama: { label: 'FG', color: 'text-emerald-400' },
  functiongemma: { label: 'FG', color: 'text-emerald-400' },
  gemini: { label: 'GEM', color: 'text-blue-400' },
  smart: { label: 'AI', color: 'text-white/50' },
}

// ============================================================================
// PLATFORM ICONS
// ============================================================================

const PlatformIcon = ({ platform }: { platform: string }) => {
  switch (platform) {
    case 'twitch':
      return <span className="text-purple-400">TW</span>
    case 'youtube':
      return <span className="text-red-400">YT</span>
    case 'tiktok':
      return <span className="text-cyan-400">TK</span>
    default:
      return <span className="text-white/50">SYS</span>
  }
}

// ============================================================================
// EVENT TYPE ICONS
// ============================================================================

const EventIcon = ({ type }: { type: string }) => {
  switch (type) {
    case 'birth':
      return <span className="text-green-400">+</span>
    case 'transcendence':
      return <span className="text-purple-400">*</span>
    case 'bond':
      return <span className="text-pink-400">&lt;3</span>
    case 'expansion':
      return <span className="text-blue-400">#</span>
    case 'era_change':
      return <span className="text-yellow-400">!</span>
    case 'boost':
      return <span className="text-orange-400">^</span>
    default:
      return <span className="text-white/50">.</span>
  }
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function StreamOverlay({
  stats,
  worldEvents,
  chatMessages,
  boostEvents,
  totalBoost,
  isConnected,
  animaeCount,
  cameraInfo,
}: StreamOverlayProps) {
  const [currentTime, setCurrentTime] = useState('')

  // Track protagonist name transitions
  const [displayedProtagonist, setDisplayedProtagonist] = useState<string | null>(null)
  const [protagonistVisible, setProtagonistVisible] = useState(false)
  const protagonistTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Update clock
  useEffect(() => {
    const updateTime = () => {
      setCurrentTime(new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }))
    }

    updateTime()
    const interval = setInterval(updateTime, 1000)
    return () => clearInterval(interval)
  }, [])

  // Protagonist name fade transition
  useEffect(() => {
    const newName = cameraInfo?.protagonistName ?? null

    if (newName !== displayedProtagonist) {
      // Fade out current name
      setProtagonistVisible(false)

      if (protagonistTimeoutRef.current) clearTimeout(protagonistTimeoutRef.current)
      protagonistTimeoutRef.current = setTimeout(() => {
        setDisplayedProtagonist(newName)
        if (newName) {
          // Small delay then fade in
          setTimeout(() => setProtagonistVisible(true), 50)
        }
      }, 400) // Wait for fade-out to complete
    }
  }, [cameraInfo?.protagonistName]) // eslint-disable-line react-hooks/exhaustive-deps

  // Recent events (last 5)
  const recentEvents = worldEvents.slice(0, 5)

  // Recent boosts (last 3)
  const recentBoosts = boostEvents.slice(0, 3)

  // Command messages (filtered)
  const commandResults = chatMessages.filter(m => m.isCommand && m.commandResult).slice(0, 3)

  const shotDisplay = cameraInfo ? SHOT_DISPLAY[cameraInfo.shotType] : null
  const backendDisplay = cameraInfo ? BACKEND_LABELS[cameraInfo.backend] || BACKEND_LABELS.smart : null

  return (
    <div className="absolute inset-0 pointer-events-none">
      {/* ================================================================
          TOP LEFT - Stats Panel (glass-morphism)
          ================================================================ */}
      <div className="absolute top-6 left-6">
        <div className="bg-black/40 backdrop-blur-xl rounded-lg px-4 py-3 border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
          {/* Title */}
          <div className="flex items-center gap-2 mb-3">
            <span className="text-2xl font-bold text-white tracking-wider">VAEL</span>
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 animate-pulse' : 'bg-red-400'}`} />
          </div>

          {/* Stats grid */}
          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <div className="text-white/50">Era</div>
            <div className="text-white font-medium">{stats.eraName}</div>

            <div className="text-white/50">Ciclo</div>
            <div className="text-white font-medium capitalize">{stats.cycle}</div>

            <div className="text-white/50">Popolazione</div>
            <div className="text-white font-medium">{stats.population}</div>

            <div className="text-white/50">Generazione</div>
            <div className="text-white font-medium">{stats.maxGeneration}</div>

            <div className="text-white/50">Tick</div>
            <div className="text-white/70 font-mono text-xs">{stats.tick.toLocaleString()}</div>
          </div>

          {/* Boost bar (if any) */}
          {totalBoost > 0 && (
            <div className="mt-3 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-orange-400">Cosmic Energy</span>
                <span className="text-orange-300">+{totalBoost}</span>
              </div>
              <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 to-yellow-400 transition-all duration-500"
                  style={{ width: `${Math.min(100, totalBoost / 10)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================================================================
          TOP RIGHT - Boost/Donation Alerts
          ================================================================ */}
      {recentBoosts.length > 0 && (
        <div className="absolute top-6 right-6 space-y-2">
          {recentBoosts.map((boost, index) => (
            <BoostAlert key={boost.id} boost={boost} delay={index * 100} />
          ))}
        </div>
      )}

      {/* ================================================================
          BOTTOM LEFT - World Events Feed (glass-morphism)
          ================================================================ */}
      <div className="absolute bottom-6 left-6 max-w-md">
        <div className="bg-black/40 backdrop-blur-xl rounded-lg px-4 py-3 border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
          <div className="text-xs text-white/40 mb-2 uppercase tracking-wider">
            Eventi Mondo
          </div>

          <div className="space-y-1">
            {recentEvents.length === 0 ? (
              <div className="text-white/30 text-sm italic">
                In attesa di eventi...
              </div>
            ) : (
              recentEvents.map((event, index) => (
                <div
                  key={event.id}
                  className="flex items-center gap-2 text-sm"
                  style={{ opacity: 1 - index * 0.15 }}
                >
                  <EventIcon type={event.type} />
                  <span className="text-white/80">{event.message}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* ================================================================
          BOTTOM RIGHT - Camera Info + Chat Commands
          ================================================================ */}
      <div className="absolute bottom-6 right-6 max-w-sm space-y-2">
        {/* Camera shot info */}
        {cameraInfo && shotDisplay && (
          <div className="bg-black/40 backdrop-blur-xl rounded-lg px-4 py-2.5 border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <span className="text-base">{shotDisplay.icon}</span>
                <span className="text-xs font-medium text-white/90 uppercase tracking-wider">
                  {shotDisplay.label}
                </span>
              </div>
              {backendDisplay && (
                <span className={`text-[10px] font-mono ${backendDisplay.color}`}>
                  {backendDisplay.label}
                </span>
              )}
            </div>
            <p className="text-[10px] text-white/40 leading-tight line-clamp-1">
              {cameraInfo.reason}
            </p>
            {/* Protagonist name with fade transition */}
            {displayedProtagonist && (
              <div
                className={`mt-1 pt-1 border-t border-white/5 transition-opacity duration-350 ${
                  protagonistVisible ? 'opacity-100' : 'opacity-0'
                }`}
              >
                <span className="text-[10px] text-white/30 mr-1.5">Segue</span>
                <span className="text-xs text-white/70 font-medium">
                  {displayedProtagonist}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Chat Command Results */}
        {commandResults.length > 0 && (
          <div className="bg-black/40 backdrop-blur-xl rounded-lg px-4 py-3 border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.4)]">
            <div className="text-xs text-white/40 mb-2 uppercase tracking-wider">
              Comandi Chat
            </div>

            <div className="space-y-2">
              {commandResults.map((msg) => (
                <div key={msg.id} className="text-sm">
                  <div className="flex items-center gap-2">
                    <PlatformIcon platform={msg.platform} />
                    <span className="text-white/70">{msg.username}:</span>
                    <span className="text-cyan-400 font-mono">{msg.message}</span>
                  </div>
                  {msg.commandResult && (
                    <div className="ml-8 text-green-400/80 text-xs mt-0.5">
                      {msg.commandResult}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ================================================================
          BOTTOM CENTER - Time & Watermark
          ================================================================ */}
      <div className="absolute bottom-6 left-1/2 -translate-x-1/2">
        <div className="text-center">
          <div className="text-white/30 text-xs font-mono">
            {currentTime}
          </div>
          <div className="text-white/20 text-[10px] mt-1">
            vael.world
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// BOOST ALERT COMPONENT
// ============================================================================

function BoostAlert({ boost, delay }: { boost: BoostEvent; delay: number }) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const showTimeout = setTimeout(() => setVisible(true), delay)
    const hideTimeout = setTimeout(() => setVisible(false), 10000 + delay)

    return () => {
      clearTimeout(showTimeout)
      clearTimeout(hideTimeout)
    }
  }, [delay])

  if (!visible) return null

  const boostTypeLabel = {
    donation: 'Donazione',
    subscription: 'Sub',
    bits: 'Bits',
    superchat: 'Super Chat',
    gift: 'Gift Sub',
  }

  return (
    <div
      className="bg-gradient-to-r from-orange-500/20 to-yellow-500/20 backdrop-blur-xl rounded-lg px-4 py-3 border border-orange-400/30"
      style={{
        animation: 'slideIn 0.3s ease-out, fadeOut 0.5s ease-out 9.5s forwards',
      }}
    >
      <div className="flex items-center gap-3">
        <PlatformIcon platform={boost.platform} />
        <div>
          <div className="text-white font-bold">{boost.username}</div>
          <div className="text-orange-300 text-sm">
            {boostTypeLabel[boost.type]} +{boost.amount} energia cosmica
          </div>
          {boost.message && (
            <div className="text-white/70 text-xs mt-1 italic">
              &quot;{boost.message}&quot;
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
