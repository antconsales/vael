/**
 * VAEL - Memory Pruning System
 *
 * Sistema automatico per prevenire memory leaks durante la live eterna.
 * Pulisce periodicamente:
 * - Memories vecchie delle Animae
 * - Eventi pendenti accumulati
 * - Cache cognitive
 * - Relationships morte
 * - Eventi database vecchi
 *
 * CRITICO per stabilità a lungo termine (mesi/anni di uptime)
 */

import type { World, Anima, WorldEvent } from '../types'
import { LIMITS } from './constants'
import { getDatabase } from '../db'

// ============================================================================
// CONFIGURAZIONE
// ============================================================================

export interface PruningConfig {
  /** Intervallo pruning memorie Animae (in ticks) */
  memoryCleanupInterval: number
  /** Intervallo pruning eventi pendenti (in ticks) */
  eventCleanupInterval: number
  /** Intervallo vacuum database (in ticks) */
  databaseVacuumInterval: number
  /** Intervallo retention eventi log (in ticks) */
  eventLogRetentionInterval: number
  /** Età massima eventi nel log (in ticks) */
  maxEventLogAge: number
  /** Abilita log verbose */
  verbose: boolean
}

export const DEFAULT_PRUNING_CONFIG: PruningConfig = {
  memoryCleanupInterval: LIMITS.PRUNING_INTERVALS.MEMORY_CLEANUP,
  eventCleanupInterval: LIMITS.PRUNING_INTERVALS.EVENT_CLEANUP,
  databaseVacuumInterval: LIMITS.PRUNING_INTERVALS.DATABASE_VACUUM,
  eventLogRetentionInterval: 5000, // Ogni 5000 ticks
  maxEventLogAge: 100000, // ~3 giorni di ticks
  verbose: false,
}

// ============================================================================
// STATO INTERNO
// ============================================================================

interface PruningState {
  config: PruningConfig
  lastMemoryCleanup: number
  lastEventCleanup: number
  lastDatabaseVacuum: number
  lastEventLogRetention: number
  stats: PruningStats
}

export interface PruningStats {
  totalPruningRuns: number
  memoriesPruned: number
  eventsPruned: number
  relationshipsPruned: number
  databaseVacuums: number
  eventLogEntriesDeleted: number
  lastPruningTime: number | null
}

let state: PruningState = {
  config: DEFAULT_PRUNING_CONFIG,
  lastMemoryCleanup: 0,
  lastEventCleanup: 0,
  lastDatabaseVacuum: 0,
  lastEventLogRetention: 0,
  stats: createEmptyStats(),
}

function createEmptyStats(): PruningStats {
  return {
    totalPruningRuns: 0,
    memoriesPruned: 0,
    eventsPruned: 0,
    relationshipsPruned: 0,
    databaseVacuums: 0,
    eventLogEntriesDeleted: 0,
    lastPruningTime: null,
  }
}

// ============================================================================
// INIZIALIZZAZIONE
// ============================================================================

export function initPruningSystem(config: Partial<PruningConfig> = {}): void {
  state.config = { ...DEFAULT_PRUNING_CONFIG, ...config }
  state.stats = createEmptyStats()
  console.log('[MemoryPruning] System initialized')
}

// ============================================================================
// PRUNING FUNCTIONS
// ============================================================================

/**
 * Pulisce le memorie vecchie di tutte le Animae.
 * Mantiene solo le memorie più recenti e importanti.
 */
export function pruneAnimaMemories(animae: Anima[], currentTick: number): {
  animae: Anima[]
  prunedCount: number
} {
  let totalPruned = 0
  const maxMemories = LIMITS.ANIMA.MAX_MEMORIES
  const maxAge = LIMITS.ANIMA.MEMORY_PRUNE_AGE

  const updatedAnimae = animae.map(anima => {
    if (!anima.memories || anima.memories.length <= maxMemories) {
      return anima
    }

    // Filtra memorie vecchissime
    let memories = anima.memories.filter(m => {
      const age = currentTick - m.tick
      return age < maxAge
    })

    // Se ancora troppe, tieni solo le più recenti e le più emotive
    if (memories.length > maxMemories) {
      // Ordina per importanza (emotionalWeight) e recenza
      memories.sort((a, b) => {
        const aScore = (a.intensity || 0.5) + (1 - (currentTick - a.tick) / maxAge)
        const bScore = (b.intensity || 0.5) + (1 - (currentTick - b.tick) / maxAge)
        return bScore - aScore
      })

      const beforeCount = memories.length
      memories = memories.slice(0, maxMemories)
      totalPruned += beforeCount - memories.length
    }

    return { ...anima, memories }
  })

  return { animae: updatedAnimae, prunedCount: totalPruned }
}

/**
 * Pulisce le relationships con Animae morte/trascese.
 */
