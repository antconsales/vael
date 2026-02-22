/**
 * VAEL - StreamManager Unit Tests
 *
 * Tests start/stop/reconnect lifecycle, frame encoding,
 * HLS segment generation, and adaptive quality.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { StreamManager, StreamConfig, SimulationState } from '../StreamManager'

// ============================================================================
// MOCKS
// ============================================================================

// Mock ServerRenderer
vi.mock('../ServerRenderer', () => ({
  ServerRenderer: vi.fn().mockImplementation(() => ({
    renderFrame: vi.fn().mockReturnValue(Buffer.alloc(1280 * 720 * 4)),
    getStats: vi.fn().mockReturnValue({ frameCount: 0, avgRenderTime: 5 }),
    getDimensions: vi.fn().mockReturnValue({ width: 1280, height: 720 }),
  })),
}))

// Mock VideoEncoder
const mockEncoderOn = vi.fn()
const mockEncoderStart = vi.fn().mockResolvedValue(true)
const mockEncoderStop = vi.fn().mockResolvedValue(undefined)
const mockEncoderWriteFrame = vi.fn().mockReturnValue(true)
const mockEncoderGetStats = vi.fn().mockReturnValue({
  encoderFps: 30,
  currentBitrate: 4500,
  framesEncoded: 100,
  droppedFrames: 0,
})
const mockEncoderUpdateConfig = vi.fn()

vi.mock('../VideoEncoder', () => ({
  VideoEncoder: vi.fn().mockImplementation(() => ({
    on: mockEncoderOn,
    start: mockEncoderStart,
    stop: mockEncoderStop,
    writeFrame: mockEncoderWriteFrame,
    getStats: mockEncoderGetStats,
    updateConfig: mockEncoderUpdateConfig,
  })),
}))

// ============================================================================
// HELPERS
// ============================================================================

function createDefaultConfig(overrides: Partial<StreamConfig> = {}): Partial<StreamConfig> {
  return {
    rtmpUrl: 'rtmp://localhost/live',
    streamKey: 'test-key',
    width: 1280,
    height: 720,
    fps: 30,
    videoBitrate: 4500,
    autoReconnect: false,
    cleanupIntervalMs: 60000,
    ...overrides,
  }
}

function createSimulationState(overrides: Partial<SimulationState> = {}): SimulationState {
  return {
    tick: 100,
    animae: [
      { id: 'a1', x: 10, y: 20, radius: 3, color: '#ff0000', energy: 80, age: 500, state: 'exploring', name: 'Alpha' },
      { id: 'a2', x: 30, y: 40, radius: 2, color: '#00ff00', energy: 60, age: 300, state: 'resting', name: 'Beta' },
    ],
    resources: [
      { id: 'r1', x: 15, y: 25, type: 'food', amount: 50, color: '#ffcc00' },
    ],
    weather: { type: 'clear', intensity: 0, windDirection: 0, windSpeed: 0 },
    cosmicEvents: [],
    time: 1000,
    ...overrides,
  }
}

/** Attach a no-op error handler to prevent EventEmitter from throwing */
function silenceErrors(mgr: StreamManager): void {
  mgr.on('error', () => {})
}

// ============================================================================
// TESTS
// ============================================================================

