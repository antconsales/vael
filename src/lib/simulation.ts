/**
 * VAEL - Simulation Manager
 *
 * Singleton that manages the simulation loop.
 * Keeps the world in memory and syncs it with the database.
 *
 * ARCHITECTURE:
 * - The world lives in memory for performance
 * - Saved to DB periodically
 * - The tick loop runs independently from HTTP requests
 *
 * NOTE: In production with Vercel/serverless, this pattern doesn't work.
 * For serverless deployment, use an external worker (e.g., Railway, Render)
 * or an edge solution like Durable Objects.
 */

import { World, WorldEvent, UserAction } from './types'
import {
  createWorld,
  tick as worldTick,
  processUserAction,
  createWorldSnapshot,
  getCognitiveState,
} from './engine'
import {
  initDatabase,
  saveWorldState,
  loadWorldState,
  hasExistingWorld,
  createSnapshot,
  logEventsBatch,
} from './db'
import { TIME, PERSISTENCE } from './engine/constants'

const DEBUG_SIM = process.env.NODE_ENV === 'development'
import {
  initBackupSystem,
  tickBackup,
  recoverWorld,
  emergencyBackup,
  getBackupStats,
  type BackupStats,
} from './engine/BackupSystem'
import {
  ChunkManager,
  initChunkManager,
  getChunkManager,
} from './engine/ChunkManager'
import {
  initPruningSystem,
  tickPruning,
  getPruningStats,
  estimateWorldMemoryUsage,
  type PruningStats,
} from './engine/MemoryPruning'

// ============================================================================
// TYPES
// ============================================================================

export interface SimulationState {
  world: World
  isRunning: boolean
  lastTickTime: number
  tickCount: number
  pendingEvents: WorldEvent[]
  subscribers: Set<(snapshot: ReturnType<typeof createWorldSnapshot>) => void>
  chunkManager: ChunkManager
}

// ============================================================================
// SINGLETON (usando globalThis per persistere in dev mode)
// ============================================================================

// Estendi globalThis per TypeScript
declare global {
  // eslint-disable-next-line no-var
  var __vael_state: SimulationState | undefined
  // eslint-disable-next-line no-var
  var __vael_interval: NodeJS.Timeout | undefined
}

// Usa globalThis per persistere lo stato tra hot reloads
const getState = (): SimulationState | null => globalThis.__vael_state ?? null
const setState = (s: SimulationState) => { globalThis.__vael_state = s }
const getInterval = (): NodeJS.Timeout | null => globalThis.__vael_interval ?? null
const setIntervalRef = (i: NodeJS.Timeout | null) => { globalThis.__vael_interval = i ?? undefined }

/** Initialize or get the simulation */
export function getSimulation(): SimulationState {
  if (!getState()) {
    initSimulation()
  }
  return getState()!
}

