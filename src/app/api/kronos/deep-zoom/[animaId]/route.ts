/**
 * API Route: /api/kronos/deep-zoom/[animaId]
 *
 * GET: Deep zoom into a specific Anima's inner world
 *
 * Query params:
 * - level: 'physical' | 'cellular' | 'neural' | 'memory' | 'dream' | 'quantum'
 *
 * PURE OBSERVATION - Non modifica la simulazione
 */

import { NextRequest, NextResponse } from 'next/server'
import { getFullWorldState } from '@/lib/simulation'
import { createDeepZoom, DeepZoomLevel } from '@/lib/kronos'

export const dynamic = 'force-dynamic'

const VALID_LEVELS: DeepZoomLevel[] = ['physical', 'cellular', 'neural', 'memory', 'dream', 'quantum']

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ animaId: string }> }
) {
  try {
    const { animaId } = await params
    const { searchParams } = new URL(request.url)
    const level = (searchParams.get('level') || 'physical') as DeepZoomLevel

    // Validate level
    if (!VALID_LEVELS.includes(level)) {
      return NextResponse.json(
        { success: false, error: `Invalid level. Valid levels: ${VALID_LEVELS.join(', ')}` },
        { status: 400 }
      )
    }

    const world = getFullWorldState()
    const anima = world.animae.find(a => a.id === animaId)

    if (!anima) {
      return NextResponse.json(
        { success: false, error: 'Anima not found' },
        { status: 404 }
      )
    }

    // Create deep zoom instance
    const deepZoom = createDeepZoom()
    deepZoom.startZoom(animaId)
    deepZoom.goToLevel(level)

    // Generate view data
    const viewData = deepZoom.generateViewData(anima, world)
    const narrative = deepZoom.getLevelNarrative(anima)

    return NextResponse.json({
      success: true,
      data: {
        animaId,
        animaName: anima.name,
        level,
        levelIndex: VALID_LEVELS.indexOf(level) + 1,
        totalLevels: VALID_LEVELS.length,

        // Narrative for this level
        narrative,

        // Visualization data (level-specific)
        visualization: viewData.visualization,

        // Basic Anima info
        anima: {
          name: anima.name,
          generation: anima.generation,
          age: anima.age,
          energy: anima.energy,
          position: anima.position,
          relationships: anima.relationships.length,
          appendages: anima.body?.appendages?.length || 0,
          currentBiome: anima.currentBiome,
        },

        // Available levels
        availableLevels: VALID_LEVELS.map((l, i) => ({
          level: l,
          index: i + 1,
          name: getLevelName(l),
          description: getLevelDescription(l),
        })),

        timestamp: Date.now(),
      },
    })
  } catch (error) {
    console.error('[DEEP ZOOM API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to generate deep zoom view' },
      { status: 500 }
    )
  }
}

function getLevelName(level: DeepZoomLevel): string {
  const names: Record<DeepZoomLevel, string> = {
    physical: 'Physical Form',
    cellular: 'Cellular Energy',
    neural: 'Neural Network',
    memory: 'Memory Archive',
    dream: 'Dream Space',
    quantum: 'Quantum State',
  }
  return names[level]
}

function getLevelDescription(level: DeepZoomLevel): string {
  const descriptions: Record<DeepZoomLevel, string> = {
    physical: 'Observe the body structure and physical state',
    cellular: 'See energy flows and internal processes',
    neural: 'Explore relationships and social connections',
    memory: 'Journey through past experiences',
    dream: 'Enter the abstract consciousness space',
    quantum: 'Glimpse probability states and entanglements',
  }
  return descriptions[level]
}
