/**
 * API Route: /api/anima/[id]
 *
 * GET: Ottiene dettagli di una specifica Anima
 */

import { NextRequest, NextResponse } from 'next/server'
import { getAnimaDetails, getAnimaCognitiveState } from '@/lib/simulation'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const anima = getAnimaDetails(id)

    if (!anima) {
      return NextResponse.json(
        { success: false, error: 'Anima not found' },
        { status: 404 }
      )
    }

    // Ottieni stato cognitivo completo
    const cognitive = getAnimaCognitiveState(id)

    // Ritorna versione "pubblica" senza dettagli interni del brain
    return NextResponse.json({
      success: true,
      data: {
        id: anima.id,
        name: anima.name,
        generation: anima.generation,
        position: anima.position,
        zone: anima.zone,
        energy: anima.energy,
        size: anima.size,
        hue: anima.hue,
        personality: anima.personality,
        state: anima.state,
        emotion: anima.emotion,
        age: anima.age,
        memoriesCount: anima.memories.length,
        relationshipsCount: anima.relationships.length,
        lineage: anima.lineage,
        bornAtTick: anima.bornAtTick,
        cognitive, // Stato cognitivo completo dei 5 sistemi
        glyphs: anima.vocabulary?.known || [], // Glifi conosciuti
      },
    })
  } catch (error) {
    console.error('[API] Error getting anima:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get anima details' },
      { status: 500 }
    )
  }
}