/** Initialize the simulation */
function initSimulation(): void {
  // Avoid double initialization
  if (getState()) {
    if (DEBUG_SIM) console.log('[VAEL] Simulation already initialized')
    return
  }

  if (DEBUG_SIM) console.log('[VAEL] Initializing simulation...')

  // Init database
  initDatabase()

  // Init backup system
  initBackupSystem({
    quickSaveInterval: 100,
    hourlyIntervalMinutes: 60,
    enableCompression: true,
    onBackupComplete: (type, path) => {
      if (DEBUG_SIM) console.log(`[VAEL] Backup completed: ${type} -> ${path}`)
    },
    onBackupError: (type, error) => {
      console.error(`[VAEL] Backup error (${type}):`, error.message)
    },
  })

  // Init memory pruning system (critical for long-term stability)
  initPruningSystem({
    memoryCleanupInterval: 1000,      // Every 1000 ticks (~40 min)
    eventCleanupInterval: 500,         // Every 500 ticks (~20 min)
    databaseVacuumInterval: 10000,     // Every 10000 ticks (~7 hours)
    eventLogRetentionInterval: 5000,   // Every 5000 ticks (~3.5 hours)
    maxEventLogAge: 200000,            // Keep ~6 days of events
    verbose: false,
  })

  // Load existing world or create a new one
  let world = loadWorldState()

  if (!world) {
    if (DEBUG_SIM) console.log('[VAEL] No database world found, trying backup recovery...')

    // Try to recover from backup
    const recovered = recoverWorld()
    if (recovered) {
      if (DEBUG_SIM) console.log(`[VAEL] Recovered world from backup at tick ${recovered.tick}`)
      world = recovered.world
      saveWorldState(world) // Sincronizza con DB
    } else {
      if (DEBUG_SIM) console.log('[VAEL] No backup found, creating new world...')
      world = createWorld()
      saveWorldState(world)
      createSnapshot(world, 'manual') // Snapshot iniziale
    }
  } else {
    if (DEBUG_SIM) console.log(`[VAEL] Loaded existing world at tick ${world.time.tick}`)
  }

  // Initialize chunk manager with world seed
  const chunkManager = initChunkManager({
    worldSeed: world.time.tick || Date.now(),
    chunkSize: 20,
  })
  // Set initial tick
  chunkManager.setTick(world.time.tick)

  setState({
    world,
    isRunning: false,
    lastTickTime: Date.now(),
    tickCount: 0,
    pendingEvents: [],
    subscribers: new Set(),
    chunkManager,
  })

  // Start the loop automatically
  startSimulation()
}

// ============================================================================
// SIMULATION CONTROL
// ============================================================================

/** Start the simulation loop */
export function startSimulation(): void {
  const state = getState()
  if (!state) {
    initSimulation()
    return
  }

  if (state.isRunning) {
    if (DEBUG_SIM) console.log('[VAEL] Simulation already running')
    return
  }

  if (DEBUG_SIM) console.log('[VAEL] Starting simulation loop...')
  state.isRunning = true

  // Clean up any previous interval
  const oldInterval = getInterval()
  if (oldInterval) {
    clearInterval(oldInterval)
  }

  const interval = setInterval(() => {
    performTick()
  }, TIME.TICK_INTERVAL_MS)
  setIntervalRef(interval)
}

/** Stop the simulation loop */
export function stopSimulation(): void {
  const state = getState()
  if (!state || !state.isRunning) return

  if (DEBUG_SIM) console.log('[VAEL] Stopping simulation loop...')
  state.isRunning = false

  const interval = getInterval()
  if (interval) {
    clearInterval(interval)
    setIntervalRef(null)
  }

  // Save final state
  saveWorldState(state.world)
}

/** Execute a manual tick (useful for testing) */
export async function manualTick(): Promise<void> {
  if (!getState()) {
    initSimulation()
  }
  await performTick()
}

// ============================================================================
// TICK EXECUTION
// ============================================================================

