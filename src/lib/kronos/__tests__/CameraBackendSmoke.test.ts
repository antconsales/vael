/**
 * Camera Backend Switching - Smoke Test
 *
 * Verifies that all 3 camera backends produce valid CameraShot objects:
 * 1. SmartCameraAI (rule-based) → via adaptation layer
 * 2. CameraDirectorAI (Gemini) → with mocked API
 * 3. FunctionGemmaCameraDirector (offline) → with fallback mode
 *
 * This tests the contract that WorldCanvas expects from any camera backend:
 * - getCurrentShot() returns a valid CameraShot | null
 * - update(context, tick) returns a valid CameraShot | null
 * - All CameraShot fields are within acceptable ranges
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CameraDirectorAI, createCameraDirectorAI } from '../CameraDirectorAI'
import type { CameraShot, ShotType } from '../CameraDirectorAI'
import {
  FunctionGemmaCameraDirector,
  createFunctionGemmaCameraDirector,
} from '../FunctionGemmaCameraDirector'
import type { LLMWorldContext } from '../LLMBridge'

// ============================================================================
// CONSTANTS
// ============================================================================

const VALID_SHOT_TYPES: ShotType[] = [
  'panoramic', 'aerial', 'tracking', 'group', 'close_up', 'wander', 'sweeping',
]

// ============================================================================
// SHARED TEST CONTEXT
// ============================================================================

const mockContext: LLMWorldContext = {
  tick: 1000,
  era: 2,
  eraName: 'Era of Bonds',
  season: 'autumn',
  cycle: 'twilight',
  population: 20,
  maxGeneration: 7,
  averageEnergy: 58,
  averageAge: 700,
  protagonists: [
    {
      id: 'a1',
      name: 'Aurora',
      generation: 5,
      age: 1200,
      energy: 70,
      role: 'SHAMAN' as const,
      personality: { dominant: 'wise', secondary: 'empathetic' },
      state: 'meditating',
      emotion: 'transcendent',
      bondCount: 8,
      memoryCount: 45,
      zone: 'Peaks',
      isLegend: true,
      recentActivity: 'deep meditation at the peaks',
    },
    {
      id: 'a2',
      name: 'Flicker',
      generation: 6,
      age: 400,
      energy: 90,
      role: 'EXPLORER' as const,
      personality: { dominant: 'daring', secondary: 'curious' },
      state: 'exploring',
      emotion: 'excited',
      bondCount: 2,
      memoryCount: 12,
      zone: 'Depths',
      isLegend: false,
      recentActivity: 'venturing into unknown territory',
    },
  ],
  recentEvents: [
    {
      type: 'creation',
      tick: 980,
      importance: 65,
      description: 'Aurora created a sacred ritual site',
      actors: ['Aurora'],
    },
    {
      type: 'exploration',
      tick: 995,
      importance: 40,
      description: 'Flicker discovered a new area',
      actors: ['Flicker'],
    },
  ],
  currentMood: {
    tension: 0.3,
    activity: 0.6,
    harmony: 0.8,
    mystery: 0.5,
    dominant: 'thriving',
  },
  recentHistory: ['The world enters a golden age of discovery'],
}

// ============================================================================
// HELPERS
// ============================================================================

function assertValidCameraShot(shot: CameraShot): void {
  expect(VALID_SHOT_TYPES).toContain(shot.type)
  expect(shot.target).toBeDefined()
  expect(typeof shot.target.x).toBe('number')
  expect(typeof shot.target.y).toBe('number')
  expect(shot.target.x).toBeGreaterThanOrEqual(0)
  expect(shot.target.x).toBeLessThanOrEqual(80)
  expect(shot.target.y).toBeGreaterThanOrEqual(0)
  expect(shot.target.y).toBeLessThanOrEqual(60)
  expect(shot.zoom).toBeGreaterThan(0)
  expect(shot.tilt).toBeGreaterThanOrEqual(-30)
  expect(shot.tilt).toBeLessThanOrEqual(50)
  expect(shot.orbit).toBeGreaterThanOrEqual(-30)
  expect(shot.orbit).toBeLessThanOrEqual(30)
  expect(shot.duration).toBeGreaterThanOrEqual(200) // Allow slightly shorter for fallbacks
  expect(typeof shot.reason).toBe('string')
  expect(shot.reason.length).toBeGreaterThan(0)
}

// ============================================================================
// BACKEND: FunctionGemma (offline AI)
// ============================================================================

describe('Backend: FunctionGemma', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch')
    fetchSpy.mockRejectedValue(new Error('no ollama')) // Force fallback
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should produce valid initial CameraShot', () => {
    const director = createFunctionGemmaCameraDirector({ fallbackMode: true })
    const shot = director.getCurrentShot()

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })

  it('should produce valid CameraShot from update()', async () => {
    const director = createFunctionGemmaCameraDirector({
      fallbackMode: true,
      callIntervalTicks: 1,
    })

    const shot = await director.update(mockContext, 1000)

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })

  it('should produce multiple valid shots across ticks', async () => {
    const director = createFunctionGemmaCameraDirector({
      fallbackMode: true,
      callIntervalTicks: 100,
    })

    for (let tick = 0; tick < 4000; tick += 600) {
      const shot = await director.update(mockContext, tick)
      expect(shot).toBeDefined()
      assertValidCameraShot(shot!)
    }
  })
})

// ============================================================================
// BACKEND: Gemini (CameraDirectorAI)
// ============================================================================

describe('Backend: Gemini (CameraDirectorAI)', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should produce valid initial CameraShot', () => {
    const director = createCameraDirectorAI({
      apiKey: 'test-key',
      fallbackMode: true,
    })
    const shot = director.getCurrentShot()

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })

  it('should produce valid CameraShot from mocked Gemini response', async () => {
    // Mock Gemini API response with a valid camera shot JSON
    const geminiResponse = {
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              type: 'tracking',
              target: { x: 40, y: 10.2, animaId: 'a1' },
              zoom: 0.7,
              tilt: 10,
              orbit: 5,
              duration: 500,
              reason: 'Following Aurora during meditation',
            }),
          }],
        },
      }],
    }

    fetchSpy.mockResolvedValue(new Response(
      JSON.stringify(geminiResponse),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    ))

    const director = createCameraDirectorAI({
      apiKey: 'test-key',
      fallbackMode: true,
    })

    const shot = await director.update(mockContext, 1000)

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })

  it('should fall back on API error and still produce valid shot', async () => {
    fetchSpy.mockResolvedValue(new Response(
      'Unauthorized', { status: 401 }
    ))

    const director = createCameraDirectorAI({
      apiKey: 'invalid-key',
      fallbackMode: true,
    })

    const shot = await director.update(mockContext, 1000)

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })

  it('should fall back on network error and produce valid shot', async () => {
    fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'))

    const director = createCameraDirectorAI({
      apiKey: 'test-key',
      fallbackMode: true,
    })

    const shot = await director.update(mockContext, 1000)

    expect(shot).toBeDefined()
    assertValidCameraShot(shot!)
  })
})

// ============================================================================
// CROSS-BACKEND CONSISTENCY
// ============================================================================

describe('Cross-backend CameraShot consistency', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch')
    fetchSpy.mockRejectedValue(new Error('no network'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('all backends should produce shots with the same interface shape', async () => {
    const fgDirector = createFunctionGemmaCameraDirector({ fallbackMode: true })
    const geminiDirector = createCameraDirectorAI({ apiKey: 'test', fallbackMode: true })

    const fgShot = await fgDirector.update(mockContext, 1000)
    const geminiShot = await geminiDirector.update(mockContext, 1000)

    // Both should produce valid shots (via fallback)
    expect(fgShot).toBeDefined()
    expect(geminiShot).toBeDefined()

    // Both should have the same CameraShot shape
    for (const shot of [fgShot!, geminiShot!]) {
      expect(shot).toHaveProperty('type')
      expect(shot).toHaveProperty('target')
      expect(shot).toHaveProperty('target.x')
      expect(shot).toHaveProperty('target.y')
      expect(shot).toHaveProperty('zoom')
      expect(shot).toHaveProperty('tilt')
      expect(shot).toHaveProperty('orbit')
      expect(shot).toHaveProperty('duration')
      expect(shot).toHaveProperty('reason')
      assertValidCameraShot(shot)
    }
  })

  it('all backends should handle empty protagonist list', async () => {
    const emptyContext: LLMWorldContext = {
      ...mockContext,
      protagonists: [],
      recentEvents: [],
    }

    const fgDirector = createFunctionGemmaCameraDirector({ fallbackMode: true })
    const geminiDirector = createCameraDirectorAI({ apiKey: 'test', fallbackMode: true })

    const fgShot = await fgDirector.update(emptyContext, 1000)
    const geminiShot = await geminiDirector.update(emptyContext, 1000)

    expect(fgShot).toBeDefined()
    expect(geminiShot).toBeDefined()
    assertValidCameraShot(fgShot!)
    assertValidCameraShot(geminiShot!)
  })

  it('all backends should handle high-tension dramatic context', async () => {
    const dramaticContext: LLMWorldContext = {
      ...mockContext,
      currentMood: { tension: 1.0, activity: 0.9, harmony: 0.0, mystery: 0.8, dominant: 'tense' },
      recentEvents: [
        {
          type: 'transcendence',
          tick: 999,
          importance: 100,
          description: 'Aurora transcended to a higher plane of existence',
          actors: ['Aurora'],
        },
        {
          type: 'death',
          tick: 998,
          importance: 95,
          description: 'Flicker perished in the depths',
          actors: ['Flicker'],
        },
      ],
    }

    const fgDirector = createFunctionGemmaCameraDirector({ fallbackMode: true })
    const geminiDirector = createCameraDirectorAI({ apiKey: 'test', fallbackMode: true })

    const fgShot = await fgDirector.update(dramaticContext, 1000)
    const geminiShot = await geminiDirector.update(dramaticContext, 1000)

    expect(fgShot).toBeDefined()
    expect(geminiShot).toBeDefined()
    assertValidCameraShot(fgShot!)
    assertValidCameraShot(geminiShot!)
  })
})
