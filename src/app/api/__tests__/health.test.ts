/**
 * VAEL - Health API Route Tests
 *
 * Tests /api/health full/quick/metrics responses and verifies
 * all component health checks return valid shapes.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

// ============================================================================
// MOCKS
// ============================================================================

const mockSimulation = {
  world: { animae: [], resources: [], events: [] },
  isRunning: true,
  lastTickTime: Date.now(),
}

const mockSimulationStats = {
  tick: 5000,
  population: 25,
  era: 2,
  eraName: 'Awakening',
  maxGeneration: 8,
}

vi.mock('@/lib/simulation', () => ({
  getSimulation: vi.fn(() => mockSimulation),
  getSimulationStats: vi.fn(() => mockSimulationStats),
  getSimulationBackupStats: vi.fn(() => ({
    totalBackups: 15,
    lastBackupType: 'quick',
    lastBackupTime: Date.now() - 30000,
    errorCount: 0,
    backupsSinceStart: {
      memory: 2, quick: 10, hourly: 2, daily: 1, weekly: 0, emergency: 0,
    },
  })),
}))

vi.mock('@/lib/engine/MemoryPruning', () => ({
  getPruningStats: vi.fn(() => ({
    totalPruningRuns: 5,
    memoriesPruned: 100,
    eventsPruned: 50,
    relationshipsPruned: 10,
    databaseVacuums: 1,
    eventLogEntriesDeleted: 20,
  })),
  estimateWorldMemoryUsage: vi.fn(() => ({
    estimatedBytes: 10 * 1024 * 1024,
    totalAnimae: 25,
    totalMemories: 200,
    totalRelationships: 50,
  })),
}))

vi.mock('@/lib/engine/BackupSystem', () => ({
  getBackupDiskUsage: vi.fn(() => ({
    total: 50 * 1024 * 1024,
    byType: {
      quick: 20 * 1024 * 1024,
      hourly: 15 * 1024 * 1024,
      daily: 10 * 1024 * 1024,
      weekly: 5 * 1024 * 1024,
    },
  })),
}))

// ============================================================================
// HELPERS
// ============================================================================

function createRequest(query: string = ''): NextRequest {
  const url = `http://localhost:3000/api/health${query ? `?${query}` : ''}`
  return new NextRequest(url)
}

// ============================================================================
// TESTS
// ============================================================================

describe('/api/health', () => {
  let GET: (request: NextRequest) => Promise<Response>

  beforeEach(async () => {
    vi.clearAllMocks()
    mockSimulation.isRunning = true
    mockSimulation.lastTickTime = Date.now()

    // Dynamic import to pick up mocks
    const mod = await import('../health/route')
    GET = mod.GET
  })

  // --------------------------------------------------------------------------
  // Quick Health Check
  // --------------------------------------------------------------------------

  describe('quick health check (?quick)', () => {
    it('should return ok status when healthy', async () => {
      const res = await GET(createRequest('quick'))
      const json = await res.json()

      expect(res.status).toBe(200)
      expect(json.status).toBe('ok')
    })

    it('should respond with minimal payload', async () => {
      const res = await GET(createRequest('quick'))
      const json = await res.json()

      expect(Object.keys(json)).toEqual(['status'])
    })
  })

  // --------------------------------------------------------------------------
  // Full Health Check
  // --------------------------------------------------------------------------

  describe('full health check', () => {
    it('should return valid health response with all components', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      // Status may vary (CPU check can show high in tests due to short uptime)
      expect(['healthy', 'degraded', 'unhealthy']).toContain(json.status)
      expect(json.timestamp).toBeGreaterThan(0)
      expect(json.uptime).toBeGreaterThanOrEqual(0)
      expect(json.version).toBeDefined()
    })

    it('should include all required components', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const requiredComponents = [
        'memory', 'stream', 'cpu', 'eventsub',
        'disk', 'simulation', 'backup', 'pruning',
      ]

      for (const component of requiredComponents) {
        expect(json.components).toHaveProperty(component)
        expect(json.components[component]).toHaveProperty('status')
        expect(json.components[component]).toHaveProperty('message')
        expect(json.components[component]).toHaveProperty('lastCheck')
      }
    })

    it('should return valid ComponentHealth shape for each component', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      for (const [name, component] of Object.entries(json.components)) {
        const c = component as any
        expect(['healthy', 'degraded', 'unhealthy']).toContain(c.status)
        expect(typeof c.message).toBe('string')
        expect(typeof c.lastCheck).toBe('number')
      }
    })

    it('should include summary string', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      expect(typeof json.summary).toBe('string')
      // Summary may include CPU warning in test env due to short process uptime
      expect(json.summary.length).toBeGreaterThan(0)
    })

    it('should report simulation health with metrics', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const sim = json.components.simulation
      expect(sim.status).toBe('healthy')
      expect(sim.metrics).toBeDefined()
      expect(sim.metrics.tick).toBe(5000)
      expect(sim.metrics.population).toBe(25)
      expect(sim.metrics.isRunning).toBe(1)
    })

    it('should report backup health', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const backup = json.components.backup
      expect(backup.status).toBe('healthy')
      expect(backup.metrics).toBeDefined()
      expect(backup.metrics.totalBackups).toBe(15)
    })

    it('should report pruning health', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const pruning = json.components.pruning
      expect(pruning.status).toBe('healthy')
      expect(pruning.metrics).toBeDefined()
      expect(pruning.metrics.memoriesPruned).toBe(100)
    })

    it('should report memory metrics', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const memory = json.components.memory
      expect(memory.metrics).toBeDefined()
      expect(memory.metrics.heapUsedMb).toBeGreaterThan(0)
      expect(memory.metrics.heapTotalMb).toBeGreaterThan(0)
    })

    it('should report CPU metrics', async () => {
      const res = await GET(createRequest())
      const json = await res.json()

      const cpu = json.components.cpu
      // CPU status may vary in test env (short uptime inflates CPU%)
      expect(['healthy', 'degraded', 'unhealthy']).toContain(cpu.status)
      expect(cpu.metrics).toBeDefined()
      expect(typeof cpu.metrics.cpuPercent).toBe('number')
    })
  })

  // --------------------------------------------------------------------------
  // Degraded State Detection
  // --------------------------------------------------------------------------

  describe('degraded state detection', () => {
    it('should report degraded when simulation is stalled', async () => {
      mockSimulation.lastTickTime = Date.now() - 15000 // 15s ago

      const res = await GET(createRequest())
      const json = await res.json()

      expect(json.components.simulation.status).toBe('degraded')
      expect(json.components.simulation.message).toContain('stalled')
    })

    it('should report unhealthy when simulation is not running', async () => {
      mockSimulation.isRunning = false

      const res = await GET(createRequest())
      const json = await res.json()

      expect(json.components.simulation.status).toBe('unhealthy')
      expect(json.status).toBe('unhealthy')
    })

    it('should set overall status to unhealthy if any critical component is unhealthy', async () => {
      mockSimulation.isRunning = false

      const res = await GET(createRequest())
      const json = await res.json()

      expect(json.status).toBe('unhealthy')
    })
  })

  // --------------------------------------------------------------------------
  // Prometheus Metrics
  // --------------------------------------------------------------------------

  describe('prometheus metrics (?metrics)', () => {
    it('should return text/plain content type', async () => {
      const res = await GET(createRequest('metrics'))

      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toBe('text/plain')
    })

    it('should include process metrics', async () => {
      const res = await GET(createRequest('metrics'))
      const text = await res.text()

      expect(text).toContain('vael_process_uptime_seconds')
      expect(text).toContain('vael_memory_heap_used_bytes')
      expect(text).toContain('vael_memory_heap_total_bytes')
      expect(text).toContain('vael_memory_rss_bytes')
    })

    it('should include TYPE and HELP annotations', async () => {
      const res = await GET(createRequest('metrics'))
      const text = await res.text()

      expect(text).toContain('# HELP')
      expect(text).toContain('# TYPE')
      expect(text).toContain('gauge')
    })

    it('should end with newline', async () => {
      const res = await GET(createRequest('metrics'))
      const text = await res.text()

      expect(text.endsWith('\n')).toBe(true)
    })
  })
})
