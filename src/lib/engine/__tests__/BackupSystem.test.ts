/**
 * Tests for BackupSystem
 * Critical for 24/7 live streaming stability
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  initBackupSystem,
  memorySnapshot,
  quickSave,
  hourlyBackup,
  emergencyBackup,
  recoverWorld,
  getBackupStats,
  resetBackupSystem,
  clearAllBackups,
} from '../BackupSystem'
import { createWorld } from '../index'
import fs from 'fs'
import path from 'path'

const TEST_BACKUP_DIR = './data/backups-test'

describe('BackupSystem', () => {
  beforeEach(() => {
    // Clean slate
    resetBackupSystem()

    // Initialize with test directory
    initBackupSystem({
      backupDir: TEST_BACKUP_DIR,
      quickSaveInterval: 10, // Small for testing
      hourlyIntervalMinutes: 0.001, // 60ms
      enableCompression: false, // Faster for tests
      enableValidation: true,
    })
  })

  afterEach(() => {
    // Cleanup test backups
    try {
      clearAllBackups()
      if (fs.existsSync(TEST_BACKUP_DIR)) {
        fs.rmSync(TEST_BACKUP_DIR, { recursive: true, force: true })
      }
    } catch (e) {
      // Ignore cleanup errors
    }
  })

  describe('Memory Snapshots', () => {
    it('should create memory snapshot on every call', () => {
      const world = createWorld()

      memorySnapshot(world)

      const stats = getBackupStats()
      expect(stats.backupsSinceStart.memory).toBe(1)
      expect(stats.lastBackupType).toBe('memory')
    })

    it('should keep only latest memory snapshot', () => {
      const world = createWorld()

      memorySnapshot(world)
      world.time.tick = 100
      memorySnapshot(world)

      const stats = getBackupStats()
      expect(stats.backupsSinceStart.memory).toBe(2)
    })
  })

  describe('Quick Saves', () => {
    it('should create quick save after interval', async () => {
      const world = createWorld()

      // First quick save should succeed
      const result1 = await quickSave(world)
      expect(result1).toBe(true)

      // Immediate second should fail (interval not passed)
      const result2 = await quickSave(world)
      expect(result2).toBe(false)

      // After advancing tick, should succeed
      world.time.tick += 20
      const result3 = await quickSave(world)
      expect(result3).toBe(true)
    })

    it('should force quick save when requested', async () => {
      const world = createWorld()

      await quickSave(world)
      const result = await quickSave(world, true) // Force

      expect(result).toBe(true)
      const stats = getBackupStats()
      expect(stats.backupsSinceStart.quick).toBe(2)
    })

    it('should create backup file on disk', async () => {
      const world = createWorld()

      await quickSave(world)

      const quickDir = path.join(TEST_BACKUP_DIR, 'quick')
      expect(fs.existsSync(quickDir)).toBe(true)

      const files = fs.readdirSync(quickDir)
      expect(files.length).toBeGreaterThan(0)
    })
  })

  describe('Hourly Backups', () => {
    it('should create hourly backup', async () => {
      const world = createWorld()

      const result = await hourlyBackup(world, true) // Force

      expect(result).toBe(true)
      const stats = getBackupStats()
      expect(stats.backupsSinceStart.hourly).toBe(1)
    })

    it('should cleanup old hourly backups', async () => {
      const world = createWorld()

      // Create multiple backups
      for (let i = 0; i < 30; i++) {
        world.time.tick = i * 100
        await hourlyBackup(world, true)
        // Small delay to ensure different timestamps
        await new Promise(resolve => setTimeout(resolve, 10))
      }

      const hourlyDir = path.join(TEST_BACKUP_DIR, 'hourly')
      const files = fs.readdirSync(hourlyDir)

      // Should keep max 24 (default config)
      expect(files.length).toBeLessThanOrEqual(24)
    })
  })

  describe('Emergency Backups', () => {
    it('should create emergency backup immediately', async () => {
      const world = createWorld()
      world.time.tick = 1000

      const result = await emergencyBackup(world)

      expect(result).toBe(true)
      const stats = getBackupStats()
      expect(stats.backupsSinceStart.emergency).toBe(1)
    })

    it('should not compress emergency backups (speed)', async () => {
      const world = createWorld()

      await emergencyBackup(world)

      const emergencyDir = path.join(TEST_BACKUP_DIR, 'emergency')
      const files = fs.readdirSync(emergencyDir)

      expect(files.length).toBeGreaterThan(0)
      // Should be .json not .json.gz
      expect(files[0].endsWith('.json')).toBe(true)
      expect(files[0].endsWith('.gz')).toBe(false)
    })
  })

  describe('World Recovery', () => {
    it('should recover from memory snapshot', () => {
      const world = createWorld()
      world.time.tick = 500

      memorySnapshot(world)

      const recovered = recoverWorld()

      expect(recovered).not.toBeNull()
      expect(recovered?.tick).toBe(500)
      expect(recovered?.world.worldId).toBe(world.worldId)
    })

    it('should recover from quick save if memory not available', async () => {
      const world = createWorld()
      world.time.tick = 750

      await quickSave(world)

      // Clear memory snapshot
      resetBackupSystem()
      initBackupSystem({
        backupDir: TEST_BACKUP_DIR,
        enableCompression: false,
      })

      const recovered = recoverWorld()

      expect(recovered).not.toBeNull()
      expect(recovered?.tick).toBe(750)
    })

    it('should return null if no backups available', () => {
      const recovered = recoverWorld()
      expect(recovered).toBeNull()
    })
  })

  describe('Backup Stats', () => {
    it('should track backup statistics', async () => {
      const world = createWorld()

      memorySnapshot(world)
      await quickSave(world)
      await hourlyBackup(world, true)

      const stats = getBackupStats()

      expect(stats.totalBackups).toBe(2) // quick + hourly (memory doesn't count in total)
      expect(stats.backupsSinceStart.memory).toBe(1)
      expect(stats.backupsSinceStart.quick).toBe(1)
      expect(stats.backupsSinceStart.hourly).toBe(1)
      expect(stats.lastBackupType).toBe('hourly')
      expect(stats.errorCount).toBe(0)
    })

    it('should track errors', async () => {
      // Try to backup with invalid world (validation will fail)
      const invalidWorld = {
        worldId: null,
        animae: [],
        time: { tick: -1 },
      } as any

      const result = await quickSave(invalidWorld, true)

      expect(result).toBe(false)
    })
  })

  describe('Data Integrity', () => {
    it('should preserve world state after recovery', async () => {
      const world = createWorld()
      world.time.tick = 1234
      world.stats.population = 42
      world.stats.totalBirths = 100

      await quickSave(world)

      resetBackupSystem()
      initBackupSystem({
        backupDir: TEST_BACKUP_DIR,
        enableCompression: false,
      })

      const recovered = recoverWorld()

      expect(recovered?.world.time.tick).toBe(1234)
      expect(recovered?.world.stats.population).toBe(42)
      expect(recovered?.world.stats.totalBirths).toBe(100)
    })

    it('should validate world state before saving', async () => {
      const invalidWorld = {
        worldId: null, // Invalid!
        animae: [],
        time: { tick: -1 }, // Invalid tick
      } as any

      const result = await quickSave(invalidWorld, true)

      // Should fail validation
      expect(result).toBe(false)
    })
  })
})
