/**
 * @deprecated Use GET /api/data?resource=metrics instead
 *
 * VAEL - Metrics API (PR #9) - DEPRECATED
 *
 * This endpoint is deprecated. Please migrate to the unified /api/data endpoint:
 * - GET /api/data?resource=metrics - Get current world metrics
 * - GET /api/data?resource=metrics&action=history - Get metrics history
 * - GET /api/data?resource=metrics&action=export&format=csv - Export metrics as CSV
 *
 * This endpoint will be removed in a future version.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation } from '@/lib/simulation'
import {
  calculateWorldMetrics,
  getMetricsHistory,
  type WorldMetrics,
  type MetricsSnapshot
} from '@/lib/metrics'
import { exportEventsToCSV, getHistoryStats, queryHistory } from '@/lib/db'
import fs from 'fs'
import path from 'path'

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
    const action = searchParams.get('action')

    // Action: history
    if (action === 'history') {
      const history = getMetricsHistory()
      return NextResponse.json({
        success: true,
        data: {
          worldId: sim.world.worldId,
          currentTick: sim.world.time.tick,
          history: history,
          count: history.length
        }
      })
    }

    // Action: export
    if (action === 'export') {
      const format = searchParams.get('format') || 'json'
      const includeHistory = searchParams.get('includeHistory') === 'true'
      const includeEvents = searchParams.get('includeEvents') === 'true'

      const metrics = calculateWorldMetrics(sim.world, sim.world.animae, [])
      const exportData = prepareExportData(metrics, sim.world.worldId, sim.world.time.tick)

      if (includeHistory) {
        exportData.history = getMetricsHistory()
      }

      if (includeEvents) {
        const stats = getHistoryStats(sim.world.worldId)
        exportData.eventStats = stats
        exportData.recentEvents = queryHistory({
          worldId: sim.world.worldId,
          limit: 100
        })
      }

      if (format === 'csv') {
        const csv = metricsToCSV(exportData)
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': `attachment; filename="vael_metrics_${sim.world.time.tick}.csv"`
          }
        })
      }

      // Default: JSON
      return new NextResponse(JSON.stringify(exportData, mapReplacer, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Content-Disposition': `attachment; filename="vael_metrics_${sim.world.time.tick}.json"`
        }
      })
    }

    // Default: Get current metrics
    const metrics = calculateWorldMetrics(sim.world, sim.world.animae, [])

    // Convert Maps to objects for JSON
    const response = {
      success: true,
      data: {
        worldId: sim.world.worldId,
        currentTick: sim.world.time.tick,
        era: sim.world.time.era,
        ...serializeMetrics(metrics)
      }
    }

    return NextResponse.json(response)
  } catch (error) {
    console.error('[API/metrics] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to calculate metrics' },
      { status: 500 }
    )
  }
}

/**
 * Prepare export data structure
 */
function prepareExportData(
  metrics: WorldMetrics,
  worldId: string,
  tick: number
): Record<string, unknown> {
  return {
    exportedAt: new Date().toISOString(),
    worldId,
    tick,
    metrics: serializeMetrics(metrics)
  }
}

/**
 * Convert Maps to objects for JSON serialization
 */
function serializeMetrics(metrics: WorldMetrics): Record<string, unknown> {
  return {
    tick: metrics.tick,
    calculatedAt: metrics.calculatedAt,
    population: {
      ...metrics.population,
      byGeneration: Object.fromEntries(metrics.population.byGeneration)
    },
    diversity: {
      ...metrics.diversity,
      appendageTypes: Object.fromEntries(metrics.diversity.appendageTypes),
      roleDistribution: Object.fromEntries(metrics.diversity.roleDistribution),
      stateDistribution: Object.fromEntries(metrics.diversity.stateDistribution),
      emotionDistribution: Object.fromEntries(metrics.diversity.emotionDistribution)
    },
    social: metrics.social,
    energy: metrics.energy,
    evolution: metrics.evolution,
    spatial: {
      ...metrics.spatial,
      zoneDistribution: Object.fromEntries(metrics.spatial.zoneDistribution)
    },
    trends: metrics.trends
  }
}

/**
 * Convert export data to CSV format
 */
