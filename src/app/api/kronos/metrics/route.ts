/**
 * API Route: /api/kronos/metrics
 *
 * GET: Retrieve comprehensive world metrics
 *
 * PURE OBSERVATION - Non modifica la simulazione
 */

import { NextRequest, NextResponse } from 'next/server'
import { getFullWorldState, getRecentWorldEvents } from '@/lib/simulation'
import { calculateWorldMetrics, getMetricsHistory } from '@/lib/metrics'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const includeHistory = searchParams.get('history') === 'true'
    const category = searchParams.get('category') // population, diversity, social, energy, evolution, spatial

    const world = getFullWorldState()
    const events = getRecentWorldEvents(100)

    const metrics = calculateWorldMetrics(world, world.animae, events)

    // Filter by category if specified
    let responseData: Record<string, unknown> = {
      tick: metrics.tick,
      calculatedAt: metrics.calculatedAt,
    }

    if (category) {
      switch (category) {
        case 'population':
          responseData.population = serializePopulationMetrics(metrics.population)
          break
        case 'diversity':
          responseData.diversity = serializeDiversityMetrics(metrics.diversity)
          break
        case 'social':
          responseData.social = metrics.social
          break
        case 'energy':
          responseData.energy = metrics.energy
          break
        case 'evolution':
          responseData.evolution = metrics.evolution
          break
        case 'spatial':
          responseData.spatial = serializeSpatialMetrics(metrics.spatial)
          break
        default:
          return NextResponse.json(
            { success: false, error: `Invalid category: ${category}` },
            { status: 400 }
          )
      }
    } else {
      // Return all metrics
      responseData = {
        ...responseData,
        population: serializePopulationMetrics(metrics.population),
        diversity: serializeDiversityMetrics(metrics.diversity),
        social: metrics.social,
        energy: metrics.energy,
        evolution: metrics.evolution,
        spatial: serializeSpatialMetrics(metrics.spatial),
        trends: metrics.trends,
      }
    }

    // Include history if requested
    if (includeHistory) {
      responseData.history = getMetricsHistory()
    }

    return NextResponse.json({
      success: true,
      data: responseData,
    })
  } catch (error) {
    console.error('[METRICS API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to calculate metrics' },
      { status: 500 }
    )
  }
}

// Helper to serialize Map to object
function serializePopulationMetrics(pop: {
  total: number
  byGeneration: Map<number, number>
  maxGeneration: number
  averageAge: number
  medianAge: number
  birthRate: number
  deathRate: number
  growthRate: number
  young: number
  mature: number
  elder: number
}) {
  return {
    ...pop,
    byGeneration: Object.fromEntries(pop.byGeneration),
  }
}

function serializeDiversityMetrics(div: {
  personalityEntropy: number
  morphologicalDiversity: number
  appendageTypes: Map<string, number>
  roleDistribution: Map<string, number>
  roleEntropy: number
  stateDistribution: Map<string, number>
  emotionDistribution: Map<string, number>
  overallDiversity: number
}) {
  return {
    ...div,
    appendageTypes: Object.fromEntries(div.appendageTypes),
    roleDistribution: Object.fromEntries(div.roleDistribution),
    stateDistribution: Object.fromEntries(div.stateDistribution),
    emotionDistribution: Object.fromEntries(div.emotionDistribution),
  }
}

function serializeSpatialMetrics(spatial: {
  centerOfMass: { x: number; y: number }
  spreadRadius: number
  zoneDistribution: Map<string, number>
  preferredZone: string
  averageSpeed: number
  mobilityIndex: number
  clusterCount: number
  averageClusterSize: number
}) {
  return {
    ...spatial,
    zoneDistribution: Object.fromEntries(spatial.zoneDistribution),
  }
}
