/**
 * VAEL - Simulation Manager
 *
 * Singleton che gestisce il loop di simulazione.
 * Mantiene il mondo in memoria e lo sincronizza con il database.
 *
 * ARCHITETTURA:
 * - Il mondo vive in memoria per performance
 * - Viene salvato su DB periodicamente
 * - Il tick loop gira indipendentemente dalle richieste HTTP
 *
 * NOTA: In produzione con Vercel/serverless, questo pattern non funziona.
 * Per deployment serverless, usare un worker esterno (es. Railway, Render)
 * o una soluzione edge come Durable Objects.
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

/** Inizializza o ottieni la simulazione */
export function getSimulation(): SimulationState {
  if (!getState()) {
    initSimulation()
  }
  return getState()!
}

/** Inizializza la simulazione */
function initSimulation(): void {
  // Evita doppia inizializzazione
  if (getState()) {
    console.log('[VAEL] Simulation already initialized')
    return
  }

  console.log('[VAEL] Initializing simulation...')

  // Init database
  initDatabase()

  // Carica mondo esistente o creane uno nuovo
  let world = loadWorldState()

  if (!world) {
    console.log('[VAEL] No existing world found, creating new one...')
    world = createWorld()
    saveWorldState(world)
    createSnapshot(world, 'manual') // Snapshot iniziale
  } else {
    console.log(`[VAEL] Loaded existing world at tick ${world.time.tick}`)
  }

  setState({
    world,
    isRunning: false,
    lastTickTime: Date.now(),
    tickCount: 0,
    pendingEvents: [],
    subscribers: new Set(),
  })

  // Avvia il loop automaticamente
  startSimulation()
}

// ============================================================================
// SIMULATION CONTROL
// ============================================================================

/** Avvia il loop di simulazione */
export function startSimulation(): void {
  const state = getState()
  if (!state) {
    initSimulation()
    return
  }

  if (state.isRunning) {
    console.log('[VAEL] Simulation already running')
    return
  }

  console.log('[VAEL] Starting simulation loop...')
  state.isRunning = true

  // Pulisci eventuale interval precedente
  const oldInterval = getInterval()
  if (oldInterval) {
    clearInterval(oldInterval)
  }

  const interval = setInterval(() => {
    performTick()
  }, TIME.TICK_INTERVAL_MS)
  setIntervalRef(interval)
}

/** Ferma il loop di simulazione */
export function stopSimulation(): void {
  const state = getState()
  if (!state || !state.isRunning) return

  console.log('[VAEL] Stopping simulation loop...')
  state.isRunning = false

  const interval = getInterval()
  if (interval) {
    clearInterval(interval)
    setIntervalRef(null)
  }

  // Salva stato finale
  saveWorldState(state.world)
}

/** Esegue un tick manuale (utile per testing) */
export function manualTick(): void {
  if (!getState()) {
    initSimulation()
  }
  performTick()
}

// ============================================================================
// TICK EXECUTION
// ============================================================================

function performTick(): void {
  const state = getState()
  if (!state) return

  const startTime = Date.now()

  // Esegui tick del mondo
  const result = worldTick(state.world)

  // Aggiorna stato
  state.world = result.world
  state.lastTickTime = startTime
  state.tickCount++
  state.pendingEvents.push(...result.events)

  // Log eventi significativi
  const significantEvents = result.events.filter(e =>
    ['birth', 'transcendence', 'bond_formed', 'era_change', 'user_gift', 'user_stimulus', 'user_spawn'].includes(e.type)
  )

  if (significantEvents.length > 0) {
    logEventsBatch(state.world.worldId, significantEvents)
  }

  // Salva su DB periodicamente
  if (state.tickCount % 10 === 0) {
    saveWorldState(state.world)
  }

  // Crea snapshot periodicamente
  if (state.world.time.tick % PERSISTENCE.SNAPSHOT_INTERVAL_TICKS === 0) {
    createSnapshot(state.world, 'periodic')
    console.log(`[VAEL] Created periodic snapshot at tick ${state.world.time.tick}`)
  }

  // Notifica subscribers
  if (state.subscribers.size > 0) {
    const snapshot = createWorldSnapshot(state.world)
    for (const callback of state.subscribers) {
      try {
        callback(snapshot)
      } catch (e) {
        console.error('[VAEL] Subscriber error:', e)
      }
    }
  }

  // Log periodico
  if (state.tickCount % 100 === 0) {
    const elapsed = Date.now() - startTime
    console.log(
      `[VAEL] Tick ${state.world.time.tick} | ` +
      `Pop: ${state.world.stats.population} | ` +
      `Gen: ${state.world.stats.maxGeneration} | ` +
      `Time: ${elapsed}ms`
    )
  }
}

// ============================================================================
// PUBLIC API
// ============================================================================

/** Ottieni snapshot corrente del mondo */
export function getWorldSnapshot() {
  const sim = getSimulation()
  return createWorldSnapshot(sim.world)
}

/** Ottieni stato completo (per debug/admin) */
export function getFullWorldState(): World {
  const sim = getSimulation()
  return sim.world
}

/** Processa un'azione utente */
export function handleUserAction(action: UserAction): WorldEvent {
  const sim = getSimulation()
  const result = processUserAction(sim.world, action)
  sim.world = result.world

  // Log l'evento
  logEventsBatch(sim.world.worldId, [result.event])

  // Salva immediatamente per azioni utente
  saveWorldState(sim.world)

  return result.event
}

/** Ottieni dettagli di un'Anima specifica */
export function getAnimaDetails(animaId: string) {
  const sim = getSimulation()
  const anima = sim.world.animae.find(a => a.id === animaId)

  if (!anima) return null

  return {
    ...anima,
    zone: getZoneForPosition(anima.position),
  }
}

/** Aggiorna un'Anima nella simulazione */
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

/** Ottieni lo stato cognitivo completo di un'Anima */
export function getAnimaCognitiveState(animaId: string) {
  const sim = getSimulation()
  const anima = sim.world.animae.find(a => a.id === animaId)

  if (!anima) return null

  const cogState = getCognitiveState(anima, sim.world.time.tick)

  // Restituisce un riepilogo leggibile dello stato cognitivo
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

/** Ottieni eventi recenti */
export function getRecentWorldEvents(limit: number = 20): WorldEvent[] {
  const sim = getSimulation()
  return sim.pendingEvents.slice(-limit)
}

/** Iscriviti agli aggiornamenti */
export function subscribeToUpdates(
  callback: (snapshot: ReturnType<typeof createWorldSnapshot>) => void
): () => void {
  const sim = getSimulation()
  sim.subscribers.add(callback)

  return () => {
    sim.subscribers.delete(callback)
  }
}

/** Ottieni statistiche della simulazione */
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
// GRACEFUL SHUTDOWN
// ============================================================================

// Handle process termination
if (typeof process !== 'undefined') {
  const shutdown = () => {
    console.log('[VAEL] Shutting down...')
    stopSimulation()
    process.exit(0)
  }

  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
}
