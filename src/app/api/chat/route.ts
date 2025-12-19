/**
 * @deprecated Use POST /api/action with { action: 'chat', ... } instead
 *
 * VAEL - Chat Integration API (DEPRECATED)
 *
 * This endpoint is deprecated and will be removed in a future version.
 * Please migrate to the unified /api/action endpoint.
 */

import { NextRequest, NextResponse } from 'next/server'

const DEPRECATION_WARNING = 'DEPRECATED: /api/chat will be removed. Use POST /api/action with { action: "chat", ... } instead.'

export async function POST(request: NextRequest) {
  console.warn(`[DEPRECATED] ${DEPRECATION_WARNING}`)

  try {
    const body = await request.json()

    // Forward to unified action endpoint
    const actionBody = {
      action: 'chat',
      ...body,
    }

    // Use internal handler directly to avoid extra HTTP call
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

    // Validate required fields
    if (!platform || !username || !message) {
      return NextResponse.json(
        { success: false, error: 'Missing required fields: platform, username, message', deprecated: DEPRECATION_WARNING },
        { status: 400 }
      )
    }

    if (!['twitch', 'youtube', 'tiktok'].includes(platform)) {
      return NextResponse.json(
        { success: false, error: 'Invalid platform', deprecated: DEPRECATION_WARNING },
        { status: 400 }
      )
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

      return NextResponse.json({
        success: true,
        type: 'boost',
        data: boostResult,
        deprecated: DEPRECATION_WARNING,
      })
    }

    // Check if message is a command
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

      return NextResponse.json({
        success: true,
        type: 'command',
        data: commandResult,
        deprecated: DEPRECATION_WARNING,
      })
    }

    // Regular message
    chatStore.addMessage({
      platform,
      username,
      message,
      isCommand: false,
    })

    return NextResponse.json({
      success: true,
      type: 'message',
      deprecated: DEPRECATION_WARNING,
    })

  } catch (error) {
    console.error('[CHAT API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error', deprecated: DEPRECATION_WARNING },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    deprecated: DEPRECATION_WARNING,
    migrate_to: 'POST /api/action with { action: "chat", platform, username, message, ... }',
    commands: [
      '!spawn - Spawn a new Anima (subscribers/donators)',
      '!energy [zone] - Gift energy to a zone',
      '!observe [name] - Observe an Anima',
      '!stats - Show world statistics',
      '!help - Show available commands',
    ],
  })
}