function metricsToCSV(data: Record<string, unknown>): string {
  const lines: string[] = []

  // Header
  lines.push('VAEL Metrics Export')
  lines.push(`Exported At,${data.exportedAt}`)
  lines.push(`World ID,${data.worldId}`)
  lines.push(`Tick,${data.tick}`)
  lines.push('')

  const metrics = data.metrics as Record<string, unknown>

  // Population section
  lines.push('=== POPULATION ===')
  const pop = metrics.population as Record<string, unknown>
  lines.push(`Total,${pop.total}`)
  lines.push(`Max Generation,${pop.maxGeneration}`)
  lines.push(`Average Age,${pop.averageAge}`)
  lines.push(`Median Age,${pop.medianAge}`)
  lines.push(`Birth Rate (per 100 ticks),${pop.birthRate}`)
  lines.push(`Death Rate (per 100 ticks),${pop.deathRate}`)
  lines.push(`Growth Rate,${pop.growthRate}`)
  lines.push(`Young (<1000 ticks),${pop.young}`)
  lines.push(`Mature (1000-5000),${pop.mature}`)
  lines.push(`Elder (>5000),${pop.elder}`)
  lines.push('')

  // Diversity section
  lines.push('=== DIVERSITY ===')
  const div = metrics.diversity as Record<string, unknown>
  lines.push(`Personality Entropy,${div.personalityEntropy}`)
  lines.push(`Morphological Diversity,${div.morphologicalDiversity}`)
  lines.push(`Role Entropy,${div.roleEntropy}`)
  lines.push(`Overall Diversity,${div.overallDiversity}`)
  lines.push('')

  // Social section
  lines.push('=== SOCIAL ===')
  const social = metrics.social as Record<string, unknown>
  lines.push(`Total Bonds,${social.totalBonds}`)
  lines.push(`Average Bonds Per Anima,${social.averageBondsPerAnima}`)
  lines.push(`Isolated Count,${social.isolatedCount}`)
  lines.push(`Cluster Coefficient,${social.clusterCoefficient}`)
  lines.push(`Network Density,${social.networkDensity}`)
  lines.push(`Social Complexity,${social.socialComplexity}`)
  lines.push(`Total Memories,${social.totalMemories}`)
  lines.push(`Shared Experience Ratio,${social.sharedExperienceRatio}`)
  lines.push('')

  // Energy section
  lines.push('=== ENERGY ===')
  const energy = metrics.energy as Record<string, unknown>
  lines.push(`Total Energy,${energy.totalEnergy}`)
  lines.push(`Average Energy,${energy.averageEnergy}`)
  lines.push(`Median Energy,${energy.medianEnergy}`)
  lines.push(`Energy Variance,${energy.energyVariance}`)
  lines.push(`Low Energy Count,${energy.lowEnergy}`)
  lines.push(`Medium Energy Count,${energy.mediumEnergy}`)
  lines.push(`High Energy Count,${energy.highEnergy}`)
  lines.push('')

  // Evolution section
  lines.push('=== EVOLUTION ===')
  const evo = metrics.evolution as Record<string, unknown>
  lines.push(`Generation Span,${evo.generationSpan}`)
  lines.push(`Generational Diversity,${evo.generationalDiversity}`)
  lines.push(`Average Appendages,${evo.averageAppendages}`)
  lines.push(`Legend Count,${evo.legendCount}`)
  lines.push(`Legend Ratio,${evo.legendRatio}`)
  lines.push(`Dominant Traits,"${(evo.dominantTraits as string[]).join(', ')}"`)
  lines.push(`Rare Traits,"${(evo.rareTraits as string[]).join(', ')}"`)
  lines.push('')

  // Spatial section
  lines.push('=== SPATIAL ===')
  const spatial = metrics.spatial as Record<string, unknown>
  const center = spatial.centerOfMass as { x: number; y: number }
  lines.push(`Center of Mass X,${center.x}`)
  lines.push(`Center of Mass Y,${center.y}`)
  lines.push(`Spread Radius,${spatial.spreadRadius}`)
  lines.push(`Preferred Zone,${spatial.preferredZone}`)
  lines.push(`Cluster Count,${spatial.clusterCount}`)
  lines.push(`Average Cluster Size,${spatial.averageClusterSize}`)
  lines.push('')

  // Trends section
  lines.push('=== TRENDS ===')
  const trends = metrics.trends as Record<string, unknown>
  lines.push(`Population Trend,${trends.populationTrend}`)
  lines.push(`Diversity Trend,${trends.diversityTrend}`)
  lines.push(`Social Trend,${trends.socialTrend}`)
  lines.push(`Energy Trend,${trends.energyTrend}`)
  lines.push(`Predicted Population (10 ticks),${trends.predictedPopulation10}`)
  lines.push(`Predicted Population (100 ticks),${trends.predictedPopulation100}`)

  // History section if present
  if (data.history) {
    lines.push('')
    lines.push('=== METRICS HISTORY ===')
    lines.push('tick,population,diversity,socialComplexity,averageEnergy')
    const history = data.history as MetricsSnapshot[]
    for (const h of history) {
      lines.push(`${h.tick},${h.population},${h.diversity},${h.socialComplexity},${h.averageEnergy}`)
    }
  }

  return lines.join('\n')
}

/**
 * JSON replacer for Map objects
 */
function mapReplacer(key: string, value: unknown): unknown {
  if (value instanceof Map) {
    return Object.fromEntries(value)
  }
  return value
}
