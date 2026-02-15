/**
 * VAEL - Robust Backup System (Server-Side)
 *
 * Sistema di backup a 5 livelli per garantire che il mondo non vada mai perso:
 * 1. In-Memory snapshot (ogni tick)
 * 2. Quick save (ogni 100 tick) - su file
 * 3. Hourly backup (ogni ora) - su file con compressione
 * 4. Daily backup (una volta al giorno) - su file con compressione
 * 5. Weekly archive (una volta a settimana) - su file con compressione
 *
 * Include:
 * - Automatic crash recovery
 * - State validation
 * - Gzip compression per backup di grandi dimensioni
 * - Transaction-safe writes (atomic rename)
 * - Works on server (Node.js) - NO localStorage!
 */

import type { World } from '../types'
import fs from 'fs'
import { promises as fsp } from 'fs'
import path from 'path'
import zlib from 'zlib'
import { promisify } from 'util'

const gzipAsync = promisify(zlib.gzip)
const gunzipAsync = promisify(zlib.gunzip)

// ============================================================================
// CONFIGURAZIONE
// ============================================================================

export interface BackupConfig {
  /** Directory base per backup (default: ./data/backups) */
  backupDir: string
  /** Tick interval per quick save (default: 100) */
  quickSaveInterval: number
  /** Minuti tra backup orari (default: 60) */
  hourlyIntervalMinutes: number
  /** Ore tra backup giornalieri (default: 24) */
  dailyIntervalHours: number
  /** Giorni tra archive settimanali (default: 7) */
  weeklyIntervalDays: number
  /** Numero max backup orari da tenere (default: 24) */
  maxHourlyBackups: number
  /** Numero max backup giornalieri (default: 7) */
  maxDailyBackups: number
  /** Numero max archive settimanali (default: 4) */
  maxWeeklyArchives: number
  /** Numero max quick saves da tenere (default: 5) */
  maxQuickSaves: number
  /** Abilita compressione gzip (default: true) */
  enableCompression: boolean
  /** Abilita validazione stato (default: true) */
  enableValidation: boolean
  /** Callback per notifiche (opzionale) */
  onBackupComplete?: (type: BackupType, path: string) => void
  /** Callback per errori (opzionale) */
  onBackupError?: (type: BackupType, error: Error) => void
}

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  backupDir: './data/backups',
  quickSaveInterval: 100,
  hourlyIntervalMinutes: 60,
  dailyIntervalHours: 24,
  weeklyIntervalDays: 7,
  maxHourlyBackups: 24,
  maxDailyBackups: 7,
  maxWeeklyArchives: 4,
  maxQuickSaves: 5,
  enableCompression: true,
  enableValidation: true,
}

export type BackupType = 'memory' | 'quick' | 'hourly' | 'daily' | 'weekly' | 'emergency'

// ============================================================================
// STATO INTERNO
// ============================================================================

interface BackupState {
  config: BackupConfig
  lastMemorySnapshot: WorldSnapshot | null
  lastQuickSaveTick: number
  lastHourlyTime: number
  lastDailyTime: number
  lastWeeklyTime: number
  isInitialized: boolean
  stats: BackupStats
}

interface WorldSnapshot {
  world: World
  tick: number
  timestamp: number
  checksum: string
  version: string
}

export interface BackupStats {
  totalBackups: number
  lastBackupTime: number | null
  lastBackupType: BackupType | null
  backupsSinceStart: {
    memory: number
    quick: number
    hourly: number
    daily: number
    weekly: number
    emergency: number
  }
  errorCount: number
  lastErrorTime: number | null
  lastErrorMessage: string | null
}

const VERSION = '2.0.0' // Updated for server-side

let state: BackupState = {
  config: DEFAULT_BACKUP_CONFIG,
  lastMemorySnapshot: null,
  lastQuickSaveTick: 0,
  lastHourlyTime: 0,
  lastDailyTime: 0,
  lastWeeklyTime: 0,
  isInitialized: false,
  stats: createEmptyStats(),
}

