/**
 * Admin Action API
 * Execute administrative actions
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  startSimulation,
  stopSimulation,
  manualTick,
  getSimulation,
} from '@/lib/simulation'
import {
  quickSave,
  emergencyBackup,
  listAvailableBackups,
  clearAllBackups,
} from '@/lib/engine/BackupSystem'
import {
  vacuumDatabase,
  tickPruning,
} from '@/lib/engine/MemoryPruning'
import {
  clearCooldowns,
  muteAlerts,
  unmuteAlerts,
  alertInfo,
} from '@/lib/monitoring/AlertingSystem'
import { getRateLimitStats } from '@/lib/middleware/RateLimiter'
import { validateAdminRequest } from '@/lib/middleware/adminAuth'
import { saveWorldState } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const authError = validateAdminRequest(request)
  if (authError) return authError

  try {
    const body = await request.json()
    const { action, ...params } = body

    let result: any = { success: true }

    switch (action) {
      // Simulation Control
      case 'start':
        startSimulation()
        break

      case 'stop':
        stopSimulation()
        break

      case 'manual-tick':
        await manualTick()
        result.message = 'Manual tick executed'
        break

      case 'save-state': {
        const sim = getSimulation()
        saveWorldState(sim.world)
        result.message = 'World state saved'
        break
      }

      case 'restart':
        stopSimulation()
        await new Promise(resolve => setTimeout(resolve, 1000))
        startSimulation()
        result.message = 'Simulation restarted'
        break

      // Backup Management
      case 'backup-quick': {
        const sim = getSimulation()
        await quickSave(sim.world, true)
        result.message = 'Quick backup created'
        break
      }

      case 'backup-emergency': {
        const sim = getSimulation()
        await emergencyBackup(sim.world)
        result.message = 'Emergency backup created'
        break
      }

      case 'list-backups': {
        const backups = listAvailableBackups()
        result.backups = backups
        break
      }

      case 'clear-backups':
        clearAllBackups()
        result.message = 'All backups cleared'
        break

      // Rate Limiting
      case 'clear-rate-limits':
        clearCooldowns()
        result.message = 'Rate limit cooldowns cleared'
        break

      case 'rate-limit-stats':
        result.stats = getRateLimitStats()
        result.message = 'Rate limit stats retrieved'
        break

      // Alerting
      case 'test-alert':
        await alertInfo('admin-test', 'Test alert from admin panel')
        result.message = 'Test alert sent'
        break

      case 'mute-alerts':
        muteAlerts(params.duration || 3600000)
        result.message = 'Alerts muted'
        break

      case 'unmute-alerts':
        unmuteAlerts()
        result.message = 'Alerts unmuted'
        break

      // Memory Management
      case 'prune-memory': {
        const sim = getSimulation()
        const pruneResult = tickPruning(sim.world, [])
        result.message = 'Memory pruned'
        result.pruned = pruneResult.pruned
        break
      }

      case 'vacuum-db':
        vacuumDatabase()
        result.message = 'Database vacuumed'
        break

      case 'gc':
        if (global.gc) {
          global.gc()
          result.message = 'Garbage collection triggered'
        } else {
          result.message = 'GC not available (run with --expose-gc)'
        }
        break

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        )
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('[API/admin/action] Error:', error)
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    )
  }
}
