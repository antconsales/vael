/**
 * VAEL - Dream Consolidation Tests
 */

import { describe, it, expect } from 'vitest'
import {
  createDreamState,
  enterSleep,
  exitSleep,
  advanceSleepPhase,
  getDreamModifiers,
  type DreamState
} from '../DreamConsolidation'
import type { Anima } from '../../types'

// Mock Anima for testing
const createMockAnima = (): Anima => ({
  id: 'test-anima-1',
  name: 'TestAnima',
  generation: 1,
  age: 100,
  energy: 80,
  state: 'exploring',
  emotion: 'curious',
  position: { x: 50, y: 50 },
  velocity: { x: 0, y: 0 },
  personality: {
    curiosity: 0.7,
    sociality: 0.5,
    creativity: 0.6,
    aggression: 0.2
  },
  brain: {
    inputSize: 10,
    hiddenSize: 5,
    outputSize: 6
  },
  memories: [
    { id: 'mem1', tick: 90, type: 'discovery', intensity: 0.8, data: {} },
    { id: 'mem2', tick: 95, type: 'bond_formed', intensity: 0.9, data: { targetId: 'other' } }
  ],
  relationships: [],
  transcendedAtTick: null,
  createdAtTick: 0,
  signals: { glyph: null, intensity: 0 }
} as unknown as Anima)

describe('createDreamState', () => {
  it('should create initial dream state', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)

    expect(state.sleepPhase).toBe('awake')
    expect(state.sleepStartTick).toBeNull()
    expect(state.sleepDuration).toBe(0)
    expect(state.semanticMemories).toEqual([])
    expect(state.recentDreams).toEqual([])
    expect(state.currentDream).toBeNull()
    expect(state.sleepQuality).toBeGreaterThan(0)
    expect(state.sleepQuality).toBeLessThanOrEqual(1)
  })
})

describe('enterSleep', () => {
  it('should transition to light sleep phase', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)
    const sleepState = enterSleep(state, anima, 100)

    expect(sleepState.sleepPhase).toBe('light')
    expect(sleepState.sleepStartTick).toBe(100)
    expect(sleepState.sleepDuration).toBe(0)
  })

  it('should copy recent memories to buffer', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)
    const sleepState = enterSleep(state, anima, 100)

    expect(sleepState.memoryBuffer.length).toBeGreaterThan(0)
  })
})

describe('exitSleep', () => {
  it('should transition back to awake', () => {
    const anima = createMockAnima()
    let state = createDreamState(anima, 100)
    state = enterSleep(state, anima, 100)
    state = exitSleep(state, 150)

    expect(state.sleepPhase).toBe('awake')
    expect(state.sleepStartTick).toBeNull()
    expect(state.sleepDuration).toBe(0)
    expect(state.currentDream).toBeNull()
  })
})

describe('advanceSleepPhase', () => {
  it('should not advance phase if awake', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)
    const advanced = advanceSleepPhase(state, 101)

    expect(advanced.sleepPhase).toBe('awake')
    expect(advanced.sleepDuration).toBe(0)
  })

  it('should advance through sleep phases', () => {
    const anima = createMockAnima()
    let state = createDreamState(anima, 100)
    state = enterSleep(state, anima, 100)

    // Advance through cycles
    for (let i = 0; i < 70; i++) {
      state = advanceSleepPhase(state, 100 + i)
    }

    // After 70 ticks, should be in REM (60-100 is REM phase)
    expect(state.sleepPhase).toBe('rem')
    expect(state.sleepDuration).toBe(70)
  })
})

describe('getDreamModifiers', () => {
  it('should return all modifier types', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)
    const modifiers = getDreamModifiers(state)

    expect(modifiers).toHaveProperty('socialBonus')
    expect(modifiers).toHaveProperty('cautionBonus')
    expect(modifiers).toHaveProperty('explorationBonus')
    expect(modifiers).toHaveProperty('creativityBonus')
    expect(modifiers).toHaveProperty('restBonus')
  })

  it('should return values between 0 and 0.5', () => {
    const anima = createMockAnima()
    const state = createDreamState(anima, 100)
    const modifiers = getDreamModifiers(state)

    for (const value of Object.values(modifiers)) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(0.5)
    }
  })
})
