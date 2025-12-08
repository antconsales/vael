/**
 * VAEL - Chat Integration API
 *
 * Endpoint per ricevere comandi chat da bot esterni (Twitch, YouTube, TikTok).
 *
 * POST /api/chat
 * Body: {
 *   platform: 'twitch' | 'youtube' | 'tiktok',
 *   username: string,
 *   message: string,
 *   userId?: string,
 *   badges?: string[],  // Per Twitch subscriber/mod badges
 *   amount?: number,    // Per donazioni/bits/superchat
 *   type?: 'message' | 'donation' | 'subscription' | 'bits' | 'superchat' | 'gift'
 * }
 *
 * Comandi supportati:
 * - !spawn [traits] - Spawn una nuova Anima (solo donatori/sub)
 * - !energy [zone] - Dona energia a una zona
 * - !observe [name] - Osserva un'Anima specifica
 * - !stats - Mostra statistiche mondo
 * - !help - Lista comandi
 */

import { NextRequest, NextResponse } from 'next/server'
import { chatStore, processCommand, addBoost } from '@/lib/chatStore'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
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
        { success: false, error: 'Missing required fields: platform, username, message' },
        { status: 400 }
      )
    }

    // Validate platform
    if (!['twitch', 'youtube', 'tiktok'].includes(platform)) {
      return NextResponse.json(
        { success: false, error: 'Invalid platform. Must be twitch, youtube, or tiktok' },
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
      })
    }

    // Regular message - just store for display
    chatStore.addMessage({
      platform,
      username,
      message,
      isCommand: false,
    })

    return NextResponse.json({
      success: true,
      type: 'message',
    })

  } catch (error) {
    console.error('[CHAT API] Error:', error)
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// GET endpoint for debugging
export async function GET() {
  return NextResponse.json({
    status: 'ok',
    commands: [
      '!spawn - Spawn a new Anima (subscribers/donators)',
      '!energy [zone] - Gift energy to a zone',
      '!observe [name] - Observe an Anima',
      '!stats - Show world statistics',
      '!help - Show available commands',
    ],
    platforms: ['twitch', 'youtube', 'tiktok'],
  })
}