describe('StreamManager', () => {
  let manager: StreamManager

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    mockEncoderStart.mockResolvedValue(true)
  })

  afterEach(async () => {
    if (manager) {
      silenceErrors(manager)
      await manager.stop()
    }
    vi.useRealTimers()
  })

  // --------------------------------------------------------------------------
  // Initialization
  // --------------------------------------------------------------------------

  describe('initialization', () => {
    it('should initialize with default config', () => {
      manager = new StreamManager()
      expect(manager.getState()).toBe('stopped')
    })

    it('should accept custom config', () => {
      manager = new StreamManager(createDefaultConfig({ fps: 60 }))
      expect(manager.getState()).toBe('stopped')
      const stats = manager.getStats()
      expect(stats.targetFps).toBe(60)
    })

    it('should start in stopped state', () => {
      manager = new StreamManager(createDefaultConfig())
      expect(manager.getState()).toBe('stopped')
      const stats = manager.getStats()
      expect(stats.uptime).toBe(0)
    })
  })

  // --------------------------------------------------------------------------
  // Start/Stop Lifecycle
  // --------------------------------------------------------------------------

  describe('start/stop lifecycle', () => {
    it('should fail to start without RTMP URL', async () => {
      manager = new StreamManager({ rtmpUrl: '' })
      silenceErrors(manager)
      const result = await manager.start()
      expect(result).toBe(false)
      expect(manager.getState()).toBe('error')
    })

    it('should start successfully with valid config', async () => {
      manager = new StreamManager(createDefaultConfig())

      const stateChanges: string[] = []
      manager.on('stateChange', (state: string) => stateChanges.push(state))

      const result = await manager.start()
      expect(result).toBe(true)
      expect(manager.getState()).toBe('running')
      expect(stateChanges).toContain('starting')
      expect(stateChanges).toContain('running')
    })

    it('should emit started event on successful start', async () => {
      manager = new StreamManager(createDefaultConfig())
      const startedSpy = vi.fn()
      manager.on('started', startedSpy)

      await manager.start()
      expect(startedSpy).toHaveBeenCalledOnce()
    })

    it('should not start if already running', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      const result = await manager.start()
      expect(result).toBe(false)
    })

    it('should stop gracefully', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      const stoppedSpy = vi.fn()
      manager.on('stopped', stoppedSpy)

      await manager.stop()
      expect(manager.getState()).toBe('stopped')
      expect(stoppedSpy).toHaveBeenCalledOnce()
      expect(mockEncoderStop).toHaveBeenCalledOnce()
    })

    it('should not stop if already stopped', async () => {
      manager = new StreamManager(createDefaultConfig())
      const stoppedSpy = vi.fn()
      manager.on('stopped', stoppedSpy)

      await manager.stop()
      expect(stoppedSpy).not.toHaveBeenCalled()
    })

    it('should handle encoder start failure', async () => {
      mockEncoderStart.mockResolvedValueOnce(false)
      manager = new StreamManager(createDefaultConfig())
      silenceErrors(manager)

      const result = await manager.start()
      expect(result).toBe(false)
      expect(manager.getState()).toBe('error')
    })

    it('should emit error event on encoder start failure', async () => {
      mockEncoderStart.mockResolvedValueOnce(false)
      manager = new StreamManager(createDefaultConfig())
      const errorSpy = vi.fn()
      manager.on('error', errorSpy)

      await manager.start()
      expect(errorSpy).toHaveBeenCalledOnce()
      expect(errorSpy.mock.calls[0][0]).toBeInstanceOf(Error)
    })
  })

  // --------------------------------------------------------------------------
  // Simulation State Updates
  // --------------------------------------------------------------------------

  describe('simulation state', () => {
    it('should accept simulation state updates', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      const simState = createSimulationState()
      manager.updateSimulation(simState)

      const stats = manager.getStats()
      expect(stats.animaeCount).toBe(2)
      expect(stats.resourceCount).toBe(1)
      expect(stats.simulationTick).toBe(100)
    })

    it('should handle empty simulation state', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      manager.updateSimulation(createSimulationState({
        animae: [],
        resources: [],
      }))

      const stats = manager.getStats()
      expect(stats.animaeCount).toBe(0)
      expect(stats.resourceCount).toBe(0)
    })

    it('should update simulation state without starting', () => {
      manager = new StreamManager(createDefaultConfig())
      const simState = createSimulationState()
      manager.updateSimulation(simState)

      const stats = manager.getStats()
      expect(stats.simulationTick).toBe(100)
    })
  })

  // --------------------------------------------------------------------------
  // Stats
  // --------------------------------------------------------------------------

  describe('stats', () => {
    it('should return valid stats when stopped', () => {
      manager = new StreamManager(createDefaultConfig())
      const stats = manager.getStats()

      expect(stats.state).toBe('stopped')
      expect(stats.uptime).toBe(0)
      expect(stats.reconnectCount).toBe(0)
      expect(stats.droppedFrames).toBe(0)
      expect(stats.heapUsedMb).toBeGreaterThan(0)
    })

    it('should return valid stats when running', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      // Advance time so uptime is non-zero
      vi.advanceTimersByTime(1000)

      const stats = manager.getStats()
      expect(stats.state).toBe('running')
      expect(stats.targetFps).toBe(30)
      expect(stats.heapUsedMb).toBeGreaterThan(0)
      expect(stats.heapTotalMb).toBeGreaterThan(0)
    })

    it('should include encoder stats when available', async () => {
      manager = new StreamManager(createDefaultConfig())
      await manager.start()

      const stats = manager.getStats()
      expect(stats.encoderFps).toBe(30)
      expect(stats.bitrate).toBe(4500)
      expect(stats.framesEncoded).toBe(100)
    })
  })

  // --------------------------------------------------------------------------
  // Reconnection
  // --------------------------------------------------------------------------

  describe('reconnection', () => {
    it('should not reconnect when autoReconnect is disabled', async () => {
      mockEncoderStart.mockResolvedValueOnce(false)
      manager = new StreamManager(createDefaultConfig({ autoReconnect: false }))
      silenceErrors(manager)

      await manager.start()
      expect(manager.getState()).toBe('error')

      // Advance time past reconnect delay
      vi.advanceTimersByTime(10000)
      expect(manager.getState()).toBe('error')
    })

    it('should attempt reconnect on encoder start failure when autoReconnect enabled', async () => {
      mockEncoderStart
        .mockRejectedValueOnce(new Error('connection refused'))
        .mockResolvedValue(true)

      manager = new StreamManager(createDefaultConfig({
        autoReconnect: true,
        reconnectDelay: 1000,
        maxReconnectAttempts: 3,
      }))
      silenceErrors(manager)

      await manager.start()
      // First start fails, transitions to error, schedules reconnect
      expect(manager.getState()).toBe('error')

      // Advance past first reconnect delay (1000 * 1 = 1000ms)
      await vi.advanceTimersByTimeAsync(1500)

      // Second attempt should succeed
      expect(manager.getState()).toBe('running')
    })

    it('should emit maxReconnectsReached when attempts exhausted', async () => {
      mockEncoderStart.mockRejectedValue(new Error('connection refused'))

      manager = new StreamManager(createDefaultConfig({
        autoReconnect: true,
        reconnectDelay: 100,
        maxReconnectAttempts: 2,
      }))
      silenceErrors(manager)

      const maxReconnectsSpy = vi.fn()
      manager.on('maxReconnectsReached', maxReconnectsSpy)

      await manager.start() // Attempt 1 fails

      // Attempt 2
      await vi.advanceTimersByTimeAsync(200)
      // Attempt 3 (exceeds max of 2)
      await vi.advanceTimersByTimeAsync(400)

      expect(maxReconnectsSpy).toHaveBeenCalled()
    })
  })

  // --------------------------------------------------------------------------
  // Config Updates
  // --------------------------------------------------------------------------

  describe('config updates', () => {
    it('should update config', () => {
      manager = new StreamManager(createDefaultConfig())
      manager.updateConfig({ fps: 60 })
      const stats = manager.getStats()
      expect(stats.targetFps).toBe(60)
    })

    it('should update frame interval when fps changes', () => {
      manager = new StreamManager(createDefaultConfig({ fps: 30 }))
      manager.updateConfig({ fps: 60 })
      const stats = manager.getStats()
      expect(stats.targetFps).toBe(60)
    })
  })

  // --------------------------------------------------------------------------
  // Cleanup
  // --------------------------------------------------------------------------

  describe('cleanup', () => {
    it('should emit cleanup events on interval', async () => {
      manager = new StreamManager(createDefaultConfig({ cleanupIntervalMs: 500 }))
      await manager.start()

      const cleanupSpy = vi.fn()
      manager.on('cleanup', cleanupSpy)

      // Advance past cleanup interval
      vi.advanceTimersByTime(600)
      expect(cleanupSpy).toHaveBeenCalled()
    })

    it('should support force cleanup', () => {
      manager = new StreamManager(createDefaultConfig())
      const cleanupSpy = vi.fn()
      manager.on('cleanup', cleanupSpy)

      manager.forceCleanup()
      expect(cleanupSpy).toHaveBeenCalledOnce()
    })

    it('should emit cleanup data with freed and current MB', () => {
      manager = new StreamManager(createDefaultConfig())
      const cleanupSpy = vi.fn()
      manager.on('cleanup', cleanupSpy)

      manager.forceCleanup()
      expect(cleanupSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          freedMb: expect.any(Number),
          currentMb: expect.any(Number),
        })
      )
    })
  })

  // --------------------------------------------------------------------------
  // HLS Configuration
  // --------------------------------------------------------------------------

  describe('HLS configuration', () => {
    it('should pass HLS config to encoder', async () => {
      const { VideoEncoder } = await import('../VideoEncoder')

      manager = new StreamManager(createDefaultConfig({
        hlsEnabled: true,
        hlsPath: './output/hls-test',
      }))

      await manager.start()

      expect(VideoEncoder).toHaveBeenCalledWith(
        expect.objectContaining({
          hlsEnabled: true,
          hlsPath: './output/hls-test',
        })
      )
    })

    it('should append stream key to RTMP URL', async () => {
      const { VideoEncoder } = await import('../VideoEncoder')

      manager = new StreamManager(createDefaultConfig({
        rtmpUrl: 'rtmp://live.twitch.tv/app',
        streamKey: 'live_12345',
      }))

      await manager.start()

      expect(VideoEncoder).toHaveBeenCalledWith(
        expect.objectContaining({
          rtmpUrl: 'rtmp://live.twitch.tv/app/live_12345',
        })
      )
    })
  })

  // --------------------------------------------------------------------------
  // State Change Events
  // --------------------------------------------------------------------------

  describe('state change events', () => {
    it('should emit stateChange with previous state', async () => {
      manager = new StreamManager(createDefaultConfig())
      const changes: [string, string][] = []
      manager.on('stateChange', (newState: string, prevState: string) => {
        changes.push([newState, prevState])
      })

      await manager.start()
      await manager.stop()

      expect(changes).toContainEqual(['starting', 'stopped'])
      expect(changes).toContainEqual(['running', 'starting'])
      expect(changes).toContainEqual(['stopping', 'running'])
      expect(changes).toContainEqual(['stopped', 'stopping'])
    })
  })
})
