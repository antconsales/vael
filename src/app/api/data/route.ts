/**
 * VAEL - Unified Data API
 *
 * Consolidated endpoint for querying history, metrics, and kronos data.
 * Replaces separate /api/history, /api/metrics, and /api/kronos endpoints.
 *
 * Usage:
 * GET /api/data?resource=history&types=birth,death&limit=50
 * GET /api/data?resource=history&action=stats
 * GET /api/data?resource=history&action=timeline
 * GET /api/data?resource=metrics
 * GET /api/data?resource=metrics&action=history
 * GET /api/data?resource=metrics&action=export&format=csv
 * GET /api/data?resource=kronos&view=timeline
 * GET /api/data?resource=kronos&view=metrics
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation } from '@/lib/simulation'

export async function GET(request: NextRequest) {
  try {
    const sim = getSimulation()
    if (!sim) {
      return NextResponse.json(
        { success: false, error: 'Simulation not running' },
        { status: 503 }
      )
    }

    const { searchParams } = new URL(request.url)
    const resource = searchParams.get('resource')

    if (!resource) {
      return NextResponse.json({
        success: true,
        data: {
          availableResources: ['history', 'metrics', 'kronos'],
          usage: {
            history: '/api/data?resource=history&action=stats|timeline',
            metrics: '/api/data?resource=metrics&action=history|export',
            kronos: '/api/data?resource=kronos&view=timeline|metrics',
          }
        }
      })
    }

    switch (resource) {
      case 'history':
        return handleHistory(sim, searchParams)
      case 'metrics':
        return handleMetrics(sim, searchParams)
      case 'kronos':
        return handleKronos(sim, searchParams)
      default:
        return NextResponse.json(
          { success: false, error: `Unknown resource: ${resource}` },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('[API/data] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// ============================================================================
// HISTORY HANDLER
// ============================================================================

async function handleHistory(sim: ReturnType<typeof getSimulation>, params: URLSearchParams) {
  const {
    queryHistory,
    getHistoryStats,
    getTimeline,
    getAnimaHistory,
  } = await import('@/lib/db')

  const worldId = sim!.world.worldId
  const action = params.get('action')

  // Action: stats
  if (action === 'stats') {
    const stats = getHistoryStats(worldId)
    return NextResponse.json({
      success: true,
      resource: 'history',
      data: { worldId, ...stats }
    })
  }

  // Action: timeline
  if (action === 'timeline') {
    const tickStart = parseInt(params.get('tickStart') || '0')
    const tickEnd = parseInt(params.get('tickEnd') || String(sim!.world.time.tick))
    const bucketSize = parseInt(params.get('bucketSize') || '100')

    const timeline = getTimeline(worldId, tickStart, tickEnd, bucketSize)
    return NextResponse.json({
      success: true,
      resource: 'history',
      data: { worldId, currentTick: sim!.world.time.tick, ...timeline }
    })
  }

  // Action: anima history
  const animaId = params.get('animaId')
  if (action === 'anima' && animaId) {
    const history = getAnimaHistory(worldId, animaId)
    return NextResponse.json({
      success: true,
      resource: 'history',
      data: { worldId, animaId, events: history }
    })
  }

  // Default: query with filters
  const types = params.get('types')?.split(',') || undefined
  const tickStart = params.get('tickStart') ? parseInt(params.get('tickStart')!) : undefined
  const tickEnd = params.get('tickEnd') ? parseInt(params.get('tickEnd')!) : undefined
  const limit = parseInt(params.get('limit') || '50')
  const offset = parseInt(params.get('offset') || '0')
  const search = params.get('search') || undefined

  const events = queryHistory({
    worldId,
    types,
    animaId: animaId || undefined,
    tickStart,
    tickEnd,
    limit,
    offset,
    search,
  })

  return NextResponse.json({
    success: true,
    resource: 'history',
    data: {
      worldId,
      currentTick: sim!.world.time.tick,
      events,
      pagination: { limit, offset, hasMore: events.length === limit }
    }
  })
}

// ============================================================================
// METRICS HANDLER
// ============================================================================

async function handleMetrics(sim: ReturnType<typeof getSimulation>, params: URLSearchParams) {
  const { calculateWorldMetrics, getMetricsHistory } = await import('@/lib/metrics')

  const action = params.get('action')

  // Action: history
  if (action === 'history') {
    const history = getMetricsHistory()
    return NextResponse.json({
      success: true,
      resource: 'metrics',
      data: {
        worldId: sim!.world.worldId,
        currentTick: sim!.world.time.tick,
        history,
        count: history.length
      }
    })
  }

  // Action: export
  if (action === 'export') {
    const format = params.get('format') || 'json'
    const metrics = calculateWorldMetrics(sim!.world, sim!.world.animae, [])

    if (format === 'csv') {
      const csv = metricsToCSV(metrics as unknown as Record<string, unknown>)
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="vael-metrics-${sim!.world.time.tick}.csv"`
        }
      })
    }

    return NextResponse.json({
      success: true,
      resource: 'metrics',
      format: 'json',
      data: {
        worldId: sim!.world.worldId,
        tick: sim!.world.time.tick,
        exportedAt: new Date().toISOString(),
        metrics
      }
    })
  }

  // Default: current metrics
  const metrics = calculateWorldMetrics(sim!.world, sim!.world.animae, [])
  return NextResponse.json({
    success: true,
    resource: 'metrics',
    data: {
      worldId: sim!.world.worldId,
      currentTick: sim!.world.time.tick,
      metrics
    }
  })
}

// ============================================================================
// KRONOS HANDLER
// ============================================================================

async function handleKronos(sim: ReturnType<typeof getSimulation>, params: URLSearchParams) {
  const view = params.get('view')

  // Get director state
  const world = sim!.world

  // View: timeline
  if (view === 'timeline') {
    return NextResponse.json({
      success: true,
      resource: 'kronos',
      view: 'timeline',
      data: {
        currentTick: world.time.tick,
        era: world.time.era,
        eraName: world.time.eraName,
        season: world.time.season,
        cycle: world.time.cycle,
      }
    })
  }

  // View: metrics (director-specific metrics)
  if (view === 'metrics') {
    const living = world.animae.filter(a => a.transcendedAtTick === null)
    return NextResponse.json({
      success: true,
      resource: 'kronos',
      view: 'metrics',
      data: {
        population: living.length,
        averageEnergy: living.reduce((sum, a) => sum + a.energy, 0) / Math.max(1, living.length),
        averageAge: living.reduce((sum, a) => sum + a.age, 0) / Math.max(1, living.length),
        generationSpan: {
          min: Math.min(...living.map(a => a.generation)),
          max: Math.max(...living.map(a => a.generation)),
        },
        bounds: world.bounds,
        islands: world.islands.length,
      }
    })
  }

  // View: deep-zoom (detailed anima info)
  if (view === 'deep-zoom') {
    const animaId = params.get('id')
    const level = parseInt(params.get('level') || '1')

    if (!animaId) {
      return NextResponse.json(
        { success: false, error: 'Missing anima id for deep-zoom' },
        { status: 400 }
      )
    }

    const anima = world.animae.find(a => a.id === animaId)
    if (!anima) {
      return NextResponse.json(
        { success: false, error: 'Anima not found' },
        { status: 404 }
      )
    }

    // Level 1: Basic info
    const data: Record<string, unknown> = {
      level,
      anima: {
        id: anima.id,
        name: anima.name,
        generation: anima.generation,
        age: anima.age,
        state: anima.state,
        energy: anima.energy,
      }
    }

    // Level 2+: Personality & relationships
    if (level >= 2) {
      data.personality = anima.personality
      data.relationships = anima.relationships.slice(0, 10)
    }

    // Level 3+: Memories & morphology
    if (level >= 3) {
      data.memories = anima.memories.slice(-20)
      data.morphology = anima.morphology
    }

    // Level 4: Full dump
    if (level >= 4) {
      data.brain = anima.brain
      data.fitness = anima.fitness
      data.body = anima.body
    }

    return NextResponse.json({
      success: true,
      resource: 'kronos',
      view: 'deep-zoom',
      data
    })
  }

  // Default: overview
  return NextResponse.json({
    success: true,
    resource: 'kronos',
    data: {
      worldId: world.worldId,
      tick: world.time.tick,
      era: world.time.era,
      availableViews: ['timeline', 'metrics', 'deep-zoom'],
    }
  })
}

// ============================================================================
// UTILITIES
// ============================================================================

function metricsToCSV(metrics: Record<string, unknown>): string {
  const rows: string[] = ['metric,value']

  function flatten(obj: Record<string, unknown>, prefix = ''): void {
    for (const [key, value] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${key}` : key
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        flatten(value as Record<string, unknown>, fullKey)
      } else {
        rows.push(`${fullKey},${JSON.stringify(value)}`)
      }
    }
  }

  flatten(metrics)
  return rows.join('\n')
}
