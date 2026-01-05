/**
 * VAEL - Twitch Streaming API
 *
 * REST endpoints for controlling the 24/7 Twitch stream.
 *
 * Endpoints:
 *   GET  /api/twitch        - Get stream status and stats
 *   POST /api/twitch        - Control stream (start/stop/config/cleanup)
 */

import { NextRequest, NextResponse } from 'next/server'
import { getStreamManager, StreamConfig } from '@/lib/streaming/StreamManager'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// ============================================================================
// GET - Stream Status
// ============================================================================

export async function GET() {
  try {
    const manager = getStreamManager()
    const stats = manager.getStats()
    const state = manager.getState()

    return NextResponse.json({
      success: true,
      data: {
        state,
        stats,
        timestamp: Date.now(),
      },
    })
  } catch (error) {
    console.error('[API/twitch] GET error:', error)
    return NextResponse.json(
      {
        success: false,
        error: (error as Error).message,
      },
      { status: 500 }
    )
  }
}

// ============================================================================
// POST - Stream Control
// ============================================================================

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, config } = body as { action: string; config?: Partial<StreamConfig> }

    const manager = getStreamManager()

    switch (action) {
      case 'start': {
        if (config) {
          manager.updateConfig(config)
        }

        const success = await manager.start()

        return NextResponse.json({
          success,
          message: success ? 'Stream started' : 'Failed to start stream',
          state: manager.getState(),
        })
      }

      case 'stop': {
        await manager.stop()

        return NextResponse.json({
          success: true,
          message: 'Stream stopped',
          state: manager.getState(),
        })
      }

      case 'config': {
        if (!config) {
          return NextResponse.json(
            {
              success: false,
              error: 'No configuration provided',
            },
            { status: 400 }
          )
        }

        manager.updateConfig(config)

        return NextResponse.json({
          success: true,
          message: 'Configuration updated (restart required)',
          config,
        })
      }

      case 'cleanup': {
        manager.forceCleanup()

        return NextResponse.json({
          success: true,
          message: 'Cleanup triggered',
          stats: manager.getStats(),
        })
      }

      default:
        return NextResponse.json(
          {
            success: false,
            error: `Unknown action: ${action}`,
            validActions: ['start', 'stop', 'config', 'cleanup'],
          },
          { status: 400 }
        )
    }
  } catch (error) {
    console.error('[API/twitch] POST error:', error)
    return NextResponse.json(
      {
        success: false,
        error: (error as Error).message,
      },
      { status: 500 }
    )
  }
}
