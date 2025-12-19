/**
 * @deprecated Use /api/action with { action: 'communicate', ... } instead
 *
 * VAEL - User Communication API (DEPRECATED)
 *
 * This endpoint is deprecated and will be removed in a future version.
 * Please migrate to the unified /api/action endpoint.
 */

import { NextResponse } from 'next/server'
import { getSimulation, updateAnima } from '@/lib/simulation'
import {
  processUserMessage,
  getAvailableGlyphs,
  getConversationHistory,
  getAllConversations,
} from '@/lib/engine/UserCommunication'
import type { GlyphMeaning } from '@/lib/types'

const DEPRECATION_WARNING = 'DEPRECATED: /api/communicate will be removed. Use /api/action with { action: "communicate", ... } instead.'

// ============================================================================
// GET - Get available glyphs and conversation history
// ============================================================================

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const animaId = searchParams.get('animaId')

    if (animaId) {
      const history = getConversationHistory(animaId)
      return NextResponse.json({
        success: true,
        data: {
          animaId,
          history,
          availableGlyphs: getAvailableGlyphs(),
        },
        deprecated: DEPRECATION_WARNING,
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        availableGlyphs: getAvailableGlyphs(),
        conversations: getAllConversations(),
      },
      deprecated: DEPRECATION_WARNING,
    })
  } catch (error) {
    console.error('[API/communicate] GET error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get communication data', deprecated: DEPRECATION_WARNING },
      { status: 500 }
    )
  }
}

// ============================================================================
// POST - Send message to an Anima
// ============================================================================

interface CommunicateRequest {
  animaId: string
  glyphs: GlyphMeaning[]
}

export async function POST(request: Request) {
  console.warn(`[DEPRECATED] ${DEPRECATION_WARNING}`)

  try {
    const body: CommunicateRequest = await request.json()
    const { animaId, glyphs } = body

    if (!animaId) {
      return NextResponse.json(
        { success: false, error: 'animaId is required', deprecated: DEPRECATION_WARNING },
        { status: 400 }
      )
    }

    if (!glyphs || glyphs.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one glyph is required', deprecated: DEPRECATION_WARNING },
        { status: 400 }
      )
    }

    const sim = getSimulation()
    if (!sim) {
      return NextResponse.json(
        { success: false, error: 'Simulation not running', deprecated: DEPRECATION_WARNING },
        { status: 503 }
      )
    }

    const anima = sim.world.animae.find(a => a.id === animaId)
    if (!anima) {
      return NextResponse.json(
        { success: false, error: 'Anima not found', deprecated: DEPRECATION_WARNING },
        { status: 404 }
      )
    }

    if (anima.transcendedAtTick !== null) {
      return NextResponse.json(
        { success: false, error: 'Cannot communicate with transcended Anima', deprecated: DEPRECATION_WARNING },
        { status: 400 }
      )
    }

    const tick = sim.world.time.tick
    const { response, updatedAnima } = processUserMessage(anima, glyphs, tick)

    updateAnima(updatedAnima)

    return NextResponse.json({
      success: true,
      data: {
        response,
        anima: {
          id: updatedAnima.id,
          name: updatedAnima.name,
          energy: updatedAnima.energy,
          emotion: updatedAnima.emotion,
        },
        conversation: getConversationHistory(animaId),
      },
      deprecated: DEPRECATION_WARNING,
    })
  } catch (error) {
    console.error('[API/communicate] POST error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process message', deprecated: DEPRECATION_WARNING },
      { status: 500 }
    )
  }
}
