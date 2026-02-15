/**
 * Tests for MemoryPruning
 * Critical for preventing memory leaks during eternal live
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  initPruningSystem,
  pruneAnimaMemories,
  pruneDeadRelationships,
  pruneVocabulary,
  prunePendingEvents,
  pruneOldTranscended,
  tickPruning,
  getPruningStats,
  resetPruningStats,
  estimateWorldMemoryUsage,
} from '../MemoryPruning'
import { createWorld } from '../index'
import type { Anima, WorldEvent } from '../../types'

describe('MemoryPruning', () => {
  beforeEach(() => {
    initPruningSystem({
      memoryCleanupInterval: 10,
      eventCleanupInterval: 5,
      databaseVacuumInterval: 100,
      verbose: false,
    })
    resetPruningStats()
  })

  describe('Anima Memories Pruning', () => {
    it('should prune old memories when over limit', () => {
      const animae: Anima[] = [
        {
          id: 'anima-1',
          memories: Array.from({ length: 100 }, (_, i) => ({
            tick: i,
            type: 'encounter',
            emotionalWeight: Math.random(),
            description: 'test',
          })),
        } as any,
      ]

      const result = pruneAnimaMemories(animae, 200)

      expect(result.prunedCount).toBeGreaterThan(0)
      expect(result.animae[0].memories.length).toBeLessThan(100)
    })

    it('should keep most recent and emotional memories', () => {
      const animae: Anima[] = [
        {
          id: 'anima-1',
          memories: [
            { tick: 1, type: 'birth', intensity: 1.0, description: 'born' },
            { tick: 50, type: 'food', intensity: 0.2, description: 'ate' },
            { tick: 100, type: 'bond', intensity: 0.9, description: 'bonded' },
            ...Array.from({ length: 60 }, (_, i) => ({
              tick: i + 10,
              type: 'movement',
              intensity: 0.1,
              description: 'moved',
            })),
          ],
        } as any,
      ]

      const result = pruneAnimaMemories(animae, 200)
      const keptMemories = result.animae[0].memories

      // Should keep emotional ones
      expect(keptMemories.some((m: any) => m.intensity === 1.0)).toBe(true)
      expect(keptMemories.some((m: any) => m.intensity === 0.9)).toBe(true)
    })

    it('should not prune if under limit', () => {
      const animae: Anima[] = [
        {
          id: 'anima-1',
          memories: [
            { tick: 1, type: 'birth', emotionalWeight: 0.5, description: 'born' },
          ],
        } as any,
      ]

      const result = pruneAnimaMemories(animae, 100)

      expect(result.prunedCount).toBe(0)
      expect(result.animae[0].memories.length).toBe(1)
    })
  })

  describe('Dead Relationships Pruning', () => {
    it('should remove relationships with transcended animae', () => {
      const animae: Anima[] = [
        {
          id: 'alive-1',
          transcendedAtTick: null,
          relationships: [
            { targetId: 'alive-2', strength: 0.8, type: 'friend' },
            { targetId: 'dead-1', strength: 0.5, type: 'acquaintance' },
          ],
        } as any,
        {
          id: 'alive-2',
          transcendedAtTick: null,
          relationships: [],
        } as any,
        {
          id: 'dead-1',
          transcendedAtTick: 500,
          relationships: [],
        } as any,
      ]

      const result = pruneDeadRelationships(animae)

      expect(result.prunedCount).toBe(1)
      expect(result.animae[0].relationships.length).toBe(1)
      expect(result.animae[0].relationships[0].targetId).toBe('alive-2')
    })

    it('should limit total relationships per anima', () => {
      const animae: Anima[] = [
        {
          id: 'popular',
          transcendedAtTick: null,
          relationships: Array.from({ length: 200 }, (_, i) => ({
            targetId: `friend-${i}`,
            strength: Math.random(),
            type: 'friend',
          })),
        } as any,
        ...Array.from({ length: 200 }, (_, i) => ({
          id: `friend-${i}`,
          transcendedAtTick: null,
          relationships: [],
        })) as any,
      ]

      const result = pruneDeadRelationships(animae)

      // Should keep only strongest relationships
      expect(result.animae[0].relationships.length).toBeLessThan(200)
    })
  })

  describe('Vocabulary Pruning', () => {
    it('should limit known glyphs to max', () => {
      const animae: Anima[] = [
        {
          id: 'polyglot',
          vocabulary: {
            known: Array.from({ length: 200 }, (_, i) => ({
              id: `glyph-${i}`,
              shareCount: Math.random() * 100,
            })),
          },
        } as any,
      ]

      const result = pruneVocabulary(animae)

      expect(result[0].vocabulary.known.length).toBeLessThan(200)
    })

    it('should keep most used glyphs', () => {
      const animae: Anima[] = [
        {
          id: 'speaker',
          vocabulary: {
            known: [
              { id: 'rare', shareCount: 1 },
              { id: 'common', shareCount: 100 },
              { id: 'frequent', shareCount: 50 },
            ],
          },
        } as any,
      ]

      const result = pruneVocabulary(animae)
      const glyphs = result[0].vocabulary.known

      // Most shared should be kept
      expect(glyphs.some((g: any) => g.id === 'common')).toBe(true)
    })
  })

  describe('Pending Events Pruning', () => {
    it('should limit pending events to max', () => {
      const events: WorldEvent[] = Array.from({ length: 500 }, (_, i) => ({
        id: `event-${i}`,
        type: 'movement',
        tick: i,
        timestamp: Date.now() - (500 - i) * 1000,
      })) as any

      const result = prunePendingEvents(events, 200)

      expect(result.prunedCount).toBe(300)
      expect(result.events.length).toBe(200)
    })

    it('should keep most recent events', () => {
      const events: WorldEvent[] = [
        { id: 'old', tick: 1, timestamp: Date.now() - 10000 },
        { id: 'recent', tick: 100, timestamp: Date.now() - 100 },
        { id: 'newest', tick: 200, timestamp: Date.now() },
      ] as any

      const result = prunePendingEvents(events, 2)

      expect(result.events.length).toBe(2)
      expect(result.events.some(e => e.id === 'newest')).toBe(true)
      expect(result.events.some(e => e.id === 'recent')).toBe(true)
    })
  })

  describe('Old Transcended Pruning', () => {
    it('should remove very old transcended animae', () => {
      const animae: Anima[] = [
        { id: 'alive', transcendedAtTick: null } as any,
        { id: 'recent-transcended', transcendedAtTick: 900 } as any,
        { id: 'ancient-transcended', transcendedAtTick: 100 } as any,
      ]

      const result = pruneOldTranscended(animae, 1000, 500)

      expect(result.prunedCount).toBe(1)
      expect(result.animae.length).toBe(2)
      expect(result.animae.some(a => a.id === 'ancient-transcended')).toBe(false)
    })

    it('should keep all living animae', () => {
      const animae: Anima[] = [
        { id: 'alive-1', transcendedAtTick: null } as any,
        { id: 'alive-2', transcendedAtTick: null } as any,
        { id: 'ancient', transcendedAtTick: 1 } as any,
      ]

      const result = pruneOldTranscended(animae, 100000, 100)

      expect(result.animae.filter(a => a.transcendedAtTick === null).length).toBe(2)
    })
  })

  describe('Tick Integration', () => {
    it('should run pruning at correct intervals', () => {
      const world = createWorld()
      world.time.tick = 0
      const events: WorldEvent[] = []

      // Tick 0 - no pruning
      let result = tickPruning(world, events)
      expect(result.pruned).toBe(false)

      // Tick 10 - memory cleanup interval reached
      world.time.tick = 10
      result = tickPruning(world, events)
      expect(result.pruned).toBe(true)

      const stats = getPruningStats()
      expect(stats.totalPruningRuns).toBe(1)
    })

    it('should prune events at event cleanup interval', () => {
      const world = createWorld()
      world.time.tick = 500 // Event cleanup interval (matches LIMITS.PRUNING_INTERVALS.EVENT_CLEANUP)
      const events: WorldEvent[] = Array.from({ length: 300 }, (_, i) => ({
        id: `e-${i}`,
        tick: i,
      })) as any

      const result = tickPruning(world, events)

      // MAX_PENDING_EVENTS is 200, so 300 should be pruned down
      expect(result.pendingEvents.length).toBeLessThanOrEqual(200)
    })
  })

  describe('Memory Usage Estimation', () => {
    it('should estimate world memory usage', () => {
      const world = createWorld()

      // Add some data
      for (let i = 0; i < 10; i++) {
        world.animae.push({
          id: `anima-${i}`,
          memories: Array.from({ length: 20 }, () => ({
            tick: 1,
            type: 'test',
            emotionalWeight: 0.5,
            description: 'test',
          })),
          relationships: [{ targetId: 'other', strength: 0.5, type: 'friend' }],
        } as any)
      }

      const usage = estimateWorldMemoryUsage(world)

      // createWorld() starts with some animae, so total = initial + 10
      expect(usage.totalAnimae).toBeGreaterThanOrEqual(10)
      expect(usage.totalMemories).toBeGreaterThanOrEqual(200)
      expect(usage.totalRelationships).toBeGreaterThanOrEqual(10)
      expect(usage.estimatedBytes).toBeGreaterThan(0)
    })
  })

  describe('Stats Tracking', () => {
    it('should track pruning statistics', () => {
      const world = createWorld()

      // Add animae with lots of data
      for (let i = 0; i < 5; i++) {
        world.animae.push({
          id: `a-${i}`,
          memories: Array.from({ length: 100 }, (_, j) => ({
            tick: j,
            type: 'test',
            emotionalWeight: 0.5,
            description: 'test',
          })),
          relationships: [],
        } as any)
      }

      world.time.tick = 1000 // Matches LIMITS.PRUNING_INTERVALS.MEMORY_CLEANUP
      tickPruning(world, [])

      const stats = getPruningStats()
      expect(stats.totalPruningRuns).toBeGreaterThan(0)
      expect(stats.memoriesPruned).toBeGreaterThan(0)
    })
  })
})
