'use client'

/**
 * VAEL - Real-Time Monitoring Dashboard
 *
 * Live metrics for 24/7 streaming stability monitoring.
 * Essential for keeping VAEL healthy and detecting issues early.
 */

import { useEffect, useState } from 'react'

interface HealthData {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: number
  uptime: number
  version: string
  components: {
    [key: string]: {
      status: 'healthy' | 'degraded' | 'unhealthy'
      message: string
      metrics?: Record<string, number | string | null>
    }
  }
  summary: string
}

interface HistoricalMetric {
  timestamp: number
  value: number
}

export default function MonitorPage() {
  const [health, setHealth] = useState<HealthData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [refreshInterval, setRefreshInterval] = useState(5000) // 5 seconds

  // Historical data for charts (last 60 data points)
  const [memoryHistory, setMemoryHistory] = useState<HistoricalMetric[]>([])
  const [populationHistory, setPopulationHistory] = useState<HistoricalMetric[]>([])
  const [fpsHistory, setFpsHistory] = useState<HistoricalMetric[]>([])
  const [tickAgeHistory, setTickAgeHistory] = useState<HistoricalMetric[]>([])

  const fetchHealth = async () => {
    try {
      const res = await fetch('/api/health')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setHealth(data)
      setError(null)

      // Update historical data
      const now = Date.now()

      if (data.components.memory?.metrics?.heapUsedMb) {
        setMemoryHistory(prev => [...prev.slice(-59), {
          timestamp: now,
          value: data.components.memory.metrics.heapUsedMb as number
        }])
      }

      if (data.components.simulation?.metrics?.population) {
        setPopulationHistory(prev => [...prev.slice(-59), {
          timestamp: now,
          value: data.components.simulation.metrics.population as number
        }])
      }

      if (data.components.stream?.metrics?.fps) {
        setFpsHistory(prev => [...prev.slice(-59), {
          timestamp: now,
          value: data.components.stream.metrics.fps as number
        }])
      }

      if (data.components.simulation?.metrics?.tickAgeMs) {
        setTickAgeHistory(prev => [...prev.slice(-59), {
          timestamp: now,
          value: data.components.simulation.metrics.tickAgeMs as number
        }])
      }

    } catch (err) {
      setError((err as Error).message)
    }
  }

  useEffect(() => {
    fetchHealth()
    if (autoRefresh) {
      const interval = setInterval(fetchHealth, refreshInterval)
      return () => clearInterval(interval)
    }
  }, [autoRefresh, refreshInterval])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'text-green-500'
      case 'degraded': return 'text-yellow-500'
      case 'unhealthy': return 'text-red-500'
      default: return 'text-gray-500'
    }
  }

  const getStatusBg = (status: string) => {
    switch (status) {
      case 'healthy': return 'bg-green-500/10 border-green-500/30'
      case 'degraded': return 'bg-yellow-500/10 border-yellow-500/30'
      case 'unhealthy': return 'bg-red-500/10 border-red-500/30'
      default: return 'bg-gray-500/10 border-gray-500/30'
    }
  }

  const formatUptime = (ms: number) => {
    const seconds = Math.floor(ms / 1000)
    const minutes = Math.floor(seconds / 60)
    const hours = Math.floor(minutes / 60)
    const days = Math.floor(hours / 24)

    if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`
    if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`
    return `${seconds}s`
  }

  const renderSparkline = (data: HistoricalMetric[], color: string = 'rgb(34, 197, 94)') => {
    if (data.length < 2) return null

    const max = Math.max(...data.map(d => d.value))
    const min = Math.min(...data.map(d => d.value))
    const range = max - min || 1

    const points = data.map((point, i) => {
      const x = (i / (data.length - 1)) * 100
      const y = 100 - ((point.value - min) / range) * 100
      return `${x},${y}`
    }).join(' ')

    return (
      <svg className="w-full h-16" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-black text-white p-8">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold mb-4">VAEL Monitor</h1>
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
            <h2 className="text-xl font-semibold text-red-500 mb-2">Connection Error</h2>
            <p className="text-gray-300">{error}</p>
            <button
              onClick={fetchHealth}
              className="mt-4 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 rounded-lg transition"
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (!health) {
    return (
      <div className="min-h-screen bg-black text-white p-8 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-green-500 mx-auto mb-4"></div>
          <p className="text-gray-400">Loading health data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold mb-2">VAEL Monitor</h1>
            <p className="text-gray-400">Real-time system health monitoring</p>
          </div>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="w-4 h-4"
              />
              <span className="text-sm">Auto-refresh</span>
            </label>
            <select
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="px-3 py-2 bg-gray-800 rounded-lg text-sm"
            >
              <option value={1000}>1s</option>
              <option value={5000}>5s</option>
              <option value={10000}>10s</option>
              <option value={30000}>30s</option>
            </select>
            <button
              onClick={fetchHealth}
              className="px-4 py-2 bg-green-500/20 hover:bg-green-500/30 rounded-lg transition"
            >
              Refresh Now
            </button>
          </div>
        </div>

        {/* Overall Status */}
        <div className={`rounded-xl p-6 border mb-8 ${getStatusBg(health.status)}`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold mb-1">
                <span className={getStatusColor(health.status)}>
                  {health.status.toUpperCase()}
                </span>
              </h2>
              <p className="text-gray-300">{health.summary}</p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-400">Uptime</p>
              <p className="text-xl font-mono">{formatUptime(health.uptime)}</p>
              <p className="text-xs text-gray-500 mt-1">v{health.version}</p>
            </div>
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {/* Memory */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h3 className="text-sm text-gray-400 mb-2">Heap Memory</h3>
            <p className="text-2xl font-mono mb-2">
              {health.components.memory?.metrics?.heapUsedMb || 0} MB
            </p>
            {renderSparkline(memoryHistory, 'rgb(34, 197, 94)')}
            <p className="text-xs text-gray-500 mt-2">
              / {health.components.memory?.metrics?.heapTotalMb || 0} MB total
            </p>
          </div>

          {/* Population */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h3 className="text-sm text-gray-400 mb-2">Population</h3>
            <p className="text-2xl font-mono mb-2">
              {health.components.simulation?.metrics?.population || 0}
            </p>
            {renderSparkline(populationHistory, 'rgb(59, 130, 246)')}
            <p className="text-xs text-gray-500 mt-2">
              Gen {health.components.simulation?.metrics?.maxGeneration || 0}
            </p>
          </div>

          {/* FPS */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h3 className="text-sm text-gray-400 mb-2">Stream FPS</h3>
            <p className="text-2xl font-mono mb-2">
              {health.components.stream?.metrics?.fps || 'N/A'}
            </p>
            {renderSparkline(fpsHistory, 'rgb(168, 85, 247)')}
            <p className="text-xs text-gray-500 mt-2">
              Target: {health.components.stream?.metrics?.targetFps || 'N/A'}
            </p>
          </div>

          {/* Tick Age */}
          <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
            <h3 className="text-sm text-gray-400 mb-2">Tick Age</h3>
            <p className="text-2xl font-mono mb-2">
              {health.components.simulation?.metrics?.tickAgeMs || 0} ms
            </p>
            {renderSparkline(tickAgeHistory, 'rgb(234, 179, 8)')}
            <p className="text-xs text-gray-500 mt-2">
              Tick #{health.components.simulation?.metrics?.tick || 0}
            </p>
          </div>
        </div>

        {/* Component Status Details */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Object.entries(health.components).map(([name, component]) => (
            <div
              key={name}
              className={`rounded-lg p-4 border ${getStatusBg(component.status)}`}
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold capitalize">{name}</h3>
                <span className={`text-sm font-mono ${getStatusColor(component.status)}`}>
                  {component.status}
                </span>
              </div>
              <p className="text-sm text-gray-300 mb-3">{component.message}</p>

              {component.metrics && Object.keys(component.metrics).length > 0 && (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(component.metrics).map(([key, value]) => (
                    <div key={key} className="bg-black/30 rounded px-2 py-1">
                      <span className="text-gray-400">{key}:</span>{' '}
                      <span className="font-mono text-white">
                        {value?.toString() || 'N/A'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          Last updated: {new Date(health.timestamp).toLocaleTimeString()}
        </div>
      </div>
    </div>
  )
}
