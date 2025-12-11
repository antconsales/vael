/**
 * API Route: /api/action
 *
 * Riceve interazioni dall'utente (click, touch, etc.) dalla LiveView
 * e le inoltra alla simulazione.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getSimulation } from '@/lib/simulation'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

interface ActionPayload {
  type: 'click' | 'touch' | 'hover'
  position: { x: number; y: number }
  screenPosition?: { x: number; y: number }
  data?: Record<string, unknown>
}

export async function POST(request: NextRequest) {
  try {
    const body: ActionPayload = await request.json()

    if (!body.type || !body.position) {
      return NextResponse.json(
        { success: false, error: 'Missing type or position' },
        { status: 400 }
      )
    }

    const sim = getSimulation()
    const world = sim.world

    // Trova l'Anima piu vicina al click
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

    // Se click vicino a un'Anima (entro 5 unita), triggera interazione
    const interactionRadius = 5
    let result: { type: string; anima?: { id: string; name: string }; position: { x: number; y: number } }

    if (nearestAnima && nearestDistance <= interactionRadius) {
      console.log(`[Action] User clicked near Anima ${nearestAnima.name} at (${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)})`)

      result = {
        type: 'anima_interaction',
        anima: {
          id: nearestAnima.id,
          name: nearestAnima.name,
        },
        position: body.position,
      }
    } else {
      console.log(`[Action] User clicked at (${body.position.x.toFixed(1)}, ${body.position.y.toFixed(1)})`)

      result = {
        type: 'world_click',
        position: body.position,
      }
    }

    return NextResponse.json({
      success: true,
      data: result,
    })
  } catch (error) {
    console.error('[API Action] Error:', error)
    return NextResponse.json(
      { success: false, error: String(error) },
      { status: 500 }
    )
  }
}

export async function GET() {
  return NextResponse.json({
    success: true,
    message: 'Action endpoint ready. Use POST to send actions.',
    availableTypes: ['click', 'touch', 'hover'],
  })
}
