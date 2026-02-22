'use client'

/**
 * VAEL - useTimeline Hook
 *
 * Fetches and caches timeline data from /api/kronos?view=timeline.
 * Polls every 15s for live updates.
 */

import { useState, useEffect, useCallback, useRef } from 'react'

// ============================================================================
// TYPES
// ============================================================================

export interface TimelineEvent {
  id: string
  type: string
  importance: number
  tick: number
  narrated: boolean
}

export interface TimelineEra {
  number: number
  name: string
  startTick: number
  endTick: number | null
  duration: number | null
  startPopulation: number
  endPopulation: number
  maxGeneration: number
  keyEvents: Array<{
    id: string
    type: string
    tick: number
    description: string
    importance: number
  }>
  notableAnimae: Array<{
    id: string
    name: string
    reason: string
    generation: number
    category: string
  }>
  newTraits: string[]
  biomesColonized: string[]
}

export interface TimelineLegend {
  id: string
  name: string
  reason: string
  generation: number
  bornAt: number
  transcendedAt: number | null
  category: string
  traits: string[]
  descendantsCount: number
}

export type TimelineFilterType = 'all' | 'births' | 'eras' | 'bonds' | 'evolution'

export interface UseTimelineReturn {
  events: TimelineEvent[]
  eras: TimelineEra[]
  legends: TimelineLegend[]
  isLoading: boolean
  error: string | null
  filter: TimelineFilterType
  setFilter: (f: TimelineFilterType) => void
  refresh: () => void
}

// ============================================================================
// FILTER LOGIC
// ============================================================================

const FILTER_TYPES: Record<TimelineFilterType, string[]> = {
  all: [],
  births: ['birth', 'transcendence', 'first_of_kind'],
  eras: ['era_change', 'era_start', 'era_end', 'cosmic_event'],
  bonds: ['bond_formed', 'bond_milestone'],
  evolution: ['mutation', 'evolution', 'glyph_created', 'language_milestone', 'migration'],
}

function filterEvents(events: TimelineEvent[], filter: TimelineFilterType): TimelineEvent[] {
  if (filter === 'all') return events
  const types = FILTER_TYPES[filter]
  return events.filter(e => types.includes(e.type))
}

// ============================================================================
// HOOK
// ============================================================================

const POLL_INTERVAL = 15000

export function useTimeline(): UseTimelineReturn {
  const [events, setEvents] = useState<TimelineEvent[]>([])
  const [eras, setEras] = useState<TimelineEra[]>([])
  const [legends, setLegends] = useState<TimelineLegend[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<TimelineFilterType>('all')
  const mountedRef = useRef(true)

  const fetchTimeline = useCallback(async () => {
    try {
      const res = await fetch('/api/kronos?view=timeline')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const json = await res.json()
      if (!mountedRef.current) return

      if (json.success && json.data?.timeline) {
        setEvents(json.data.timeline.events || [])
        setEras(json.data.timeline.eras || [])
        setLegends(json.data.timeline.legends || [])
        setError(null)
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch timeline')
      }
    } finally {
      if (mountedRef.current) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    fetchTimeline()
    const interval = setInterval(fetchTimeline, POLL_INTERVAL)
    return () => {
      mountedRef.current = false
      clearInterval(interval)
    }
  }, [fetchTimeline])

  const filteredEvents = filterEvents(events, filter)

  return {
    events: filteredEvents,
    eras,
    legends,
    isLoading,
    error,
    filter,
    setFilter,
    refresh: fetchTimeline,
  }
}
