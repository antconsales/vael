/**
 * VAEL - Memory Manager
 *
 * Manages memory for 24/7 streaming stability.
 * Monitors heap usage, triggers cleanup, and prevents memory leaks.
 *
 * Features:
 * - Heap usage monitoring
 * - Automatic garbage collection triggers
 * - Object pool management
 * - Memory leak detection
 * - Cleanup scheduling
 */

import { EventEmitter } from 'events'

// ============================================================================
// TYPES
// ============================================================================

export interface MemoryConfig {
  // Thresholds (MB)
  warningThresholdMb: number
  criticalThresholdMb: number
  targetHeapMb: number

  // Cleanup settings
  cleanupIntervalMs: number
  aggressiveCleanupThresholdMb: number

  // Monitoring
  monitorIntervalMs: number
  leakDetectionWindowMs: number
  leakThresholdMb: number
}

export interface MemoryStats {
  // Current state
  heapUsedMb: number
  heapTotalMb: number
  externalMb: number
  rss: number

  // History
  heapUsedHistory: number[]
  avgHeapGrowthMb: number

  // Cleanup
  lastCleanupTime: number
  totalCleanups: number
  freedByCleanupMb: number

  // Warnings
  isWarning: boolean
  isCritical: boolean
  leakDetected: boolean
}

interface CleanupTarget {
  name: string
  cleanup: () => void | Promise<void>
  priority: number // Higher = cleaned first
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: MemoryConfig = {
  warningThresholdMb: 400,
  criticalThresholdMb: 600,
  targetHeapMb: 300,
  cleanupIntervalMs: 60000,  // 1 minute
  aggressiveCleanupThresholdMb: 500,
  monitorIntervalMs: 5000,   // 5 seconds
  leakDetectionWindowMs: 300000, // 5 minutes
  leakThresholdMb: 50,       // 50MB growth in window = leak
}

const HEAP_HISTORY_SIZE = 60 // Keep 5 minutes at 5s interval

// ============================================================================
// MEMORY MANAGER CLASS
// ============================================================================

export class MemoryManager extends EventEmitter {
  private config: MemoryConfig
  private cleanupTargets: Map<string, CleanupTarget> = new Map()
  private monitorInterval: NodeJS.Timeout | null = null
  private cleanupInterval: NodeJS.Timeout | null = null

  // Stats
  private heapHistory: number[] = []
  private lastCleanupTime: number = 0
  private totalCleanups: number = 0
  private freedByCleanup: number = 0
  private isRunning: boolean = false

  constructor(config: Partial<MemoryConfig> = {}) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Start memory monitoring
   */
  start(): void {
    if (this.isRunning) return

    this.isRunning = true

    // Start monitoring
    this.monitorInterval = setInterval(() => {
      this.monitor()
    }, this.config.monitorIntervalMs)

    // Start cleanup cycle
    this.cleanupInterval = setInterval(() => {
      this.performCleanup('scheduled')
    }, this.config.cleanupIntervalMs)

    console.log('[MemoryManager] Started monitoring')
  }

  /**
   * Stop memory monitoring
   */
  stop(): void {
    if (!this.isRunning) return

    this.isRunning = false

    if (this.monitorInterval) {
      clearInterval(this.monitorInterval)
      this.monitorInterval = null
    }

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
      this.cleanupInterval = null
    }

    console.log('[MemoryManager] Stopped monitoring')
  }

  /**
   * Register a cleanup target
   */
  registerCleanupTarget(name: string, cleanup: () => void | Promise<void>, priority: number = 0): void {
    this.cleanupTargets.set(name, { name, cleanup, priority })
    console.log(`[MemoryManager] Registered cleanup target: ${name} (priority ${priority})`)
  }

  /**
   * Unregister a cleanup target
   */
  unregisterCleanupTarget(name: string): void {
    this.cleanupTargets.delete(name)
  }

  /**
   * Force immediate cleanup
   */
  async forceCleanup(): Promise<number> {
    return this.performCleanup('manual')
  }

