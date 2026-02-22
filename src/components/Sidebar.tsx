'use client'

/**
 * VAEL - Sidebar Component
 *
 * Mostra informazioni sul mondo e permette interazioni.
 */

import { useState, useRef, useEffect } from 'react'
import { AnimaSnapshot, SimulationStats } from '@/hooks/useVael'
import { useVaelActions } from '@/hooks/useVael'
import CognitivePanel from './CognitivePanel'
import EmergentPanel from './EmergentPanel'
import CommunicatePanel from './CommunicatePanel'
import type { CameraShot } from '@/lib/kronos/CameraDirectorAI'
import { Info, MessageCircle, Brain, Palette, Camera, Clock, GitBranch } from 'lucide-react'
import TimelineTab from './TimelineTab'
import LineageTreeTab from './LineageTreeTab'

// ============================================================================
// CONSTANTS
// ============================================================================

const CYCLE_NAMES = {
  dawn: 'Alba',
  day: 'Giorno',
  dusk: 'Tramonto',
  night: 'Notte',
}

const SEASON_NAMES = {
  growth: 'Crescita',
  peak: 'Apice',
  harvest: 'Raccolta',
  dormant: 'Quiete',
}

const ZONE_NAMES = {
  nexus: 'Nexus',
  grove: 'Grove',
  depths: 'Depths',
  peaks: 'Peaks',
  void: 'Void',
}

const STATE_NAMES: Record<string, string> = {
  awake: 'Sveglia',
  resting: 'Riposa',
  dreaming: 'Sogna',
  creating: 'Crea',
  bonding: 'Connette',
  wandering: 'Esplora',
  dying: 'Trascende',
}

const EMOTION_EMOJI: Record<string, string> = {
  peaceful: '😌',
  curious: '🤔',
  joyful: '😊',
  lonely: '😔',
  anxious: '😰',
  creative: '✨',
  nostalgic: '🌙',
  hopeful: '🌟',
}

// ============================================================================
// COMPONENT
// ============================================================================

/** Camera shot with timestamp for history trail */
export type CameraShotHistoryEntry = CameraShot & { timestamp: number }

interface SidebarProps {
  stats: SimulationStats | null
  selectedAnima: AnimaSnapshot | null
  isConnected: boolean
  onClose?: () => void
  /** Last 10 camera shot decisions for history trail */
  cameraHistory?: CameraShotHistoryEntry[]
}

