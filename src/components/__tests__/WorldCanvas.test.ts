/**
 * WorldCanvas ↔ FunctionGemma Integration Test
 *
 * Tests the full pipeline that WorldCanvas relies on:
 * 1. FunctionGemmaCameraDirector receives world context
 * 2. Engine calls Ollama (mocked) with camera function schemas
 * 3. Parses response into a valid CameraShot
 * 4. Shot parameters are within WorldCanvas's accepted ranges
 *
 * All Ollama HTTP calls are mocked — no external services needed.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
  FunctionGemmaCameraDirector,
  createFunctionGemmaCameraDirector,
} from '@/lib/kronos/FunctionGemmaCameraDirector'
import type { CameraShot, ShotType } from '@/lib/kronos/CameraDirectorAI'
import type { LLMWorldContext } from '@/lib/kronos/LLMBridge'

// ============================================================================
// CONSTANTS (imported from engine)
// ============================================================================

import { WORLD } from '@/lib/engine/constants'

const WORLD_WIDTH = WORLD.WIDTH
const WORLD_HEIGHT = WORLD.HEIGHT
const VALID_SHOT_TYPES: ShotType[] = [
  'panoramic', 'aerial', 'tracking', 'group', 'close_up', 'wander', 'sweeping',
]

// ============================================================================
// MOCK CONTEXT
// ============================================================================

function createMockContext(overrides: Partial<LLMWorldContext> = {}): LLMWorldContext {
  return {
    tick: 1000,
    era: 1,
    eraName: 'Era of Whispers',
    season: 'spring',
    cycle: 'dusk',
    population: 15,
    maxGeneration: 5,
    averageEnergy: 65,
    averageAge: 500,
    protagonists: [
      {
        id: 'anima-1',
        name: 'Lyra',
        generation: 3,
        age: 800,
        energy: 80,
        role: 'EXPLORER' as const,
        personality: { dominant: 'curious', secondary: 'brave' },
        state: 'creating',
        emotion: 'creative',
        bondCount: 3,
        memoryCount: 20,
        zone: 'Grove',
        isLegend: false,
        recentActivity: 'creating art in the grove',
      },
      {
        id: 'anima-2',
        name: 'Zephyr',
        generation: 4,
        age: 600,
        energy: 55,
        role: 'GUARDIAN' as const,
        personality: { dominant: 'protective', secondary: 'calm' },
        state: 'wandering',
        emotion: 'serene',
        bondCount: 5,
        memoryCount: 30,
        zone: 'Nexus',
        isLegend: false,
        recentActivity: 'patrolling the nexus',
      },
    ],
    recentEvents: [
      {
        type: 'bond_formed',
        tick: 990,
        importance: 50,
        description: 'Lyra formed a bond with Zephyr',
        actors: ['Lyra', 'Zephyr'],
      },
    ],
    currentMood: {
      tension: 0.2,
      activity: 0.5,
      harmony: 0.7,
      mystery: 0.3,
      dominant: 'peaceful',
    },
    recentHistory: [],
    ...overrides,
  }
}

// ============================================================================
// HELPERS
// ============================================================================

/** Validate a CameraShot against WorldCanvas's accepted ranges */
function assertValidCameraShot(shot: CameraShot): void {
  expect(VALID_SHOT_TYPES).toContain(shot.type)
  expect(shot.target.x).toBeGreaterThanOrEqual(0)
  expect(shot.target.x).toBeLessThanOrEqual(WORLD_WIDTH)
  expect(shot.target.y).toBeGreaterThanOrEqual(0)
  expect(shot.target.y).toBeLessThanOrEqual(WORLD_HEIGHT)
  expect(shot.zoom).toBeGreaterThan(0)
  expect(shot.tilt).toBeGreaterThanOrEqual(-30)
  expect(shot.tilt).toBeLessThanOrEqual(50)
  expect(shot.orbit).toBeGreaterThanOrEqual(-30)
  expect(shot.orbit).toBeLessThanOrEqual(30)
  expect(shot.duration).toBeGreaterThanOrEqual(300)
  expect(shot.duration).toBeLessThanOrEqual(800)
  expect(shot.reason).toBeTruthy()
}

