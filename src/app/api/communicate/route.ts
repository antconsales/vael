/**
 * VAEL - User Communication API
 *
 * POST /api/communicate - Invia un messaggio a un'Anima
 * GET /api/communicate - Ottiene i glifi disponibili e lo storico
 */

import { NextResponse } from 'next/server'
import { getSimulation, updateAnima } from '@/lib/simulation'
import {
  processUserMessage,
  getAvailableGlyphs,
  getConversationHistory,
  getAllConversations,
  type AnimaResponse,
} from '@/lib/engine/UserCommunication'
import type { GlyphMeaning } from '@/lib/types'

// ============================================================================
// GET - Ottieni glifi disponibili e storico conversazioni
// ============================================================================

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const animaId = searchParams.get('animaId')

    // Se richiesto storico di un'Anima specifica
    if (animaId) {
      const history = getConversationHistory(animaId)
      return NextResponse.json({
        success: true,
        data: {
          animaId,
          history,
          availableGlyphs: getAvailableGlyphs(),
        },
      })
    }

    // Altrimenti ritorna tutti i glifi e tutte le conversazioni
    return NextResponse.json({
      success: true,
      data: {
        availableGlyphs: getAvailableGlyphs(),
        conversations: getAllConversations(),
      },
    })
  } catch (error) {
    console.error('[API/communicate] GET error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get communication data' },
      { status: 500 }
    )
  }
}

// ============================================================================
// POST - Invia messaggio a un'Anima
// ============================================================================

interface CommunicateRequest {
  animaId: string
  glyphs: GlyphMeaning[]
}

export async function POST(request: Request) {
  try {
    const body: CommunicateRequest = await request.json()
    const { animaId, glyphs } = body

    // Validazione
    if (!animaId) {
      return NextResponse.json(
        { success: false, error: 'animaId is required' },
        { status: 400 }
      )
    }

    if (!glyphs || glyphs.length === 0) {
      return NextResponse.json(
        { success: false, error: 'At least one glyph is required' },
        { status: 400 }
      )
    }

    // Trova l'Anima
    const sim = getSimulation()
    if (!sim) {
      return NextResponse.json(
        { success: false, error: 'Simulation not running' },
        { status: 503 }
      )
    }

    const anima = sim.world.animae.find(a => a.id === animaId)
    if (!anima) {
      return NextResponse.json(
        { success: false, error: 'Anima not found' },
        { status: 404 }
      )
    }

    // Controlla che l'Anima non sia trascesa
    if (anima.transcendedAtTick !== null) {
      return NextResponse.json(
        { success: false, error: 'Cannot communicate with transcended Anima' },
        { status: 400 }
      )
    }

    // Processa il messaggio
    const tick = sim.world.time.tick
    const { response, updatedAnima } = processUserMessage(anima, glyphs, tick)

    // Aggiorna l'Anima nella simulazione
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
    })
  } catch (error) {
    console.error('[API/communicate] POST error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to process message' },
      { status: 500 }
    )
  }
}
