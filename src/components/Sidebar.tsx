'use client'

/**
 * VAEL - Sidebar Component
 *
 * Mostra informazioni sul mondo e permette interazioni.
 */

import { useState } from 'react'
import { AnimaSnapshot, SimulationStats } from '@/hooks/useVael'
import { useVaelActions } from '@/hooks/useVael'
import CognitivePanel from './CognitivePanel'
import EmergentPanel from './EmergentPanel'
import CommunicatePanel from './CommunicatePanel'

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

interface SidebarProps {
  stats: SimulationStats | null
  selectedAnima: AnimaSnapshot | null
  isConnected: boolean
  onClose?: () => void
}

export default function Sidebar({
  stats,
  selectedAnima,
  isConnected,
  onClose,
}: SidebarProps) {
  const [activeTab, setActiveTab] = useState<'world' | 'anima' | 'mind' | 'talk' | 'emergent' | 'actions'>('world')
  const actions = useVaelActions()

  return (
    <div className="flex h-full flex-col bg-black/80 backdrop-blur-sm">
      {/* Header */}
      <div className="border-b border-white/10 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-white">VAEL</h2>
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                isConnected ? 'bg-green-500' : 'bg-red-500'
              }`}
            />
            <span className="text-xs text-white/50">
              {isConnected ? 'Live' : 'Disconnected'}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10">
        <button
          onClick={() => setActiveTab('world')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'world'
              ? 'border-b-2 border-white text-white'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Mondo
        </button>
        <button
          onClick={() => setActiveTab('anima')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'anima'
              ? 'border-b-2 border-white text-white'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Anima
        </button>
        <button
          onClick={() => setActiveTab('mind')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'mind'
              ? 'border-b-2 border-purple-400 text-purple-300'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Mente
        </button>
        <button
          onClick={() => setActiveTab('talk')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'talk'
              ? 'border-b-2 border-blue-400 text-blue-300'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Parla
        </button>
        <button
          onClick={() => setActiveTab('emergent')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'emergent'
              ? 'border-b-2 border-amber-400 text-amber-300'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Cultura
        </button>
        <button
          onClick={() => setActiveTab('actions')}
          className={`flex-1 px-2 py-2 text-xs ${
            activeTab === 'actions'
              ? 'border-b-2 border-white text-white'
              : 'text-white/50 hover:text-white/80'
          }`}
        >
          Azioni
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'world' && <WorldTab stats={stats} />}
        {activeTab === 'anima' && <AnimaTab anima={selectedAnima} actions={actions} />}
        {activeTab === 'mind' && <MindTab anima={selectedAnima} />}
        {activeTab === 'talk' && (
          <CommunicatePanel
            animaId={selectedAnima?.id ?? null}
            animaName={selectedAnima?.name ?? null}
          />
        )}
        {activeTab === 'emergent' && <EmergentPanel isVisible={activeTab === 'emergent'} />}
        {activeTab === 'actions' && <ActionsTab actions={actions} />}
      </div>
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
