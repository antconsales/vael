/**
 * VAEL - Health Check API
 *
 * Comprehensive health monitoring for 24/7 streaming stability.
 *
 * Endpoints:
 *   GET /api/health         - Full health status
 *   GET /api/health?quick   - Quick health check (for load balancers)
 *   GET /api/health?metrics - Prometheus-style metrics
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation, getSimulationStats, getSimulationBackupStats } from '@/lib/simulation'
import { getPruningStats, estimateWorldMemoryUsage } from '@/lib/engine/MemoryPruning'
import { getBackupDiskUsage } from '@/lib/engine/BackupSystem'

// Streaming components are optional (require canvas which needs native compilation)
let getStreamManager: any = null
let getMemoryManager: any = null
let getTwitchEventSub: any = null

try {
  const streaming = require('@/lib/streaming/StreamManager')
  getStreamManager = streaming.getStreamManager
  const memory = require('@/lib/streaming/MemoryManager')
  getMemoryManager = memory.getMemoryManager
  const twitch = require('@/lib/streaming/TwitchEventSub')
  getTwitchEventSub = twitch.getTwitchEventSub
} catch (e) {
  // Streaming components not available (canvas not compiled)
  console.warn('[Health API] Streaming components not available:', (e as Error).message)
}

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: number
  uptime: number
  version: string
  components: {
    [key: string]: ComponentHealth
  }
  summary: string
}

interface ComponentHealth {
  status: 'healthy' | 'degraded' | 'unhealthy'
  message: string
  lastCheck: number
  metrics?: Record<string, number | string>
}

const startTime = Date.now()
const VERSION = process.env.npm_package_version || '1.0.0'

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)

  // Quick health check for load balancers
  if (searchParams.has('quick')) {
    const isHealthy = await quickHealthCheck()
    return NextResponse.json(
      { status: isHealthy ? 'ok' : 'error' },
      { status: isHealthy ? 200 : 503 }
    )
  }

  // Prometheus-style metrics
  if (searchParams.has('metrics')) {
    const metrics = await getPrometheusMetrics()
    return new Response(metrics, {
      status: 200,
      headers: { 'Content-Type': 'text/plain' },
    })
  }

  // Full health check
  try {
    const health = await getFullHealth()
    const statusCode = health.status === 'healthy' ? 200 :
                       health.status === 'degraded' ? 200 : 503

    return NextResponse.json(health, { status: statusCode })
  } catch (error) {
    console.error('[API/health] Error:', error)
    return NextResponse.json(
      {
        status: 'unhealthy',
        error: (error as Error).message,
        timestamp: Date.now(),
      },
      { status: 503 }
    )
  }
}

// ============================================================================
// HEALTH CHECKS
// ============================================================================

async function quickHealthCheck(): Promise<boolean> {
  try {
    // Check memory
    const memUsage = process.memoryUsage()
    const heapUsedMb = memUsage.heapUsed / 1024 / 1024
    if (heapUsedMb > 800) return false

    // Check if process is responsive
    return true
  } catch {
    return false
  }
}

async function getFullHealth(): Promise<HealthStatus> {
  const components: Record<string, ComponentHealth> = {}
  let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy'

  // 1. Memory health
  components.memory = await checkMemoryHealth()
  if (components.memory.status === 'unhealthy') overallStatus = 'unhealthy'
  else if (components.memory.status === 'degraded' && overallStatus === 'healthy') {
    overallStatus = 'degraded'
  }

  // 2. Stream health
  components.stream = await checkStreamHealth()
  if (components.stream.status === 'unhealthy') overallStatus = 'unhealthy'
  else if (components.stream.status === 'degraded' && overallStatus === 'healthy') {
    overallStatus = 'degraded'
  }

  // 3. CPU health
  components.cpu = await checkCpuHealth()
  if (components.cpu.status === 'unhealthy') overallStatus = 'unhealthy'
  else if (components.cpu.status === 'degraded' && overallStatus === 'healthy') {
    overallStatus = 'degraded'
  }

  // 4. EventSub health
  components.eventsub = await checkEventSubHealth()

  // 5. Disk health (for HLS segments)
  components.disk = await checkDiskHealth()

  // 6. Simulation health (CRITICAL for eternal live)
  components.simulation = await checkSimulationHealth()
  if (components.simulation.status === 'unhealthy') overallStatus = 'unhealthy'
  else if (components.simulation.status === 'degraded' && overallStatus === 'healthy') {
    overallStatus = 'degraded'
  }

  // 7. Backup system health
  components.backup = await checkBackupHealth()

  // 8. Pruning system health
  components.pruning = await checkPruningHealth()

  // Build summary
  const unhealthyComponents = Object.entries(components)
    .filter(([_, c]) => c.status !== 'healthy')
    .map(([name, c]) => `${name}: ${c.message}`)

  const summary = unhealthyComponents.length === 0
    ? 'All systems operational'
    : unhealthyComponents.join('; ')

  return {
    status: overallStatus,
    timestamp: Date.now(),
    uptime: Date.now() - startTime,
    version: VERSION,
    components,
    summary,
  }
}

async function checkMemoryHealth(): Promise<ComponentHealth> {
  const memUsage = process.memoryUsage()
  const heapUsedMb = memUsage.heapUsed / 1024 / 1024
  const heapTotalMb = memUsage.heapTotal / 1024 / 1024
  const rssMb = memUsage.rss / 1024 / 1024

  let stats: any = { avgHeapGrowthMb: 0, totalCleanups: 0, leakDetected: false }
  if (getMemoryManager) {
    try {
      const memManager = getMemoryManager()
      stats = memManager.getStats()
    } catch {
      // Memory manager not available
    }
  }

  let status: ComponentHealth['status'] = 'healthy'
  let message = 'Memory usage normal'

  if (heapUsedMb > 700) {
    status = 'unhealthy'
    message = `Critical memory usage: ${heapUsedMb.toFixed(0)}MB`
  } else if (heapUsedMb > 500) {
    status = 'degraded'
    message = `High memory usage: ${heapUsedMb.toFixed(0)}MB`
  }

  if (stats.leakDetected) {
    status = 'degraded'
    message += ' (potential leak detected)'
  }

  return {
    status,
    message,
    lastCheck: Date.now(),
    metrics: {
      heapUsedMb: Math.round(heapUsedMb),
      heapTotalMb: Math.round(heapTotalMb),
      rssMb: Math.round(rssMb),
      externalMb: Math.round(memUsage.external / 1024 / 1024),
      avgGrowthMb: stats.avgHeapGrowthMb,
      totalCleanups: stats.totalCleanups,
    },
  }
}

async function checkStreamHealth(): Promise<ComponentHealth> {
  if (!getStreamManager) {
    return {
      status: 'healthy',
      message: 'Streaming not configured (dev mode)',
      lastCheck: Date.now(),
    }
  }

  try {
    const manager = getStreamManager()
    const state = manager.getState()
    const stats = manager.getStats()

    let status: ComponentHealth['status'] = 'healthy'
    let message = `Stream ${state}`

    if (state === 'stopped') {
      status = 'healthy'
      message = 'Stream not running'
    } else if (state === 'running') {
      // Check FPS
      if (stats.fps < stats.targetFps * 0.7) {
        status = 'degraded'
        message = `Low FPS: ${stats.fps.toFixed(1)}/${stats.targetFps}`
      }

      // Check dropped frames
      const dropRate = stats.droppedFrames / Math.max(1, stats.framesEncoded)
      if (dropRate > 0.1) {
        status = 'degraded'
        message = `High drop rate: ${(dropRate * 100).toFixed(1)}%`
      }

      // Check reconnects
      if (stats.reconnectCount > 5) {
        status = 'degraded'
        message = `Many reconnects: ${stats.reconnectCount}`
      }
    } else if (state === 'error') {
      status = 'unhealthy'
      message = 'Stream in error state'
    } else if (state === 'reconnecting') {
      status = 'degraded'
      message = `Reconnecting (attempt ${stats.reconnectCount})`
    }

    return {
      status,
      message,
      lastCheck: Date.now(),
      metrics: {
        state,
        fps: Math.round(stats.fps * 10) / 10,
        targetFps: stats.targetFps,
        droppedFrames: stats.droppedFrames,
        framesEncoded: stats.framesEncoded,
        reconnectCount: stats.reconnectCount,
        uptimeMs: stats.uptime,
        bitrate: Math.round(stats.bitrate),
      },
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      message: `Stream check failed: ${(error as Error).message}`,
      lastCheck: Date.now(),
    }
  }
}

async function checkCpuHealth(): Promise<ComponentHealth> {
  // Get CPU usage via process metrics
  const usage = process.cpuUsage()
  const totalMicroseconds = usage.user + usage.system
  const totalSeconds = totalMicroseconds / 1000000

  // Rough estimate of CPU percentage (over last minute)
  const uptimeSeconds = (Date.now() - startTime) / 1000
  const cpuPercent = Math.min(100, (totalSeconds / uptimeSeconds) * 100)

  let status: ComponentHealth['status'] = 'healthy'
  let message = 'CPU usage normal'

  if (cpuPercent > 90) {
    status = 'unhealthy'
    message = `Critical CPU usage: ${cpuPercent.toFixed(0)}%`
  } else if (cpuPercent > 70) {
    status = 'degraded'
    message = `High CPU usage: ${cpuPercent.toFixed(0)}%`
  }

  return {
    status,
    message,
    lastCheck: Date.now(),
    metrics: {
      cpuPercent: Math.round(cpuPercent * 10) / 10,
      userMicroseconds: usage.user,
      systemMicroseconds: usage.system,
    },
  }
}

async function checkEventSubHealth(): Promise<ComponentHealth> {
  if (!getTwitchEventSub) {
    return {
      status: 'healthy',
      message: 'EventSub not configured (dev mode)',
      lastCheck: Date.now(),
    }
  }

  try {
    const eventSub = getTwitchEventSub()

    // EventSub is optional, so if not configured, it's still healthy
    return {
      status: 'healthy',
      message: 'EventSub available',
      lastCheck: Date.now(),
    }
  } catch (error) {
    return {
      status: 'degraded',
      message: `EventSub unavailable: ${(error as Error).message}`,
      lastCheck: Date.now(),
    }
  }
}

async function checkDiskHealth(): Promise<ComponentHealth> {
  // Check backup disk usage
  try {
    const diskUsage = getBackupDiskUsage()
    const totalMB = diskUsage.total / 1024 / 1024

    let status: ComponentHealth['status'] = 'healthy'
    let message = `Backup storage: ${totalMB.toFixed(1)}MB`

    // Warn if backups are getting large (over 500MB)
    if (totalMB > 500) {
      status = 'degraded'
      message = `Large backup storage: ${totalMB.toFixed(1)}MB`
    }

    return {
      status,
      message,
      lastCheck: Date.now(),
      metrics: {
        totalMB: Math.round(totalMB * 10) / 10,
        quickMB: Math.round(diskUsage.byType.quick / 1024 / 1024 * 10) / 10,
        hourlyMB: Math.round(diskUsage.byType.hourly / 1024 / 1024 * 10) / 10,
        dailyMB: Math.round(diskUsage.byType.daily / 1024 / 1024 * 10) / 10,
        weeklyMB: Math.round(diskUsage.byType.weekly / 1024 / 1024 * 10) / 10,
      },
    }
  } catch {
    return {
      status: 'healthy',
      message: 'Disk available',
      lastCheck: Date.now(),
    }
  }
}

async function checkSimulationHealth(): Promise<ComponentHealth> {
  try {
    const sim = getSimulation()
    const stats = getSimulationStats()
    const memUsage = estimateWorldMemoryUsage(sim.world)

    let status: ComponentHealth['status'] = 'healthy'
    let message = `Tick ${stats.tick} | Pop: ${stats.population} | Era: ${stats.era}`

    // Check if simulation is running
    if (!sim.isRunning) {
      status = 'unhealthy'
      message = 'Simulation not running!'
    }

    // Check tick age (if last tick was too long ago)
    const tickAgeSec = (Date.now() - sim.lastTickTime) / 1000
    if (tickAgeSec > 10) {
      status = 'degraded'
      message = `Simulation stalled: ${tickAgeSec.toFixed(1)}s since last tick`
    }

    // Check population
    if (stats.population < 5) {
      status = 'degraded'
      message += ' (low population!)'
    }

    // Check world memory
    const worldMB = memUsage.estimatedBytes / 1024 / 1024
    if (worldMB > 100) {
      status = 'degraded'
      message += ` (high world memory: ${worldMB.toFixed(1)}MB)`
    }

    return {
      status,
      message,
      lastCheck: Date.now(),
      metrics: {
        tick: stats.tick,
        population: stats.population,
        era: stats.era,
        maxGeneration: stats.maxGeneration,
        tickAgeMs: Date.now() - sim.lastTickTime,
        isRunning: sim.isRunning ? 1 : 0,
        worldMemoryMB: Math.round(worldMB * 10) / 10,
        totalAnimae: memUsage.totalAnimae,
        totalMemories: memUsage.totalMemories,
        totalRelationships: memUsage.totalRelationships,
      },
    }
  } catch (error) {
    return {
      status: 'unhealthy',
      message: `Simulation check failed: ${(error as Error).message}`,
      lastCheck: Date.now(),
    }
  }
}

async function checkBackupHealth(): Promise<ComponentHealth> {
  try {
    const stats = getSimulationBackupStats()

    let status: ComponentHealth['status'] = 'healthy'
    let message = `${stats.totalBackups} backups, last: ${stats.lastBackupType || 'none'}`

    // Check for errors
    if (stats.errorCount > 10) {
      status = 'degraded'
      message = `${stats.errorCount} backup errors!`
    }

    // Check if last backup was too long ago (more than 10 minutes)
    if (stats.lastBackupTime && Date.now() - stats.lastBackupTime > 600000) {
      status = 'degraded'
      message = 'No recent backup!'
    }

    return {
      status,
      message,
      lastCheck: Date.now(),
      metrics: {
        totalBackups: stats.totalBackups,
        lastBackupType: stats.lastBackupType || 'none',
        lastBackupAgeMs: stats.lastBackupTime ? Date.now() - stats.lastBackupTime : -1,
        errorCount: stats.errorCount,
        memorySnapshots: stats.backupsSinceStart.memory,
        quickSaves: stats.backupsSinceStart.quick,
        hourlyBackups: stats.backupsSinceStart.hourly,
        dailyBackups: stats.backupsSinceStart.daily,
        weeklyBackups: stats.backupsSinceStart.weekly,
        emergencyBackups: stats.backupsSinceStart.emergency,
      },
    }
  } catch (error) {
    return {
      status: 'degraded',
      message: `Backup check failed: ${(error as Error).message}`,
      lastCheck: Date.now(),
    }
  }
}

async function checkPruningHealth(): Promise<ComponentHealth> {
  try {
    const stats = getPruningStats()

    let status: ComponentHealth['status'] = 'healthy'
    let message = `${stats.totalPruningRuns} cleanups`

    if (stats.memoriesPruned > 0 || stats.eventsPruned > 0) {
      message += ` | Pruned: ${stats.memoriesPruned} memories, ${stats.eventsPruned} events`
    }

    return {
      status,
      message,
      lastCheck: Date.now(),
      metrics: {
        totalPruningRuns: stats.totalPruningRuns,
        memoriesPruned: stats.memoriesPruned,
        eventsPruned: stats.eventsPruned,
        relationshipsPruned: stats.relationshipsPruned,
        databaseVacuums: stats.databaseVacuums,
        eventLogEntriesDeleted: stats.eventLogEntriesDeleted,
      },
    }
  } catch (error) {
    return {
      status: 'healthy',
      message: 'Pruning system available',
      lastCheck: Date.now(),
    }
  }
}

// ============================================================================
// PROMETHEUS METRICS
// ============================================================================

async function getPrometheusMetrics(): Promise<string> {
  const lines: string[] = []
  const memUsage = process.memoryUsage()

  // Process metrics
  lines.push(`# HELP vael_process_uptime_seconds Process uptime in seconds`)
  lines.push(`# TYPE vael_process_uptime_seconds gauge`)
  lines.push(`vael_process_uptime_seconds ${(Date.now() - startTime) / 1000}`)

  lines.push(`# HELP vael_memory_heap_used_bytes Heap memory used`)
  lines.push(`# TYPE vael_memory_heap_used_bytes gauge`)
  lines.push(`vael_memory_heap_used_bytes ${memUsage.heapUsed}`)

  lines.push(`# HELP vael_memory_heap_total_bytes Total heap size`)
  lines.push(`# TYPE vael_memory_heap_total_bytes gauge`)
  lines.push(`vael_memory_heap_total_bytes ${memUsage.heapTotal}`)

  lines.push(`# HELP vael_memory_rss_bytes Resident set size`)
  lines.push(`# TYPE vael_memory_rss_bytes gauge`)
  lines.push(`vael_memory_rss_bytes ${memUsage.rss}`)

  // Stream metrics
  try {
    const manager = getStreamManager()
    const stats = manager.getStats()

    lines.push(`# HELP vael_stream_fps Current FPS`)
    lines.push(`# TYPE vael_stream_fps gauge`)
    lines.push(`vael_stream_fps ${stats.fps}`)

    lines.push(`# HELP vael_stream_frames_encoded_total Total frames encoded`)
    lines.push(`# TYPE vael_stream_frames_encoded_total counter`)
    lines.push(`vael_stream_frames_encoded_total ${stats.framesEncoded}`)

    lines.push(`# HELP vael_stream_frames_dropped_total Total frames dropped`)
    lines.push(`# TYPE vael_stream_frames_dropped_total counter`)
    lines.push(`vael_stream_frames_dropped_total ${stats.droppedFrames}`)

    lines.push(`# HELP vael_stream_reconnects_total Total reconnection attempts`)
    lines.push(`# TYPE vael_stream_reconnects_total counter`)
    lines.push(`vael_stream_reconnects_total ${stats.reconnectCount}`)

    lines.push(`# HELP vael_stream_uptime_seconds Stream uptime in seconds`)
    lines.push(`# TYPE vael_stream_uptime_seconds gauge`)
    lines.push(`vael_stream_uptime_seconds ${stats.uptime / 1000}`)

    lines.push(`# HELP vael_stream_bitrate_kbps Current bitrate in kbps`)
    lines.push(`# TYPE vael_stream_bitrate_kbps gauge`)
    lines.push(`vael_stream_bitrate_kbps ${stats.bitrate}`)

    lines.push(`# HELP vael_simulation_tick Current simulation tick`)
    lines.push(`# TYPE vael_simulation_tick counter`)
    lines.push(`vael_simulation_tick ${stats.simulationTick}`)

    lines.push(`# HELP vael_animae_count Current Animae count`)
    lines.push(`# TYPE vael_animae_count gauge`)
    lines.push(`vael_animae_count ${stats.animaeCount}`)
  } catch {
    // Stream manager not available
  }

  return lines.join('\n') + '\n'
}
