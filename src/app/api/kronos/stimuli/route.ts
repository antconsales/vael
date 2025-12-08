/**
 * API Route: /api/kronos/stimuli
 *
 * GET: Get active stimuli and global mood
 * POST: Apply a new stimulus
 * DELETE: Remove an active stimulus
 *
 * NOTA: Gli stimoli influenzano sottilmente, non comandano
 */

import { NextRequest, NextResponse } from 'next/server'
import {
  getStimuliManager,
  STIMULUS_INFO,
  StimulusType,
} from '@/lib/engine/Stimuli'

export const dynamic = 'force-dynamic'

const VALID_STIMULUS_TYPES: StimulusType[] = [
  'harmony', 'chaos', 'warmth', 'silence', 'light',
  'gravity', 'wind', 'pulse', 'memory', 'growth'
]

/**
 * GET: Retrieve current stimuli state
 */
export async function GET() {
  try {
    const manager = getStimuliManager()
    const state = manager.getState()

    return NextResponse.json({
      success: true,
      data: {
        active: state.active,
        globalMood: state.globalMood,
        history: state.history.slice(-20), // Last 20

        // Available stimulus types for UI
        availableTypes: VALID_STIMULUS_TYPES.map(type => ({
          type,
          ...STIMULUS_INFO[type],
        })),
      },
    })
  } catch (error) {
    console.error('[STIMULI API] GET Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to get stimuli state' },
      { status: 500 }
    )
  }
}

/**
 * POST: Apply a new stimulus
 *
 * Body:
 * {
 *   type: StimulusType,
 *   intensity?: number (0-1, default 0.5),
 *   position?: { x: number, y: number },
 *   radius?: number,
 *   duration?: number (ticks)
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, intensity, position, radius, duration } = body

    // Validate type
    if (!type || !VALID_STIMULUS_TYPES.includes(type)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid stimulus type. Valid types: ${VALID_STIMULUS_TYPES.join(', ')}`
        },
        { status: 400 }
      )
    }

    // Validate intensity
    const validIntensity = Math.max(0, Math.min(1, intensity ?? 0.5))

    // Apply stimulus
    const manager = getStimuliManager()
    const applied = manager.applyStimulus(type, validIntensity, {
      position,
      radius,
      duration,
    })

    if (!applied) {
      return NextResponse.json(
        { success: false, error: 'Failed to apply stimulus (max limit reached)' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      data: {
        applied: {
          type,
          intensity: validIntensity,
          position,
          radius,
          duration,
        },
        globalMood: manager.getGlobalMood(),
        activeCount: manager.getActiveStimuli().length,
      },
      message: `Stimulus "${STIMULUS_INFO[type as StimulusType].name}" applied with intensity ${(validIntensity * 100).toFixed(0)}%`,
    })
  } catch (error) {
    console.error('[STIMULI API] POST Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to apply stimulus' },
      { status: 500 }
    )
  }
}

/**
 * DELETE: Remove an active stimulus
 *
 * Query: ?type=harmony
 */
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') as StimulusType

    if (!type || !VALID_STIMULUS_TYPES.includes(type)) {
      return NextResponse.json(
        { success: false, error: 'Invalid or missing stimulus type' },
        { status: 400 }
      )
    }

    const manager = getStimuliManager()
    const removed = manager.removeStimulus(type)

    if (!removed) {
      return NextResponse.json(
        { success: false, error: `Stimulus "${type}" is not active` },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `Stimulus "${STIMULUS_INFO[type].name}" removed`,
      data: {
        globalMood: manager.getGlobalMood(),
        activeCount: manager.getActiveStimuli().length,
      },
    })
  } catch (error) {
    console.error('[STIMULI API] DELETE Error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to remove stimulus' },
      { status: 500 }
    )
  }
}
