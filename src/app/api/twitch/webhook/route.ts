/**
 * VAEL - Twitch EventSub Webhook Endpoint
 *
 * Receives and processes Twitch EventSub webhook notifications.
 * This endpoint must be publicly accessible for Twitch to send events.
 *
 * POST /api/twitch/webhook - Receive webhook events from Twitch
 */

import { NextRequest, NextResponse } from 'next/server'
import { getTwitchEventSub } from '@/lib/streaming/TwitchEventSub'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// Twitch EventSub header names (lowercase for Next.js)
const TWITCH_MESSAGE_SIGNATURE = 'twitch-eventsub-message-signature'
const TWITCH_MESSAGE_ID = 'twitch-eventsub-message-id'
const TWITCH_MESSAGE_TIMESTAMP = 'twitch-eventsub-message-timestamp'
const TWITCH_MESSAGE_TYPE = 'twitch-eventsub-message-type'

export async function POST(request: NextRequest) {
  try {
    // Extract headers
    const headers: Record<string, string> = {}
    headers[TWITCH_MESSAGE_SIGNATURE] = request.headers.get(TWITCH_MESSAGE_SIGNATURE) || ''
    headers[TWITCH_MESSAGE_ID] = request.headers.get(TWITCH_MESSAGE_ID) || ''
    headers[TWITCH_MESSAGE_TIMESTAMP] = request.headers.get(TWITCH_MESSAGE_TIMESTAMP) || ''
    headers[TWITCH_MESSAGE_TYPE] = request.headers.get(TWITCH_MESSAGE_TYPE) || ''

    // Get raw body for signature verification
    const body = await request.text()

    // Process webhook
    const eventSub = getTwitchEventSub()
    const result = await eventSub.handleWebhook(headers, body)

    // Handle verification challenge
    if (headers[TWITCH_MESSAGE_TYPE] === 'webhook_callback_verification' && result.body) {
      return new Response(result.body, {
        status: result.status,
        headers: { 'Content-Type': 'text/plain' },
      })
    }

    // Regular response
    return NextResponse.json(
      { success: result.status === 200 },
      { status: result.status }
    )
  } catch (error) {
    console.error('[API/twitch/webhook] Error:', error)
    return NextResponse.json(
      { success: false, error: (error as Error).message },
      { status: 500 }
    )
  }
}

// Twitch may send OPTIONS for CORS preflight
export async function OPTIONS() {
  return new Response(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Twitch-Eventsub-Message-Signature, Twitch-Eventsub-Message-Id, Twitch-Eventsub-Message-Timestamp, Twitch-Eventsub-Message-Type',
    },
  })
}
