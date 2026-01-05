'use client'

/**
 * VAEL - Metrics Panel
 *
 * Dashboard con metriche scientifiche del mondo.
 * Mostra statistiche dettagliate su popolazione, diversità, energia, etc.
 */

import { useState, useEffect, useCallback } from 'react'

// ============================================================================
// TYPES
// ============================================================================

interface PopulationMetrics {
  total: number
  byGeneration: Record<number, number>
  maxGeneration: number
  averageAge: number
  medianAge: number
  birthRate: number
  deathRate: number
  growthRate: number
  young: number
  mature: number
  elder: number
}

interface DiversityMetrics {
  personalityEntropy: number
  morphologicalDiversity: number
  appendageTypes: Record<string, number>
  roleDistribution: Record<string, number>
  roleEntropy: number
  stateDistribution: Record<string, number>
  emotionDistribution: Record<string, number>
  overallDiversity: number
}

interface SocialMetrics {
  totalBonds: number
  averageBondsPerAnima: number
  bondTypes: Record<string, number>
  socialClusters: number
  isolatedAnimae: number
  maxBonds: number
  networkDensity: number
}

interface EnergyMetrics {
  totalEnergy: number
  averageEnergy: number
  minEnergy: number
  maxEnergy: number
  energyDistribution: {
    critical: number
    low: number
    normal: number
    high: number
    full: number
  }
  energyTrend: number
}

interface WorldMetrics {
  tick: number
  calculatedAt: number
  population: PopulationMetrics
  diversity: DiversityMetrics
  social: SocialMetrics
  energy: EnergyMetrics
  trends?: {
    populationChange: number
    energyChange: number
    diversityChange: number
  }
}

// ============================================================================
// COMPONENT
// ============================================================================

interface MetricsPanelProps {
  onClose?: () => void
}

