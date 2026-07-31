'use client'

/**
 * VAEL - Museum of Eras Panel
 *
 * Full-screen modal showing historical eras, legends, evolution milestones,
 * and population history.
 */

import React, { useState, useMemo } from 'react'
import {
  X,
  Crown,
  Trophy,
  Dna,
  TrendingUp,
  Star,
  Users,
  Sparkles,
} from 'lucide-react'
import { useMuseum, type MuseumEra, type MuseumLegend, type EvolutionMilestone, type PopulationRecord } from '@/hooks/useMuseum'

// ============================================================================
// CONSTANTS
// ============================================================================

type MuseumTab = 'eras' | 'legends' | 'evolution' | 'population'

const TABS: Array<{ id: MuseumTab; label: string; icon: typeof Crown }> = [
  { id: 'eras', label: 'Ere', icon: Crown },
  { id: 'legends', label: 'Leggende', icon: Trophy },
  { id: 'evolution', label: 'Evoluzione', icon: Dna },
  { id: 'population', label: 'Popolazione', icon: TrendingUp },
]

const LEGEND_CATEGORY_COLORS: Record<string, string> = {
  pioneer: 'bg-amber-500/20 text-amber-300',
  elder: 'bg-purple-500/20 text-purple-300',
  prolific: 'bg-green-500/20 text-green-300',
  explorer: 'bg-blue-500/20 text-blue-300',
  evolved: 'bg-teal-500/20 text-teal-300',
  survivor: 'bg-red-500/20 text-red-300',
  founder: 'bg-indigo-500/20 text-indigo-300',
  exotic: 'bg-pink-500/20 text-pink-300',
}

const LEGEND_CATEGORY_LABELS: Record<string, string> = {
  pioneer: 'Pioniere',
  elder: 'Anziano',
  prolific: 'Prolifico',
  explorer: 'Esploratore',
  evolved: 'Evoluto',
  survivor: 'Sopravvissuto',
  founder: 'Fondatore',
  exotic: 'Esotico',
}

// ============================================================================
// COMPONENT
// ============================================================================

interface MuseumPanelProps {
  onClose: () => void
}

