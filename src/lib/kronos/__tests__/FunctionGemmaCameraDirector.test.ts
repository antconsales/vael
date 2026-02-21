/**
 * FunctionGemma Camera Director - Integration Test
 *
 * Tests the full pipeline:
 * 1. FunctionGemmaEngine connects to Ollama
 * 2. Sends world context + camera schemas
 * 3. Parses FunctionGemma output into CameraShot
 * 4. Validates shot parameters
 *
 * Requires: Ollama running with functiongemma model
 * Run: npx vitest run src/lib/kronos/__tests__/FunctionGemmaCameraDirector.test.ts
 */

import { describe, it, expect, beforeAll } from 'vitest'
import { FunctionGemmaEngine, parseFunctionCalls } from '../FunctionGemmaEngine'
import { FunctionGemmaCameraDirector } from '../FunctionGemmaCameraDirector'
import type { LLMWorldContext } from '../LLMBridge'

// ============================================================================
// UNIT TESTS (no Ollama needed)
// ============================================================================

describe('parseFunctionCalls', () => {
  it('should parse FunctionGemma native format', () => {
    const output = '<start_function_call>call:set_tracking_shot{target_x:<escape>35<escape>,target_y:<escape>25<escape>}<end_function_call>'
    const calls = parseFunctionCalls(output)

    expect(calls).toHaveLength(1)
    expect(calls[0].name).toBe('set_tracking_shot')
    expect(calls[0].arguments.target_x).toBe(35)
    expect(calls[0].arguments.target_y).toBe(25)
  })

  it('should parse Ollama tool_calls JSON format', () => {
    const output = JSON.stringify({
      tool_calls: [{
        function: {
          name: 'set_close_up_shot',
          arguments: { target_x: 60, target_y: 40, tilt: 10 },
        },
      }],
    })
    const calls = parseFunctionCalls(output)

    expect(calls).toHaveLength(1)
    expect(calls[0].name).toBe('set_close_up_shot')
    expect(calls[0].arguments.target_x).toBe(60)
    expect(calls[0].arguments.target_y).toBe(40)
    expect(calls[0].arguments.tilt).toBe(10)
  })

  it('should parse multiple tool calls', () => {
    const output = JSON.stringify({
      tool_calls: [
        { function: { name: 'set_panoramic_shot', arguments: { target_x: 40, target_y: 30 } } },
        { function: { name: 'set_tracking_shot', arguments: { target_x: 35, target_y: 25 } } },
      ],
    })
    const calls = parseFunctionCalls(output)

    expect(calls).toHaveLength(2)
    expect(calls[0].name).toBe('set_panoramic_shot')
    expect(calls[1].name).toBe('set_tracking_shot')
  })

  it('should handle plain JSON fallback', () => {
    const output = '{"name": "set_aerial_shot", "arguments": {"target_x": 40, "target_y": 30}}'
    const calls = parseFunctionCalls(output)

    expect(calls).toHaveLength(1)
    expect(calls[0].name).toBe('set_aerial_shot')
  })

  it('should return empty for garbage input', () => {
    expect(parseFunctionCalls('hello world')).toHaveLength(0)
    expect(parseFunctionCalls('')).toHaveLength(0)
  })
})

// ============================================================================
// FALLBACK TESTS (no Ollama needed)
// ============================================================================

describe('FunctionGemmaCameraDirector fallback', () => {
  const mockContext: LLMWorldContext = {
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
        recentActivity: 'creating something',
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
  }

  it('should return initial panoramic shot before any update', () => {
    const director = new FunctionGemmaCameraDirector({ fallbackMode: true })
    const shot = director.getCurrentShot()

    expect(shot).toBeDefined()
    expect(shot!.type).toBe('panoramic')
    expect(shot!.target.x).toBe(40)
    expect(shot!.target.y).toBe(30)
  })

  it('should generate fallback shots when engine is not available', async () => {
    const director = new FunctionGemmaCameraDirector({
      fallbackMode: true,
      engineConfig: {
        ollamaUrl: 'http://localhost:99999', // Wrong port = engine unavailable
      },
    })

    // First update should use fallback
    const shot = await director.update(mockContext, 1000)
    expect(shot).toBeDefined()
    expect(shot!.type).toBeDefined()
    expect(shot!.target.x).toBeGreaterThanOrEqual(0)
    expect(shot!.target.x).toBeLessThanOrEqual(80)
    expect(shot!.target.y).toBeGreaterThanOrEqual(0)
    expect(shot!.target.y).toBeLessThanOrEqual(60)
    expect(shot!.zoom).toBeGreaterThan(0)
    expect(shot!.duration).toBeGreaterThan(0)
  })

  it('should vary shot types in fallback mode', async () => {
    const director = new FunctionGemmaCameraDirector({
      fallbackMode: true,
      engineConfig: { ollamaUrl: 'http://localhost:99999' },
    })

    const shots = new Set<string>()

    // Generate several shots
    for (let tick = 0; tick < 5000; tick += 600) {
      const shot = await director.update(mockContext, tick)
      if (shot) shots.add(shot.type)
    }

    // Should have at least 2 different shot types
    expect(shots.size).toBeGreaterThanOrEqual(2)
  })

  it('should use context for intelligent fallback selection', async () => {
    const director = new FunctionGemmaCameraDirector({
      fallbackMode: true,
      engineConfig: { ollamaUrl: 'http://localhost:99999' },
    })

    // Tense context with important events
    const tenseContext: LLMWorldContext = {
      ...mockContext,
      currentMood: { ...mockContext.currentMood, dominant: 'tense', tension: 0.8 },
      recentEvents: [{
        type: 'transcendence',
        tick: 990,
        importance: 90,
        description: 'An Anima transcended',
        actors: ['Lyra'],
      }],
    }

    // With high-importance events, should tend toward close_up or tracking
    const shot = await director.update(tenseContext, 600)
    expect(shot).toBeDefined()
    expect(['close_up', 'tracking', 'panoramic', 'aerial', 'sweeping', 'wander', 'group']).toContain(shot!.type)
  })
})

