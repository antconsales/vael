/**
 * User Action API
 * Allows users to interact with the world (spawn animae, give gifts, etc.)
 *
 * NOW WITH RATE LIMITING to prevent abuse
 */

import { NextRequest, NextResponse } from 'next/server'
import { handleUserAction, getAnimaDetails } from '@/lib/simulation'
import type { UserAction } from '@/lib/types'
import { writeRateLimit, standardRateLimit } from '@/lib/middleware/RateLimiter'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// GET for reading communication history (lighter rate limit)
export async function GET(request: NextRequest) {
  // Apply lighter rate limiting for reads
  const rateLimitResponse = await standardRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const animaId = searchParams.get('animaId')

    if (action === 'communicate' && animaId) {
      // Return communication history for an Anima
      const anima = getAnimaDetails(animaId)
      if (!anima) {
        return NextResponse.json(
          { error: 'Anima not found' },
          { status: 404 }
        )
      }

      return NextResponse.json({
        success: true,
        data: {
          vocabulary: anima.vocabulary || {},
          anima: {
            id: anima.id,
            name: anima.name,
            state: anima.state,
          }
        }
      })
    }

    return NextResponse.json(
      { error: 'Invalid GET action' },
      { status: 400 }
    )
  } catch (error) {
    console.error('[API/action GET] Error:', error)
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    )
  }
}

// POST for write operations (stricter rate limit)
export async function POST(request: NextRequest) {
  // Apply rate limiting (30 requests per minute for write operations)
  const rateLimitResponse = await writeRateLimit(request)
  if (rateLimitResponse) {
    return rateLimitResponse
  }

  try {
    const body = await request.json()

    // Map API action types to engine UserAction types
    let action: UserAction
    switch (body.type) {
      case 'gift':
        if (!body.zone || typeof body.amount !== 'number') {
          return NextResponse.json({ error: 'Gift requires zone and amount' }, { status: 400 })
        }
        action = { type: 'gift_energy', zone: body.zone, amount: body.amount }
        break
      case 'stimulus':
        if (!Array.isArray(body.pattern)) {
          return NextResponse.json({ error: 'Stimulus requires pattern array' }, { status: 400 })
        }
        action = { type: 'send_stimulus', pattern: body.pattern }
        break
      case 'spawn':
        action = { type: 'spawn_anima', traits: body.traits || {} }
        break
      case 'observe':
        if (!body.animaId || typeof body.animaId !== 'string') {
          return NextResponse.json({ error: 'Observe requires animaId' }, { status: 400 })
        }
        action = { type: 'observe', animaId: body.animaId }
        break
      default:
        return NextResponse.json(
          { error: 'Invalid action type. Allowed: gift, stimulus, spawn, observe' },
          { status: 400 }
        )
    }

    // Execute action
    const event = handleUserAction(action)

    return NextResponse.json({
      success: true,
      event,
    })
  } catch (error) {
    console.error('[API/action] Error:', error)
    return NextResponse.json(
      { error: (error as Error).message },
      { status: 500 }
    )
  }
}
