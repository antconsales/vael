/**
 * @deprecated Use GET /api/data?resource=history instead
 *
 * VAEL - History API (PR #8) - DEPRECATED
 *
 * This endpoint is deprecated. Please migrate to the unified /api/data endpoint:
 * - GET /api/data?resource=history - Query history with filters
 * - GET /api/data?resource=history&action=stats - Get history statistics
 * - GET /api/data?resource=history&action=timeline - Get timeline with buckets
 *
 * This endpoint will be removed in a future version.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation } from '@/lib/simulation'
import {
  queryHistory,
  getHistoryStats,
  getTimeline,
  getAnimaHistory,
  type HistoryQuery
} from '@/lib/db'

export async function GET(request: NextRequest) {
  try {
    const sim = getSimulation()
    if (!sim) {
      return NextResponse.json(
        { success: false, error: 'Simulation not running' },
        { status: 503 }
      )
    }

    const worldId = sim.world.worldId
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')

    // Action: stats
    if (action === 'stats') {
      const stats = getHistoryStats(worldId)
      return NextResponse.json({
        success: true,
        data: {
          worldId,
          ...stats
        }
      })
    }

    // Action: timeline
    if (action === 'timeline') {
      const tickStart = parseInt(searchParams.get('tickStart') || '0')
      const tickEnd = parseInt(searchParams.get('tickEnd') || String(sim.world.time.tick))
      const bucketSize = parseInt(searchParams.get('bucketSize') || '100')

      const timeline = getTimeline(worldId, tickStart, tickEnd, bucketSize)
      return NextResponse.json({
        success: true,
        data: {
          worldId,
          currentTick: sim.world.time.tick,
          ...timeline
        }
      })
    }

    // Action: anima (get history for specific Anima)
    if (action === 'anima') {
      const animaId = searchParams.get('animaId')
      if (!animaId) {
        return NextResponse.json(
          { success: false, error: 'animaId required for action=anima' },
          { status: 400 }
        )
      }

      const history = getAnimaHistory(worldId, animaId)
      return NextResponse.json({
        success: true,
        data: {
          worldId,
          animaId,
          events: history
        }
      })
    }

    // Default: query history with filters
    const query: HistoryQuery = {
      worldId,
      types: searchParams.get('types')?.split(',').filter(Boolean),
      animaId: searchParams.get('animaId') || undefined,
      tickStart: searchParams.has('tickStart')
        ? parseInt(searchParams.get('tickStart')!)
        : undefined,
      tickEnd: searchParams.has('tickEnd')
        ? parseInt(searchParams.get('tickEnd')!)
        : undefined,
      limit: searchParams.has('limit')
        ? parseInt(searchParams.get('limit')!)
        : 50,
      offset: searchParams.has('offset')
        ? parseInt(searchParams.get('offset')!)
        : 0,
      search: searchParams.get('search') || undefined
    }

    const events = queryHistory(query)

    return NextResponse.json({
      success: true,
      data: {
        worldId,
        currentTick: sim.world.time.tick,
        query: {
          types: query.types,
          tickStart: query.tickStart,
          tickEnd: query.tickEnd,
          limit: query.limit,
          offset: query.offset,
          search: query.search
        },
        count: events.length,
        events
      }
    })
  } catch (error) {
    console.error('[API/history] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to query history' },
      { status: 500 }
    )
  }
}
