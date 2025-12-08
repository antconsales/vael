'use client'

/**
 * VAEL - Communicate Panel
 *
 * Permette all'utente di comunicare direttamente con un'Anima
 * usando glifi dal linguaggio emergente del mondo.
 */

import { useState, useEffect, useCallback } from 'react'
import type { GlyphMeaning } from '@/lib/types'

// ============================================================================
// TYPES
// ============================================================================

interface ConversationEntry {
  id: string
  type: 'user' | 'anima'
  glyphs: GlyphMeaning[]
  meaning: string
  emotion?: string
  timestamp: number
}

interface AnimaResponseData {
  id: string
  animaId: string
  animaName: string
  understood: boolean
  responseGlyphs: Array<{ id: string; meaning: string; pattern: number[] }>
  meaning: string
  emotion: string
  reaction: string
  energyChange: number
  bondChange: number
}

interface CommunicatePanelProps {
  animaId: string | null
  animaName: string | null
}

// ============================================================================
// GLYPH CATEGORIES
// ============================================================================

const GLYPH_CATEGORIES = {
  greeting: {
    label: 'Saluti',
    emoji: '👋',
    glyphs: [
      { meaning: 'greeting', label: 'Saluto' },
      { meaning: 'farewell', label: 'Addio' },
      { meaning: 'thanks', label: 'Grazie' },
    ],
  },
  emotion: {
    label: 'Emozioni',
    emoji: '💖',
    glyphs: [
      { meaning: 'happy', label: 'Felice' },
      { meaning: 'curious', label: 'Curioso' },
      { meaning: 'peaceful', label: 'Pacifico' },
      { meaning: 'lonely', label: 'Solo' },
    ],
  },
  question: {
    label: 'Domande',
    emoji: '❓',
    glyphs: [
      { meaning: 'where', label: 'Dove?' },
      { meaning: 'what', label: 'Cosa?' },
      { meaning: 'who', label: 'Chi?' },
      { meaning: 'why', label: 'Perché?' },
    ],
  },
  concept: {
    label: 'Concetti',
    emoji: '💭',
    glyphs: [
      { meaning: 'food', label: 'Cibo' },
      { meaning: 'danger', label: 'Pericolo' },
      { meaning: 'safe', label: 'Sicuro' },
      { meaning: 'friend', label: 'Amico' },
      { meaning: 'dream', label: 'Sogno' },
    ],
  },
  existential: {
    label: 'Esistenziale',
    emoji: '✨',
    glyphs: [
      { meaning: 'existence', label: 'Esistenza' },
      { meaning: 'time', label: 'Tempo' },
      { meaning: 'connection', label: 'Connessione' },
      { meaning: 'transcendence', label: 'Trascendenza' },
    ],
  },
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function CommunicatePanel({
  animaId,
  animaName,
}: CommunicatePanelProps) {
  const [selectedGlyphs, setSelectedGlyphs] = useState<GlyphMeaning[]>([])
  const [conversation, setConversation] = useState<ConversationEntry[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [lastResponse, setLastResponse] = useState<AnimaResponseData | null>(null)
  const [activeCategory, setActiveCategory] = useState<string>('greeting')

  // Reset conversazione quando cambia l'Anima
  useEffect(() => {
    setConversation([])
    setSelectedGlyphs([])
    setLastResponse(null)
  }, [animaId])

  // Carica lo storico conversazioni
  useEffect(() => {
    if (!animaId) return

    const loadHistory = async () => {
      try {
        const res = await fetch(`/api/communicate?animaId=${animaId}`)
        const data = await res.json()
        if (data.success && data.data.history) {
          setConversation(data.data.history)
        }
      } catch (err) {
        console.error('Failed to load conversation history:', err)
      }
    }

    loadHistory()
  }, [animaId])

  const toggleGlyph = useCallback((meaning: GlyphMeaning) => {
    setSelectedGlyphs((prev) => {
      const exists = prev.includes(meaning)
      if (exists) {
        return prev.filter((g) => g !== meaning)
      }
      if (prev.length >= 5) {
        // Max 5 glifi per messaggio
        return prev
      }
      return [...prev, meaning]
    })
  }, [])

  const sendMessage = useCallback(async () => {
    if (!animaId || selectedGlyphs.length === 0) return

    setIsLoading(true)

    try {
      const res = await fetch('/api/communicate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          animaId,
          glyphs: selectedGlyphs,
        }),
      })

      const data = await res.json()

      if (data.success) {
        setLastResponse(data.data.response)

        // Aggiungi alla conversazione locale
        const userEntry: ConversationEntry = {
          id: `user_${Date.now()}`,
          type: 'user',
          glyphs: selectedGlyphs,
          meaning: selectedGlyphs.join(' + '),
          timestamp: Date.now(),
        }

        const animaEntry: ConversationEntry = {
          id: data.data.response.id,
          type: 'anima',
          glyphs: data.data.response.responseGlyphs.map(
            (g: { meaning: string }) => g.meaning as GlyphMeaning
          ),
          meaning: data.data.response.meaning,
          emotion: data.data.response.emotion,
          timestamp: Date.now(),
        }

        setConversation((prev) => [...prev, userEntry, animaEntry])
        setSelectedGlyphs([])
      }
    } catch (err) {
      console.error('Failed to send message:', err)
    } finally {
      setIsLoading(false)
    }
  }, [animaId, selectedGlyphs])

  // ============================================================================
  // RENDER - No Anima Selected
  // ============================================================================

  if (!animaId || !animaName) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center p-4">
        <div className="text-4xl mb-3">💬</div>
        <div className="text-white/70 text-sm">
          Seleziona un&apos;Anima per comunicare con lei
        </div>
        <div className="text-white/40 text-xs mt-2">
          Clicca su un&apos;Anima nel mondo per iniziare
        </div>
      </div>
    )
  }

  // ============================================================================
  // RENDER - Main Panel
  // ============================================================================

  return (
    <div className="flex h-full flex-col">
      {/* Header con Anima */}
      <div className="rounded-lg bg-gradient-to-r from-purple-500/20 to-blue-500/20 p-3 mb-3">
        <div className="text-xs text-white/50 mb-1">Comunicando con</div>
        <div className="font-medium text-white flex items-center gap-2">
          <span className="text-lg">💬</span>
          {animaName}
        </div>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto space-y-2 mb-3 min-h-[100px] max-h-[200px]">
        {conversation.length === 0 ? (
          <div className="text-center text-white/30 text-xs py-4">
            Nessun messaggio ancora. Inizia la conversazione!
          </div>
        ) : (
          conversation.slice(-10).map((entry) => (
            <div
              key={entry.id}
              className={`rounded-lg p-2 text-xs ${
                entry.type === 'user'
                  ? 'bg-blue-500/20 text-blue-200 ml-4'
                  : 'bg-purple-500/20 text-purple-200 mr-4'
              }`}
            >
              <div className="flex items-center gap-1 mb-1">
                <span>{entry.type === 'user' ? '👤' : '✨'}</span>
                <span className="font-medium">
                  {entry.type === 'user' ? 'Tu' : animaName}
                </span>
                {entry.emotion && (
                  <span className="text-white/40">({entry.emotion})</span>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {entry.glyphs.map((g, i) => (
                  <span
                    key={i}
                    className="bg-white/10 rounded px-1.5 py-0.5"
                  >
                    {g}
                  </span>
                ))}
              </div>
              {entry.meaning && entry.type === 'anima' && (
                <div className="mt-1 text-white/50 italic">
                  &quot;{entry.meaning}&quot;
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Last Response Feedback */}
      {lastResponse && (
        <div className="rounded-lg bg-white/5 p-2 mb-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/50">Reazione:</span>
            <span className="text-amber-300">{lastResponse.reaction}</span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-white/50">Legame:</span>
            <span
              className={
                lastResponse.bondChange > 0
                  ? 'text-green-400'
                  : lastResponse.bondChange < 0
                  ? 'text-red-400'
                  : 'text-white/50'
              }
            >
              {lastResponse.bondChange > 0 ? '+' : ''}
              {lastResponse.bondChange.toFixed(1)}
            </span>
          </div>
        </div>
      )}

      {/* Glyph Categories */}
      <div className="flex gap-1 mb-2 overflow-x-auto">
        {Object.entries(GLYPH_CATEGORIES).map(([key, cat]) => (
          <button
            key={key}
            onClick={() => setActiveCategory(key)}
            className={`px-2 py-1 rounded text-xs whitespace-nowrap transition-colors ${
              activeCategory === key
                ? 'bg-purple-500/30 text-purple-200'
                : 'bg-white/5 text-white/50 hover:bg-white/10'
            }`}
          >
            {cat.emoji} {cat.label}
          </button>
        ))}
      </div>

      {/* Glyph Selection */}
      <div className="grid grid-cols-2 gap-1 mb-3">
        {GLYPH_CATEGORIES[
          activeCategory as keyof typeof GLYPH_CATEGORIES
        ]?.glyphs.map((glyph) => {
          const isSelected = selectedGlyphs.includes(glyph.meaning as GlyphMeaning)
          return (
            <button
              key={glyph.meaning}
              onClick={() => toggleGlyph(glyph.meaning as GlyphMeaning)}
              className={`p-2 rounded-lg text-xs transition-all ${
                isSelected
                  ? 'bg-purple-500/40 text-white ring-1 ring-purple-400'
                  : 'bg-white/5 text-white/70 hover:bg-white/10'
              }`}
            >
              {glyph.label}
            </button>
          )
        })}
      </div>

      {/* Selected Glyphs Preview */}
      {selectedGlyphs.length > 0 && (
        <div className="rounded-lg bg-white/5 p-2 mb-3">
          <div className="text-xs text-white/50 mb-1">Messaggio:</div>
          <div className="flex flex-wrap gap-1">
            {selectedGlyphs.map((g, i) => (
              <span
                key={i}
                className="bg-purple-500/30 text-purple-200 rounded px-2 py-0.5 text-xs"
              >
                {g}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Send Button */}
      <button
        onClick={sendMessage}
        disabled={isLoading || selectedGlyphs.length === 0}
        className="w-full rounded-lg bg-gradient-to-r from-purple-600 to-blue-600 px-4 py-3 text-sm text-white font-medium transition-all hover:from-purple-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed active:scale-95"
      >
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="animate-spin">✨</span>
            Comunicando...
          </span>
        ) : (
          <span className="flex items-center justify-center gap-2">
            <span>💬</span>
            Invia Messaggio
          </span>
        )}
      </button>

      {/* Help */}
      <div className="mt-2 text-center text-xs text-white/30">
        Seleziona fino a 5 glifi per comunicare
      </div>
    </div>
  )
}
