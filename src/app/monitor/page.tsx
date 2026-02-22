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

interface FunctionGemmaStatus {
  online: boolean
  modelName: string | null
  modelSize: string | null
  latencyMs: number
  error: string | null
}

interface StreamHealthData {
  state: string
  uptime: number
  fps: number
  targetFps: number
  bitrate: number
  droppedFrames: number
  framesEncoded: number
  encoderFps: number
  reconnectCount: number
  hlsEnabled: boolean
  hlsVariants: number
  hlsSegments: number
  adaptiveQuality: boolean
  currentBitrate: number
  viewerCount: number | null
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

  // FunctionGemma / Ollama status
  const [fgStatus, setFgStatus] = useState<FunctionGemmaStatus>({
    online: false, modelName: null, modelSize: null, latencyMs: 0, error: null,
  })
  const [fgLatencyHistory, setFgLatencyHistory] = useState<HistoricalMetric[]>([])

  // Stream health
  const [streamHealth, setStreamHealth] = useState<StreamHealthData | null>(null)
  const [bitrateHistory, setBitrateHistory] = useState<HistoricalMetric[]>([])
  const [droppedHistory, setDroppedHistory] = useState<HistoricalMetric[]>([])
  const [encoderFpsHistory, setEncoderFpsHistory] = useState<HistoricalMetric[]>([])

  // Memory stability tracking
  const [heapWatermark, setHeapWatermark] = useState(0)
  const [leakAlert, setLeakAlert] = useState<string | null>(null)
  const [pruningStats, setPruningStats] = useState<{
    totalPruningRuns: number
    memoriesPruned: number
    eventsPruned: number
    relationshipsPruned: number
    databaseVacuums: number
    eventLogEntriesDeleted: number
  } | null>(null)
  const [worldMemoryMB, setWorldMemoryMB] = useState(0)
  const [rssHistory, setRssHistory] = useState<HistoricalMetric[]>([])

  const ollamaUrl = process.env.NEXT_PUBLIC_FUNCTIONGEMMA_URL || 'http://localhost:11434'

