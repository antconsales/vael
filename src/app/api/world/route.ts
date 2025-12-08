/**
 * API Route: /api/world
 *
 * GET: Ottiene lo snapshot corrente del mondo
 * Nessun dato utente viene raccolto.
 */

import { NextResponse } from 'next/server'
import { getWorldSnapshot, getSimulationStats } from '@/lib/simulation'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const snapshot = getWorldSnapshot()
    const stats = getSimulationStats()

    return NextResponse.json({
      success: true,
      data: {
        snapshot,
        stats,
        timestamp: Date.now(),
      },
    })
  } catch (error) {
    console.error('[API] Error getting world state:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get world state' },
      { status: 500 }
    )
  }
}