export default function Sidebar({
  stats,
  selectedAnima,
  isConnected,
  onClose,
  cameraHistory = [],
}: SidebarProps) {
  // Simplified to 2 main tabs + expandable advanced section
  const [activeTab, setActiveTab] = useState<'info' | 'interact' | 'timeline'>('info')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [advancedTab, setAdvancedTab] = useState<'mind' | 'culture' | 'camera' | 'lineage'>('mind')
  const actions = useVaelActions()

  // Refs for animated underline
  const mainTabsRef = useRef<HTMLDivElement>(null)
  const [underlineStyle, setUnderlineStyle] = useState({ left: 0, width: 0 })

  // Update underline position on tab change
  useEffect(() => {
    const container = mainTabsRef.current
    if (!container) return
    const activeBtn = container.querySelector('[data-active="true"]') as HTMLElement
    if (activeBtn) {
      setUnderlineStyle({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
      })
    }
  }, [activeTab])

  return (
    <div className="flex h-full flex-col bg-black/50 backdrop-blur-xl border-l border-white/[0.06] shadow-[inset_0_0_40px_rgba(255,255,255,0.02)]">
      {/* Header - simplified */}
      <div className="border-b border-white/10 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-medium text-white">VAEL</h2>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
          </div>
          {onClose && (
            <button onClick={onClose} className="text-white/40 hover:text-white text-lg">×</button>
          )}
        </div>
      </div>

      {/* Main Tabs - icon-based with animated underline */}
      <div className="relative border-b border-white/10" ref={mainTabsRef}>
        <div className="flex" role="tablist" aria-label="Pannelli principali">
          <button
            role="tab"
            id="tab-info"
            aria-selected={activeTab === 'info'}
            aria-controls="panel-info"
            onClick={() => setActiveTab('info')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { setActiveTab('timeline'); (e.currentTarget.nextElementSibling as HTMLElement)?.focus() }
              if (e.key === 'ArrowLeft') { setActiveTab('interact'); (e.currentTarget.parentElement?.lastElementChild as HTMLElement)?.focus() }
            }}
            tabIndex={activeTab === 'info' ? 0 : -1}
            data-active={activeTab === 'info'}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
              activeTab === 'info'
                ? 'text-white'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            <Info size={15} />
            <span>Info</span>
          </button>
          <button
            role="tab"
            id="tab-timeline"
            aria-selected={activeTab === 'timeline'}
            aria-controls="panel-timeline"
            onClick={() => setActiveTab('timeline')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { setActiveTab('interact'); (e.currentTarget.nextElementSibling as HTMLElement)?.focus() }
              if (e.key === 'ArrowLeft') { setActiveTab('info'); (e.currentTarget.previousElementSibling as HTMLElement)?.focus() }
            }}
            tabIndex={activeTab === 'timeline' ? 0 : -1}
            data-active={activeTab === 'timeline'}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
              activeTab === 'timeline'
                ? 'text-amber-300'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            <Clock size={15} />
            <span>Storia</span>
          </button>
          <button
            role="tab"
            id="tab-interact"
            aria-selected={activeTab === 'interact'}
            aria-controls="panel-interact"
            onClick={() => setActiveTab('interact')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') { setActiveTab('info'); (e.currentTarget.parentElement?.firstElementChild as HTMLElement)?.focus() }
              if (e.key === 'ArrowLeft') { setActiveTab('timeline'); (e.currentTarget.previousElementSibling as HTMLElement)?.focus() }
            }}
            tabIndex={activeTab === 'interact' ? 0 : -1}
            data-active={activeTab === 'interact'}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${
              activeTab === 'interact'
                ? 'text-purple-300'
                : 'text-white/40 hover:text-white/70'
            }`}
          >
            <MessageCircle size={15} />
            <span>Interagisci</span>
          </button>
        </div>
        {/* Animated underline */}
        <div
          className="absolute bottom-0 h-0.5 transition-all duration-300 ease-in-out"
          style={{
            left: underlineStyle.left,
            width: underlineStyle.width,
            backgroundColor: activeTab === 'interact' ? 'rgb(216 180 254)' : activeTab === 'timeline' ? 'rgb(252 211 77)' : 'white',
          }}
        />
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'info' && (
          <div id="panel-info" role="tabpanel" aria-labelledby="tab-info" className="p-3 space-y-3">
            {/* World info - always visible */}
            <WorldTabCompact stats={stats} />

            {/* Anima info - if selected */}
            {selectedAnima && (
              <>
                <div className="border-t border-white/10 pt-3">
                  <AnimaTabCompact anima={selectedAnima} actions={actions} />
                </div>
              </>
            )}
          </div>
        )}

        {activeTab === 'timeline' && (
          <div id="panel-timeline" role="tabpanel" aria-labelledby="tab-timeline">
            <TimelineTab stats={stats} />
          </div>
        )}

        {activeTab === 'interact' && (
          <div id="panel-interact" role="tabpanel" aria-labelledby="tab-interact" className="p-3 space-y-3">
            {/* Talk with Anima */}
            {selectedAnima ? (
              <CommunicatePanel
                animaId={selectedAnima.id}
                animaName={selectedAnima.name}
              />
            ) : (
              <div className="text-center py-6 text-white/40 text-sm">
                Seleziona un'Anima per comunicare
              </div>
            )}

            {/* Quick actions */}
            <div className="border-t border-white/10 pt-3">
              <ActionsTabCompact actions={actions} />
            </div>
          </div>
        )}
      </div>

      {/* Advanced section - collapsed by default */}
      <div className="border-t border-white/10">
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          aria-expanded={showAdvanced}
          aria-controls="advanced-panel"
          className="w-full px-3 py-2 text-xs text-white/40 hover:text-white/60 flex items-center justify-between"
        >
          <span>Avanzato</span>
          <span className={`transition-transform duration-200 ${showAdvanced ? 'rotate-180' : ''}`}>▼</span>
        </button>

        {showAdvanced && (
          <div id="advanced-panel" className="border-t border-white/5">
            {/* Advanced tabs - icon-based */}
            <div className="flex text-xs" role="tablist" aria-label="Pannelli avanzati">
              <button
                role="tab"
                aria-selected={advancedTab === 'mind'}
                aria-controls="panel-mind"
                tabIndex={advancedTab === 'mind' ? 0 : -1}
                onClick={() => setAdvancedTab('mind')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-2 transition-colors ${
                  advancedTab === 'mind' ? 'bg-purple-500/20 text-purple-300' : 'text-white/40 hover:text-white/60'
                }`}
              >
                <Brain size={13} />
                <span>Mente</span>
              </button>
              <button
                role="tab"
                aria-selected={advancedTab === 'culture'}
                aria-controls="panel-culture"
                tabIndex={advancedTab === 'culture' ? 0 : -1}
                onClick={() => setAdvancedTab('culture')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-2 transition-colors ${
                  advancedTab === 'culture' ? 'bg-amber-500/20 text-amber-300' : 'text-white/40 hover:text-white/60'
                }`}
              >
                <Palette size={13} />
                <span>Cultura</span>
              </button>
              <button
                role="tab"
                aria-selected={advancedTab === 'camera'}
                aria-controls="panel-camera"
                tabIndex={advancedTab === 'camera' ? 0 : -1}
                onClick={() => setAdvancedTab('camera')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-2 transition-colors ${
                  advancedTab === 'camera' ? 'bg-cyan-500/20 text-cyan-300' : 'text-white/40 hover:text-white/60'
                }`}
              >
                <Camera size={13} />
                <span>Camera</span>
              </button>
              <button
                role="tab"
                aria-selected={advancedTab === 'lineage'}
                aria-controls="panel-lineage"
                tabIndex={advancedTab === 'lineage' ? 0 : -1}
                onClick={() => setAdvancedTab('lineage')}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-2 transition-colors ${
                  advancedTab === 'lineage' ? 'bg-emerald-500/20 text-emerald-300' : 'text-white/40 hover:text-white/60'
                }`}
              >
                <GitBranch size={13} />
                <span>Linea</span>
              </button>
            </div>
            <div className="p-3 max-h-48 overflow-y-auto" role="tabpanel" id={`panel-${advancedTab}`} aria-label={advancedTab}>
              {advancedTab === 'mind' && <MindTab anima={selectedAnima} />}
              {advancedTab === 'culture' && <EmergentPanel isVisible={true} />}
              {advancedTab === 'camera' && <CameraHistoryTab history={cameraHistory} />}
              {advancedTab === 'lineage' && <LineageTreeTab animaId={selectedAnima?.id ?? null} animaName={selectedAnima?.name ?? null} />}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// Compact world info
function WorldTabCompact({ stats }: { stats: SimulationStats | null }) {
  if (!stats) return <div className="text-white/50 text-sm">Caricamento...</div>

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-lg font-medium text-white">{stats.eraName}</span>
        <span className="text-xs text-white/40">Era {stats.era}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded bg-white/5 px-2 py-1.5">
          <div className="text-white/40">Ciclo</div>
          <div className="text-white">{CYCLE_NAMES[stats.cycle as keyof typeof CYCLE_NAMES] || stats.cycle}</div>
        </div>
        <div className="rounded bg-white/5 px-2 py-1.5">
          <div className="text-white/40">Stagione</div>
          <div className="text-white">{SEASON_NAMES[stats.season as keyof typeof SEASON_NAMES] || stats.season}</div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1 text-xs text-center">
        <div className="rounded bg-white/5 p-1.5">
          <div className="text-white/40">Pop</div>
          <div className="text-white font-medium">{stats.population}</div>
        </div>
        <div className="rounded bg-white/5 p-1.5">
          <div className="text-white/40">Gen</div>
          <div className="text-white font-medium">{stats.maxGeneration}</div>
        </div>
        <div className="rounded bg-white/5 p-1.5">
          <div className="text-white/40">Energia</div>
          <div className="text-white font-medium">{stats.averageEnergy.toFixed(0)}%</div>
        </div>
      </div>
    </div>
  )
}

// Compact anima info
function AnimaTabCompact({ anima, actions }: { anima: AnimaSnapshot, actions: ReturnType<typeof useVaelActions> }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div
          className="h-6 w-6 rounded-full"
          style={{ backgroundColor: `hsl(${anima.hue}, 70%, 50%)` }}
        />
        <div>
          <div className="text-sm font-medium text-white">{anima.name}</div>
          <div className="text-xs text-white/40">Gen {anima.generation} · {STATE_NAMES[anima.state] || anima.state}</div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full transition-all"
            style={{
              width: `${anima.energy}%`,
              backgroundColor: anima.energy > 50 ? '#22c55e' : anima.energy > 20 ? '#eab308' : '#ef4444',
            }}
          />
        </div>
        <span className="text-xs text-white/50">{anima.energy.toFixed(0)}%</span>
      </div>
      <button
        onClick={() => actions.observeAnima(anima.id)}
        disabled={actions.isSubmitting}
        className="w-full rounded bg-blue-600/60 px-3 py-1.5 text-xs text-white hover:bg-blue-500 disabled:opacity-50"
      >
        👁️ Osserva
      </button>
    </div>
  )
}

// Compact actions
function ActionsTabCompact({ actions }: { actions: ReturnType<typeof useVaelActions> }) {
  return (
    <div className="flex gap-2">
      <button
        onClick={() => actions.spawnAnima()}
        disabled={actions.isSubmitting}
        className="flex-1 rounded bg-green-600/60 px-2 py-1.5 text-xs text-white hover:bg-green-500 disabled:opacity-50"
      >
        🌟 Crea
      </button>
      <button
        onClick={() => actions.giftEnergy('nexus', 10)}
        disabled={actions.isSubmitting}
        className="flex-1 rounded bg-amber-600/60 px-2 py-1.5 text-xs text-white hover:bg-amber-500 disabled:opacity-50"
      >
        ✨ Dona
      </button>
      <button
        onClick={() => actions.sendStimulus(Array.from({ length: 8 }, () => Math.floor(Math.random() * 256)))}
        disabled={actions.isSubmitting}
        className="flex-1 rounded bg-purple-600/60 px-2 py-1.5 text-xs text-white hover:bg-purple-500 disabled:opacity-50"
      >
        💫 Stimolo
      </button>
    </div>
  )
}

// ============================================================================
// CAMERA HISTORY TAB
// ============================================================================

const SHOT_ICONS: Record<string, string> = {
  panoramic: '🌅',
  aerial: '🦅',
  tracking: '🎯',
  group: '👥',
  close_up: '🔍',
  wander: '🌀',
  sweeping: '🎬',
}

function CameraHistoryTab({ history }: { history: CameraShotHistoryEntry[] }) {
  if (history.length === 0) {
    return (
      <div className="text-center py-4 text-white/40 text-xs">
        Nessuna decisione camera ancora
      </div>
    )
  }

  const timeAgo = (ts: number): string => {
    const sec = Math.floor((Date.now() - ts) / 1000)
    if (sec < 60) return `${sec}s fa`
    return `${Math.floor(sec / 60)}m fa`
  }

  return (
    <div className="space-y-1.5">
      {history.map((shot, i) => (
        <div
          key={shot.timestamp}
          className={`rounded px-2 py-1.5 text-xs ${
            i === 0 ? 'bg-cyan-500/10 border border-cyan-500/20' : 'bg-white/5'
          }`}
        >
          <div className="flex items-center justify-between mb-0.5">
            <span className="flex items-center gap-1.5">
              <span>{SHOT_ICONS[shot.type] || '📷'}</span>
              <span className={`font-medium uppercase tracking-wider ${i === 0 ? 'text-cyan-300' : 'text-white/70'}`}>
                {shot.type.replace('_', ' ')}
              </span>
            </span>
            <span className="text-white/30">{timeAgo(shot.timestamp)}</span>
          </div>
          <p className="text-white/40 leading-tight line-clamp-1">{shot.reason}</p>
        </div>
      ))}
    </div>
  )
}

// ============================================================================
// TABS
// ============================================================================

function WorldTab({ stats }: { stats: SimulationStats | null }) {
  if (!stats) {
    return <div className="text-white/50">Caricamento...</div>
  }

  return (
    <div className="space-y-4">
      {/* Era */}
      <div className="rounded-lg bg-white/5 p-3">
        <div className="text-xs text-white/50">Era</div>
        <div className="text-lg font-medium text-white">{stats.eraName}</div>
        <div className="text-xs text-white/30">Era {stats.era}</div>
      </div>

      {/* Time */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-white/5 p-3">
          <div className="text-xs text-white/50">Ciclo</div>
          <div className="text-white">
            {CYCLE_NAMES[stats.cycle as keyof typeof CYCLE_NAMES] || stats.cycle}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 p-3">
          <div className="text-xs text-white/50">Stagione</div>
          <div className="text-white">
            {SEASON_NAMES[stats.season as keyof typeof SEASON_NAMES] || stats.season}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="space-y-2">
        <StatRow label="Tick" value={stats.tick.toLocaleString()} />
        <StatRow label="Popolazione" value={stats.population.toString()} />
        <StatRow label="Generazione max" value={stats.maxGeneration.toString()} />
        <StatRow label="Energia media" value={`${stats.averageEnergy.toFixed(1)}%`} />
        <StatRow label="Età media" value={stats.averageAge.toFixed(0)} />
        <StatRow label="Nascite totali" value={stats.totalBirths.toString()} />
        <StatRow label="Trascendenze" value={stats.totalTranscendences.toString()} />
      </div>

      {/* Uptime */}
      <div className="rounded-lg bg-white/5 p-3">
        <div className="text-xs text-white/50">Il mondo esiste da</div>
        <div className="text-white">{formatUptime(stats.uptime)}</div>
      </div>
    </div>
  )
}

function AnimaTab({
  anima,
  actions,
}: {
  anima: AnimaSnapshot | null
  actions: ReturnType<typeof useVaelActions>
}) {
  if (!anima) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <div className="text-4xl">👁️</div>
        <div className="mt-2 text-white/50">
          Clicca su un&apos;Anima per osservarla
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="rounded-lg bg-white/5 p-3">
        <div className="flex items-center gap-3">
          <div
            className="h-8 w-8 rounded-full"
            style={{ backgroundColor: `hsl(${anima.hue}, 70%, 50%)` }}
          />
          <div>
            <div className="font-medium text-white">{anima.name}</div>
            <div className="text-xs text-white/50">
              Generazione {anima.generation}
            </div>
          </div>
        </div>
      </div>

      {/* State & Emotion */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-lg bg-white/5 p-3">
          <div className="text-xs text-white/50">Stato</div>
          <div className="text-white">
            {STATE_NAMES[anima.state] || anima.state}
          </div>
        </div>
        <div className="rounded-lg bg-white/5 p-3">
          <div className="text-xs text-white/50">Emozione</div>
          <div className="text-white">
            {EMOTION_EMOJI[anima.emotion] || '😶'} {anima.emotion}
          </div>
        </div>
      </div>

      {/* Energy bar */}
      <div className="rounded-lg bg-white/5 p-3">
        <div className="mb-1 flex justify-between text-xs">
          <span className="text-white/50">Energia</span>
          <span className="text-white">{anima.energy.toFixed(1)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${anima.energy}%`,
              backgroundColor:
                anima.energy > 50
                  ? '#22c55e'
                  : anima.energy > 20
                  ? '#eab308'
                  : '#ef4444',
            }}
          />
        </div>
      </div>

      {/* Stats */}
      <div className="space-y-2">
        <StatRow label="Posizione" value={`(${anima.position.x.toFixed(1)}, ${anima.position.y.toFixed(1)})`} />
        <StatRow label="Dimensione" value={anima.size.toFixed(2)} />
      </div>

      {/* Observe button */}
      <button
        onClick={() => actions.observeAnima(anima.id)}
        disabled={actions.isSubmitting}
        className="w-full rounded-lg bg-blue-600/80 px-4 py-2 text-sm text-white transition-all hover:bg-blue-500 hover:scale-[1.02] disabled:opacity-50 active:scale-95"
      >
        {actions.isSubmitting ? (
          <span className="flex items-center justify-center gap-2">
            <span className="inline-block animate-pulse">👁️</span> Osservando...
          </span>
        ) : (
          '👁️ Osserva questa Anima'
        )}
      </button>

      {/* Feedback dopo osservazione */}
      {actions.lastAction?.type === 'observe' && actions.lastAction.success && (
        <div className="mt-2 rounded-lg bg-blue-500/20 p-2 text-center text-xs text-blue-300 animate-pulse">
          La tua attenzione dona energia a {anima.name}
        </div>
      )}
    </div>
  )
}

