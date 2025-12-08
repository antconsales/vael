'use client'

/**
 * VAEL - Timeline Page
 *
 * Visualizzazione interattiva della storia del mondo.
 * Mostra eventi significativi organizzati per era.
 */

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { TimelineEventType } from '@/lib/kronos/Timeline'

// ============================================================================
// TYPES
// ============================================================================

interface TimelineEntry {
  id: string
  tick: number
  timestamp: number
  type: TimelineEventType
  title: string
  description: string
  importance: number
  era: number
  actors?: string[]
  location?: { x: number; y: number }
}

interface TimelineSummary {
  totalEntries: number
  currentEra: number
  eras: Array<{
    era: number
    startTick: number
    endTick: number
    eventCount: number
    highlights: Array<{
      tick: number
      title: string
      type: TimelineEventType
    }>
  }>
}

// ============================================================================
// CONSTANTS
// ============================================================================

const EVENT_ICONS: Record<TimelineEventType, string> = {
  era_start: '🌅',
  era_end: '🌆',
  birth: '✨',
  transcendence: '🌟',
  legend_born: '👑',
  bond_milestone: '💕',
  population_milestone: '📈',
  near_extinction: '⚠️',
  recovery: '🌱',
  mass_event: '🎆',
  language_milestone: '📜',
  first_of_kind: '🏆',
  cosmic_event: '🌌',
}

const EVENT_COLORS: Record<TimelineEventType, string> = {
  era_start: 'border-amber-500 bg-amber-500/10',
  era_end: 'border-orange-500 bg-orange-500/10',
  birth: 'border-green-500 bg-green-500/10',
  transcendence: 'border-purple-500 bg-purple-500/10',
  legend_born: 'border-yellow-500 bg-yellow-500/10',
  bond_milestone: 'border-pink-500 bg-pink-500/10',
  population_milestone: 'border-blue-500 bg-blue-500/10',
  near_extinction: 'border-red-500 bg-red-500/10',
  recovery: 'border-emerald-500 bg-emerald-500/10',
  mass_event: 'border-indigo-500 bg-indigo-500/10',
  language_milestone: 'border-cyan-500 bg-cyan-500/10',
  first_of_kind: 'border-amber-400 bg-amber-400/10',
  cosmic_event: 'border-violet-500 bg-violet-500/10',
}

// ============================================================================
// COMPONENT
// ============================================================================