function createEmptyStats(): BackupStats {
  return {
    totalBackups: 0,
    lastBackupTime: null,
    lastBackupType: null,
    backupsSinceStart: {
      memory: 0,
      quick: 0,
      hourly: 0,
      daily: 0,
      weekly: 0,
      emergency: 0,
    },
    errorCount: 0,
    lastErrorTime: null,
    lastErrorMessage: null,
  }
}

// ============================================================================
// FILE SYSTEM HELPERS
// ============================================================================

function ensureBackupDirs(): void {
  const dirs = [
    state.config.backupDir,
    path.join(state.config.backupDir, 'quick'),
    path.join(state.config.backupDir, 'hourly'),
    path.join(state.config.backupDir, 'daily'),
    path.join(state.config.backupDir, 'weekly'),
    path.join(state.config.backupDir, 'emergency'),
  ]

  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

async function atomicWriteFile(filePath: string, data: string | Buffer): Promise<void> {
  const tempPath = `${filePath}.tmp`
  await fsp.writeFile(tempPath, data)
  await fsp.rename(tempPath, filePath)
}

async function compressData(data: string): Promise<Buffer> {
  return gzipAsync(data, { level: 6 }) as Promise<Buffer>
}

async function decompressData(data: Buffer): Promise<string> {
  const result = await gunzipAsync(data)
  return result.toString('utf-8')
}

// Sync versions for emergency/init operations only
function compressDataSync(data: string): Buffer {
  return zlib.gzipSync(data, { level: 6 })
}

function decompressDataSync(data: Buffer): string {
  return zlib.gunzipSync(data).toString('utf-8')
}

function getBackupPath(type: BackupType, timestamp: string): string {
  const ext = state.config.enableCompression ? '.json.gz' : '.json'
  return path.join(state.config.backupDir, type, `${type}_${timestamp}${ext}`)
}

// ============================================================================
// INIZIALIZZAZIONE
// ============================================================================

/**
 * Inizializza il sistema di backup.
 */
export function initBackupSystem(config: Partial<BackupConfig> = {}): void {
  state.config = { ...DEFAULT_BACKUP_CONFIG, ...config }
  state.isInitialized = true
  state.lastQuickSaveTick = -state.config.quickSaveInterval
  state.lastHourlyTime = Date.now()
  state.lastDailyTime = Date.now()
  state.lastWeeklyTime = Date.now()

  // Crea directory backup
  ensureBackupDirs()

  console.log('[BackupSystem] Initialized (server-side) with config:', {
    backupDir: state.config.backupDir,
    quickSaveInterval: state.config.quickSaveInterval,
    hourlyInterval: state.config.hourlyIntervalMinutes,
    compression: state.config.enableCompression,
  })
}

/**
 * Controlla se il sistema è inizializzato.
 */
export function isBackupSystemReady(): boolean {
  return state.isInitialized
}

// ============================================================================
// BACKUP OPERATIONS
// ============================================================================

/**
 * Esegue backup in-memory (ogni tick).
 * Questo è il livello più veloce e sempre disponibile.
 */
export function memorySnapshot(world: World): void {
  if (!state.isInitialized) return

  try {
    // Deep clone only every 10 ticks to reduce structuredClone overhead
    const needsDeepClone = !state.lastMemorySnapshot || (world.time.tick % 10 === 0)

    const snapshot: WorldSnapshot = {
      world: needsDeepClone ? structuredClone(world) : state.lastMemorySnapshot!.world,
      tick: world.time.tick,
      timestamp: Date.now(),
      checksum: calculateChecksum(world),
      version: VERSION,
    }

    state.lastMemorySnapshot = snapshot
    state.stats.backupsSinceStart.memory++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'memory'

  } catch (error) {
    handleBackupError('memory', error as Error)
  }
}

/**
 * Esegue quick save su file (ogni N tick).
 */
export async function quickSave(world: World, force = false): Promise<boolean> {
  if (!state.isInitialized) return false

  const tickDiff = world.time.tick - state.lastQuickSaveTick
  if (!force && tickDiff < state.config.quickSaveInterval) {
    return false
  }

  try {
    // Valida stato prima di salvare
    if (state.config.enableValidation && !validateWorldState(world)) {
      console.warn('[BackupSystem] World validation failed, skipping quick save')
      return false
    }

    const snapshot: WorldSnapshot = {
      world: structuredClone(world),
      tick: world.time.tick,
      timestamp: Date.now(),
      checksum: calculateChecksum(world),
      version: VERSION,
    }

    const timestamp = `${world.time.tick}_${Date.now()}`
    const filePath = getBackupPath('quick', timestamp)

    const jsonData = JSON.stringify(snapshot)
    const data = state.config.enableCompression ? await compressData(jsonData) : jsonData

    await atomicWriteFile(filePath, data)

    // Cleanup vecchi quick saves
    cleanupOldBackups('quick', state.config.maxQuickSaves)

    state.lastQuickSaveTick = world.time.tick
    state.stats.backupsSinceStart.quick++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'quick'

    state.config.onBackupComplete?.('quick', filePath)

    return true

  } catch (error) {
    handleBackupError('quick', error as Error)
    return false
  }
}

/**
 * Esegue backup orario su file.
 */
export async function hourlyBackup(world: World, force = false): Promise<boolean> {
  if (!state.isInitialized) return false

  const timeDiff = Date.now() - state.lastHourlyTime
  const intervalMs = state.config.hourlyIntervalMinutes * 60 * 1000
  if (!force && timeDiff < intervalMs) {
    return false
  }

  try {
    const snapshot = createSnapshot(world)
    const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0]
    const filePath = getBackupPath('hourly', timestamp)

    const jsonData = JSON.stringify(snapshot)
    const data = state.config.enableCompression ? await compressData(jsonData) : jsonData

    await atomicWriteFile(filePath, data)

    // Cleanup vecchi backup
    cleanupOldBackups('hourly', state.config.maxHourlyBackups)

    state.lastHourlyTime = Date.now()
    state.stats.backupsSinceStart.hourly++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'hourly'

    console.log(`[BackupSystem] Hourly backup completed: ${filePath}`)
    state.config.onBackupComplete?.('hourly', filePath)

    return true

  } catch (error) {
    handleBackupError('hourly', error as Error)
    return false
  }
}