async function performTick(): Promise<void> {
  const state = getState()
  if (!state) return

  const startTime = Date.now()

  try {
    // Execute world tick (now async for streaming integration)
    const result = await worldTick(state.world)

    // Update state
    state.world = result.world
    state.lastTickTime = startTime
    state.tickCount++
    state.pendingEvents.push(...result.events)

    // Update chunk manager tick
    state.chunkManager.setTick(state.world.time.tick)

    // Log eventi significativi
    const significantEvents = result.events.filter((e: { type: string }) =>
      ['birth', 'transcendence', 'bond_formed', 'era_change', 'user_gift', 'user_stimulus', 'user_spawn'].includes(e.type)
    )

    if (significantEvents.length > 0) {
      logEventsBatch(state.world.worldId, significantEvents)
    }

    // === MEMORY PRUNING SYSTEM ===
    // Pulisce periodicamente memoria per prevenire leaks durante live eterna
    const pruningResult = tickPruning(state.world, state.pendingEvents)
    if (pruningResult.pruned) {
      state.world = pruningResult.world
      state.pendingEvents = pruningResult.pendingEvents
    }

    // === BACKUP SYSTEM ===
    // Esegue backup automatici (memory ogni tick, altri periodici)
    await tickBackup(state.world)

    // Salva su DB periodicamente
    if (state.tickCount % 10 === 0) {
      await saveWorldState(state.world)
    }

    // Crea snapshot periodicamente
    if (state.world.time.tick % PERSISTENCE.SNAPSHOT_INTERVAL_TICKS === 0) {
      createSnapshot(state.world, 'periodic')
      if (DEBUG_SIM) console.log(`[VAEL] Created periodic snapshot at tick ${state.world.time.tick}`)
    }

    // Notifica subscribers
    if (state.subscribers.size > 0) {
      const snapshot = createWorldSnapshot(state.world)
      const failedSubscribers: ((snapshot: ReturnType<typeof createWorldSnapshot>) => void)[] = []
      for (const callback of state.subscribers) {
        try {
          callback(snapshot)
        } catch (e) {
          console.error('[VAEL] Subscriber error:', e)
          failedSubscribers.push(callback)
        }
      }
      for (const failed of failedSubscribers) {
        state.subscribers.delete(failed)
      }
    }

    // Log periodico
    if (DEBUG_SIM && state.tickCount % 100 === 0) {
      const elapsed = Date.now() - startTime
      console.log(
        `[VAEL] Tick ${state.world.time.tick} | ` +
        `Pop: ${state.world.stats.population} | ` +
        `Gen: ${state.world.stats.maxGeneration} | ` +
        `Time: ${elapsed}ms`
      )
    }

  } catch (error) {
    // === CRITICAL ERROR HANDLING ===
    // Se il tick fallisce, esegui emergency backup
    console.error('[VAEL] CRITICAL: Tick failed with error:', error)

    try {
      await emergencyBackup(state.world)
      console.warn('[VAEL] Emergency backup created after tick failure')
    } catch (backupError) {
      console.error('[VAEL] Emergency backup also failed:', backupError)
    }

    // Don't re-throw the error - the world must continue
    // The next tick might work
  }
}

// ============================================================================
// PUBLIC API
// ============================================================================

/** Get current world snapshot */
export function getWorldSnapshot() {
  const sim = getSimulation()
  return createWorldSnapshot(sim.world)
}

/** Get backup system statistics */
export function getSimulationBackupStats(): BackupStats {
  return getBackupStats()
}

/** Get full state (for debug/admin) */
export function getFullWorldState(): World {
  const sim = getSimulation()
  return sim.world
}

/** Process a user action */
export function handleUserAction(action: UserAction): WorldEvent {
  const sim = getSimulation()
  const result = processUserAction(sim.world, action)
  sim.world = result.world

  // Log the event
  logEventsBatch(sim.world.worldId, [result.event])

  // Save immediately for user actions
  saveWorldState(sim.world)

  return result.event
}

/** Get details of a specific Anima */
export function getAnimaDetails(animaId: string) {
  const sim = getSimulation()
  const anima = sim.world.animae.find(a => a.id === animaId)

  if (!anima) return null

  return {
    ...anima,
    zone: getZoneForPosition(anima.position),
  }
}

/** Update an Anima in the simulation */
export function updateAnima(updatedAnima: import('./types').Anima): void {
  const sim = getSimulation()
  const index = sim.world.animae.findIndex(a => a.id === updatedAnima.id)

  if (index !== -1) {
    sim.world.animae[index] = updatedAnima
  }
}

function getZoneForPosition(pos: { x: number; y: number }): string {
  const { x, y } = pos
  const w = 80, h = 60 // WORLD dimensions

  if (x >= w * 0.1 && x <= w * 0.35 && y >= h * 0.35 && y <= h * 0.65) return 'nexus'
  if (x >= w * 0.55 && x <= w * 0.85 && y >= h * 0.3 && y <= h * 0.55) return 'grove'
  if (x >= w * 0.25 && x <= w * 0.75 && y >= h * 0.65 && y <= h * 0.9) return 'depths'
  if (x >= w * 0.3 && x <= w * 0.7 && y >= h * 0.05 && y <= h * 0.3) return 'peaks'
  return 'void'
}

