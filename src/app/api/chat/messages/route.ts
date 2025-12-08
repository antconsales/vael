/**
 * VAEL - Chat Messages API
 *
 * GET /api/chat/messages
 * Restituisce messaggi recenti, boost e stato totale boost.
 *
 * Query params:
 * - limit: number (default 20)
 * - since: timestamp (opzionale, per polling efficiente)
 */

import { NextRequest, NextResponse } from 'next/server'
import { chatStore } from '@/lib/chatStore'

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams
  const limit = parseInt(searchParams.get('limit') || '20', 10)
  const since = searchParams.get('since')
    ? parseInt(searchParams.get('since')!, 10)
    : 0

  const messages = chatStore.getMessages(limit, since)
  const boosts = chatStore.getBoosts(10)
  const totalBoost = chatStore.getTotalBoost()

  return NextResponse.json({
    success: true,
    messages,
    boosts,
    totalBoost,
    timestamp: Date.now(),
  })
}