/**
 * Esegue backup giornaliero su file.
 */
export async function dailyBackup(world: World, force = false): Promise<boolean> {
  if (!state.isInitialized) return false

  const timeDiff = Date.now() - state.lastDailyTime
  const intervalMs = state.config.dailyIntervalHours * 60 * 60 * 1000
  if (!force && timeDiff < intervalMs) {
    return false
  }

  try {
    const snapshot = createSnapshot(world)
    const date = new Date().toISOString().split('T')[0]
    const filePath = getBackupPath('daily', date)

    const jsonData = JSON.stringify(snapshot)
    const data = state.config.enableCompression ? await compressData(jsonData) : jsonData

    await atomicWriteFile(filePath, data)

    cleanupOldBackups('daily', state.config.maxDailyBackups)

    state.lastDailyTime = Date.now()
    state.stats.backupsSinceStart.daily++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'daily'

    console.log(`[BackupSystem] Daily backup completed: ${filePath}`)
    state.config.onBackupComplete?.('daily', filePath)

    return true

  } catch (error) {
    handleBackupError('daily', error as Error)
    return false
  }
}

/**
 * Esegue archive settimanale su file.
 */
export async function weeklyArchive(world: World, force = false): Promise<boolean> {
  if (!state.isInitialized) return false

  const timeDiff = Date.now() - state.lastWeeklyTime
  const intervalMs = state.config.weeklyIntervalDays * 24 * 60 * 60 * 1000
  if (!force && timeDiff < intervalMs) {
    return false
  }

  try {
    const snapshot = createSnapshot(world)
    const date = new Date().toISOString().split('T')[0]
    const filePath = getBackupPath('weekly', date)

    const jsonData = JSON.stringify(snapshot)
    const data = state.config.enableCompression ? await compressData(jsonData) : jsonData

    await atomicWriteFile(filePath, data)

    cleanupOldBackups('weekly', state.config.maxWeeklyArchives)

    state.lastWeeklyTime = Date.now()
    state.stats.backupsSinceStart.weekly++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'weekly'

    console.log(`[BackupSystem] Weekly archive completed: ${filePath}`)
    state.config.onBackupComplete?.('weekly', filePath)

    return true

  } catch (error) {
    handleBackupError('weekly', error as Error)
    return false
  }
}

