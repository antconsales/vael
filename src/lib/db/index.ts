/**
 * VAEL - Database Layer
 *
 * Gestisce la persistenza del mondo usando SQLite.
 * Schema:
 * - world_state: stato corrente del mondo
 * - snapshots: backup periodici
 * - event_log: log degli eventi per analisi
 *
 * PRIVACY: Nessun dato utente viene salvato.
 * Solo eventi del mondo, anonimi.
 */

import Database from 'better-sqlite3'
import path from 'path'
import fs from 'fs'
import { World, WorldEvent, Snapshot, EventLog } from '../types'
import { serializeWorld, deserializeWorld } from '../engine'
import { PERSISTENCE } from '../engine/constants'
import { generateId } from '../engine/utils'

// ============================================================================
// DATABASE SETUP
// ============================================================================

const DATA_DIR = path.join(process.cwd(), 'data')
const DB_PATH = path.join(DATA_DIR, 'vael.db')
const SNAPSHOTS_DIR = path.join(DATA_DIR, 'snapshots')

let db: Database.Database | null = null

/** Inizializza il database */
export function initDatabase(): Database.Database {
  // Crea directory se non esiste
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(SNAPSHOTS_DIR)) {
    fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true })
  }

  db = new Database(DB_PATH)

  // Enable WAL mode for better performance
  db.pragma('journal_mode = WAL')

  // Create tables
  db.exec(`
    -- Stato corrente del mondo (singola riga)
    CREATE TABLE IF NOT EXISTS world_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      world_id TEXT NOT NULL,
      state_json TEXT NOT NULL,
      tick INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    -- Snapshot periodici per backup/restore
    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY,
      world_id TEXT NOT NULL,
      tick INTEGER NOT NULL,
      timestamp INTEGER NOT NULL,
      reason TEXT NOT NULL,
      file_path TEXT NOT NULL
    );

    -- Log eventi per analisi (anonimo)
    CREATE TABLE IF NOT EXISTS event_log (
      id TEXT PRIMARY KEY,
      world_id TEXT NOT NULL,
      tick INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      event_data TEXT NOT NULL,
      timestamp INTEGER NOT NULL
    );

    -- Indici per query efficienti
    CREATE INDEX IF NOT EXISTS idx_snapshots_tick ON snapshots(tick);
    CREATE INDEX IF NOT EXISTS idx_snapshots_world ON snapshots(world_id);
    CREATE INDEX IF NOT EXISTS idx_events_tick ON event_log(tick);
    CREATE INDEX IF NOT EXISTS idx_events_type ON event_log(event_type);
    CREATE INDEX IF NOT EXISTS idx_events_world ON event_log(world_id);
  `)

  return db
}

/** Ottieni istanza database (lazy init) */
export function getDatabase(): Database.Database {
  if (!db) {
    return initDatabase()
  }
  return db
}

/** Chiudi database */
export function closeDatabase(): void {
  if (db) {
    db.close()
    db = null
  }
}

// ============================================================================
// WORLD STATE
// ============================================================================

/** Salva lo stato corrente del mondo */
export function saveWorldState(world: World): void {
  const database = getDatabase()
  const json = serializeWorld(world)

  const stmt = database.prepare(`
    INSERT INTO world_state (id, world_id, state_json, tick, updated_at)
    VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      world_id = excluded.world_id,
      state_json = excluded.state_json,
      tick = excluded.tick,
      updated_at = excluded.updated_at
  `)

  stmt.run(world.worldId, json, world.time.tick, Date.now())
}

/** Carica lo stato del mondo */
export function loadWorldState(): World | null {
  const database = getDatabase()

  const row = database
    .prepare('SELECT state_json FROM world_state WHERE id = 1')
    .get() as { state_json: string } | undefined

  if (!row) return null

  try {
    return deserializeWorld(row.state_json)
  } catch (e) {
    console.error('Failed to deserialize world state:', e)
    return null
  }
}

/** Controlla se esiste un mondo salvato */
export function hasExistingWorld(): boolean {
  const database = getDatabase()
  const row = database
    .prepare('SELECT COUNT(*) as count FROM world_state')
    .get() as { count: number }
  return row.count > 0
}

// ============================================================================
// SNAPSHOTS
// ============================================================================