export default function TimelinePage() {
  const [entries, setEntries] = useState<TimelineEntry[]>([])
  const [summary, setSummary] = useState<TimelineSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedEra, setSelectedEra] = useState<number | null>(null)
  const [selectedType, setSelectedType] = useState<TimelineEventType | null>(null)

  const fetchTimeline = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (selectedEra !== null) params.set('era', selectedEra.toString())
      if (selectedType) params.set('type', selectedType)
      params.set('limit', '100')

      const response = await fetch(`/api/kronos/timeline?${params}`)
      const data = await response.json()

      if (data.success) {
        setEntries(data.data.entries || [])
        setSummary(data.data.summary || null)
        setError(null)
      } else {
        setError(data.error || 'Failed to load timeline')
      }
    } catch (err) {
      setError('Connection error')
    } finally {
      setLoading(false)
    }
  }, [selectedEra, selectedType])

  useEffect(() => {
    fetchTimeline()
    const interval = setInterval(fetchTimeline, 10000) // Aggiorna ogni 10 secondi
    return () => clearInterval(interval)
  }, [fetchTimeline])

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-900 via-black to-gray-900 text-white">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Link href="/" className="text-white/50 hover:text-white">
                ← VAEL
              </Link>
              <h1 className="text-xl font-bold">Timeline</h1>
            </div>
            <div className="flex items-center gap-2 text-sm text-white/50">
              {summary && (
                <>
                  <span>{summary.totalEntries} eventi</span>
                  <span>•</span>
                  <span>Era {summary.currentEra}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8">
        <div className="flex gap-8">
          {/* Sidebar - Era Navigator */}
          <aside className="w-64 flex-shrink-0">
            <div className="sticky top-24 space-y-6">
              {/* Era List */}
              <div className="rounded-xl bg-white/5 p-4">
                <h3 className="font-medium mb-3">Ere</h3>
                <div className="space-y-1">
                  <button
                    onClick={() => setSelectedEra(null)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                      selectedEra === null
                        ? 'bg-white/20 text-white'
                        : 'text-white/70 hover:bg-white/10'
                    }`}
                  >
                    Tutte le ere
                  </button>
                  {summary?.eras.map((era) => (
                    <button
                      key={era.era}
                      onClick={() => setSelectedEra(era.era)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                        selectedEra === era.era
                          ? 'bg-white/20 text-white'
                          : 'text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <div className="flex justify-between">
                        <span>Era {era.era}</span>
                        <span className="text-white/50">{era.eventCount}</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Event Type Filter */}
              <div className="rounded-xl bg-white/5 p-4">
                <h3 className="font-medium mb-3">Tipo Evento</h3>
                <div className="space-y-1 max-h-64 overflow-y-auto">
                  <button
                    onClick={() => setSelectedType(null)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                      selectedType === null
                        ? 'bg-white/20 text-white'
                        : 'text-white/70 hover:bg-white/10'
                    }`}
                  >
                    Tutti i tipi
                  </button>
                  {Object.entries(EVENT_ICONS).map(([type, icon]) => (
                    <button
                      key={type}
                      onClick={() => setSelectedType(type as TimelineEventType)}
                      className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${
                        selectedType === type
                          ? 'bg-white/20 text-white'
                          : 'text-white/70 hover:bg-white/10'
                      }`}
                    >
                      <span className="mr-2">{icon}</span>
                      {type.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>

          {/* Main Content - Timeline */}
          <main className="flex-1">
            {loading ? (
              <div className="flex items-center justify-center h-64">
                <div className="text-white/50 animate-pulse">Caricamento timeline...</div>
              </div>
            ) : error ? (
              <div className="rounded-xl bg-red-500/20 p-6 text-center">
                <div className="text-red-300 mb-2">{error}</div>
                <button
                  onClick={fetchTimeline}
                  className="text-sm text-white/50 hover:text-white"
                >
                  Riprova
                </button>
              </div>
            ) : entries.length === 0 ? (
              <div className="rounded-xl bg-white/5 p-12 text-center">
                <div className="text-6xl mb-4">📜</div>
                <div className="text-xl text-white/70">La storia sta iniziando...</div>
                <div className="text-sm text-white/50 mt-2">
                  Gli eventi significativi appariranno qui
                </div>
              </div>
            ) : (
              <div className="relative">
                {/* Vertical line */}
                <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-white/10" />

                {/* Events */}
                <div className="space-y-6">
                  {entries.map((entry, index) => (
                    <TimelineEvent key={entry.id} entry={entry} isFirst={index === 0} />
                  ))}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// TIMELINE EVENT COMPONENT
// ============================================================================

function TimelineEvent({
  entry,
  isFirst,
}: {
  entry: TimelineEntry
  isFirst: boolean
}) {
  const icon = EVENT_ICONS[entry.type] || '📌'
  const colorClass = EVENT_COLORS[entry.type] || 'border-gray-500 bg-gray-500/10'

  return (
    <div className="relative pl-16">
      {/* Dot */}
      <div
        className={`absolute left-4 w-5 h-5 rounded-full border-2 ${colorClass} flex items-center justify-center text-xs`}
      >
        {isFirst && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white/30" />}
      </div>

      {/* Content */}
      <div className={`rounded-xl border ${colorClass} p-4`}>
        <div className="flex items-start gap-3">
          <span className="text-2xl">{icon}</span>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-medium">{entry.title}</h3>
              <span
                className={`text-xs px-2 py-0.5 rounded-full ${
                  entry.importance >= 80
                    ? 'bg-yellow-500/30 text-yellow-300'
                    : entry.importance >= 60
                    ? 'bg-blue-500/30 text-blue-300'
                    : 'bg-white/10 text-white/70'
                }`}
              >
                {entry.importance >= 80 ? 'Leggendario' : entry.importance >= 60 ? 'Importante' : 'Normale'}
              </span>
            </div>
            <p className="text-sm text-white/70">{entry.description}</p>
            <div className="flex items-center gap-4 mt-2 text-xs text-white/50">
              <span>Era {entry.era}</span>
              <span>Tick {entry.tick.toLocaleString()}</span>
              {entry.actors && entry.actors.length > 0 && (
                <span>{entry.actors.length} protagonisti</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
