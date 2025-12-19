/**
 * @deprecated Use POST /api/action with { action: 'simulate', ... } instead
 *
 * API endpoint to simulate streaming events (DEPRECATED)
 *
 * This endpoint is deprecated and will be removed in a future version.
 * Please migrate to the unified /api/action endpoint.
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  simulateSuperChat,
  simulateMembership,
  simulateSuperSticker,
} from '@/lib/streaming/YouTubeIntegration'
import {
  simulateCheer,
  simulateSubscription,
  simulateRaid,
} from '@/lib/streaming/TwitchIntegration'

const DEPRECATION_WARNING = 'DEPRECATED: /api/simulate-stream will be removed. Use POST /api/action with { action: "simulate", ... } instead.'

export async function POST(request: NextRequest) {
  console.warn(`[DEPRECATED] ${DEPRECATION_WARNING}`)

  try {
    const body = await request.json()
    const { type, username, amount, message } = body

    const user = username || `TestUser_${Math.random().toString(36).slice(2, 8)}`
    const value = amount || Math.floor(Math.random() * 500) + 100

    let result: { success: boolean; event: string; details: Record<string, unknown> }

    switch (type) {
      case 'superchat':
        simulateSuperChat(user, value, message)
        result = {
          success: true,
          event: 'youtube_superchat',
          details: { username: user, amount: value, currency: 'USD' },
        }
        break

      case 'membership':
        simulateMembership(user, 'Member', true)
        result = {
          success: true,
          event: 'youtube_membership',
          details: { username: user, level: 'Member', isNew: true },
        }
        break

      case 'sticker':
        simulateSuperSticker(user, value)
        result = {
          success: true,
          event: 'youtube_sticker',
          details: { username: user, amount: value },
        }
        break

      case 'cheer':
        simulateCheer(user, value, message)
        result = {
          success: true,
          event: 'twitch_cheer',
          details: { username: user, bits: value },
        }
        break

      case 'sub': {
        const tierStr = value >= 2500 ? '3000' : value >= 1000 ? '2000' : '1000'
        simulateSubscription(user, tierStr as '1000' | '2000' | '3000', 1)
        result = {
          success: true,
          event: 'twitch_subscription',
          details: { username: user, tier: tierStr, isNew: true },
        }
        break
      }

      case 'raid': {
        const viewers = amount || Math.floor(Math.random() * 100) + 10
        simulateRaid(user, viewers)
        result = {
          success: true,
          event: 'twitch_raid',
          details: { username: user, viewers },
        }
        break
      }

      default:
        return NextResponse.json(
          { error: 'Invalid type. Use: superchat, membership, sticker, cheer, sub, raid', deprecated: DEPRECATION_WARNING },
          { status: 400 }
        )
    }

    console.log(`[SimulateStream] ${result.event}:`, result.details)

    return NextResponse.json({
      ...result,
      deprecated: DEPRECATION_WARNING,
    })
  } catch (error) {
    console.error('[SimulateStream] Error:', error)
    return NextResponse.json(
      { error: 'Failed to simulate event', deprecated: DEPRECATION_WARNING },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Stream Simulation API',
    deprecated: DEPRECATION_WARNING,
    migrate_to: 'POST /api/action with { action: "simulate", type, username?, amount?, message? }',
    types: ['superchat', 'membership', 'sticker', 'cheer', 'sub', 'raid'],
  })
}
