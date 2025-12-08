'use client'

/**
 * VAEL - Emergent Systems Panel
 *
 * Mostra i fenomeni emergenti:
 * - Pensieri delle Animae (LLM)
 * - Comunicazione visibile
 * - Cultura (rituali, tradizioni)
 * - Coscienza collettiva
 * - Arte emergente
 * - Albero memetico
 */

import { useEffect, useState } from 'react'

// ============================================================================
// TYPES
// ============================================================================

interface EmergentData {
  thoughts: {
    count: number
    recent: Array<{
      id: string
      content: string
      animaName: string
      emotion: string
      tick: number
    }>
  }
  communication: {
    stats: {
      totalMessages: number
      uniqueSenders: number
      averageGlyphsPerMessage: number
    }
    recentMessages: Array<{
      id: string
      senderName: string
      receiverName: string
      glyphs: string[]
      success: boolean
    }>
  }
  culture: {
    stats: {
      totalRituals: number
      totalTraditions: number
      totalMemories: number
      culturalComplexity: number
    }
    activeRituals: number
  }
  consciousness: {
    stats: {
      activeEventsCount: number
      totalEventsRecorded: number
      averageIntensity: number
      sharedDreamsCount: number
    }
    activeEvents: number
  }
  art: {
    stats: {
      totalMelodies: number
      totalPatterns: number
      totalDances: number
      averageMelodyRating: number
      mostPopularMood: string
    }
  }
  memes: {
    stats: {
      totalMemes: number
      activeMemes: number
      extinctMemes: number
      transmissionSuccessRate: number
    }
  }
}

// ============================================================================
// COMPONENT
// ============================================================================

interface EmergentPanelProps {
  isVisible?: boolean
}