function MindTab({ anima }: { anima: AnimaSnapshot | null }) {
  if (!anima) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <div className="text-4xl">🧠</div>
        <div className="mt-2 text-white/50">
          Seleziona un&apos;Anima per esplorare la sua mente
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <CognitivePanel animaId={anima.id} animaName={anima.name} />
    </div>
  )
}

function ActionsTab({ actions }: { actions: ReturnType<typeof useVaelActions> }) {
  const [selectedZone, setSelectedZone] = useState<string>('nexus')

  const zones = ['nexus', 'grove', 'depths', 'peaks']

  return (
    <div className="space-y-6">
      {/* Gift Energy */}
      <div className="space-y-2">
        <div className="text-sm font-medium text-white">Dona Energia</div>
        <div className="text-xs text-white/50">
          Dona energia alle Animae in una zona
        </div>
        <div className="grid grid-cols-2 gap-2">
          {zones.map((zone) => (
            <button
              key={zone}
              onClick={() => setSelectedZone(zone)}
              className={`rounded-lg px-3 py-2 text-sm transition-colors ${
                selectedZone === zone
                  ? 'bg-white/20 text-white'
                  : 'bg-white/5 text-white/50 hover:bg-white/10'
              }`}
            >
              {ZONE_NAMES[zone as keyof typeof ZONE_NAMES]}
            </button>
          ))}
        </div>
        <button
          onClick={() => actions.giftEnergy(selectedZone, 10)}
          disabled={actions.isSubmitting}
          className="w-full rounded-lg bg-amber-600 px-4 py-2 text-sm text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
        >
          {actions.isSubmitting ? 'Donando...' : '✨ Dona 10 energia'}
        </button>
      </div>

      {/* Spawn Anima */}
      <div className="space-y-2">
        <div className="text-sm font-medium text-white">Crea Anima</div>
        <div className="text-xs text-white/50">
          Introduci una nuova Anima nel mondo
        </div>
        <button
          onClick={() => actions.spawnAnima()}
          disabled={actions.isSubmitting}
          className="w-full rounded-lg bg-green-600 px-4 py-2 text-sm text-white transition-colors hover:bg-green-500 disabled:opacity-50"
        >
          {actions.isSubmitting ? 'Creando...' : '🌟 Crea nuova Anima'}
        </button>
      </div>

      {/* Send Stimulus */}
      <div className="space-y-2">
        <div className="text-sm font-medium text-white">Invia Stimolo</div>
        <div className="text-xs text-white/50">
          Invia un pattern misterioso al mondo
        </div>
        <button
          onClick={() => {
            // Pattern casuale
            const pattern = Array.from({ length: 8 }, () =>
              Math.floor(Math.random() * 256)
            )
            actions.sendStimulus(pattern)
          }}
          disabled={actions.isSubmitting}
          className="w-full rounded-lg bg-purple-600 px-4 py-2 text-sm text-white transition-colors hover:bg-purple-500 disabled:opacity-50"
        >
          {actions.isSubmitting ? 'Inviando...' : '💫 Invia stimolo'}
        </button>
      </div>

      {/* Last action feedback */}
      {actions.lastAction && (
        <div
          className={`rounded-lg p-3 text-sm ${
            actions.lastAction.success
              ? 'bg-green-500/20 text-green-300'
              : 'bg-red-500/20 text-red-300'
          }`}
        >
          {actions.lastAction.success
            ? '✓ Azione completata'
            : '✗ Azione fallita'}
        </div>
      )}

      {/* Privacy notice */}
      <div className="rounded-lg bg-white/5 p-3 text-xs text-white/30">
        Le tue azioni sono anonime. Non raccogliamo dati personali.
      </div>
    </div>
  )
}

// ============================================================================
// HELPERS
// ============================================================================

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-white/50">{label}</span>
      <span className="text-white">{value}</span>
    </div>
  )
}

function formatUptime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) {
    return `${days} giorni, ${hours % 24} ore`
  }
  if (hours > 0) {
    return `${hours} ore, ${minutes % 60} minuti`
  }
  if (minutes > 0) {
    return `${minutes} minuti`
  }
  return `${seconds} secondi`
}
