'use client'

/**
 * VAEL - Statistics Page
 *
 * Mostra statistiche aggregate sull'evoluzione del mondo.
 */

import { useState, useEffect } from 'react'
import Link from 'next/link'

interface WorldStats {
  tick: number
  era: number
  eraName: string
  cycle: string
  season: string
  population: number
  maxGeneration: number
  averageEnergy: number
  averageAge: number
  totalBirths: number
  totalTranscendences: number
  isRunning: boolean
  uptime: number
}

export default function StatsPage() {
  const [stats, setStats] = useState<WorldStats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch('/api/world')
        const data = await res.json()
        if (data.success) {
          setStats(data.data.stats)
        }
      } catch (e) {
        console.error('Failed to fetch stats:', e)
      } finally {
        setLoading(false)
      }
    }

    fetchStats()
    const interval = setInterval(fetchStats, 5000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="min-h-screen bg-[#0a0a0f] px-4 py-16 text-white">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-white/50 hover:text-white"
        >
          ← Torna al mondo
        </Link>

        <h1 className="mb-8 text-4xl font-bold">Statistiche di VAEL</h1>

        {loading ? (
          <div className="text-white/50">Caricamento...</div>
        ) : stats ? (
          <div className="space-y-8">
            {/* Current Era */}
            <div className="rounded-xl bg-white/5 p-6">
              <h2 className="mb-4 text-xl font-semibold">Era Corrente</h2>
              <div className="text-3xl font-bold text-white">{stats.eraName}</div>
              <div className="mt-1 text-white/50">Era {stats.era}</div>
            </div>

            {/* Main Stats Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <StatCard
                title="Popolazione"
                value={stats.population.toString()}
                subtitle="Animae attive"
              />
              <StatCard
                title="Generazione Max"
                value={stats.maxGeneration.toString()}
                subtitle="Profondità evolutiva"
              />
              <StatCard
                title="Nascite Totali"
                value={stats.totalBirths.toLocaleString()}
                subtitle="Dall'inizio dei tempi"
              />
              <StatCard
                title="Trascendenze"
                value={stats.totalTranscendences.toLocaleString()}
                subtitle="Animae trascese"
              />
            </div>

            {/* Health Stats */}
            <div className="rounded-xl bg-white/5 p-6">
              <h2 className="mb-4 text-xl font-semibold">Salute del Mondo</h2>
              <div className="grid gap-6 md:grid-cols-2">
                <div>
                  <div className="mb-2 flex justify-between text-sm">
                    <span className="text-white/50">Energia Media</span>
                    <span>{stats.averageEnergy.toFixed(1)}%</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-red-500 via-yellow-500 to-green-500"
                      style={{ width: `${stats.averageEnergy}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-sm text-white/50">Età Media</div>
                  <div className="text-2xl font-semibold">
                    {stats.averageAge.toFixed(0)} ticks
                  </div>
                </div>
              </div>
            </div>

            {/* Time Stats */}
            <div className="rounded-xl bg-white/5 p-6">
              <h2 className="mb-4 text-xl font-semibold">Tempo</h2>
              <div className="grid gap-4 md:grid-cols-3">
                <div>
                  <div className="text-sm text-white/50">Tick Corrente</div>
                  <div className="text-xl font-semibold">
                    {stats.tick.toLocaleString()}
                  </div>
                </div>
                <div>
                  <div className="text-sm text-white/50">Ciclo</div>
                  <div className="text-xl font-semibold capitalize">{stats.cycle}</div>
                </div>
                <div>
                  <div className="text-sm text-white/50">Stagione</div>
                  <div className="text-xl font-semibold capitalize">{stats.season}</div>
                </div>
              </div>
            </div>

            {/* Uptime */}
            <div className="rounded-xl bg-white/5 p-6">
              <h2 className="mb-4 text-xl font-semibold">Uptime</h2>
              <div className="text-2xl font-semibold">
                {formatUptime(stats.uptime)}
              </div>
              <div className="mt-1 text-white/50">
                {stats.isRunning ? '🟢 Simulazione attiva' : '🔴 Simulazione ferma'}
              </div>
            </div>

            {/* Ratios */}
            <div className="rounded-xl bg-white/5 p-6">
              <h2 className="mb-4 text-xl font-semibold">Rapporti</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="text-sm text-white/50">Tasso di Sopravvivenza</div>
                  <div className="text-xl font-semibold">
                    {stats.totalBirths > 0
                      ? (
                          ((stats.totalBirths - stats.totalTranscendences) /
                            stats.totalBirths) *
                          100
                        ).toFixed(1)
                      : 0}
                    %
                  </div>
                </div>
                <div>
                  <div className="text-sm text-white/50">Nascite per Tick</div>
                  <div className="text-xl font-semibold">
                    {stats.tick > 0
                      ? (stats.totalBirths / stats.tick).toFixed(4)
                      : 0}
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-red-400">Errore nel caricamento delle statistiche</div>
        )}
      </div>
    </div>
  )
}

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string
  value: string
  subtitle: string
}) {
  return (
    <div className="rounded-xl bg-white/5 p-4">
      <div className="text-sm text-white/50">{title}</div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-white/30">{subtitle}</div>
    </div>
  )
}

function formatUptime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) {
    return `${days} giorni, ${hours % 24} ore, ${minutes % 60} minuti`
  }
  if (hours > 0) {
    return `${hours} ore, ${minutes % 60} minuti`
  }
  if (minutes > 0) {
    return `${minutes} minuti, ${seconds % 60} secondi`
  }
  return `${seconds} secondi`
}