/**
 * Backup di emergenza (chiamato quando c'è un errore critico).
 * Salva senza compressione per velocità massima.
 */
export async function emergencyBackup(world: World): Promise<boolean> {
  console.warn('[BackupSystem] EMERGENCY BACKUP TRIGGERED')

  try {
    const snapshot = createSnapshot(world)
    const timestamp = `${world.time.tick}_${Date.now()}`
    const filePath = path.join(state.config.backupDir, 'emergency', `emergency_${timestamp}.json`)

    // Non comprimere in emergenza per velocità
    await atomicWriteFile(filePath, JSON.stringify(snapshot))

    state.stats.backupsSinceStart.emergency++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'emergency'

    console.log(`[BackupSystem] Emergency backup saved: ${filePath}`)
    state.config.onBackupComplete?.('emergency', filePath)

    return true

  } catch (error) {
    console.error('[BackupSystem] EMERGENCY BACKUP FAILED:', error)
    handleBackupError('emergency', error as Error)
    return false
  }
}

// ============================================================================
// RECOVERY
// ============================================================================

/**
 * Tenta di recuperare l'ultimo stato salvato.
 * Cerca in ordine: memory > quick > hourly > daily > weekly > emergency
 */
export function recoverWorld(): WorldSnapshot | null {
  console.log('[BackupSystem] Attempting world recovery...')

  // 1. Memory snapshot (se disponibile)
  if (state.lastMemorySnapshot) {
    console.log('[BackupSystem] Recovered from memory snapshot')
    return state.lastMemorySnapshot
  }

  // 2. Quick save da file
  const quickBackup = findLatestBackup('quick')
  if (quickBackup) {
    console.log(`[BackupSystem] Recovered from quick save (tick ${quickBackup.tick})`)
    return quickBackup
  }

  // 3. Trova ultimo backup orario
  const hourlyBkp = findLatestBackup('hourly')
  if (hourlyBkp) {
    console.log(`[BackupSystem] Recovered from hourly backup (tick ${hourlyBkp.tick})`)
    return hourlyBkp
  }

  // 4. Trova ultimo backup giornaliero
  const dailyBkp = findLatestBackup('daily')
  if (dailyBkp) {
    console.log(`[BackupSystem] Recovered from daily backup (tick ${dailyBkp.tick})`)
    return dailyBkp
  }

  // 5. Trova ultimo archive settimanale
  const weeklyBkp = findLatestBackup('weekly')
  if (weeklyBkp) {
    console.log(`[BackupSystem] Recovered from weekly archive (tick ${weeklyBkp.tick})`)
    return weeklyBkp
  }

  // 6. Cerca backup di emergenza
  const emergencyBkp = findLatestBackup('emergency')
  if (emergencyBkp) {
    console.log(`[BackupSystem] Recovered from emergency backup (tick ${emergencyBkp.tick})`)
    return emergencyBkp
  }

  console.warn('[BackupSystem] No backup found, starting fresh world')
  return null
}

/**
 * Lista tutti i backup disponibili.
 */
