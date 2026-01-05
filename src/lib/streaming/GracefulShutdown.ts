/**
 * VAEL - Graceful Shutdown Handler
 *
 * Ensures clean shutdown of all streaming components.
 * Handles SIGTERM, SIGINT, and unhandled errors gracefully.
 *
 * Shutdown sequence:
 * 1. Stop accepting new connections
 * 2. Finish encoding current frame
 * 3. Flush encoder buffer
 * 4. Close RTMP connection
 * 5. Save world state to DB
 * 6. Cleanup memory
 * 7. Exit
 */

import { EventEmitter } from 'events'

// ============================================================================
// TYPES
// ============================================================================

export interface ShutdownHandler {
  name: string
  priority: number  // Higher = runs first
  handler: () => Promise<void>
  timeout: number   // ms
}

export interface ShutdownConfig {
  timeout: number           // Total shutdown timeout
  forceKillTimeout: number  // Time before SIGKILL
  saveState: boolean        // Save world state on shutdown
}

export type ShutdownReason =
  | 'SIGTERM'
  | 'SIGINT'
  | 'UNCAUGHT_EXCEPTION'
  | 'UNHANDLED_REJECTION'
  | 'MANUAL'
  | 'MEMORY_CRITICAL'

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: ShutdownConfig = {
  timeout: 30000,       // 30 seconds total
  forceKillTimeout: 5000, // 5 seconds before force kill
  saveState: true,
}

// ============================================================================
// GRACEFUL SHUTDOWN CLASS
// ============================================================================

export class GracefulShutdown extends EventEmitter {
  private config: ShutdownConfig
  private handlers: Map<string, ShutdownHandler> = new Map()
  private isShuttingDown: boolean = false
  private shutdownPromise: Promise<void> | null = null

  constructor(config: Partial<ShutdownConfig> = {}) {
    super()
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  // ============================================================================
  // PUBLIC API
  // ============================================================================

  /**
   * Register signal handlers
   */
  register(): void {
    // Handle SIGTERM (Docker, Kubernetes, systemd)
    process.on('SIGTERM', () => {
      console.log('[GracefulShutdown] Received SIGTERM')
      this.shutdown('SIGTERM')
    })

    // Handle SIGINT (Ctrl+C)
    process.on('SIGINT', () => {
      console.log('[GracefulShutdown] Received SIGINT')
      this.shutdown('SIGINT')
    })

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      console.error('[GracefulShutdown] Uncaught exception:', error)
      this.shutdown('UNCAUGHT_EXCEPTION')
    })

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      console.error('[GracefulShutdown] Unhandled rejection:', reason)
      this.shutdown('UNHANDLED_REJECTION')
    })

    console.log('[GracefulShutdown] Signal handlers registered')
  }

  /**
   * Add a shutdown handler
   */
  addHandler(
    name: string,
    handler: () => Promise<void>,
    priority: number = 0,
    timeout: number = 5000
  ): void {
    this.handlers.set(name, { name, handler, priority, timeout })
    console.log(`[GracefulShutdown] Added handler: ${name} (priority ${priority})`)
  }

  /**
   * Remove a shutdown handler
   */
  removeHandler(name: string): void {
    this.handlers.delete(name)
  }

  /**
   * Initiate graceful shutdown
   */
  async shutdown(reason: ShutdownReason = 'MANUAL'): Promise<void> {
    // Prevent multiple shutdowns
    if (this.isShuttingDown) {
      console.log('[GracefulShutdown] Already shutting down')
      return this.shutdownPromise!
    }

    this.isShuttingDown = true
    console.log(`[GracefulShutdown] Starting shutdown (reason: ${reason})`)
    this.emit('shutdownStart', reason)

    this.shutdownPromise = this.performShutdown(reason)
    return this.shutdownPromise
  }

  /**
   * Check if shutdown is in progress
   */
  get isInProgress(): boolean {
    return this.isShuttingDown
  }

  // ============================================================================
  // PRIVATE METHODS
  // ============================================================================

  private async performShutdown(reason: ShutdownReason): Promise<void> {
    const startTime = Date.now()

    // Sort handlers by priority (higher first)
    const sortedHandlers = Array.from(this.handlers.values())
      .sort((a, b) => b.priority - a.priority)

    console.log(`[GracefulShutdown] Running ${sortedHandlers.length} handlers...`)

    // Run handlers with individual timeouts
    for (const handler of sortedHandlers) {
      const elapsed = Date.now() - startTime

      // Check if we've exceeded total timeout
      if (elapsed > this.config.timeout) {
        console.warn('[GracefulShutdown] Total timeout exceeded, skipping remaining handlers')
        break
      }

      try {
        console.log(`[GracefulShutdown] Running: ${handler.name}`)

        await Promise.race([
          handler.handler(),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Timeout')), handler.timeout)
          ),
        ])

        console.log(`[GracefulShutdown] Completed: ${handler.name}`)
      } catch (error) {
        console.error(`[GracefulShutdown] Handler ${handler.name} failed:`, error)
        // Continue with other handlers
      }
    }

    const totalTime = Date.now() - startTime
    console.log(`[GracefulShutdown] Shutdown completed in ${totalTime}ms`)

    this.emit('shutdownComplete', { reason, duration: totalTime })

    // Force exit after graceful period
    setTimeout(() => {
      console.log('[GracefulShutdown] Force exit')
      process.exit(reason === 'UNCAUGHT_EXCEPTION' || reason === 'UNHANDLED_REJECTION' ? 1 : 0)
    }, this.config.forceKillTimeout)
  }
}

// ============================================================================
// CONVENIENCE FUNCTIONS
// ============================================================================

/**
 * Setup shutdown handlers for streaming infrastructure
 */
export function setupStreamingShutdown(
  shutdown: GracefulShutdown,
  components: {
    streamManager?: { stop: () => Promise<void> }
    memoryManager?: { stop: () => void }
    simulation?: { pause: () => void; saveState: () => Promise<void> }
  }
): void {
  // Highest priority: Stop stream
  if (components.streamManager) {
    shutdown.addHandler(
      'stop-stream',
      async () => {
        console.log('[Shutdown] Stopping stream...')
        await components.streamManager!.stop()
      },
      100,
      10000 // 10 second timeout for stream stop
    )
  }

  // Save simulation state
  if (components.simulation) {
    shutdown.addHandler(
      'save-simulation',
      async () => {
        console.log('[Shutdown] Saving simulation state...')
        components.simulation!.pause()
        await components.simulation!.saveState()
      },
      90,
      5000
    )
  }

  // Stop memory manager
  if (components.memoryManager) {
    shutdown.addHandler(
      'stop-memory-manager',
      async () => {
        console.log('[Shutdown] Stopping memory manager...')
        components.memoryManager!.stop()
      },
      50,
      1000
    )
  }

  // Final cleanup
  shutdown.addHandler(
    'final-cleanup',
    async () => {
      console.log('[Shutdown] Final cleanup...')
      // Force GC if available
      if (global.gc) {
        global.gc()
      }
    },
    0,
    2000
  )
}

// ============================================================================
// SINGLETON
// ============================================================================

let shutdownInstance: GracefulShutdown | null = null

export function getGracefulShutdown(config?: Partial<ShutdownConfig>): GracefulShutdown {
  if (!shutdownInstance) {
    shutdownInstance = new GracefulShutdown(config)
  }
  return shutdownInstance
}

export default GracefulShutdown