  /**
   * Get current memory statistics
   */
  getStats(): MemoryStats {
    const memUsage = process.memoryUsage()
    const heapUsedMb = memUsage.heapUsed / 1024 / 1024
    const heapTotalMb = memUsage.heapTotal / 1024 / 1024

    // Calculate average heap growth
    const avgGrowth = this.calculateAverageGrowth()

    // Check for potential leak
    const leakDetected = avgGrowth > (this.config.leakThresholdMb / (this.config.leakDetectionWindowMs / 1000))

    return {
      heapUsedMb: Math.round(heapUsedMb * 10) / 10,
      heapTotalMb: Math.round(heapTotalMb * 10) / 10,
      externalMb: Math.round(memUsage.external / 1024 / 1024 * 10) / 10,
      rss: Math.round(memUsage.rss / 1024 / 1024 * 10) / 10,

      heapUsedHistory: [...this.heapHistory],
      avgHeapGrowthMb: Math.round(avgGrowth * 100) / 100,

      lastCleanupTime: this.lastCleanupTime,
      totalCleanups: this.totalCleanups,
      freedByCleanupMb: Math.round(this.freedByCleanup * 10) / 10,

      isWarning: heapUsedMb > this.config.warningThresholdMb,
      isCritical: heapUsedMb > this.config.criticalThresholdMb,
      leakDetected,
    }
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  /**
   * Monitor memory and trigger cleanup if needed
   */
  private monitor(): void {
    const memUsage = process.memoryUsage()
    const heapUsedMb = memUsage.heapUsed / 1024 / 1024

    // Update history
    this.heapHistory.push(heapUsedMb)
    if (this.heapHistory.length > HEAP_HISTORY_SIZE) {
      this.heapHistory.shift()
    }

    // Check thresholds
    if (heapUsedMb > this.config.criticalThresholdMb) {
      console.warn(`[MemoryManager] CRITICAL: Heap at ${heapUsedMb.toFixed(1)}MB`)
      this.emit('critical', heapUsedMb)
      this.performCleanup('critical')
    } else if (heapUsedMb > this.config.aggressiveCleanupThresholdMb) {
      console.warn(`[MemoryManager] High memory: ${heapUsedMb.toFixed(1)}MB - triggering aggressive cleanup`)
      this.performCleanup('aggressive')
    } else if (heapUsedMb > this.config.warningThresholdMb) {
      this.emit('warning', heapUsedMb)
    }

    // Check for leaks
    const avgGrowth = this.calculateAverageGrowth()
    if (avgGrowth > (this.config.leakThresholdMb / (this.config.leakDetectionWindowMs / 1000))) {
      console.warn(`[MemoryManager] Potential memory leak detected: ${avgGrowth.toFixed(2)}MB/s growth`)
      this.emit('leakDetected', avgGrowth)
    }
  }

  /**
   * Calculate average heap growth rate
   */
  private calculateAverageGrowth(): number {
    if (this.heapHistory.length < 2) return 0

    const windowSize = Math.min(
      this.heapHistory.length,
      Math.floor(this.config.leakDetectionWindowMs / this.config.monitorIntervalMs)
    )

    const recentHistory = this.heapHistory.slice(-windowSize)
    const first = recentHistory[0]
    const last = recentHistory[recentHistory.length - 1]
    const timeSec = (windowSize * this.config.monitorIntervalMs) / 1000

    return (last - first) / timeSec // MB per second
  }

  /**
   * Perform memory cleanup
   */
  private async performCleanup(reason: 'scheduled' | 'manual' | 'aggressive' | 'critical'): Promise<number> {
    const beforeMb = process.memoryUsage().heapUsed / 1024 / 1024

    console.log(`[MemoryManager] Cleanup started (${reason}): ${beforeMb.toFixed(1)}MB heap`)

    // Sort cleanup targets by priority (higher first)
    const sortedTargets = Array.from(this.cleanupTargets.values())
      .sort((a, b) => b.priority - a.priority)

    // For aggressive/critical, clean more targets
    const cleanLimit = reason === 'scheduled' ? 3 : sortedTargets.length

    // Run cleanup targets
    for (let i = 0; i < Math.min(cleanLimit, sortedTargets.length); i++) {
      const target = sortedTargets[i]
      try {
        await target.cleanup()
        console.log(`[MemoryManager] Cleaned: ${target.name}`)
      } catch (error) {
        console.error(`[MemoryManager] Cleanup error in ${target.name}:`, error)
      }
    }

    // Force garbage collection if available
    if (global.gc) {
      try {
        global.gc()
        console.log('[MemoryManager] Forced garbage collection')
      } catch (error) {
        console.error('[MemoryManager] GC error:', error)
      }
    }

    // Calculate freed memory
    const afterMb = process.memoryUsage().heapUsed / 1024 / 1024
    const freedMb = Math.max(0, beforeMb - afterMb)

    this.lastCleanupTime = Date.now()
    this.totalCleanups++
    this.freedByCleanup += freedMb

    console.log(`[MemoryManager] Cleanup complete: freed ${freedMb.toFixed(1)}MB, now at ${afterMb.toFixed(1)}MB`)

    this.emit('cleanup', { reason, freedMb, afterMb })

    return freedMb
  }
}

// ============================================================================
// OBJECT POOL
// ============================================================================

/**
 * Generic object pool for reducing GC pressure
 */
export class ObjectPool<T> {
  private pool: T[] = []
  private factory: () => T
  private reset: (obj: T) => void
  private maxSize: number

  constructor(
    factory: () => T,
    reset: (obj: T) => void,
    maxSize: number = 100
  ) {
    this.factory = factory
    this.reset = reset
    this.maxSize = maxSize
  }

  /**
   * Get object from pool or create new
   */
  acquire(): T {
    if (this.pool.length > 0) {
      return this.pool.pop()!
    }
    return this.factory()
  }

  /**
   * Return object to pool
   */
  release(obj: T): void {
    if (this.pool.length < this.maxSize) {
      this.reset(obj)
      this.pool.push(obj)
    }
  }

  /**
   * Clear pool
   */
  clear(): void {
    this.pool = []
  }

  /**
   * Get pool size
   */
  size(): number {
    return this.pool.length
  }
}

// ============================================================================
// SINGLETON
// ============================================================================

let memoryManagerInstance: MemoryManager | null = null

export function getMemoryManager(config?: Partial<MemoryConfig>): MemoryManager {
  if (!memoryManagerInstance) {
    memoryManagerInstance = new MemoryManager(config)
  }
  return memoryManagerInstance
}

export default MemoryManager
