/**
 * VAEL - Unified Action API
 *
 * POST /api/action - Unified action router for all user interactions
 *
 * Body: { action: string, ...params }
 *
 * Supported actions:
 * - interaction: { action: 'interaction', type: 'click'|'touch'|'hover', position: {x,y} }
 * - chat: { action: 'chat', platform, username, message, ... }
 * - communicate: { action: 'communicate', animaId, glyphs: [...] }
 * - simulate: { action: 'simulate', type: 'superchat'|'cheer'|... }
 *
 * GET /api/action - Returns available actions and docs
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation, updateAnima } from '@/lib/simulation'

// ============================================================================
// Action Handlers
// ============================================================================

// --- Interaction (click/touch/hover) ---
async function handleInteraction(body: {
  type: 'click' | 'touch' | 'hover'
  position: { x: number; y: number }
  screenPosition?: { x: number; y: number }
  data?: Record<string, unknown>
}) {
  const sim = getSimulation()
  const world = sim.world

  // Find nearest anima
  let nearestAnima = null
  let nearestDistance = Infinity

  for (const anima of world.animae) {
    const dx = anima.position.x - body.position.x
    const dy = anima.position.y - body.position.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance < nearestDistance) {
      nearestDistance = distance
      nearestAnima = anima
    }
  }

  const interactionRadius = 5

  if (nearestAnima && nearestDistance <= interactionRadius) {
    console.log(`[Action] User clicked near Anima ${nearestAnima.name} at (${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)})`)
    return {
      type: 'anima_interaction',
      anima: { id: nearestAnima.id, name: nearestAnima.name },
      position: body.position,
    }
  }

  console.log(`[Action] User clicked at (${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)})`)
  return {
    type: 'world_click',
    position: body.position,
  }
}

// --- Chat Commands ---
async function handleChat(body: {
  platform: 'twitch' | 'youtube' | 'tiktok'
  username: string
  message: string
  userId?: string
  badges?: string[]
  amount?: number
  type?: 'message' | 'donation' | 'subscription' | 'bits' | 'superchat' | 'gift'
}) {
  const { chatStore, processCommand, addBoost } = await import('@/lib/chatStore')

  const {
    platform,
    username,
    message,
    userId,
    badges,
    amount,
    type = 'message',
  } = body

  // Validate
  if (!platform || !username || !message) {
    throw new Error('Missing required fields: platform, username, message')
  }

  if (!['twitch', 'youtube', 'tiktok'].includes(platform)) {
    throw new Error('Invalid platform. Must be twitch, youtube, or tiktok')
  }

  // Handle donations/subs/bits as boosts
  if (type !== 'message' && amount && amount > 0) {
    const boostResult = await addBoost({
      platform,
      username,
      type,
      amount,
      message: message.startsWith('!') ? undefined : message,
    })
    return { actionType: 'boost', data: boostResult }
  }

  // Commands
  if (message.startsWith('!')) {
    const isSubscriber = badges?.includes('subscriber') || badges?.includes('member')
    const isModerator = badges?.includes('moderator') || badges?.includes('mod')
    const isDonator = type !== 'message'

    const commandResult = await processCommand({
      platform,
      username,
      userId,
      message,
      isSubscriber,
      isModerator,
      isDonator,
    })

    return { actionType: 'command', data: commandResult }
  }

  // Regular message
  chatStore.addMessage({
    platform,
    username,
    message,
    isCommand: false,
  })

  return { actionType: 'message' }
}

// --- Communicate with Anima ---
async function handleCommunicate(body: {
  animaId: string
  glyphs: string[] // GlyphMeaning strings: 'self', 'other', 'place', 'energy', etc.
}) {
  const {
    processUserMessage,
    getConversationHistory,
  } = await import('@/lib/engine/UserCommunication')
  type GlyphMeaning = 'self' | 'other' | 'place' | 'energy' | 'danger' | 'friend' | 'joy' | 'sadness' | 'question' | 'greeting' | 'abstract'

  const { animaId, glyphs } = body

  if (!animaId) {
    throw new Error('animaId is required')
  }

  if (!glyphs || glyphs.length === 0) {
    throw new Error('At least one glyph is required')
  }

  const sim = getSimulation()
  if (!sim) {
    throw new Error('Simulation not running')
  }

  const anima = sim.world.animae.find(a => a.id === animaId)
  if (!anima) {
    throw new Error('Anima not found')
  }

  if (anima.transcendedAtTick !== null) {
    throw new Error('Cannot communicate with transcended Anima')
  }

  const tick = sim.world.time.tick
  // Cast glyphs to GlyphMeaning[] - validation should be done by caller
  const { response, updatedAnima } = processUserMessage(anima, glyphs as GlyphMeaning[], tick)

  updateAnima(updatedAnima)

  return {
    response,
    anima: {
      id: updatedAnima.id,
      name: updatedAnima.name,
      energy: updatedAnima.energy,
      emotion: updatedAnima.emotion,
    },
    conversation: getConversationHistory(animaId),
  }
}

// --- Simulate Streaming Events ---
async function handleSimulate(body: {
  type: 'superchat' | 'membership' | 'sticker' | 'cheer' | 'sub' | 'raid'
  username?: string
  amount?: number
  message?: string
}) {
  const {
    simulateSuperChat,
    simulateMembership,
    simulateSuperSticker,
  } = await import('@/lib/streaming/YouTubeIntegration')
  const {
    simulateCheer,
    simulateSubscription,
    simulateRaid,
  } = await import('@/lib/streaming/TwitchIntegration')

  const { type, message } = body
  const user = body.username || `TestUser_${Math.random().toString(36).slice(2, 8)}`
  const value = body.amount || Math.floor(Math.random() * 500) + 100

  switch (type) {
    case 'superchat':
      simulateSuperChat(user, value, message)
      return { event: 'youtube_superchat', details: { username: user, amount: value, currency: 'USD' } }

    case 'membership':
      simulateMembership(user, 'Member', true)
      return { event: 'youtube_membership', details: { username: user, level: 'Member', isNew: true } }

    case 'sticker':
      simulateSuperSticker(user, value)
      return { event: 'youtube_sticker', details: { username: user, amount: value } }

    case 'cheer':
      simulateCheer(user, value, message)
      return { event: 'twitch_cheer', details: { username: user, bits: value } }

    case 'sub': {
      const tierStr = value >= 2500 ? '3000' : value >= 1000 ? '2000' : '1000'
      simulateSubscription(user, tierStr as '1000' | '2000' | '3000', 1)
      return { event: 'twitch_subscription', details: { username: user, tier: tierStr, isNew: true } }
    }

    case 'raid': {
      const viewers = body.amount || Math.floor(Math.random() * 100) + 10
      simulateRaid(user, viewers)
      return { event: 'twitch_raid', details: { username: user, viewers } }
    }

    default:
      throw new Error('Invalid simulate type. Use: superchat, membership, sticker, cheer, sub, raid')
  }
}

// ============================================================================
// Main POST Handler
// ============================================================================

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action } = body

    if (!action) {
      // Legacy support: if no action but has type/position, treat as interaction
      if (body.type && body.position) {
        const result = await handleInteraction(body)
        return NextResponse.json({ success: true, data: result })
      }
      return NextResponse.json(
        { success: false, error: 'Missing action field' },
        { status: 400 }
      )
    }

    let result: unknown

    switch (action) {
      case 'interaction':
        if (!body.type || !body.position) {
          return NextResponse.json(
            { success: false, error: 'Missing type or position for interaction' },
            { status: 400 }
          )
        }
        result = await handleInteraction(body)
        break

      case 'chat':
        result = await handleChat(body)
        break

      case 'communicate':
        result = await handleCommunicate(body)
        break

      case 'simulate':
        if (!body.type) {
          return NextResponse.json(
            { success: false, error: 'Missing type for simulate action' },
            { status: 400 }
          )
        }
        result = await handleSimulate(body)
        break

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        )
    }

    return NextResponse.json({
      success: true,
      action,
      data: result,
    })

  } catch (error) {
    console.error('[API Action] Error:', error)
    const message = error instanceof Error ? error.message : 'Internal server error'
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    )
  }
}

// ============================================================================
// GET Handler - Documentation or Data Retrieval
// ============================================================================

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const action = searchParams.get('action')

  // Handle specific GET requests
  if (action === 'communicate') {
    const {
      getAvailableGlyphs,
      getConversationHistory,
      getAllConversations,
    } = await import('@/lib/engine/UserCommunication')

    const animaId = searchParams.get('animaId')
    if (animaId) {
      return NextResponse.json({
        success: true,
        data: {
          animaId,
          history: getConversationHistory(animaId),
          availableGlyphs: getAvailableGlyphs(),
        },
      })
    }
    return NextResponse.json({
      success: true,
      data: {
        availableGlyphs: getAvailableGlyphs(),
        conversations: getAllConversations(),
      },
    })
  }

  // Default: return documentation
  return NextResponse.json({
    success: true,
    message: 'VAEL Unified Action API',
    actions: {
      interaction: {
        description: 'User clicks/touches on the world',
        params: {
          action: 'interaction',
          type: 'click | touch | hover',
          position: '{ x: number, y: number }',
        },
      },
      chat: {
        description: 'Chat commands from streaming platforms',
        params: {
          action: 'chat',
          platform: 'twitch | youtube | tiktok',
          username: 'string',
          message: 'string (commands start with !)',
          badges: 'string[] (optional)',
          amount: 'number (optional, for donations)',
        },
        commands: ['!spawn', '!energy', '!observe', '!stats', '!help'],
      },
      communicate: {
        description: 'Send glyphs to an Anima',
        params: {
          action: 'communicate',
          animaId: 'string',
          glyphs: "['self', 'other', 'place', 'energy', 'danger', 'friend', 'joy', 'sadness', 'question', 'greeting', 'abstract']",
        },
      },
      simulate: {
        description: 'Simulate streaming events (debug)',
        params: {
          action: 'simulate',
          type: 'superchat | membership | sticker | cheer | sub | raid',
          username: 'string (optional)',
          amount: 'number (optional)',
          message: 'string (optional)',
        },
      },
    },
  })
}
