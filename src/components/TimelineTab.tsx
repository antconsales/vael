'use client'

/**
 * VAEL - Timeline Tab Component
 *
 * Scrollable timeline of world history events for the Sidebar.
 * Groups events by era, with type-based filtering.
 */

import React, { useMemo } from 'react'
import {
  Crown,
  Sparkles,
  Star,
  Heart,
  BookOpen,
  AlertTriangle,
  TrendingUp,
  Zap,
  Fingerprint,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useTimeline, type TimelineFilterType, type TimelineEvent, type TimelineEra } from '@/hooks/useTimeline'
import type { SimulationStats } from '@/hooks/useVael'

// ============================================================================
// CONSTANTS
// ============================================================================

const EVENT_ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  era_start: { icon: Crown, color: 'text-amber-400' },
  era_end: { icon: Crown, color: 'text-orange-400' },
  era_change: { icon: Crown, color: 'text-amber-400' },
  birth: { icon: Sparkles, color: 'text-green-400' },
  transcendence: { icon: Star, color: 'text-purple-400' },
  legend_born: { icon: Star, color: 'text-yellow-400' },
  bond_formed: { icon: Heart, color: 'text-pink-400' },
  bond_milestone: { icon: Heart, color: 'text-pink-400' },
  population_milestone: { icon: Users, color: 'text-blue-400' },
  near_extinction: { icon: AlertTriangle, color: 'text-red-400' },
  recovery: { icon: TrendingUp, color: 'text-emerald-400' },
  mass_event: { icon: Zap, color: 'text-cyan-400' },
  language_milestone: { icon: BookOpen, color: 'text-indigo-400' },
  glyph_created: { icon: BookOpen, color: 'text-indigo-400' },
  first_of_kind: { icon: Fingerprint, color: 'text-teal-400' },
  cosmic_event: { icon: Zap, color: 'text-violet-400' },
  mutation: { icon: Fingerprint, color: 'text-lime-400' },
  migration: { icon: TrendingUp, color: 'text-sky-400' },
}

const FILTER_BUTTONS: Array<{ id: TimelineFilterType; label: string }> = [
  { id: 'all', label: 'Tutti' },
  { id: 'births', label: 'Vita' },
  { id: 'eras', label: 'Ere' },
  { id: 'bonds', label: 'Legami' },
  { id: 'evolution', label: 'Evol.' },
]

// ============================================================================
// COMPONENT
// ============================================================================

interface TimelineTabProps {
  stats: SimulationStats | null
}

export default function TimelineTab({ stats }: TimelineTabProps): React.JSX.Element {
  const { events, eras, isLoading, filter, setFilter } = useTimeline()

  // Group events by era
  const groupedByEra = useMemo(() => {
    const groups = new Map<number, TimelineEvent[]>()

    for (const event of events) {
      // Find which era this event belongs to
      const era = eras.find(e =>
        event.tick >= e.startTick && (e.endTick === null || event.tick <= e.endTick)
      )
      const eraNum = era?.number ?? 0
      if (!groups.has(eraNum)) groups.set(eraNum, [])
      groups.get(eraNum)!.push(event)
    }

    // Sort eras descending (most recent first)
    return Array.from(groups.entries())
      .sort(([a], [b]) => b - a)
      .map(([eraNum, evts]) => ({
        era: eras.find(e => e.number === eraNum),
        eraNumber: eraNum,
        events: evts.sort((a, b) => b.tick - a.tick).slice(0, 20),
      }))
  }, [events, eras])

  if (isLoading) {
    return (
      <div className="p-3 text-center text-xs text-white/40">
        Caricamento timeline...
      </div>
    )
  }

  return (
    <div className="p-3 space-y-3">
      {/* Stats summary */}
      {stats && (
        <div className="flex items-center justify-between text-xs text-white/50">
          <span>Era {stats.era}: {stats.eraName}</span>
          <span>{events.length} eventi</span>
        </div>
      )}

      {/* Filter bar */}
      <div className="flex gap-1">
        {FILTER_BUTTONS.map(({ id, label }) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
              filter === id
                ? 'bg-white/15 text-white'
                : 'bg-white/5 text-white/40 hover:text-white/60 hover:bg-white/8'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Timeline content */}
      {groupedByEra.length === 0 ? (
        <div className="text-center py-6 text-white/30 text-xs">
          Nessun evento registrato
        </div>
      ) : (
        <div className="space-y-3">
          {groupedByEra.map(({ era, eraNumber, events: eraEvents }) => (
            <div key={eraNumber}>
              {/* Era header */}
              <div className="flex items-center gap-2 mb-1.5">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-[10px] font-medium text-amber-400/70 uppercase tracking-wider">
                  Era {eraNumber}{era?.name ? `: ${era.name}` : ''}
                </span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              {/* Events in this era */}
              <div className="space-y-1">
                {eraEvents.map(event => (
                  <EventCard key={event.id} event={event} currentTick={stats?.tick ?? 0} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ============================================================================
// EVENT CARD
// ============================================================================

function EventCard({ event, currentTick }: { event: TimelineEvent; currentTick: number }): React.JSX.Element {
  const iconInfo = EVENT_ICONS[event.type] || { icon: Zap, color: 'text-white/40' }
  const Icon = iconInfo.icon
  const ticksAgo = currentTick - event.tick

  const importanceColor =
    event.importance >= 80 ? 'bg-red-400' :
    event.importance >= 60 ? 'bg-yellow-400' :
    'bg-white/20'

  return (
    <div className="rounded bg-white/5 px-2 py-1.5 text-xs flex items-start gap-2">
      {/* Icon */}
      <div className={`mt-0.5 flex-shrink-0 ${iconInfo.color}`}>
        <Icon size={12} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-1">
          <span className="text-white/80 font-medium truncate capitalize">
            {event.type.replace(/_/g, ' ')}
          </span>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <span className={`h-1.5 w-1.5 rounded-full ${importanceColor}`} />
            <span className="text-white/30 text-[10px]">
              {ticksAgo > 0 ? `${ticksAgo.toLocaleString()}t` : 'ora'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
