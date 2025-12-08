'use client'

/**
 * VAEL - Streaming Page
 *
 * Pagina ottimizzata per OBS/streaming. Mostra il mondo VAEL
 * con overlay minimalista per stats, eventi e notifiche chat.
 *
 * URL: /stream?overlay=true&resolution=1920x1080
 *
 * Parametri query:
 * - overlay: true/false - Mostra/nascondi overlay
 * - resolution: WxH - Risoluzione canvas (default: 1920x1080)
 * - showChat: true/false - Mostra feed chat
 */

import { useState, useEffect, useCallback, useRef, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { useVael, AnimaSnapshot, SimulationStats } from '@/hooks/useVael'
import StreamCanvas from '@/components/StreamCanvas'
import StreamOverlay from '@/components/StreamOverlay'

// ============================================================================
// TYPES
// ============================================================================

export interface ChatMessage {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok' | 'system'
  username: string
  message: string
  timestamp: number
  isCommand: boolean
  commandResult?: string
}

export interface BoostEvent {
  id: string
  platform: 'twitch' | 'youtube' | 'tiktok'
  username: string
  type: 'donation' | 'subscription' | 'bits' | 'superchat' | 'gift'
  amount: number
  message?: string
  timestamp: number
}

export interface WorldEvent {
  id: string
  type: 'birth' | 'transcendence' | 'bond' | 'expansion' | 'era_change' | 'boost'
  message: string
  timestamp: number
  animaName?: string
}

// ============================================================================
// COMPONENT
// ============================================================================

function StreamPageContent() {
  const searchParams = useSearchParams()
  const showOverlay = searchParams.get('overlay') !== 'false'
  const showChat = searchParams.get('showChat') === 'true'
  const resolution = searchParams.get('resolution') || '1920x1080'

  const [width, height] = resolution.split('x').map(Number)

  const {
    snapshot,
    stats,
    isConnected,
    isLoading,
    selectedAnima,
  } = useVael()

  // State per overlay
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [boostEvents, setBoostEvents] = useState<BoostEvent[]>([])
  const [worldEvents, setWorldEvents] = useState<WorldEvent[]>([])
  const [totalBoost, setTotalBoost] = useState(0)

  // Ref per tracciare eventi già visti
  const lastTickRef = useRef(0)
  const lastPopulationRef = useRef(0)
  const lastEraRef = useRef(0)

  // Aggiungi evento mondo
  const addWorldEvent = useCallback((event: Omit<WorldEvent, 'id' | 'timestamp'>) => {
    const newEvent: WorldEvent = {
      ...event,
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
    }
    setWorldEvents(prev => [newEvent, ...prev].slice(0, 20)) // Max 20 eventi
  }, [])

  // Rileva eventi dal mondo (nascite, trascendenze, etc.)
  useEffect(() => {
    if (!stats) return

    const currentPop = stats.population
    const lastPop = lastPopulationRef.current

    // Rileva nascite/trascendenze basandosi su cambiamenti popolazione
    if (lastPop > 0) {
      if (currentPop > lastPop) {
        const births = currentPop - lastPop
        for (let i = 0; i < births; i++) {
          addWorldEvent({
            type: 'birth',
            message: 'Una nuova Anima è nata nel mondo',
          })
        }
      } else if (currentPop < lastPop) {
        const transcended = lastPop - currentPop
        for (let i = 0; i < transcended; i++) {
          addWorldEvent({
            type: 'transcendence',
            message: 'Un\'Anima ha trasceso questo piano',
          })
        }
      }
    }

    lastPopulationRef.current = currentPop

    // Rileva cambio era
    if (lastEraRef.current > 0 && stats.era > lastEraRef.current) {
      addWorldEvent({
        type: 'era_change',
        message: `Inizia l'Era: ${stats.eraName}`,
      })
    }
    lastEraRef.current = stats.era

    lastTickRef.current = stats.tick
  }, [stats, addWorldEvent])

  // Poll per chat messages (da implementare con webhook reali)
  useEffect(() => {
    const pollChat = async () => {
      try {
        const response = await fetch('/api/chat/messages')
        if (response.ok) {
          const data = await response.json()
          if (data.messages) {
            setChatMessages(data.messages)
          }
          if (data.boosts) {
            setBoostEvents(data.boosts)
            setTotalBoost(data.totalBoost || 0)
          }
        }
      } catch (e) {
        // Silently fail - chat non configurata
      }
    }

    const interval = setInterval(pollChat, 2000)
    return () => clearInterval(interval)
  }, [])

  // Loading state
  if (isLoading && !snapshot) {
    return (
      <div
        className="flex items-center justify-center bg-[#0a0a0f]"
        style={{ width: `${width}px`, height: `${height}px` }}
      >
        <div className="text-center">
          <div className="mb-4 text-6xl animate-pulse">🌌</div>
          <div className="text-2xl text-white font-light tracking-widest">
            VAEL
          </div>
          <div className="mt-2 text-sm text-white/50">
            Connessione al mondo...
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      className="relative bg-[#0a0a0f] overflow-hidden"
      style={{ width: `${width}px`, height: `${height}px` }}
    >
      {/* Canvas principale */}
      {snapshot && (
        <StreamCanvas
          animae={snapshot.animae}
          islands={snapshot.islands}
          bounds={snapshot.bounds}
          cycle={snapshot.time.cycle}
          width={width}
          height={height}
        />
      )}

      {/* Overlay streaming */}
      {showOverlay && stats && (
        <StreamOverlay
          stats={stats}
          worldEvents={worldEvents}
          chatMessages={showChat ? chatMessages : []}
          boostEvents={boostEvents}
          totalBoost={totalBoost}
          isConnected={isConnected}
          animaeCount={snapshot?.animae.length || 0}
        />
      )}
    </div>
  )
}

// Loading fallback for Suspense
function StreamPageLoading() {
  return (
    <div
      className="flex items-center justify-center bg-[#0a0a0f]"
      style={{ width: '1920px', height: '1080px' }}
    >
      <div className="text-center">
        <div className="mb-4 text-6xl animate-pulse">🌌</div>
        <div className="text-2xl text-white font-light tracking-widest">
          VAEL
        </div>
        <div className="mt-2 text-sm text-white/50">
          Caricamento...
        </div>
      </div>
    </div>
  )
}

// Wrap with Suspense for useSearchParams
export default function StreamPage() {
  return (
    <Suspense fallback={<StreamPageLoading />}>
      <StreamPageContent />
    </Suspense>
  )
}
