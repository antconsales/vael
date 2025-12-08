/**
 * API Route: /api/kronos/timeline
 *
 * GET: Retrieve timeline entries and summary
 *
 * Query params:
 * - era: number (filter by era)
 * - type: string (filter by entry type)
 * - importance: number (minimum importance)
 * - limit: number (max entries, default 100)
 * - offset: number (for pagination)
 *
 * PURE OBSERVATION - Non modifica la simulazione
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  getGlobalTimeline,
  queryTimeline,
  getTimelineSummary,
  TimelineFilter,
  TimelineEventType,
} from '@/lib/kronos/Timeline'

export const dynamic = 'force-dynamic'

const VALID_ENTRY_TYPES: TimelineEventType[] = [
  'era_start', 'era_end', 'birth', 'transcendence',
  'legend_born', 'bond_milestone', 'population_milestone',
  'near_extinction', 'recovery', 'mass_event',
  'language_milestone', 'first_of_kind', 'cosmic_event'
]

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    // Parse query params
    const era = searchParams.get('era')
    const type = searchParams.get('type') as TimelineEventType | null
    const importance = searchParams.get('importance')
    const limit = parseInt(searchParams.get('limit') || '100', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)
    const includeSummary = searchParams.get('summary') !== 'false'

    // Validate type if provided
    if (type && !VALID_ENTRY_TYPES.includes(type)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid entry type. Valid types: ${VALID_ENTRY_TYPES.join(', ')}`
        },
        { status: 400 }
      )
    }

    // Build filter
    const filter: TimelineFilter = {}
    if (era) filter.era = parseInt(era, 10)
    if (type) filter.types = [type]
    if (importance) filter.minImportance = parseInt(importance, 10)

    // Query timeline
    const timeline = getGlobalTimeline()
    const entries = queryTimeline(timeline, filter)
      .slice(offset, offset + limit)

    // Build response
    const response: Record<string, unknown> = {
      entries,
      total: timeline.entries.length,
      filtered: entries.length,
      offset,
      limit,
    }

    // Include summary if requested
    if (includeSummary) {
      response.summary = getTimelineSummary(timeline)
    }

    // Include available entry types for UI
    response.availableTypes = VALID_ENTRY_TYPES

    return NextResponse.json({
      success: true,
      data: response,
    })
  } catch (error) {
    console.error('[TIMELINE API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to retrieve timeline' },
      { status: 500 }
    )
  }
}
