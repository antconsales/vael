/**
 * Admin Stats API
 * Returns comprehensive system statistics
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulationStats, getSimulationBackupStats } from '@/lib/simulation'
import { getRateLimitStats } from '@/lib/middleware/RateLimiter'
import { getAlertStats } from '@/lib/monitoring/AlertingSystem'
import { getPruningStats, estimateWorldMemoryUsage } from '@/lib/engine/MemoryPruning'
import { getSimulation } from '@/lib/simulation'
import { validateAdminRequest } from '@/lib/middleware/adminAuth'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const authError = validateAdminRequest(request)
  if (authError) return authError

  try {
    const simulation = getSimulationStats()
    const backup = getSimulationBackupStats()
    const rateLimit = getRateLimitStats()
    const alerts = getAlertStats()
    const pruning = getPruningStats()

    const sim = getSimulation()
    const memory = estimateWorldMemoryUsage(sim.world)

    return NextResponse.json({
      simulation,
      backup,
      rateLimit,
      alerts,
      pruning,
      memory,
      timestamp: Date.now(),
    })
  } catch (error) {
    console.error('[API/admin/stats] Error:', error)
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    )
  }
}
