/**
 * API endpoint per simulare eventi streaming (test senza API keys)
 *
 * POST /api/simulate-stream
 * Body: { type: 'superchat' | 'membership' | 'cheer' | 'sub', username?: string, amount?: number }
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

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, username, amount, message } = body

    const user = username || `TestUser_${Math.random().toString(36).slice(2, 8)}`
    const value = amount || Math.floor(Math.random() * 500) + 100 // 100-600

    let result: { success: boolean; event: string; details: Record<string, unknown> }

    switch (type) {
      case 'superchat':
        // Simula Super Chat YouTube (amount in USD)
        simulateSuperChat(user, value, message)
        result = {
          success: true,
          event: 'youtube_superchat',
          details: { username: user, amount: value, currency: 'USD' },
        }
        break

      case 'membership':
        // Simula nuova membership YouTube
        simulateMembership(user, 'Member', true)
        result = {
          success: true,
          event: 'youtube_membership',
          details: { username: user, level: 'Member', isNew: true },
        }
        break

      case 'sticker':
        // Simula Super Sticker YouTube
        simulateSuperSticker(user, value)
        result = {
          success: true,
          event: 'youtube_sticker',
          details: { username: user, amount: value },
        }
        break

      case 'cheer':
        // Simula Twitch Bits
        simulateCheer(user, value, message)
        result = {
          success: true,
          event: 'twitch_cheer',
          details: { username: user, bits: value },
        }
        break

      case 'sub':
        // Simula Twitch Subscription (tier as string: '1000', '2000', '3000')
        const tierStr = value >= 2500 ? '3000' : value >= 1000 ? '2000' : '1000'
        simulateSubscription(user, tierStr as '1000' | '2000' | '3000', 1)
        result = {
          success: true,
          event: 'twitch_subscription',
          details: { username: user, tier: tierStr, isNew: true },
        }
        break

      case 'raid':
        // Simula Twitch Raid
        const viewers = amount || Math.floor(Math.random() * 100) + 10
        simulateRaid(user, viewers)
        result = {
          success: true,
          event: 'twitch_raid',
          details: { username: user, viewers },
        }
        break

      default:
        return NextResponse.json(
          { error: 'Invalid type. Use: superchat, membership, sticker, cheer, sub, raid' },
          { status: 400 }
        )
    }

    console.log(`[SimulateStream] ${result.event}:`, result.details)

    return NextResponse.json(result)
  } catch (error) {
    console.error('[SimulateStream] Error:', error)
    return NextResponse.json(
      { error: 'Failed to simulate event' },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    message: 'Stream Simulation API',
    usage: 'POST with body: { type, username?, amount?, message? }',
    types: ['superchat', 'membership', 'sticker', 'cheer', 'sub', 'raid'],
    examples: [
      { type: 'superchat', username: 'TestUser', amount: 500, message: 'Hello VAEL!' },
      { type: 'membership', username: 'NewMember' },
      { type: 'cheer', username: 'Cheerer', amount: 1000 },
      { type: 'sub', username: 'NewSub', amount: 1 },
      { type: 'raid', username: 'Raider', amount: 50 },
    ],
  })
}