export default function MetricsPanel({ onClose }: MetricsPanelProps) {
  const [metrics, setMetrics] = useState<WorldMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeCategory, setActiveCategory] = useState<'population' | 'diversity' | 'social' | 'energy'>('population')

  const fetchMetrics = useCallback(async (signal?: AbortSignal) => {
    try {
      const response = await fetch('/api/kronos?view=metrics', { signal })
      const data = await response.json()

      if (data.success) {
        setMetrics(data.data)
        setError(null)
      } else {
        setError(data.error || 'Failed to load metrics')
      }
    } catch (err) {
      // Ignora abort errors
      if (err instanceof Error && err.name === 'AbortError') return
      setError('Connection error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    fetchMetrics(controller.signal)
    const interval = setInterval(() => fetchMetrics(controller.signal), 5000)

    return () => {
      controller.abort() // Cancella fetch in corso
      clearInterval(interval)
    }
  }, [fetchMetrics])

  return (
    <div className="flex h-full flex-col bg-black/90 backdrop-blur-sm text-white">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 p-4">
        <h2 className="text-lg font-semibold">Metriche Scientifiche</h2>
        {onClose && (
          <button onClick={onClose} className="text-white/50 hover:text-white">
            ✕
          </button>
        )}
      </div>

      {/* Category Tabs */}
      <div className="flex border-b border-white/10">
        {(['population', 'diversity', 'social', 'energy'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`flex-1 px-3 py-2 text-sm transition-colors ${
              activeCategory === cat
                ? 'border-b-2 border-white text-white'
                : 'text-white/50 hover:text-white/80'
            }`}
          >
            {cat === 'population' && '👥'}
            {cat === 'diversity' && '🌈'}
            {cat === 'social' && '🤝'}
            {cat === 'energy' && '⚡'}
            <span className="ml-1 hidden sm:inline capitalize">{cat}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-white/50 animate-pulse">Caricamento...</div>
          </div>
        ) : error ? (
          <div className="text-center text-red-400">
            {error}
            <button onClick={() => fetchMetrics()} className="block mt-2 text-sm text-white/50 hover:text-white">
              Riprova
            </button>
          </div>
        ) : metrics ? (
          <>
            {activeCategory === 'population' && <PopulationSection data={metrics.population} />}
            {activeCategory === 'diversity' && <DiversitySection data={metrics.diversity} />}
            {activeCategory === 'social' && <SocialSection data={metrics.social} />}
            {activeCategory === 'energy' && <EnergySection data={metrics.energy} />}

            {/* Trends */}
            {metrics.trends && (
              <div className="mt-6 rounded-xl bg-white/5 p-4">
                <h3 className="text-sm font-medium mb-3">Tendenze</h3>
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <TrendIndicator label="Pop." value={metrics.trends.populationChange} />
                  <TrendIndicator label="Energia" value={metrics.trends.energyChange} />
                  <TrendIndicator label="Diversità" value={metrics.trends.diversityChange} />
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* Footer - Last update */}
      <div className="border-t border-white/10 p-3 text-xs text-white/30 text-center">
        {metrics && metrics.tick != null && `Tick ${metrics.tick.toLocaleString()} • Aggiornato ${new Date(metrics.calculatedAt).toLocaleTimeString()}`}
      </div>
    </div>
  )
}

// ============================================================================
// SECTION COMPONENTS
// ============================================================================

function PopulationSection({ data }: { data: PopulationMetrics }) {
  return (
    <div className="space-y-4">
      {/* Main Stats */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Popolazione" value={data.total} />
        <MetricCard label="Gen. Max" value={data.maxGeneration} />
        <MetricCard label="Età Media" value={data.averageAge.toFixed(0)} />
        <MetricCard label="Età Mediana" value={data.medianAge.toFixed(0)} />
      </div>

      {/* Rates */}
      <div className="rounded-xl bg-white/5 p-4">
        <h3 className="text-sm font-medium mb-3">Tassi (per 100 tick)</h3>
        <div className="space-y-2">
          <RateBar label="Nascite" value={data.birthRate} color="green" />
          <RateBar label="Trascendenze" value={data.deathRate} color="purple" />
          <RateBar
            label="Crescita"
            value={data.growthRate}
            color={data.growthRate >= 0 ? 'blue' : 'red'}
            showSign
          />
        </div>
      </div>

      {/* Age Distribution */}
      <div className="rounded-xl bg-white/5 p-4">
        <h3 className="text-sm font-medium mb-3">Distribuzione Età</h3>
        <div className="flex gap-1 h-20 items-end">
          <AgeBar label="Giovani" count={data.young} total={data.total} color="green" />
          <AgeBar label="Maturi" count={data.mature} total={data.total} color="blue" />
          <AgeBar label="Anziani" count={data.elder} total={data.total} color="purple" />
        </div>
      </div>

      {/* Generation Distribution */}
      {Object.keys(data.byGeneration).length > 0 && (
        <div className="rounded-xl bg-white/5 p-4">
          <h3 className="text-sm font-medium mb-3">Per Generazione</h3>
          <div className="space-y-1">
            {Object.entries(data.byGeneration).map(([gen, count]) => (
              <div key={gen} className="flex items-center text-sm">
                <span className="w-12 text-white/50">Gen {gen}</span>
                <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden mx-2">
                  <div
                    className="h-full bg-blue-500"
                    style={{ width: `${(count / data.total) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right text-white/70">{count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function DiversitySection({ data }: { data: DiversityMetrics }) {
  return (
    <div className="space-y-4">
      {/* Main Diversity Score */}
      <div className="rounded-xl bg-gradient-to-r from-purple-500/20 to-pink-500/20 p-4 text-center">
        <div className="text-3xl font-bold">{(data.overallDiversity * 100).toFixed(1)}%</div>
        <div className="text-sm text-white/70">Diversità Complessiva</div>
      </div>

      {/* Entropy Scores */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Entropia Personalità" value={(data.personalityEntropy * 100).toFixed(1) + '%'} />
        <MetricCard label="Diversità Morfologica" value={(data.morphologicalDiversity * 100).toFixed(1) + '%'} />
        <MetricCard label="Entropia Ruoli" value={(data.roleEntropy * 100).toFixed(1) + '%'} />
        <MetricCard label="Tipi Appendici" value={data.appendageTypes ? Object.keys(data.appendageTypes).length : 0} />
      </div>

      {/* Role Distribution */}
      {data.roleDistribution && Object.keys(data.roleDistribution).length > 0 && (
        <DistributionChart title="Distribuzione Ruoli" data={data.roleDistribution} />
      )}

      {/* State Distribution */}
      {data.stateDistribution && Object.keys(data.stateDistribution).length > 0 && (
        <DistributionChart title="Distribuzione Stati" data={data.stateDistribution} />
      )}

      {/* Emotion Distribution */}
      {data.emotionDistribution && Object.keys(data.emotionDistribution).length > 0 && (
        <DistributionChart title="Distribuzione Emozioni" data={data.emotionDistribution} />
      )}
    </div>
  )
}

function SocialSection({ data }: { data: SocialMetrics }) {
  return (
    <div className="space-y-4">
      {/* Main Stats */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Legami Totali" value={data.totalBonds} />
        <MetricCard label="Media per Anima" value={data.averageBondsPerAnima.toFixed(1)} />
        <MetricCard label="Cluster Sociali" value={data.socialClusters} />
        <MetricCard label="Isolati" value={data.isolatedAnimae} />
      </div>

      {/* Network Density */}
      <div className="rounded-xl bg-white/5 p-4">
        <h3 className="text-sm font-medium mb-2">Densità Rete</h3>
        <div className="h-3 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-purple-500"
            style={{ width: `${data.networkDensity * 100}%` }}
          />
        </div>
        <div className="flex justify-between text-xs text-white/50 mt-1">
          <span>Sparse</span>
          <span>{(data.networkDensity * 100).toFixed(1)}%</span>
          <span>Dense</span>
        </div>
      </div>

      {/* Bond Types */}
      {data.bondTypes && Object.keys(data.bondTypes).length > 0 && (
        <DistributionChart title="Tipi di Legami" data={data.bondTypes} />
      )}
    </div>
  )
}

function EnergySection({ data }: { data: EnergyMetrics }) {
  const energyDist = data.energyDistribution || { critical: 0, low: 0, normal: 0, high: 0, full: 0 }
  const distTotal = Object.values(energyDist).reduce((a, b) => a + b, 0) || 1

  return (
    <div className="space-y-4">
      {/* Main Stats */}
      <div className="grid grid-cols-2 gap-3">
        <MetricCard label="Energia Totale" value={data.totalEnergy.toFixed(0)} />
        <MetricCard label="Energia Media" value={data.averageEnergy.toFixed(1) + '%'} />
        <MetricCard label="Minima" value={data.minEnergy.toFixed(1) + '%'} />
        <MetricCard label="Massima" value={data.maxEnergy.toFixed(1) + '%'} />
      </div>

      {/* Energy Distribution */}
      <div className="rounded-xl bg-white/5 p-4">
        <h3 className="text-sm font-medium mb-3">Distribuzione Energia</h3>
        <div className="flex h-24 gap-1 items-end">
          <EnergyBar
            label="Critico"
            count={energyDist.critical}
            total={distTotal}
            color="red"
          />
          <EnergyBar
            label="Basso"
            count={energyDist.low}
            total={distTotal}
            color="orange"
          />
          <EnergyBar
            label="Normale"
            count={energyDist.normal}
            total={distTotal}
            color="yellow"
          />
          <EnergyBar
            label="Alto"
            count={energyDist.high}
            total={distTotal}
            color="green"
          />
          <EnergyBar
            label="Pieno"
            count={energyDist.full}
            total={distTotal}
            color="emerald"
          />
        </div>
      </div>

      {/* Trend */}
      <div className="rounded-xl bg-white/5 p-4">
        <h3 className="text-sm font-medium mb-2">Tendenza Energia</h3>
        <div className="flex items-center gap-2">
          <span className={`text-2xl ${data.energyTrend > 0 ? 'text-green-400' : data.energyTrend < 0 ? 'text-red-400' : 'text-white/50'}`}>
            {data.energyTrend > 0 ? '↑' : data.energyTrend < 0 ? '↓' : '→'}
          </span>
          <span className="text-lg">
            {data.energyTrend > 0 ? '+' : ''}{data.energyTrend.toFixed(2)}%
          </span>
          <span className="text-white/50 text-sm">per 100 tick</span>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// HELPER COMPONENTS
// ============================================================================

function MetricCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-white/5 p-3 text-center">
      <div className="text-xl font-bold">{value}</div>
      <div className="text-xs text-white/50">{label}</div>
    </div>
  )
}

function RateBar({
  label,
  value,
  color,
  showSign = false
}: {
  label: string;
  value: number;
  color: string;
  showSign?: boolean
}) {
  const colorClass = {
    green: 'bg-green-500',
    red: 'bg-red-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
  }[color] || 'bg-white/50'

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-24 text-white/70">{label}</span>
      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
        <div className={`h-full ${colorClass}`} style={{ width: `${Math.min(100, Math.abs(value) * 10)}%` }} />
      </div>
      <span className="w-12 text-right">
        {showSign && value > 0 ? '+' : ''}{value.toFixed(2)}
      </span>
    </div>
  )
}

function AgeBar({
  label,
  count,
  total,
  color
}: {
  label: string;
  count: number;
  total: number;
  color: string
}) {
  const percentage = total > 0 ? (count / total) * 100 : 0
  const colorClass = {
    green: 'bg-green-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
  }[color] || 'bg-white/50'

  return (
    <div className="flex-1 flex flex-col items-center">
      <div
        className={`w-full ${colorClass} rounded-t`}
        style={{ height: `${Math.max(4, percentage)}%` }}
      />
      <div className="text-xs text-white/50 mt-1">{label}</div>
      <div className="text-xs">{count}</div>
    </div>
  )
}

function EnergyBar({
  label,
  count,
  total,
  color
}: {
  label: string;
  count: number;
  total: number;
  color: string
}) {
  const percentage = total > 0 ? (count / total) * 100 : 0
  const colorClass = {
    red: 'bg-red-500',
    orange: 'bg-orange-500',
    yellow: 'bg-yellow-500',
    green: 'bg-green-500',
    emerald: 'bg-emerald-500',
  }[color] || 'bg-white/50'

  return (
    <div className="flex-1 flex flex-col items-center">
      <div
        className={`w-full ${colorClass} rounded-t`}
        style={{ height: `${Math.max(4, percentage)}%` }}
      />
      <div className="text-xs text-white/50 mt-1 truncate w-full text-center">{label}</div>
      <div className="text-xs">{count}</div>
    </div>
  )
}

function DistributionChart({
  title,
  data
}: {
  title: string;
  data: Record<string, number>
}) {
  const total = Object.values(data).reduce((a, b) => a + b, 0)
  const colors = ['blue', 'purple', 'pink', 'amber', 'cyan', 'green', 'red', 'orange']

  return (
    <div className="rounded-xl bg-white/5 p-4">
      <h3 className="text-sm font-medium mb-3">{title}</h3>
      <div className="space-y-1">
        {Object.entries(data).slice(0, 8).map(([key, value], i) => (
          <div key={key} className="flex items-center text-sm">
            <span className="w-20 truncate text-white/70 capitalize">{key.replace(/_/g, ' ')}</span>
            <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden mx-2">
              <div
                className={`h-full bg-${colors[i % colors.length]}-500`}
                style={{
                  width: `${total > 0 ? (value / total) * 100 : 0}%`,
                  backgroundColor: `hsl(${(i * 45) % 360}, 70%, 50%)`
                }}
              />
            </div>
            <span className="w-8 text-right text-white/50">{value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TrendIndicator({ label, value }: { label: string; value: number }) {
  return (
    <div className={`rounded-lg p-2 ${value > 0 ? 'bg-green-500/20' : value < 0 ? 'bg-red-500/20' : 'bg-white/5'}`}>
      <div className={`text-lg ${value > 0 ? 'text-green-400' : value < 0 ? 'text-red-400' : 'text-white/50'}`}>
        {value > 0 ? '↑' : value < 0 ? '↓' : '→'}
      </div>
      <div className="text-xs text-white/50">{label}</div>
    </div>
  )
}