export default function EmergentPanel({ isVisible = true }: EmergentPanelProps) {
  const [data, setData] = useState<EmergentData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<string>('overview')

  useEffect(() => {
    if (!isVisible) return

    async function fetchData() {
      try {
        const res = await fetch('/api/emergent')
        const json = await res.json()
        if (json.success) {
          setData(json.data)
          setError(null)
        } else {
          setError(json.error || 'Errore nel caricamento')
        }
      } catch {
        setError('Connessione fallita')
      }
      setLoading(false)
    }

    fetchData()
    const interval = setInterval(fetchData, 5000) // Aggiorna ogni 5s
    return () => clearInterval(interval)
  }, [isVisible])

  if (!isVisible) return null

  if (loading) {
    return (
      <div className="p-4 text-center text-white/50">
        <span className="animate-pulse">Caricando fenomeni emergenti...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="p-4 text-center text-red-400/50 text-sm">
        {error}
      </div>
    )
  }

  if (!data) return null

  return (
    <div className="space-y-3 p-2">
      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1 text-xs">
        {[
          { id: 'overview', label: 'Overview', icon: '🌐' },
          { id: 'thoughts', label: 'Pensieri', icon: '💭' },
          { id: 'culture', label: 'Cultura', icon: '🏛️' },
          { id: 'consciousness', label: 'Mente', icon: '🧠' },
          { id: 'art', label: 'Arte', icon: '🎨' },
          { id: 'memes', label: 'Memi', icon: '🧬' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveSection(tab.id)}
            className={`px-2 py-1 rounded transition-colors ${
              activeSection === tab.id
                ? 'bg-purple-500/30 text-purple-300'
                : 'bg-white/5 text-white/50 hover:bg-white/10'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      {activeSection === 'overview' && <OverviewSection data={data} />}
      {activeSection === 'thoughts' && <ThoughtsSection thoughts={data.thoughts} />}
      {activeSection === 'culture' && <CultureSection culture={data.culture} />}
      {activeSection === 'consciousness' && <ConsciousnessSection consciousness={data.consciousness} />}
      {activeSection === 'art' && <ArtSection art={data.art} />}
      {activeSection === 'memes' && <MemesSection memes={data.memes} />}
    </div>
  )
}

// ============================================================================
// SUB-SECTIONS
// ============================================================================

function OverviewSection({ data }: { data: EmergentData }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <StatCard
        title="Pensieri"
        value={data.thoughts.count.toString()}
        icon="💭"
        color="#a78bfa"
      />
      <StatCard
        title="Messaggi"
        value={data.communication.stats.totalMessages.toString()}
        icon="💬"
        color="#60a5fa"
      />
      <StatCard
        title="Rituali"
        value={data.culture.stats.totalRituals.toString()}
        icon="🏛️"
        color="#fbbf24"
      />
      <StatCard
        title="Eventi Collettivi"
        value={data.consciousness.stats.totalEventsRecorded.toString()}
        icon="🧠"
        color="#f472b6"
      />
      <StatCard
        title="Melodie"
        value={data.art.stats.totalMelodies.toString()}
        icon="🎵"
        color="#34d399"
      />
      <StatCard
        title="Memi Attivi"
        value={data.memes.stats.activeMemes.toString()}
        icon="🧬"
        color="#fb923c"
      />

      {/* Cultural Complexity Bar */}
      <div className="col-span-2 rounded-lg bg-white/5 p-3">
        <div className="text-xs text-white/50 mb-1">Complessita Culturale</div>
        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
            style={{ width: `${data.culture.stats.culturalComplexity * 100}%` }}
          />
        </div>
        <div className="text-right text-xs text-white/30 mt-1">
          {(data.culture.stats.culturalComplexity * 100).toFixed(1)}%
        </div>
      </div>
    </div>
  )
}

function ThoughtsSection({ thoughts }: { thoughts: EmergentData['thoughts'] }) {
  if (thoughts.recent.length === 0) {
    return (
      <div className="text-center text-white/30 py-4 text-sm">
        Le Animae non hanno ancora pensieri registrati
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="text-xs text-white/50">Pensieri recenti delle Animae:</div>
      {thoughts.recent.map((thought) => (
        <div
          key={thought.id}
          className="rounded-lg bg-white/5 p-2 border-l-2 border-purple-500/50"
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="text-purple-300 font-medium">{thought.animaName}</span>
            <span className="text-white/30">pensa:</span>
          </div>
          <div className="text-sm text-white/80 mt-1 italic">
            &quot;{thought.content}&quot;
          </div>
          <div className="text-xs text-white/30 mt-1">
            Emozione: {thought.emotion}
          </div>
        </div>
      ))}
    </div>
  )
}

function CultureSection({ culture }: { culture: EmergentData['culture'] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          title="Rituali"
          value={culture.stats.totalRituals.toString()}
          icon="🕯️"
          color="#fbbf24"
        />
        <StatCard
          title="Tradizioni"
          value={culture.stats.totalTraditions.toString()}
          icon="📜"
          color="#f59e0b"
        />
        <StatCard
          title="Memorie"
          value={culture.stats.totalMemories.toString()}
          icon="📖"
          color="#d97706"
        />
        <StatCard
          title="Rituali Attivi"
          value={culture.activeRituals.toString()}
          icon="✨"
          color="#fbbf24"
        />
      </div>

      <div className="rounded-lg bg-amber-500/10 p-3 border border-amber-500/20">
        <div className="text-xs text-amber-300 mb-2">Come emerge la cultura:</div>
        <ul className="text-xs text-white/50 space-y-1">
          <li>- Rituali emergono quando 3+ Animae si sincronizzano</li>
          <li>- Tradizioni si tramandano tra generazioni</li>
          <li>- Memorie collettive preservano eventi importanti</li>
        </ul>
      </div>
    </div>
  )
}

function ConsciousnessSection({ consciousness }: { consciousness: EmergentData['consciousness'] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          title="Eventi Attivi"
          value={consciousness.stats.activeEventsCount.toString()}
          icon="⚡"
          color="#f472b6"
        />
        <StatCard
          title="Totale Eventi"
          value={consciousness.stats.totalEventsRecorded.toString()}
          icon="📊"
          color="#ec4899"
        />
        <StatCard
          title="Sogni Condivisi"
          value={consciousness.stats.sharedDreamsCount.toString()}
          icon="🌙"
          color="#a855f7"
        />
        <StatCard
          title="Intensita Media"
          value={`${(consciousness.stats.averageIntensity * 100).toFixed(0)}%`}
          icon="💫"
          color="#d946ef"
        />
      </div>

      <div className="rounded-lg bg-pink-500/10 p-3 border border-pink-500/20">
        <div className="text-xs text-pink-300 mb-2">Tipi di eventi:</div>
        <ul className="text-xs text-white/50 space-y-1">
          <li>- Synchrony: Animae in risonanza emotiva</li>
          <li>- Hive Mind: Decisioni collettive</li>
          <li>- Shared Dream: Sogni condivisi di notte</li>
          <li>- Emotional Wave: Emozioni che si propagano</li>
        </ul>
      </div>
    </div>
  )
}

function ArtSection({ art }: { art: EmergentData['art'] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          title="Melodie"
          value={art.stats.totalMelodies.toString()}
          icon="🎵"
          color="#34d399"
        />
        <StatCard
          title="Pattern Visivi"
          value={art.stats.totalPatterns.toString()}
          icon="✨"
          color="#10b981"
        />
        <StatCard
          title="Danze"
          value={art.stats.totalDances.toString()}
          icon="💃"
          color="#059669"
        />
        <StatCard
          title="Rating Medio"
          value={`${(art.stats.averageMelodyRating * 100).toFixed(0)}%`}
          icon="⭐"
          color="#14b8a6"
        />
      </div>

      <div className="rounded-lg bg-emerald-500/10 p-3 border border-emerald-500/20">
        <div className="text-xs text-emerald-300 mb-2">Mood piu popolare:</div>
        <div className="text-lg text-white/80">
          {art.stats.mostPopularMood || 'Nessuno ancora'}
        </div>
      </div>
    </div>
  )
}

function MemesSection({ memes }: { memes: EmergentData['memes'] }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <StatCard
          title="Memi Totali"
          value={memes.stats.totalMemes.toString()}
          icon="🧬"
          color="#fb923c"
        />
        <StatCard
          title="Memi Attivi"
          value={memes.stats.activeMemes.toString()}
          icon="🔥"
          color="#f97316"
        />
        <StatCard
          title="Memi Estinti"
          value={memes.stats.extinctMemes.toString()}
          icon="💀"
          color="#ea580c"
        />
        <StatCard
          title="Tasso Trasmissione"
          value={`${(memes.stats.transmissionSuccessRate * 100).toFixed(0)}%`}
          icon="📡"
          color="#dc2626"
        />
      </div>

      <div className="rounded-lg bg-orange-500/10 p-3 border border-orange-500/20">
        <div className="text-xs text-orange-300 mb-2">Cos'e un meme?</div>
        <ul className="text-xs text-white/50 space-y-1">
          <li>- Glifi che si trasmettono tra Animae</li>
          <li>- Comportamenti appresi</li>
          <li>- Tradizioni e rituali</li>
          <li>- Pattern artistici condivisi</li>
        </ul>
      </div>
    </div>
  )
}

// ============================================================================
// HELPER COMPONENTS
// ============================================================================

function StatCard({
  title,
  value,
  icon,
  color,
}: {
  title: string
  value: string
  icon: string
  color: string
}) {
  return (
    <div
      className="rounded-lg p-2"
      style={{ backgroundColor: `${color}15`, borderLeft: `2px solid ${color}` }}
    >
      <div className="flex items-center gap-1 text-xs text-white/50">
        <span>{icon}</span>
        <span>{title}</span>
      </div>
      <div className="text-lg font-medium" style={{ color }}>
        {value}
      </div>
    </div>
  )
}