export function listAvailableBackups(): { type: BackupType; path: string; tick: number; timestamp: number }[] {
  const backups: { type: BackupType; path: string; tick: number; timestamp: number }[] = []
  const types: BackupType[] = ['quick', 'hourly', 'daily', 'weekly', 'emergency']

  for (const type of types) {
    const dir = path.join(state.config.backupDir, type)
    if (!fs.existsSync(dir)) continue

    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') || f.endsWith('.json.gz'))

    for (const file of files) {
      const filePath = path.join(dir, file)
      try {
        const snapshot = loadSnapshotFromFile(filePath)
        if (snapshot) {
          backups.push({
            type,
            path: filePath,
            tick: snapshot.tick,
            timestamp: snapshot.timestamp,
          })
        }
      } catch {
        // Ignora backup corrotti
      }
    }
  }

  return backups.sort((a, b) => b.timestamp - a.timestamp)
}

/**
 * Recupera un backup specifico per path.
 */
export function loadBackup(filePath: string): WorldSnapshot | null {
  try {
    const snapshot = loadSnapshotFromFile(filePath)
    if (!snapshot || !validateSnapshot(snapshot)) return null
    return snapshot
  } catch {
    return null
  }
}

// ============================================================================
// TICK INTEGRATION
// ============================================================================

/**
 * Chiamato ogni tick per gestire tutti i backup automatici.
 */
export async function tickBackup(world: World): Promise<void> {
  if (!state.isInitialized) return

  // Memory snapshot ogni tick
  memorySnapshot(world)

  // Quick save ogni N tick
  await quickSave(world)

  // Backup orari
  await hourlyBackup(world)

  // Backup giornalieri
  await dailyBackup(world)

  // Archive settimanali
  await weeklyArchive(world)
}

// ============================================================================
// UTILITIES
// ============================================================================

function createSnapshot(world: World): WorldSnapshot {
  return {
    world: structuredClone(world),
    tick: world.time.tick,
    timestamp: Date.now(),
    checksum: calculateChecksum(world),
    version: VERSION,
  }
}

function calculateChecksum(world: World): string {
  // Checksum semplice basato su dati chiave
  const key = `${world.worldId}_${world.time.tick}_${world.animae.length}_${world.stats.totalBirths}`
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash) + key.charCodeAt(i)
    hash = hash & hash // Converti a 32bit
  }
  return hash.toString(16)
}

function validateWorldState(world: World): boolean {
  if (!world) return false
  if (!world.worldId) return false
  if (!world.animae || !Array.isArray(world.animae)) return false
  if (!world.time || typeof world.time.tick !== 'number') return false
  if (world.time.tick < 0) return false

  // Verifica che gli animae abbiano campi essenziali
  for (const anima of world.animae) {
    if (!anima.id || !anima.name) return false
    if (typeof anima.energy !== 'number') return false
  }

  return true
}

function validateSnapshot(snapshot: WorldSnapshot): boolean {
  if (!snapshot) return false
  if (!snapshot.world) return false
  if (!snapshot.version) return false

  // Verifica checksum
  const expectedChecksum = calculateChecksum(snapshot.world)
  if (snapshot.checksum !== expectedChecksum) {
    console.warn('[BackupSystem] Checksum mismatch!')
    // Non fallire per checksum, potrebbe essere una versione diversa
  }

  return validateWorldState(snapshot.world)
}

function loadSnapshotFromFile(filePath: string): WorldSnapshot | null {
  if (!fs.existsSync(filePath)) return null

  try {
    const fileData = fs.readFileSync(filePath)

    let jsonData: string
    if (filePath.endsWith('.gz')) {
      jsonData = decompressDataSync(fileData)
    } else {
      jsonData = fileData.toString('utf-8')
    }

    return JSON.parse(jsonData)
  } catch (error) {
    console.warn(`[BackupSystem] Failed to load backup from ${filePath}:`, error)
    return null
  }
}

function findLatestBackup(type: BackupType): WorldSnapshot | null {
  const dir = path.join(state.config.backupDir, type)
  if (!fs.existsSync(dir)) return null

  const files = fs.readdirSync(dir)
    .filter(f => f.endsWith('.json') || f.endsWith('.json.gz'))
    .map(f => ({
      name: f,
      path: path.join(dir, f),
      mtime: fs.statSync(path.join(dir, f)).mtime.getTime()
    }))
    .sort((a, b) => b.mtime - a.mtime) // Più recente prima

  for (const file of files) {
    const snapshot = loadSnapshotFromFile(file.path)
    if (snapshot && validateSnapshot(snapshot)) {
      return snapshot
    }
  }

  return null
}