export default function MuseumPanel({ onClose }: MuseumPanelProps): React.JSX.Element {
  const museum = useMuseum()
  const [activeTab, setActiveTab] = useState<MuseumTab>('eras')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="w-full max-w-3xl max-h-[85vh] overflow-hidden rounded-2xl bg-[#0a0a0f]/95 border border-white/10 shadow-2xl backdrop-blur-xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Crown size={18} className="text-amber-400" />
            <h2 className="text-lg font-semibold text-white">Museum of Eras</h2>
          </div>
          <button onClick={onClose} className="text-white/40 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Stats bar */}
        {museum.statistics && (
          <div className="flex gap-4 px-5 py-2.5 border-b border-white/5 text-xs text-white/50">
            <span><Sparkles size={11} className="inline mr-1" />{museum.statistics.totalBirths} nascite</span>
            <span><Star size={11} className="inline mr-1" />{museum.statistics.totalTranscendences} trascendenze</span>
            <span><Users size={11} className="inline mr-1" />Picco: {museum.statistics.peakPopulation}</span>
            <span><Dna size={11} className="inline mr-1" />{museum.statistics.uniqueTraitsEvolved} tratti</span>
          </div>
        )}

        {/* Tab row */}
        <div className="flex border-b border-white/10">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
                activeTab === id
                  ? 'text-amber-300 border-b-2 border-amber-400'
                  : 'text-white/40 hover:text-white/60'
              }`}
            >
              <Icon size={14} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {museum.isLoading ? (
            <div className="text-center py-12 text-white/40 text-sm">Caricamento museo...</div>
          ) : (
            <>
              {activeTab === 'eras' && <ErasView eras={museum.eras} />}
              {activeTab === 'legends' && <LegendsView legends={museum.legends} />}
              {activeTab === 'evolution' && <EvolutionView milestones={museum.evolutionMilestones} />}
              {activeTab === 'population' && <PopulationView history={museum.populationHistory} />}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// ERAS VIEW
// ============================================================================

function ErasView({ eras }: { eras: MuseumEra[] }): React.JSX.Element {
  const sortedEras = useMemo(() => [...eras].sort((a, b) => b.number - a.number), [eras])

  if (sortedEras.length === 0) {
    return <div className="text-center py-8 text-white/30 text-sm">Nessuna era registrata</div>
  }

  return (
    <div className="space-y-4">
      {sortedEras.map(era => (
        <div key={era.number} className="rounded-xl bg-white/5 border border-white/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Era {era.number}: {era.name}
              </h3>
              <div className="text-[10px] text-white/40 mt-0.5">
                Tick {era.startTick.toLocaleString()}{era.endTick ? ` — ${era.endTick.toLocaleString()}` : ' — in corso'}
                {era.duration && ` (${era.duration.toLocaleString()} tick)`}
              </div>
            </div>
            <div className="text-right text-[10px] text-white/40">
              <div>Pop: {era.startPopulation} → {era.endPopulation}</div>
              <div>Gen max: {era.maxGeneration}</div>
            </div>
          </div>

          {/* Key events */}
          {era.keyEvents.length > 0 && (
            <div>
              <div className="text-[10px] text-white/30 uppercase tracking-wider mb-1">Eventi chiave</div>
              <div className="space-y-0.5">
                {era.keyEvents.slice(0, 3).map(ev => (
                  <div key={ev.id} className="text-xs text-white/50 flex items-start gap-1.5">
                    <span className="text-amber-400/60 mt-0.5">•</span>
                    <span>{ev.description}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notable Animae */}
          {era.notableAnimae.length > 0 && (
            <div className="flex gap-2 flex-wrap">
              {era.notableAnimae.slice(0, 4).map(a => (
                <div key={a.id} className="rounded-lg bg-white/5 px-2 py-1 text-[10px]">
                  <span className="text-white/70 font-medium">{a.name}</span>
                  <span className="text-white/30 ml-1">Gen {a.generation}</span>
                </div>
              ))}
            </div>
          )}

          {/* New traits */}
          {era.newTraits.length > 0 && (
            <div className="flex gap-1 flex-wrap">
              {era.newTraits.map(trait => (
                <span key={trait} className="rounded-full bg-teal-500/15 px-2 py-0.5 text-[10px] text-teal-300">
                  {trait}
                </span>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ============================================================================
// LEGENDS VIEW
// ============================================================================

function LegendsView({ legends }: { legends: MuseumLegend[] }): React.JSX.Element {
  // Group by category
  const grouped = useMemo(() => {
    const groups = new Map<string, MuseumLegend[]>()
    for (const l of legends) {
      if (!groups.has(l.category)) groups.set(l.category, [])
      groups.get(l.category)!.push(l)
    }
    return Array.from(groups.entries())
  }, [legends])

  if (legends.length === 0) {
    return <div className="text-center py-8 text-white/30 text-sm">Nessuna leggenda ancora</div>
  }

  return (
    <div className="space-y-4">
      {grouped.map(([category, entries]) => (
        <div key={category}>
          <div className="flex items-center gap-2 mb-2">
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${LEGEND_CATEGORY_COLORS[category] || 'bg-white/10 text-white/50'}`}>
              {LEGEND_CATEGORY_LABELS[category] || category}
            </span>
            <span className="text-[10px] text-white/30">{entries.length}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {entries.slice(0, 6).map(legend => (
              <div key={legend.id} className="rounded-lg bg-white/5 p-2.5 space-y-1">
                <div className="text-xs font-medium text-white">{legend.name}</div>
                <div className="text-[10px] text-white/40 line-clamp-2">{legend.reason}</div>
                <div className="flex items-center gap-2 text-[10px] text-white/30">
                  <span>Gen {legend.generation}</span>
                  {legend.descendantsCount > 0 && (
                    <span>{legend.descendantsCount} disc.</span>
                  )}
                  {legend.transcendedAt === null && (
                    <span className="text-emerald-400/60">vivo</span>
                  )}
                </div>
                {legend.traits.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {legend.traits.slice(0, 3).map(t => (
                      <span key={t} className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-white/30">{t}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

// ============================================================================
// EVOLUTION VIEW
// ============================================================================

function EvolutionView({ milestones }: { milestones: EvolutionMilestone[] }): React.JSX.Element {
  const sorted = useMemo(
    () => [...milestones].sort((a, b) => a.firstAppearanceTick - b.firstAppearanceTick),
    [milestones]
  )

  if (sorted.length === 0) {
    return <div className="text-center py-8 text-white/30 text-sm">Nessun traguardo evolutivo</div>
  }

  const CATEGORY_COLORS: Record<string, string> = {
    locomotion: 'bg-blue-500/20 text-blue-300',
    senses: 'bg-green-500/20 text-green-300',
    exotic: 'bg-purple-500/20 text-purple-300',
    defense: 'bg-red-500/20 text-red-300',
    communication: 'bg-cyan-500/20 text-cyan-300',
  }

  return (
    <div className="space-y-2">
      {sorted.map((milestone, i) => (
        <div key={`${milestone.trait}-${i}`} className="flex items-start gap-3">
          {/* Timeline dot + line */}
          <div className="flex flex-col items-center flex-shrink-0 mt-1">
            <div className="h-2.5 w-2.5 rounded-full bg-teal-400" />
            {i < sorted.length - 1 && <div className="w-px h-8 bg-white/10" />}
          </div>

          {/* Content */}
          <div className="pb-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-white">
                {milestone.traitName || milestone.trait}
              </span>
              {milestone.category && (
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] ${CATEGORY_COLORS[milestone.category] || 'bg-white/10 text-white/40'}`}>
                  {milestone.category}
                </span>
              )}
            </div>
            <div className="text-[10px] text-white/40 mt-0.5">
              Pioniere: {milestone.pioneerName} · Tick {milestone.firstAppearanceTick.toLocaleString()}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ============================================================================
// POPULATION VIEW
// ============================================================================

function PopulationView({ history }: { history: PopulationRecord[] }): React.JSX.Element {
  if (history.length < 2) {
    return <div className="text-center py-8 text-white/30 text-sm">Dati popolazione insufficienti</div>
  }

  const maxPop = Math.max(...history.map(h => h.population), 1)
  const chartWidth = 500
  const chartHeight = 200
  const paddingLeft = 40
  const paddingBottom = 24
  const plotWidth = chartWidth - paddingLeft
  const plotHeight = chartHeight - paddingBottom

  const minTick = history[0].tick
  const maxTick = history[history.length - 1].tick
  const tickRange = maxTick - minTick || 1

  const points = history.map(h => {
    const x = paddingLeft + ((h.tick - minTick) / tickRange) * plotWidth
    const y = plotHeight - (h.population / maxPop) * plotHeight
    return `${x},${y}`
  }).join(' ')

  // Fill area
  const fillPoints = `${paddingLeft},${plotHeight} ${points} ${paddingLeft + plotWidth},${plotHeight}`

  return (
    <div className="space-y-3">
      <div className="text-xs text-white/40">
        Andamento popolazione nel tempo ({history.length} campioni)
      </div>
      <div className="overflow-x-auto">
        <svg width={chartWidth} height={chartHeight} className="block">
          {/* Grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map(frac => {
            const y = plotHeight - frac * plotHeight
            return (
              <g key={frac}>
                <line x1={paddingLeft} y1={y} x2={chartWidth} y2={y} stroke="rgba(255,255,255,0.06)" strokeWidth={1} />
                <text x={paddingLeft - 4} y={y + 3} textAnchor="end" fill="rgba(255,255,255,0.25)" fontSize={9}>
                  {Math.round(maxPop * frac)}
                </text>
              </g>
            )
          })}

          {/* Fill area */}
          <polygon points={fillPoints} fill="url(#popGradient)" />

          {/* Line */}
          <polyline points={points} fill="none" stroke="rgb(52, 211, 153)" strokeWidth={1.5} />

          {/* Gradient definition */}
          <defs>
            <linearGradient id="popGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(52, 211, 153)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="rgb(52, 211, 153)" stopOpacity={0} />
            </linearGradient>
          </defs>

          {/* X axis labels */}
          <text x={paddingLeft} y={chartHeight - 4} fill="rgba(255,255,255,0.25)" fontSize={9}>
            {minTick.toLocaleString()}
          </text>
          <text x={chartWidth - 4} y={chartHeight - 4} textAnchor="end" fill="rgba(255,255,255,0.25)" fontSize={9}>
            {maxTick.toLocaleString()}
          </text>
        </svg>
      </div>
    </div>
  )
}