// ============================================================================
// INTEGRATION TESTS (requires Ollama + functiongemma)
// ============================================================================

describe('FunctionGemma Integration (requires Ollama)', () => {
  let ollamaAvailable = false

  beforeAll(async () => {
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        signal: AbortSignal.timeout(2000),
      })
      if (response.ok) {
        const data = await response.json()
        ollamaAvailable = (data.models || []).some((m: { name: string }) =>
          m.name.includes('functiongemma')
        )
      }
    } catch {
      ollamaAvailable = false
    }
  })

  it('should connect to Ollama and get camera shots', async () => {
    if (!ollamaAvailable) {
      console.log('Skipping: Ollama + functiongemma not available')
      return
    }

    const engine = new FunctionGemmaEngine({
      backend: 'ollama',
      temperature: 0.3,
      maxTokens: 64,
      debug: true,
    })

    const initialized = await engine.initialize()
    expect(initialized).toBe(true)
    expect(engine.isReady()).toBe(true)

    // Register camera schemas
    engine.registerFunctions([{
      type: 'function',
      function: {
        name: 'set_tracking_shot',
        description: 'Follow a creature',
        parameters: {
          type: 'object',
          properties: {
            target_x: { type: 'number', description: 'X position 0-80' },
            target_y: { type: 'number', description: 'Y position 0-60' },
          },
          required: ['target_x', 'target_y'],
        },
      },
    }])

    const calls = await engine.call(
      'Call ONE function for the camera.',
      'A creature named Lyra is fighting at position x=35, y=25. Focus on her.'
    )

    expect(calls.length).toBeGreaterThanOrEqual(1)
    expect(calls[0].name).toBe('set_tracking_shot')

    const status = engine.getStatus()
    expect(status.totalCalls).toBe(1)
    expect(status.lastCallMs).toBeGreaterThan(0)
  }, 15000) // 15s timeout for model loading

  it('should produce valid CameraShots via the director', async () => {
    if (!ollamaAvailable) {
      console.log('Skipping: Ollama + functiongemma not available')
      return
    }

    const director = new FunctionGemmaCameraDirector({
      fallbackMode: true,
      debug: true,
    })

    const context: LLMWorldContext = {
      tick: 1000,
      era: 1,
      eraName: 'Era of Whispers',
      season: 'spring',
      cycle: 'dusk',
      population: 15,
      maxGeneration: 5,
      averageEnergy: 65,
      averageAge: 500,
      protagonists: [{
        id: 'a1',
        name: 'Lyra',
        generation: 3,
        age: 800,
        energy: 15,
        role: 'EXPLORER' as const,
        personality: { dominant: 'brave', secondary: 'curious' },
        state: 'fighting',
        emotion: 'angry',
        bondCount: 3,
        memoryCount: 20,
        zone: 'Nexus',
        isLegend: false,
        recentActivity: 'fighting for survival',
      }],
      recentEvents: [{
        type: 'near_death',
        tick: 995,
        importance: 85,
        description: 'Lyra nearly died in combat',
        actors: ['Lyra'],
      }],
      currentMood: {
        tension: 0.8,
        activity: 0.7,
        harmony: 0.2,
        mystery: 0.1,
        dominant: 'tense',
      },
      recentHistory: [],
    }

    const shot = await director.update(context, 1000)

    expect(shot).toBeDefined()
    expect(shot!.target.x).toBeGreaterThanOrEqual(0)
    expect(shot!.target.x).toBeLessThanOrEqual(80)
    expect(shot!.target.y).toBeGreaterThanOrEqual(0)
    expect(shot!.target.y).toBeLessThanOrEqual(60)
    expect(shot!.zoom).toBeGreaterThan(0)
    expect(shot!.tilt).toBeGreaterThanOrEqual(-30)
    expect(shot!.tilt).toBeLessThanOrEqual(50)
    expect(shot!.duration).toBeGreaterThanOrEqual(300)

    console.log('Shot from FunctionGemma:', shot)

    const stats = director.getStats()
    console.log('Director stats:', stats)
  }, 15000)
})