export function pruneDeadRelationships(animae: Anima[]): {
  animae: Anima[]
  prunedCount: number
} {
  // Crea set di ID viventi
  const livingIds = new Set(
    animae
      .filter(a => a.transcendedAtTick === null)
      .map(a => a.id)
  )

  let totalPruned = 0

  const updatedAnimae = animae.map(anima => {
    if (!anima.relationships || anima.relationships.length === 0) {
      return anima
    }

    const beforeCount = anima.relationships.length

    // Mantieni solo relazioni con Animae ancora vive
    const relationships = anima.relationships.filter(r =>
      livingIds.has(r.targetId)
    )

    // Limita anche il numero massimo
    const maxRelationships = LIMITS.ANIMA.MAX_RELATIONSHIPS
    const finalRelationships = relationships.length > maxRelationships
      ? relationships
          .sort((a, b) => (b.strength || 0) - (a.strength || 0))
          .slice(0, maxRelationships)
      : relationships

    totalPruned += beforeCount - finalRelationships.length

    return { ...anima, relationships: finalRelationships }
  })

  return { animae: updatedAnimae, prunedCount: totalPruned }
}

/**
 * Limita la dimensione del vocabulary per Anima.
 */
export function pruneVocabulary(animae: Anima[]): Anima[] {
  const maxGlyphs = LIMITS.ANIMA.MAX_GLYPHS

  return animae.map(anima => {
    if (!anima.vocabulary || (anima.vocabulary.known?.length || 0) <= maxGlyphs) {
      return anima
    }

    // Tieni i glifi più condivisi
    const glyphs = [...(anima.vocabulary.known || [])]
      .sort((a, b) => (b.shareCount || 0) - (a.shareCount || 0))
      .slice(0, maxGlyphs)

    return {
      ...anima,
      vocabulary: {
        ...anima.vocabulary,
        known: glyphs,
      },
    }
  })
}

/**
 * Limita la dimensione delle Q-table per Anima.
 * Tiene gli stati con il valore Q massimo più alto (più appresi).
 */
export function pruneQTables(animae: Anima[]): Anima[] {
  const maxStates = LIMITS.ANIMA.MAX_QTABLE_STATES

  return animae.map(anima => {
    const qBrain = anima.brain?.qBrain
    if (!qBrain?.qTable) return anima

    const entries = Object.entries(qBrain.qTable)
    if (entries.length <= maxStates) return anima

    // Tieni gli stati con il valore Q massimo più alto
    const sorted = entries
      .map(([key, values]) => ({
        key,
        values,
        maxQ: Math.max(...Object.values(values)),
      }))
      .sort((a, b) => b.maxQ - a.maxQ)
      .slice(0, maxStates)

    const prunedTable: Record<string, Record<string, number>> = {}
    for (const entry of sorted) {
      prunedTable[entry.key] = entry.values
    }

    return {
      ...anima,
      brain: {
        ...anima.brain,
        qBrain: { ...qBrain, qTable: prunedTable },
      },
    }
  })
}

/**
 * Pulisce eventi pendenti vecchi.
 */
export function prunePendingEvents(
  events: WorldEvent[],
  maxEvents: number = LIMITS.WORLD.MAX_PENDING_EVENTS
): {
  events: WorldEvent[]
  prunedCount: number
} {
  if (events.length <= maxEvents) {
    return { events, prunedCount: 0 }
  }

  // Mantieni solo gli eventi più recenti
  const sortedEvents = [...events].sort((a, b) => b.tick - a.tick)
  const prunedEvents = sortedEvents.slice(0, maxEvents)

  return {
    events: prunedEvents,
    prunedCount: events.length - maxEvents,
  }
}

/**
 * Esegue VACUUM sul database SQLite per compattare.
 */
export function vacuumDatabase(): boolean {
  try {
    const db = getDatabase()
    db.exec('VACUUM')
    state.stats.databaseVacuums++

    if (state.config.verbose) {
      console.log('[MemoryPruning] Database VACUUM completed')
    }

    return true
  } catch (error) {
    console.error('[MemoryPruning] Database VACUUM failed:', error)
    return false
  }
}

/**
 * Elimina eventi vecchi dal log database.
 */
export function pruneEventLog(worldId: string, maxAgeTicks: number): number {
  try {
    const db = getDatabase()

    // Calcola tick soglia
    const result = db.prepare(
      'SELECT MAX(tick) as maxTick FROM event_log WHERE world_id = ?'
    ).get(worldId) as { maxTick: number | null }

    if (!result || result.maxTick === null) return 0

    const thresholdTick = result.maxTick - maxAgeTicks

    // Elimina eventi vecchi (ma mantieni eventi importanti)
    const deleteResult = db.prepare(`
      DELETE FROM event_log
      WHERE world_id = ?
      AND tick < ?
      AND event_type NOT IN ('era_change', 'user_spawn')
    `).run(worldId, thresholdTick)

    const deletedCount = deleteResult.changes
    state.stats.eventLogEntriesDeleted += deletedCount

    if (state.config.verbose && deletedCount > 0) {
      console.log(`[MemoryPruning] Deleted ${deletedCount} old event log entries`)
    }

    return deletedCount
  } catch (error) {
    console.error('[MemoryPruning] Event log pruning failed:', error)
    return 0
  }
}