/** Crea uno snapshot del mondo */
export function createSnapshot(
  world: World,
  reason: 'periodic' | 'manual' | 'era_change' | 'milestone'
): Snapshot {
  const database = getDatabase()
  const id = generateId()
  const timestamp = Date.now()
  const fileName = `snapshot_${world.time.tick}_${timestamp}.json`
  const filePath = path.join(SNAPSHOTS_DIR, fileName)

  // Salva su file
  fs.writeFileSync(filePath, serializeWorld(world))

  // Registra nel database
  const stmt = database.prepare(`
    INSERT INTO snapshots (id, world_id, tick, timestamp, reason, file_path)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  stmt.run(id, world.worldId, world.time.tick, timestamp, reason, filePath)

  // Pulisci vecchi snapshot se troppi
  cleanOldSnapshots(world.worldId)

  return {
    id,
    worldId: world.worldId,
    tick: world.time.tick,
    timestamp,
    worldState: filePath, // In questo caso è il path
    reason,
  }
}

/** Carica un mondo da snapshot */
export function loadFromSnapshot(snapshotId: string): World | null {
  const database = getDatabase()

  const row = database
    .prepare('SELECT file_path FROM snapshots WHERE id = ?')
    .get(snapshotId) as { file_path: string } | undefined

  if (!row) return null

  try {
    const json = fs.readFileSync(row.file_path, 'utf-8')
    return deserializeWorld(json)
  } catch (e) {
    console.error('Failed to load snapshot:', e)
    return null
  }
}

/** Ottieni lista snapshot */
export function listSnapshots(worldId: string, limit: number = 20): Snapshot[] {
  const database = getDatabase()

  const rows = database
    .prepare(`
      SELECT id, world_id, tick, timestamp, reason, file_path
      FROM snapshots
      WHERE world_id = ?
      ORDER BY tick DESC
      LIMIT ?
    `)
    .all(worldId, limit) as {
      id: string
      world_id: string
      tick: number
      timestamp: number
      reason: string
      file_path: string
    }[]

  return rows.map(row => ({
    id: row.id,
    worldId: row.world_id,
    tick: row.tick,
    timestamp: row.timestamp,
    reason: row.reason as Snapshot['reason'],
    worldState: row.file_path,
  }))
}

/** Pulisci vecchi snapshot */
function cleanOldSnapshots(worldId: string): void {
  const database = getDatabase()

  // Trova snapshot da eliminare
  const toDelete = database
    .prepare(`
      SELECT id, file_path FROM snapshots
      WHERE world_id = ?
      ORDER BY tick DESC
      LIMIT -1 OFFSET ?
    `)
    .all(worldId, PERSISTENCE.MAX_SNAPSHOTS) as { id: string; file_path: string }[]

  for (const row of toDelete) {
    // Elimina file
    try {
      if (fs.existsSync(row.file_path)) {
        fs.unlinkSync(row.file_path)
      }
    } catch (e) {
      console.error('Failed to delete snapshot file:', e)
    }

    // Elimina record
    database.prepare('DELETE FROM snapshots WHERE id = ?').run(row.id)
  }
}

// ============================================================================
// EVENT LOG
// ============================================================================

/** Logga un evento */
export function logEvent(worldId: string, event: WorldEvent): void {
  const database = getDatabase()

  const stmt = database.prepare(`
    INSERT INTO event_log (id, world_id, tick, event_type, event_data, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  stmt.run(
    event.id,
    worldId,
    event.tick,
    event.type,
    JSON.stringify(event.data),
    event.timestamp
  )
}

/** Logga batch di eventi (più efficiente) */
export function logEventsBatch(worldId: string, events: WorldEvent[]): void {
  if (events.length === 0) return

  const database = getDatabase()

  const stmt = database.prepare(`
    INSERT INTO event_log (id, world_id, tick, event_type, event_data, timestamp)
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const insertMany = database.transaction((evts: WorldEvent[]) => {
    for (const event of evts) {
      stmt.run(
        event.id,
        worldId,
        event.tick,
        event.type,
        JSON.stringify(event.data),
        event.timestamp
      )
    }
  })

  insertMany(events)
}

/** Query eventi per tipo */
export function getEventsByType(
  worldId: string,
  eventType: string,
  limit: number = 100
): EventLog[] {
  const database = getDatabase()

  const rows = database
    .prepare(`
      SELECT id, world_id, tick, event_type, event_data, timestamp
      FROM event_log
      WHERE world_id = ? AND event_type = ?
      ORDER BY tick DESC
      LIMIT ?
    `)
    .all(worldId, eventType, limit) as {
      id: string
      world_id: string
      tick: number
      event_type: string
      event_data: string
      timestamp: number
    }[]

  return rows.map(row => ({
    id: row.id,
    worldId: row.world_id,
    tick: row.tick,
    eventType: row.event_type as EventLog['eventType'],
    eventData: row.event_data,
    timestamp: row.timestamp,
  }))
}

/** Query eventi recenti */
export function getRecentEvents(worldId: string, limit: number = 50): EventLog[] {
  const database = getDatabase()

  const rows = database
    .prepare(`
      SELECT id, world_id, tick, event_type, event_data, timestamp
      FROM event_log
      WHERE world_id = ?
      ORDER BY tick DESC
      LIMIT ?
    `)
    .all(worldId, limit) as {
      id: string
      world_id: string
      tick: number
      event_type: string
      event_data: string
      timestamp: number
    }[]

  return rows.map(row => ({
    id: row.id,
    worldId: row.world_id,
    tick: row.tick,
    eventType: row.event_type as EventLog['eventType'],
    eventData: row.event_data,
    timestamp: row.timestamp,
  }))
}

/** Conta eventi per tipo (per statistiche) */
export function countEventsByType(worldId: string): Record<string, number> {
  const database = getDatabase()

  const rows = database
    .prepare(`
      SELECT event_type, COUNT(*) as count
      FROM event_log
      WHERE world_id = ?
      GROUP BY event_type
    `)
    .all(worldId) as { event_type: string; count: number }[]

  const result: Record<string, number> = {}
  for (const row of rows) {
    result[row.event_type] = row.count
  }
  return result
}

// ============================================================================
// EXPORT DATA (per ricerca)
// ============================================================================

/** Esporta eventi in formato CSV */
export function exportEventsToCSV(worldId: string, outputPath: string): void {
  const database = getDatabase()

  const rows = database
    .prepare(`
      SELECT tick, event_type, event_data, timestamp
      FROM event_log
      WHERE world_id = ?
      ORDER BY tick ASC
    `)
    .all(worldId) as {
      tick: number
      event_type: string
      event_data: string
      timestamp: number
    }[]

  const csv = [
    'tick,event_type,event_data,timestamp',
    ...rows.map(row =>
      `${row.tick},"${row.event_type}","${row.event_data.replace(/"/g, '""')}",${row.timestamp}`
    ),
  ].join('\n')

  fs.writeFileSync(outputPath, csv)
}

