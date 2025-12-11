/**
 * API Route: /api/world
 *
 * GET: Ottiene lo snapshot corrente del mondo
 * Query params:
 *   - ?anima=id  - Ottieni dettagli di una singola Anima
 *   - ?cognitive=id - Ottieni stato cognitivo di un'Anima
 * Nessun dato utente viene raccolto.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getWorldSnapshot, getSimulationStats, getAnimaDetails, getAnimaCognitiveState } from '@/lib/simulation'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const animaId = searchParams.get('anima')
    const cognitiveId = searchParams.get('cognitive')

    // Single anima details
    if (animaId) {
      const anima = getAnimaDetails(animaId)
      if (!anima) {
        return NextResponse.json(
          { success: false, error: 'Anima not found' },
          { status: 404 }
        )
      }

      // If cognitive state requested too
      const cognitive = cognitiveId === animaId ? getAnimaCognitiveState(animaId) : null

      return NextResponse.json({
        success: true,
        data: {
          anima,
          cognitive,
          timestamp: Date.now(),
        },
      })
    }

    // Cognitive state only
    if (cognitiveId) {
      const cognitive = getAnimaCognitiveState(cognitiveId)
      if (!cognitive) {
        return NextResponse.json(
          { success: false, error: 'Anima not found' },
          { status: 404 }
        )
      }
      return NextResponse.json({
        success: true,
        data: { cognitive, timestamp: Date.now() },
      })
    }

    // Full world snapshot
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
