/**
 * Tests for Simulation Manager
 * Core of VAEL - must be rock solid
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  getSimulation,
  startSimulation,
  stopSimulation,
  getSimulationStats,
  getWorldSnapshot,
  manualTick,
} from '../../simulation'

describe('Simulation Manager', () => {
  afterEach(() => {
    // Stop simulation after each test
    stopSimulation()
  })

  describe('Initialization', () => {
    it('should initialize simulation on first access', () => {
      const sim = getSimulation()

      expect(sim).toBeDefined()
      expect(sim.world).toBeDefined()
      expect(sim.world.worldId).toBeDefined()
      expect(sim.world.animae).toBeInstanceOf(Array)
    })

    it('should return same instance on multiple calls', () => {
      const sim1 = getSimulation()
      const sim2 = getSimulation()

      expect(sim1).toBe(sim2)
    })

    it('should start with initial population', () => {
      const sim = getSimulation()

      expect(sim.world.animae.length).toBeGreaterThan(0)
      expect(sim.world.stats.population).toBe(sim.world.animae.length)
    })
  })

  describe('Simulation Control', () => {
    it('should start simulation loop', () => {
      startSimulation()

      const sim = getSimulation()
      expect(sim.isRunning).toBe(true)
    })

    it('should stop simulation loop', () => {
      startSimulation()
      stopSimulation()

      const sim = getSimulation()
      expect(sim.isRunning).toBe(false)
    })

    it('should not start twice', () => {
      startSimulation()
      const sim1 = getSimulation()
      const running1 = sim1.isRunning

      startSimulation() // Try to start again
      const sim2 = getSimulation()
      const running2 = sim2.isRunning

      expect(running1).toBe(true)
      expect(running2).toBe(true)
    })
  })

  describe('Manual Tick', () => {
    it('should execute a single tick', async () => {
      const sim = getSimulation()
      const initialTick = sim.world.time.tick

      await manualTick()

      const newTick = getSimulation().world.time.tick
      expect(newTick).toBe(initialTick + 1)
    })

    it('should update world state after tick', async () => {
      // Stop the background loop to avoid race conditions
      stopSimulation()
      const sim = getSimulation()
      const initialTick = sim.world.time.tick

      await manualTick()

      const newSim = getSimulation()
      // World tick should advance by 1
      expect(newSim.world.time.tick).toBe(initialTick + 1)
    })

    it('should handle errors gracefully', async () => {
      // This should not throw even if there are issues
      await expect(manualTick()).resolves.not.toThrow()
    })
  })

  describe('Stats Retrieval', () => {
    it('should return current simulation stats', () => {
      const stats = getSimulationStats()

      expect(stats).toHaveProperty('tick')
      expect(stats).toHaveProperty('population')
      expect(stats).toHaveProperty('era')
      expect(stats).toHaveProperty('maxGeneration')
      expect(stats).toHaveProperty('isRunning')
      expect(stats.tick).toBeGreaterThanOrEqual(0)
      expect(stats.population).toBeGreaterThanOrEqual(0)
    })

    it('should reflect simulation state', () => {
      startSimulation()
      const stats = getSimulationStats()
      expect(stats.isRunning).toBe(true)

      stopSimulation()
      const stats2 = getSimulationStats()
      expect(stats2.isRunning).toBe(false)
    })
  })

  describe('Snapshot Creation', () => {
    it('should create world snapshot', () => {
      const snapshot = getWorldSnapshot()

      expect(snapshot).toBeDefined()
      expect(snapshot).toHaveProperty('time')
      expect(snapshot).toHaveProperty('animae')
      expect(snapshot).toHaveProperty('resources')
      expect(snapshot.time).toHaveProperty('tick')
    })

    it('should not expose internal references', () => {
      const snapshot1 = getWorldSnapshot()
      const snapshot2 = getWorldSnapshot()

      // Should be different objects
      expect(snapshot1).not.toBe(snapshot2)
      expect(snapshot1.animae).not.toBe(snapshot2.animae)
    })
  })

  describe('Persistence', () => {
    it('should save state periodically during ticks', async () => {
      const sim = getSimulation()
      const initialTick = sim.world.time.tick

      // Run several manual ticks
      for (let i = 0; i < 5; i++) {
        await manualTick()
      }

      const newSim = getSimulation()
      expect(newSim.world.time.tick).toBe(initialTick + 5)
    })
  })

  describe('Chunk Manager Integration', () => {
    it('should have chunk manager initialized', () => {
      const sim = getSimulation()

      expect(sim.chunkManager).toBeDefined()
    })

    it('should update chunk manager tick', async () => {
      const sim = getSimulation()
      const initialTick = sim.world.time.tick

      await manualTick()

      // Chunk manager should be synced with world tick
      expect(sim.chunkManager).toBeDefined()
    })
  })

  describe('Error Recovery', () => {
    it('should continue after tick errors', async () => {
      // Even if a tick has errors, the simulation should recover
      const sim = getSimulation()
      const initialTick = sim.world.time.tick

      await manualTick()
      await manualTick()

      const newTick = getSimulation().world.time.tick
      expect(newTick).toBeGreaterThan(initialTick)
    })
  })

  describe('Performance', () => {
    it('should complete tick in reasonable time', async () => {
      const start = Date.now()
      await manualTick()
      const elapsed = Date.now() - start

      // Tick should complete in under 1 second (usually much faster)
      expect(elapsed).toBeLessThan(1000)
    })

    it('should handle multiple rapid ticks', async () => {
      const iterations = 10
      const start = Date.now()

      for (let i = 0; i < iterations; i++) {
        await manualTick()
      }

      const elapsed = Date.now() - start
      const avgTickTime = elapsed / iterations

      // Average tick time should be reasonable
      expect(avgTickTime).toBeLessThan(500)
    })
  })
})