/** Get the complete cognitive state of an Anima */
export function getAnimaCognitiveState(animaId: string) {
  const sim = getSimulation()
  const anima = sim.world.animae.find(a => a.id === animaId)

  if (!anima) return null

  const cogState = getCognitiveState(anima, sim.world.time.tick)

  // Returns a readable summary of the cognitive state
  return {
    consciousness: {
      awarenessLevel: cogState.consciousness.awarenessLevel,
      attentionType: cogState.consciousness.attention.type,
      attentionIntensity: cogState.consciousness.attention.intensity,
      selfEsteem: cogState.consciousness.selfModel.selfEsteem,
      metacognitionRate: cogState.consciousness.metacognitionRate,
    },
    curiosity: {
      curiosityLevel: cogState.curiosity.curiosityLevel,
      boredom: cogState.curiosity.boredom,
      intrinsicReward: cogState.curiosity.intrinsicReward,
      exploredZones: cogState.curiosity.exploredZones.size,
    },
    language: {
      vocabularySize: cogState.language.glyphRoles.size,
      grammarComplexity: cogState.language.grammarRules.length,
      phrasesCreated: cogState.language.stats.phrasesCreated,
      communicationSuccess: cogState.language.stats.communicationSuccessRate,
    },
    dreams: {
      sleepPhase: cogState.dreams.sleepPhase,
      totalConsolidations: cogState.dreams.stats.totalConsolidations,
      insightsGenerated: cogState.dreams.stats.insightsGenerated,
      sleepQuality: cogState.dreams.sleepQuality,
    },
    theoryOfMind: {
      modelsCount: cogState.theoryOfMind.mentalModels.size,
      pendingPredictions: cogState.theoryOfMind.pendingPredictions.length,
      predictionAccuracy: cogState.theoryOfMind.stats.predictionAccuracy,
      mentalizingCapacity: cogState.theoryOfMind.mentalizingCapacity,
    },
  }
}

/** Get recent events */
export function getRecentWorldEvents(limit: number = 20): WorldEvent[] {
  const sim = getSimulation()
  return sim.pendingEvents.slice(-limit)
}

/** Subscribe to updates */
export function subscribeToUpdates(
  callback: (snapshot: ReturnType<typeof createWorldSnapshot>) => void
): () => void {
  const sim = getSimulation()
  sim.subscribers.add(callback)

  return () => {
    sim.subscribers.delete(callback)
  }
}

/** Get simulation statistics */
export function getSimulationStats() {
  const sim = getSimulation()

  return {
    tick: sim.world.time.tick,
    era: sim.world.time.era,
    eraName: sim.world.time.eraName,
    cycle: sim.world.time.cycle,
    season: sim.world.time.season,
    population: sim.world.stats.population,
    maxGeneration: sim.world.stats.maxGeneration,
    averageEnergy: sim.world.stats.averageEnergy,
    averageAge: sim.world.stats.averageAge,
    totalBirths: sim.world.stats.totalBirths,
    totalTranscendences: sim.world.stats.totalTranscendences,
    isRunning: sim.isRunning,
    uptime: Date.now() - sim.world.createdAt,
  }
}

// ============================================================================
// CHUNK SYSTEM
// ============================================================================

/** Get the chunk manager instance */
export function getSimulationChunkManager(): ChunkManager {
  const sim = getSimulation()
  return sim.chunkManager
}

/** Update chunk visibility based on camera position */
export function updateChunkVisibility(
  cameraX: number,
  cameraY: number,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number = 1
): void {
  const sim = getSimulation()
  sim.chunkManager.updateVisibility(cameraX, cameraY, viewportWidth, viewportHeight, zoom)
}

/** Get chunk statistics */
export function getChunkStats() {
  const sim = getSimulation()
  return sim.chunkManager.getStats()
}

// ============================================================================
// GRACEFUL SHUTDOWN
// ============================================================================

// Handle process termination
if (typeof process !== 'undefined') {
  const shutdown = () => {
    if (DEBUG_SIM) console.log('[VAEL] Shutting down...')
    stopSimulation()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