  const fetchFunctionGemmaStatus = async () => {
    const start = performance.now()
    try {
      const res = await fetch(`${ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) })
      const latency = Math.round(performance.now() - start)
      if (!res.ok) {
        setFgStatus({ online: false, modelName: null, modelSize: null, latencyMs: latency, error: `HTTP ${res.status}` })
        return
      }
      const data = await res.json()
      const models = data.models || []
      const fgModel = models.find((m: { name: string }) =>
        m.name.includes('functiongemma') || m.name.includes('gemma')
      ) || models[0]

      setFgStatus({
        online: true,
        modelName: fgModel?.name || null,
        modelSize: fgModel?.size ? `${(fgModel.size / 1e9).toFixed(1)}GB` : null,
        latencyMs: latency,
        error: null,
      })
      setFgLatencyHistory(prev => [...prev.slice(-59), { timestamp: Date.now(), value: latency }])
    } catch {
      setFgStatus(prev => ({
        ...prev,
        online: false,
        latencyMs: 0,
        error: 'Connection refused',
      }))
    }
  }

  const fetchStreamHealth = async () => {
    try {
      const res = await fetch('/api/health')
      if (!res.ok) return
      const data = await res.json()

      const stream = data.components?.stream
      if (!stream?.metrics) return

      const now = Date.now()
      const healthData: StreamHealthData = {
        state: stream.status || 'stopped',
        uptime: stream.metrics.uptime || 0,
        fps: stream.metrics.fps || 0,
        targetFps: stream.metrics.targetFps || 30,
        bitrate: stream.metrics.bitrate || 0,
        droppedFrames: stream.metrics.droppedFrames || 0,
        framesEncoded: stream.metrics.framesEncoded || 0,
        encoderFps: stream.metrics.encoderFps || 0,
        reconnectCount: stream.metrics.reconnectCount || 0,
        hlsEnabled: stream.metrics.hlsEnabled || false,
        hlsVariants: stream.metrics.hlsVariantCount || 0,
        hlsSegments: stream.metrics.hlsSegmentsWritten || 0,
        adaptiveQuality: stream.metrics.adaptiveQuality || false,
        currentBitrate: stream.metrics.currentBitrate || stream.metrics.bitrate || 0,
        viewerCount: stream.metrics.viewerCount ?? null,
      }

      setStreamHealth(healthData)
      setBitrateHistory(prev => [...prev.slice(-59), { timestamp: now, value: healthData.bitrate }])
      setDroppedHistory(prev => [...prev.slice(-59), { timestamp: now, value: healthData.droppedFrames }])
      setEncoderFpsHistory(prev => [...prev.slice(-59), { timestamp: now, value: healthData.encoderFps }])
    } catch {
      // Stream health is optional, don't error
    }
  }

  const fetchHealth = async () => {
    try {
      const res = await fetch('/api/health')
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setHealth(data)
      setError(null)

      // Update historical data
      const now = Date.now()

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

      // RSS memory tracking
      if (data.components.memory?.metrics?.rssMb) {
        setRssHistory(prev => [...prev.slice(-59), {
          timestamp: now,
          value: data.components.memory.metrics.rssMb as number
        }])
      }

      // Memory watermark (high-water mark)
      const currentHeap = data.components.memory?.metrics?.heapUsedMb as number || 0
      setHeapWatermark(prev => Math.max(prev, currentHeap))

      // World memory estimate
      if (data.components.simulation?.metrics?.worldMemoryMB) {
        setWorldMemoryMB(data.components.simulation.metrics.worldMemoryMB as number)
      }

      // Pruning stats
      if (data.components.pruning?.metrics) {
        const pm = data.components.pruning.metrics
        setPruningStats({
          totalPruningRuns: pm.totalPruningRuns as number || 0,
          memoriesPruned: pm.memoriesPruned as number || 0,
          eventsPruned: pm.eventsPruned as number || 0,
          relationshipsPruned: pm.relationshipsPruned as number || 0,
          databaseVacuums: pm.databaseVacuums as number || 0,
          eventLogEntriesDeleted: pm.eventLogEntriesDeleted as number || 0,
        })
      }

      // Leak detection: simple linear regression on last 30 heap samples
      // If slope > 0.5 MB/sample consistently, flag a potential leak
      setMemoryHistory(prevHistory => {
        const updated = [...prevHistory.slice(-59), { timestamp: now, value: currentHeap }]
        if (updated.length >= 20) {
          const recent = updated.slice(-20)
          const n = recent.length
          const sumX = recent.reduce((a, _, i) => a + i, 0)
          const sumY = recent.reduce((a, p) => a + p.value, 0)
          const sumXY = recent.reduce((a, p, i) => a + i * p.value, 0)
          const sumX2 = recent.reduce((a, _, i) => a + i * i, 0)
          const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX)

          if (slope > 0.5) {
            setLeakAlert(`Heap growing ~${slope.toFixed(2)} MB/sample — potential memory leak`)
          } else if (slope > 0.2) {
            setLeakAlert(`Heap trend: +${slope.toFixed(2)} MB/sample — monitor closely`)
          } else {
            setLeakAlert(null)
          }
        }
        return updated
      })

    } catch (err) {
      setError((err as Error).message)
    }
  }

  useEffect(() => {
    fetchHealth()
    fetchFunctionGemmaStatus()
    fetchStreamHealth()
    if (autoRefresh) {
      const interval = setInterval(() => {
        fetchHealth()
        fetchFunctionGemmaStatus()
        fetchStreamHealth()
      }, refreshInterval)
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

        {/* FunctionGemma Camera Director Stats */}
        <div className="mt-8">
          <h2 className="text-xl font-bold mb-4">FunctionGemma Camera Director</h2>
          <div className={`rounded-xl p-6 border ${
            fgStatus.online
              ? 'bg-green-500/10 border-green-500/30'
              : 'bg-gray-500/10 border-gray-500/30'
          }`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <span className={`h-3 w-3 rounded-full ${
                  fgStatus.online ? 'bg-green-500 animate-pulse' : 'bg-gray-500'
                }`} />
                <span className="text-lg font-semibold">
                  Ollama {fgStatus.online ? 'Online' : 'Offline'}
                </span>
              </div>
              <span className="text-sm text-gray-400 font-mono">{ollamaUrl}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div className="bg-black/30 rounded-lg p-3">
                <div className="text-xs text-gray-400 mb-1">Model</div>
                <div className="text-white font-mono text-sm truncate">
                  {fgStatus.modelName || 'N/A'}
                </div>
                {fgStatus.modelSize && (
                  <div className="text-xs text-gray-500 mt-1">{fgStatus.modelSize}</div>
                )}
              </div>
              <div className="bg-black/30 rounded-lg p-3">
                <div className="text-xs text-gray-400 mb-1">Latency</div>
                <div className={`font-mono text-xl ${
                  fgStatus.latencyMs < 100 ? 'text-green-400' :
                  fgStatus.latencyMs < 500 ? 'text-yellow-400' : 'text-red-400'
                }`}>
                  {fgStatus.online ? `${fgStatus.latencyMs}ms` : '—'}
                </div>
                {renderSparkline(fgLatencyHistory, 'rgb(6, 182, 212)')}
              </div>
              <div className="bg-black/30 rounded-lg p-3">
                <div className="text-xs text-gray-400 mb-1">Status</div>
                <div className="text-white text-sm">
                  {fgStatus.error || (fgStatus.online ? 'Ready' : 'Disconnected')}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stream Health Dashboard */}
        <div className="mt-8">
          <h2 className="text-xl font-bold mb-4">Stream Health</h2>
          {streamHealth ? (
            <div className={`rounded-xl p-6 border ${
              streamHealth.state === 'running'
                ? 'bg-green-500/10 border-green-500/30'
                : streamHealth.state === 'error' || streamHealth.state === 'reconnecting'
                ? 'bg-red-500/10 border-red-500/30'
                : 'bg-gray-500/10 border-gray-500/30'
            }`}>
              {/* Status bar */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <span className={`h-3 w-3 rounded-full ${
                    streamHealth.state === 'running' ? 'bg-green-500 animate-pulse' :
                    streamHealth.state === 'reconnecting' ? 'bg-yellow-500 animate-pulse' :
                    streamHealth.state === 'error' ? 'bg-red-500' : 'bg-gray-500'
                  }`} />
                  <span className="text-lg font-semibold capitalize">{streamHealth.state}</span>
                  {streamHealth.reconnectCount > 0 && (
                    <span className="text-xs text-yellow-400 bg-yellow-500/10 px-2 py-0.5 rounded">
                      {streamHealth.reconnectCount} reconnect{streamHealth.reconnectCount !== 1 ? 's' : ''}
                    </span>
                  )}
                </div>
                <span className="text-sm text-gray-400 font-mono">
                  {streamHealth.uptime > 0 ? formatUptime(streamHealth.uptime) : 'Offline'}
                </span>
              </div>

              {/* Key metrics row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div className="bg-black/30 rounded-lg p-3">
                  <div className="text-xs text-gray-400 mb-1">FPS</div>
                  <div className={`font-mono text-xl ${
                    streamHealth.fps >= streamHealth.targetFps * 0.9 ? 'text-green-400' :
                    streamHealth.fps >= streamHealth.targetFps * 0.7 ? 'text-yellow-400' : 'text-red-400'
                  }`}>
                    {streamHealth.fps > 0 ? streamHealth.fps.toFixed(1) : '—'}
                  </div>
                  <div className="text-xs text-gray-500">target: {streamHealth.targetFps}</div>
                </div>

                <div className="bg-black/30 rounded-lg p-3">
                  <div className="text-xs text-gray-400 mb-1">Bitrate</div>
                  <div className="font-mono text-xl text-purple-400">
                    {streamHealth.bitrate > 0 ? `${streamHealth.bitrate.toFixed(0)}` : '—'}
                    <span className="text-xs text-gray-500 ml-1">kbps</span>
                  </div>
                  {renderSparkline(bitrateHistory, 'rgb(168, 85, 247)')}
                </div>

                <div className="bg-black/30 rounded-lg p-3">
                  <div className="text-xs text-gray-400 mb-1">Dropped Frames</div>
                  <div className={`font-mono text-xl ${
                    streamHealth.droppedFrames === 0 ? 'text-green-400' :
                    streamHealth.droppedFrames < 100 ? 'text-yellow-400' : 'text-red-400'
                  }`}>
                    {streamHealth.droppedFrames}
                  </div>
                  {renderSparkline(droppedHistory, 'rgb(234, 179, 8)')}
                </div>

                <div className="bg-black/30 rounded-lg p-3">
                  <div className="text-xs text-gray-400 mb-1">Encoder FPS</div>
                  <div className="font-mono text-xl text-cyan-400">
                    {streamHealth.encoderFps > 0 ? streamHealth.encoderFps.toFixed(1) : '—'}
                  </div>
                  {renderSparkline(encoderFpsHistory, 'rgb(6, 182, 212)')}
                </div>
              </div>

              {/* Secondary info row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Frames Encoded</span>
                  <div className="font-mono text-white mt-0.5">{streamHealth.framesEncoded.toLocaleString()}</div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Viewers</span>
                  <div className="font-mono text-white mt-0.5">{streamHealth.viewerCount ?? '—'}</div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">HLS</span>
                  <div className="font-mono text-white mt-0.5">
                    {streamHealth.hlsEnabled
                      ? `${streamHealth.hlsVariants} variants / ${streamHealth.hlsSegments} segs`
                      : 'Disabled'}
                  </div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Auto Quality</span>
                  <div className={`font-mono mt-0.5 ${streamHealth.adaptiveQuality ? 'text-green-400' : 'text-gray-500'}`}>
                    {streamHealth.adaptiveQuality ? 'Active' : 'Off'}
                    {streamHealth.adaptiveQuality && streamHealth.currentBitrate > 0 &&
                      ` (${streamHealth.currentBitrate}k)`}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl p-6 border bg-gray-500/10 border-gray-500/30 text-center text-gray-400">
              Stream not active — no health data available
            </div>
          )}
        </div>

        {/* Memory Stability & Leak Detection */}
        <div className="mt-8">
          <h2 className="text-xl font-bold mb-4">Memory Stability</h2>

          {/* Leak alert banner */}
          {leakAlert && (
            <div className="mb-4 rounded-lg p-3 border bg-red-500/10 border-red-500/30 flex items-center gap-3">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              <span className="text-sm text-red-300">{leakAlert}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            {/* Heap watermark */}
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-2">Heap Watermark</h3>
              <p className={`text-2xl font-mono mb-1 ${
                heapWatermark > 700 ? 'text-red-400' :
                heapWatermark > 500 ? 'text-yellow-400' : 'text-green-400'
              }`}>
                {heapWatermark} MB
              </p>
              <p className="text-xs text-gray-500">
                Current: {health.components.memory?.metrics?.heapUsedMb || 0} MB
              </p>
            </div>

            {/* RSS Memory */}
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-2">RSS Memory</h3>
              <p className="text-2xl font-mono mb-2">
                {health.components.memory?.metrics?.rssMb || 0} MB
              </p>
              {renderSparkline(rssHistory, 'rgb(249, 115, 22)')}
            </div>

            {/* World Memory Estimate */}
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-2">World Memory</h3>
              <p className={`text-2xl font-mono ${
                worldMemoryMB > 100 ? 'text-red-400' :
                worldMemoryMB > 50 ? 'text-yellow-400' : 'text-green-400'
              }`}>
                {worldMemoryMB.toFixed(1)} MB
              </p>
              <p className="text-xs text-gray-500">
                {health.components.simulation?.metrics?.totalAnimae || 0} Animae,{' '}
                {health.components.simulation?.metrics?.totalMemories || 0} memories
              </p>
            </div>

            {/* Pruning Runs */}
            <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
              <h3 className="text-sm text-gray-400 mb-2">Pruning Cycles</h3>
              <p className="text-2xl font-mono text-purple-400">
                {pruningStats?.totalPruningRuns ?? 0}
              </p>
              <p className="text-xs text-gray-500">
                {pruningStats?.databaseVacuums ?? 0} DB vacuums
              </p>
            </div>
          </div>

          {/* Pruning stats detail */}
          {pruningStats && (pruningStats.memoriesPruned > 0 || pruningStats.eventsPruned > 0 || pruningStats.relationshipsPruned > 0) && (
            <div className="rounded-xl p-4 border bg-purple-500/5 border-purple-500/20">
              <h3 className="text-sm font-medium text-purple-300 mb-3">Pruning Activity</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Memories Pruned</span>
                  <div className="font-mono text-white mt-0.5">{pruningStats.memoriesPruned.toLocaleString()}</div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Events Pruned</span>
                  <div className="font-mono text-white mt-0.5">{pruningStats.eventsPruned.toLocaleString()}</div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Relationships Pruned</span>
                  <div className="font-mono text-white mt-0.5">{pruningStats.relationshipsPruned.toLocaleString()}</div>
                </div>
                <div className="bg-black/30 rounded px-3 py-2">
                  <span className="text-gray-400">Event Log Deleted</span>
                  <div className="font-mono text-white mt-0.5">{pruningStats.eventLogEntriesDeleted.toLocaleString()}</div>
                </div>
              </div>
            </div>
          )}

          {/* Memory thresholds reference */}
          <div className="mt-4 rounded-lg p-3 bg-gray-900/50 border border-gray-800">
            <h3 className="text-xs font-medium text-gray-400 mb-2">Memory Thresholds</h3>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="text-green-400">Normal: &lt;500 MB</span>
              <span className="text-gray-600">|</span>
              <span className="text-yellow-400">Degraded: 500-700 MB</span>
              <span className="text-gray-600">|</span>
              <span className="text-red-400">Critical: &gt;700 MB</span>
              <span className="text-gray-600">|</span>
              <span className="text-gray-400">Pruning: every 1000 ticks</span>
              <span className="text-gray-600">|</span>
              <span className="text-gray-400">VACUUM: every 10000 ticks</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-sm text-gray-500">
          Last updated: {new Date(health.timestamp).toLocaleTimeString()}
        </div>
      </div>
    </div>
  )
}