/**
 * Rimuove Animae trascese molto vecchie dal mondo (mantiene solo statistiche).
 */
export function pruneOldTranscended(
  animae: Anima[],
  currentTick: number,
  maxAgeAfterTranscendence: number = 50000
): {
  animae: Anima[]
  prunedCount: number
} {
  const beforeCount = animae.length

  // Mantieni vive + trascese recentemente
  const prunedAnimae = animae.filter(anima => {
    if (anima.transcendedAtTick === null) return true
    const ticksSinceTranscendence = currentTick - anima.transcendedAtTick
    return ticksSinceTranscendence < maxAgeAfterTranscendence
  })

  return {
    animae: prunedAnimae,
    prunedCount: beforeCount - prunedAnimae.length,
  }
}

// ============================================================================
// MAIN TICK INTEGRATION
// ============================================================================

/**
 * Esegue pruning periodico durante il tick.
 * Chiamato dalla simulazione ogni tick.
 */
export function tickPruning(
  world: World,
  pendingEvents: WorldEvent[]
): {
  world: World
  pendingEvents: WorldEvent[]
  pruned: boolean
} {
  const currentTick = world.time.tick
  let worldModified = false
  let updatedWorld = world
  let updatedEvents = pendingEvents

  // Memory cleanup (ogni 1000 ticks)
  if (currentTick - state.lastMemoryCleanup >= state.config.memoryCleanupInterval) {
    state.lastMemoryCleanup = currentTick

    // 1. Prune memorie
    const memoryResult = pruneAnimaMemories(updatedWorld.animae, currentTick)
    state.stats.memoriesPruned += memoryResult.prunedCount

    // 2. Prune relationships morte
    const relResult = pruneDeadRelationships(memoryResult.animae)
    state.stats.relationshipsPruned += relResult.prunedCount

    // 3. Prune vocabulary
    const vocabAnimae = pruneVocabulary(relResult.animae)

    // 4. Prune Q-tables troppo grandi
    const qPrunedAnimae = pruneQTables(vocabAnimae)

    // 5. Prune trascese vecchie
    const transcendedResult = pruneOldTranscended(qPrunedAnimae, currentTick)

    updatedWorld = {
      ...updatedWorld,
      animae: transcendedResult.animae,
    }
    worldModified = true

    if (state.config.verbose) {
      console.log(
        `[MemoryPruning] Tick ${currentTick}: ` +
        `memories=${memoryResult.prunedCount}, ` +
        `relationships=${relResult.prunedCount}, ` +
        `transcended=${transcendedResult.prunedCount}`
      )
    }
  }

  // Event cleanup (ogni 500 ticks)
  if (currentTick - state.lastEventCleanup >= state.config.eventCleanupInterval) {
    state.lastEventCleanup = currentTick

    const eventResult = prunePendingEvents(updatedEvents)
    state.stats.eventsPruned += eventResult.prunedCount
    updatedEvents = eventResult.events
  }

  // Database vacuum (ogni 10000 ticks)
  if (currentTick - state.lastDatabaseVacuum >= state.config.databaseVacuumInterval) {
    state.lastDatabaseVacuum = currentTick
    vacuumDatabase()
  }

  // Event log retention (ogni 5000 ticks)
  if (currentTick - state.lastEventLogRetention >= state.config.eventLogRetentionInterval) {
    state.lastEventLogRetention = currentTick
    pruneEventLog(updatedWorld.worldId, state.config.maxEventLogAge)
  }

  if (worldModified) {
    state.stats.totalPruningRuns++
    state.stats.lastPruningTime = Date.now()
  }

  return {
    world: updatedWorld,
    pendingEvents: updatedEvents,
    pruned: worldModified,
  }
}

// ============================================================================
// STATS & DEBUG
// ============================================================================

export function getPruningStats(): PruningStats {
  return { ...state.stats }
}

export function resetPruningStats(): void {
  state.stats = createEmptyStats()
}

/**
 * Ottieni stima memoria usata dal mondo.
 */
export function estimateWorldMemoryUsage(world: World): {
  totalAnimae: number
  totalMemories: number
  totalRelationships: number
  estimatedBytes: number
} {
  let totalMemories = 0
  let totalRelationships = 0

  for (const anima of world.animae) {
    totalMemories += anima.memories?.length || 0
    totalRelationships += anima.relationships?.length || 0
  }

  // Stima approssimativa: 1KB per Anima base + 100B per memoria + 50B per relazione
  const estimatedBytes =
    world.animae.length * 1024 +
    totalMemories * 100 +
    totalRelationships * 50 +
    (world.resources?.length || 0) * 200 +
    (world.weather?.length || 0) * 100

  return {
    totalAnimae: world.animae.length,
    totalMemories,
    totalRelationships,
    estimatedBytes,
  }
}