function cleanupOldBackups(type: BackupType, maxToKeep: number): void {
  const dir = path.join(state.config.backupDir, type)
  if (!fs.existsSync(dir)) return

  const files = fs.readdirSync(dir)
    .filter(f => f.endsWith('.json') || f.endsWith('.json.gz'))
    .map(f => ({
      name: f,
      path: path.join(dir, f),
      mtime: fs.statSync(path.join(dir, f)).mtime.getTime()
    }))
    .sort((a, b) => b.mtime - a.mtime) // Più recente prima

  // Rimuovi file in eccesso
  for (let i = maxToKeep; i < files.length; i++) {
    try {
      fs.unlinkSync(files[i].path)
      console.log(`[BackupSystem] Cleaned up old ${type} backup: ${files[i].name}`)
    } catch (error) {
      console.warn(`[BackupSystem] Failed to delete ${files[i].path}:`, error)
    }
  }
}

function handleBackupError(type: BackupType, error: Error): void {
  state.stats.errorCount++
  state.stats.lastErrorTime = Date.now()
  state.stats.lastErrorMessage = error.message

  console.error(`[BackupSystem] ${type} backup error:`, error.message)

  state.config.onBackupError?.(type, error)
}

// ============================================================================
// STATS AND DEBUG
// ============================================================================

/**
 * Restituisce statistiche del sistema di backup.
 */
export function getBackupStats(): BackupStats {
  return { ...state.stats }
}

/**
 * Restituisce lo snapshot in memoria corrente.
 */
export function getMemorySnapshot(): WorldSnapshot | null {
  return state.lastMemorySnapshot
}

/**
 * Resetta le statistiche.
 */
export function resetBackupStats(): void {
  state.stats = createEmptyStats()
}

/**
 * Resetta completamente lo stato del sistema di backup.
 */
export function resetBackupSystem(): void {
  state = {
    config: DEFAULT_BACKUP_CONFIG,
    lastMemorySnapshot: null,
    lastQuickSaveTick: 0,
    lastHourlyTime: 0,
    lastDailyTime: 0,
    lastWeeklyTime: 0,
    isInitialized: false,
    stats: createEmptyStats(),
  }
}

/**
 * Elimina tutti i backup.
 * ATTENZIONE: Operazione distruttiva!
 */
export function clearAllBackups(): void {
  const types: BackupType[] = ['quick', 'hourly', 'daily', 'weekly', 'emergency']
  let totalDeleted = 0

  for (const type of types) {
    const dir = path.join(state.config.backupDir, type)
    if (!fs.existsSync(dir)) continue

    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') || f.endsWith('.json.gz'))
    for (const file of files) {
      try {
        fs.unlinkSync(path.join(dir, file))
        totalDeleted++
      } catch {
        // Ignora errori
      }
    }
  }

  console.log(`[BackupSystem] Cleared ${totalDeleted} backups`)
}

/**
 * Ottieni dimensione totale backup su disco.
 */
export function getBackupDiskUsage(): { total: number; byType: Record<BackupType, number> } {
  const byType: Record<BackupType, number> = {
    memory: 0,
    quick: 0,
    hourly: 0,
    daily: 0,
    weekly: 0,
    emergency: 0,
  }

  const types: BackupType[] = ['quick', 'hourly', 'daily', 'weekly', 'emergency']
  let total = 0

  for (const type of types) {
    const dir = path.join(state.config.backupDir, type)
    if (!fs.existsSync(dir)) continue

    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json') || f.endsWith('.json.gz'))
    for (const file of files) {
      try {
        const stats = fs.statSync(path.join(dir, file))
        byType[type] += stats.size
        total += stats.size
      } catch {
        // Ignora errori
      }
    }
  }

  return { total, byType }
}