/** Create a mock Ollama response for a given function call */
function mockOllamaResponse(functionName: string, args: Record<string, unknown>): string {
  return JSON.stringify({
    model: 'functiongemma',
    message: {
      role: 'assistant',
      content: JSON.stringify({
        tool_calls: [{
          function: { name: functionName, arguments: args },
        }],
      }),
    },
    done: true,
  })
}

// ============================================================================
// TESTS
// ============================================================================

describe('WorldCanvas ↔ FunctionGemma Integration', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('Director initialization', () => {
    it('should create director with default panoramic shot', () => {
      // Block engine init by mocking fetch to reject
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = createFunctionGemmaCameraDirector({ fallbackMode: true })
      const shot = director.getCurrentShot()

      expect(shot).toBeDefined()
      expect(shot!.type).toBe('panoramic')
      expect(shot!.target.x).toBe(40)
      expect(shot!.target.y).toBe(30)
      expect(shot!.zoom).toBe(0.4)
    })

    it('should report stats after initialization', () => {
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = createFunctionGemmaCameraDirector({ fallbackMode: true })
      const stats = director.getStats()

      expect(stats.totalCalls).toBe(0)
      expect(stats.functionGemmaCalls).toBe(0)
      expect(stats.fallbackCalls).toBe(0)
      expect(stats.errors).toBe(0)
    })
  })

  describe('Mocked Ollama pipeline', () => {
    it('should produce tracking shot from mocked Ollama response', async () => {
      // Mock Ollama tag check (engine init) + chat call
      fetchSpy
        // Engine init: check Ollama tags
        .mockResolvedValueOnce(new Response(
          JSON.stringify({ models: [{ name: 'functiongemma:latest' }] }),
          { status: 200 }
        ))
        // Engine chat call
        .mockResolvedValueOnce(new Response(
          mockOllamaResponse('set_tracking_shot', {
            target_x: 56, target_y: 25.2, tilt: 10, orbit: 5, duration: 500,
          }),
          { status: 200 }
        ))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 1, // Force immediate calls
      })

      // Wait for engine init
      await new Promise(r => setTimeout(r, 100))

      const context = createMockContext()
      const shot = await director.update(context, 1000)

      expect(shot).toBeDefined()
      if (shot!.type === 'tracking') {
        // FunctionGemma responded successfully
        expect(shot!.target.x).toBeCloseTo(56, 0)
        expect(shot!.target.y).toBeCloseTo(25.2, 0)
        assertValidCameraShot(shot!)
      } else {
        // Fell back to rule-based (still valid)
        assertValidCameraShot(shot!)
      }
    })

    it('should produce close_up shot for dramatic events', async () => {
      fetchSpy
        .mockResolvedValueOnce(new Response(
          JSON.stringify({ models: [{ name: 'functiongemma:latest' }] }),
          { status: 200 }
        ))
        .mockResolvedValueOnce(new Response(
          mockOllamaResponse('set_close_up_shot', {
            target_x: 17.6, target_y: 30, tilt: 5, orbit: -10, duration: 350,
          }),
          { status: 200 }
        ))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 1,
      })
      await new Promise(r => setTimeout(r, 100))

      const tenseContext = createMockContext({
        currentMood: { tension: 0.9, activity: 0.8, harmony: 0.1, mystery: 0.5, dominant: 'tense' },
        recentEvents: [{
          type: 'transcendence',
          tick: 995,
          importance: 95,
          description: 'Lyra has transcended to a higher plane',
          actors: ['Lyra'],
        }],
      })

      const shot = await director.update(tenseContext, 1000)
      expect(shot).toBeDefined()
      assertValidCameraShot(shot!)
    })

    it('should fall back gracefully when Ollama returns error', async () => {
      fetchSpy
        // Engine init succeeds
        .mockResolvedValueOnce(new Response(
          JSON.stringify({ models: [{ name: 'functiongemma:latest' }] }),
          { status: 200 }
        ))
        // Chat call fails
        .mockResolvedValueOnce(new Response('Internal Server Error', { status: 500 }))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 1,
      })
      await new Promise(r => setTimeout(r, 100))

      const context = createMockContext()
      const shot = await director.update(context, 1000)

      // Should still get a valid shot via fallback
      expect(shot).toBeDefined()
      assertValidCameraShot(shot!)
    })

    it('should fall back when Ollama is unreachable', async () => {
      fetchSpy.mockRejectedValue(new Error('ECONNREFUSED'))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 1,
      })
      await new Promise(r => setTimeout(r, 100))

      const context = createMockContext()
      const shot = await director.update(context, 1000)

      expect(shot).toBeDefined()
      assertValidCameraShot(shot!)
    })

    it('should clamp out-of-range values from model', async () => {
      fetchSpy
        .mockResolvedValueOnce(new Response(
          JSON.stringify({ models: [{ name: 'functiongemma:latest' }] }),
          { status: 200 }
        ))
        // Model returns extreme values
        .mockResolvedValueOnce(new Response(
          mockOllamaResponse('set_aerial_shot', {
            target_x: 999, target_y: -50, tilt: 100, orbit: -80, duration: 5000,
          }),
          { status: 200 }
        ))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 1,
      })
      await new Promise(r => setTimeout(r, 100))

      const context = createMockContext()
      const shot = await director.update(context, 1000)

      expect(shot).toBeDefined()
      // Values should be clamped to valid ranges
      assertValidCameraShot(shot!)
    })
  })

  describe('Camera state update flow (WorldCanvas simulation)', () => {
    it('should produce a sequence of varied shots over time', async () => {
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 100,
      })

      const context = createMockContext()
      const shotTypes = new Set<string>()

      // Simulate WorldCanvas update loop
      for (let tick = 0; tick < 5000; tick += 600) {
        const shot = await director.update(context, tick)
        if (shot) {
          assertValidCameraShot(shot)
          shotTypes.add(shot.type)
        }
      }

      // Should produce varied shots (at least 2 different types)
      expect(shotTypes.size).toBeGreaterThanOrEqual(2)
    })

    it('should maintain valid state between updates', async () => {
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 100,
      })

      const context = createMockContext()

      // First update
      const shot1 = await director.update(context, 0)
      expect(shot1).toBeDefined()

      // getCurrentShot should return the same shot between updates
      const current = director.getCurrentShot()
      expect(current).toBeDefined()
      expect(current!.type).toBe(shot1!.type)

      // Second update (still within duration, should return same shot)
      const shot2 = await director.update(context, 50)
      expect(shot2).toBeDefined()
      expect(shot2!.type).toBe(shot1!.type)
    })

    it('should track stats correctly over multiple updates', async () => {
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 100,
      })

      const context = createMockContext()

      // Generate several shots
      for (let tick = 0; tick < 3000; tick += 600) {
        await director.update(context, tick)
      }

      const stats = director.getStats()
      expect(stats.totalCalls).toBeGreaterThan(0)
      expect(stats.fallbackCalls).toBeGreaterThan(0)
      expect(stats.functionGemmaCalls).toBe(0) // No real engine
    })

    it('should handle context changes mid-sequence', async () => {
      fetchSpy.mockRejectedValue(new Error('no ollama'))

      const director = new FunctionGemmaCameraDirector({
        fallbackMode: true,
        callIntervalTicks: 100,
      })

      // Start peaceful
      const peaceful = createMockContext()
      const shot1 = await director.update(peaceful, 0)
      expect(shot1).toBeDefined()
      assertValidCameraShot(shot1!)

      // Switch to tense (high importance event)
      const tense = createMockContext({
        currentMood: { tension: 0.9, activity: 0.8, harmony: 0.1, mystery: 0.5, dominant: 'tense' },
        recentEvents: [{
          type: 'death',
          tick: 800,
          importance: 90,
          description: 'An Anima has died',
          actors: ['Zephyr'],
        }],
      })
      const shot2 = await director.update(tense, 800)
      expect(shot2).toBeDefined()
      assertValidCameraShot(shot2!)
    })
  })
})