/** Ottieni statistiche aggregate per range di tick */
export function getAggregatedStats(
  worldId: string,
  tickStart: number,
  tickEnd: number
): {
  births: number
  transcendences: number
  bonds: number
  userActions: number
} {
  const database = getDatabase()

  const counts = database
    .prepare(`
      SELECT event_type, COUNT(*) as count
      FROM event_log
      WHERE world_id = ? AND tick BETWEEN ? AND ?
      GROUP BY event_type
    `)
    .all(worldId, tickStart, tickEnd) as { event_type: string; count: number }[]

  const result = {
    births: 0,
    transcendences: 0,
    bonds: 0,
    userActions: 0,
  }

  for (const row of counts) {
    switch (row.event_type) {
      case 'birth':
        result.births = row.count
        break
      case 'transcendence':
        result.transcendences = row.count
        break
      case 'bond_formed':
        result.bonds = row.count
        break
      case 'user_gift':
      case 'user_stimulus':
      case 'user_spawn':
        result.userActions += row.count
        break
    }
  }

  return result
}

// ============================================================================
// HISTORY ENGINE (PR #8)
// ============================================================================

/**
 * History query options
 */
export interface HistoryQuery {
  worldId: string
  types?: string[]          // Filter by event types
  animaId?: string          // Filter by Anima (in event data)
  tickStart?: number        // Start tick
  tickEnd?: number          // End tick
  limit?: number            // Max results
  offset?: number           // Pagination offset
  search?: string           // Search in event data
}

/**
 * History entry with parsed data
 */
export interface HistoryEntry {
  id: string
  worldId: string
  tick: number
  type: string
  data: Record<string, unknown>
  timestamp: number
  // Derived fields for display
  summary: string
  importance: 'low' | 'medium' | 'high' | 'critical'
}

/**
 * Query history with flexible filters
 */
export function queryHistory(query: HistoryQuery): HistoryEntry[] {
  const database = getDatabase()

  // Build dynamic WHERE clause
  const conditions: string[] = ['world_id = ?']
  const params: (string | number)[] = [query.worldId]

  if (query.types && query.types.length > 0) {
    conditions.push(`event_type IN (${query.types.map(() => '?').join(',')})`)
    params.push(...query.types)
  }

  if (query.tickStart !== undefined) {
    conditions.push('tick >= ?')
    params.push(query.tickStart)
  }

  if (query.tickEnd !== undefined) {
    conditions.push('tick <= ?')
    params.push(query.tickEnd)
  }

  if (query.animaId) {
    conditions.push("event_data LIKE ?")
    params.push(`%${query.animaId}%`)
  }

  if (query.search) {
    conditions.push("event_data LIKE ?")
    params.push(`%${query.search}%`)
  }

  const limit = query.limit || 100
  const offset = query.offset || 0

  const sql = `
    SELECT id, world_id, tick, event_type, event_data, timestamp
    FROM event_log
    WHERE ${conditions.join(' AND ')}
    ORDER BY tick DESC
    LIMIT ? OFFSET ?
  `

  params.push(limit, offset)

  const rows = database.prepare(sql).all(...params) as {
    id: string
    world_id: string
    tick: number
    event_type: string
    event_data: string
    timestamp: number
  }[]

  return rows.map(row => parseHistoryEntry(row))
}

/**
 * Get events for a specific Anima (births, bonds, transcendence, etc)
 */
export function getAnimaHistory(worldId: string, animaId: string): HistoryEntry[] {
  return queryHistory({
    worldId,
    animaId,
    limit: 50
  })
}

/**
 * Get timeline for a tick range with summary statistics
 */
export function getTimeline(
  worldId: string,
  tickStart: number,
  tickEnd: number,
  bucketSize: number = 100
): {
  buckets: { tick: number; counts: Record<string, number> }[]
  highlights: HistoryEntry[]
} {
  const database = getDatabase()

  // Get counts per bucket
  const buckets: { tick: number; counts: Record<string, number> }[] = []

  for (let t = tickStart; t <= tickEnd; t += bucketSize) {
    const counts = database.prepare(`
      SELECT event_type, COUNT(*) as count
      FROM event_log
      WHERE world_id = ? AND tick >= ? AND tick < ?
      GROUP BY event_type
    `).all(worldId, t, t + bucketSize) as { event_type: string; count: number }[]

    const countsMap: Record<string, number> = {}
    for (const row of counts) {
      countsMap[row.event_type] = row.count
    }

    buckets.push({ tick: t, counts: countsMap })
  }

  // Get highlights (high-importance events)
  const highlights = queryHistory({
    worldId,
    tickStart,
    tickEnd,
    types: ['birth', 'transcendence', 'bond_formed', 'era_change'],
    limit: 20
  })

  return { buckets, highlights }
}

/**
 * Get total event count for a world
 */
export function getHistoryStats(worldId: string): {
  totalEvents: number
  byType: Record<string, number>
  tickRange: { min: number; max: number }
} {
  const database = getDatabase()

  const total = database.prepare(
    'SELECT COUNT(*) as count FROM event_log WHERE world_id = ?'
  ).get(worldId) as { count: number }

  const byType = countEventsByType(worldId)

  const range = database.prepare(
    'SELECT MIN(tick) as min_tick, MAX(tick) as max_tick FROM event_log WHERE world_id = ?'
  ).get(worldId) as { min_tick: number | null; max_tick: number | null }

  return {
    totalEvents: total.count,
    byType,
    tickRange: {
      min: range.min_tick ?? 0,
      max: range.max_tick ?? 0
    }
  }
}

/**
 * Parse a raw event row into a HistoryEntry with summary and importance
 */
function parseHistoryEntry(row: {
  id: string
  world_id: string
  tick: number
  event_type: string
  event_data: string
  timestamp: number
}): HistoryEntry {
  let data: Record<string, unknown> = {}
  try {
    data = JSON.parse(row.event_data)
  } catch {
    data = { raw: row.event_data }
  }

  const { summary, importance } = generateEventSummary(row.event_type, data)

  return {
    id: row.id,
    worldId: row.world_id,
    tick: row.tick,
    type: row.event_type,
    data,
    timestamp: row.timestamp,
    summary,
    importance
  }
}

/**
 * Generate a human-readable summary and importance level
 */
function generateEventSummary(
  type: string,
  data: Record<string, unknown>
): { summary: string; importance: 'low' | 'medium' | 'high' | 'critical' } {
  switch (type) {
    case 'birth':
      return {
        summary: `${data.name || 'An Anima'} was born${data.parentNames ? ` to ${data.parentNames}` : ''}`,
        importance: 'medium'
      }

    case 'transcendence':
      return {
        summary: `${data.name || 'An Anima'} transcended after ${data.age || 'unknown'} ticks`,
        importance: 'high'
      }

    case 'bond_formed':
      return {
        summary: `Bond formed between ${data.name1 || '?'} and ${data.name2 || '?'}`,
        importance: 'medium'
      }

    case 'era_change':
      return {
        summary: `New era began: ${data.newEra || 'unknown'}`,
        importance: 'critical'
      }

    case 'user_gift':
      return {
        summary: `User gave energy to ${data.animaName || 'an Anima'}`,
        importance: 'low'
      }

    case 'user_stimulus':
      return {
        summary: `User sent stimulus: ${data.stimulus || 'unknown'}`,
        importance: 'low'
      }

    case 'user_spawn':
      return {
        summary: `User spawned ${data.name || 'a new Anima'}`,
        importance: 'medium'
      }

    default:
      return {
        summary: `Event: ${type}`,
        importance: 'low'
      }
  }
}
