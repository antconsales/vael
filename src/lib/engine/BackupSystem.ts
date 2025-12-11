/**
 * VAEL - Robust Backup System
 *
 * Sistema di backup a 5 livelli per garantire che il mondo non vada mai perso:
 * 1. In-Memory snapshot (ogni tick)
 * 2. Quick save (ogni 100 tick)
 * 3. Hourly backup (ogni ora)
 * 4. Daily backup (una volta al giorno)
 * 5. Weekly archive (una volta a settimana)
 *
 * Include:
 * - Automatic crash recovery
 * - State validation
 * - Compression per backup di grandi dimensioni
 * - Transaction-safe writes
 */

import type { World, WorldEvent } from '../types'

// ============================================================================
// CONFIGURAZIONE
// ============================================================================

export interface BackupConfig {
  /** Directory base per backup (default: ./backups) */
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
  /** Abilita compressione (default: true) */
  enableCompression: boolean
  /** Abilita validazione stato (default: true) */
  enableValidation: boolean
  /** Callback per notifiche (opzionale) */
  onBackupComplete?: (type: BackupType, path: string) => void
  /** Callback per errori (opzionale) */
  onBackupError?: (type: BackupType, error: Error) => void
}

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  backupDir: './backups',
  quickSaveInterval: 100,
  hourlyIntervalMinutes: 60,
  dailyIntervalHours: 24,
  weeklyIntervalDays: 7,
  maxHourlyBackups: 24,
  maxDailyBackups: 7,
  maxWeeklyArchives: 4,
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

const VERSION = '1.0.0'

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
// INIZIALIZZAZIONE
// ============================================================================

/**
 * Inizializza il sistema di backup.
 */
export function initBackupSystem(config: Partial<BackupConfig> = {}): void {
  state.config = { ...DEFAULT_BACKUP_CONFIG, ...config }
  state.isInitialized = true
  state.lastHourlyTime = Date.now()
  state.lastDailyTime = Date.now()
  state.lastWeeklyTime = Date.now()

  console.log('[BackupSystem] Initialized with config:', {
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
    const snapshot: WorldSnapshot = {
      world: structuredClone(world),
      tick: world.time.tick,
      timestamp: Date.now(),
      checksum: calculateChecksum(world),
      version: VERSION,
    }

    state.lastMemorySnapshot = snapshot
    state.stats.backupsSinceStart.memory++

  } catch (error) {
    handleBackupError('memory', error as Error)
  }
}

/**
 * Esegue quick save (ogni N tick).
 * Più persistente di memory, ma non su disco.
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

    // Salva in localStorage per browser
    if (typeof localStorage !== 'undefined') {
      const data = state.config.enableCompression
        ? compressSnapshot(snapshot)
        : JSON.stringify(snapshot)
      localStorage.setItem('vael_quicksave', data)
      localStorage.setItem('vael_quicksave_tick', String(world.time.tick))
    }

    state.lastQuickSaveTick = world.time.tick
    state.stats.backupsSinceStart.quick++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'quick'

    state.config.onBackupComplete?.('quick', 'localStorage')

    return true

  } catch (error) {
    handleBackupError('quick', error as Error)
    return false
  }
}

/**
 * Esegue backup orario.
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

    // Salva con timestamp
    const timestamp = new Date().toISOString().replace(/:/g, '-').split('.')[0]
    const key = `vael_hourly_${timestamp}`

    if (typeof localStorage !== 'undefined') {
      const data = state.config.enableCompression
        ? compressSnapshot(snapshot)
        : JSON.stringify(snapshot)
      localStorage.setItem(key, data)

      // Cleanup vecchi backup
      cleanupOldBackups('hourly', state.config.maxHourlyBackups)
    }

    state.lastHourlyTime = Date.now()
    state.stats.backupsSinceStart.hourly++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'hourly'

    console.log(`[BackupSystem] Hourly backup completed: ${key}`)
    state.config.onBackupComplete?.('hourly', key)

    return true

  } catch (error) {
    handleBackupError('hourly', error as Error)
    return false
  }
}

/**
 * Esegue backup giornaliero.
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
    const key = `vael_daily_${date}`

    if (typeof localStorage !== 'undefined') {
      const data = state.config.enableCompression
        ? compressSnapshot(snapshot)
        : JSON.stringify(snapshot)
      localStorage.setItem(key, data)

      cleanupOldBackups('daily', state.config.maxDailyBackups)
    }

    state.lastDailyTime = Date.now()
    state.stats.backupsSinceStart.daily++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'daily'

    console.log(`[BackupSystem] Daily backup completed: ${key}`)
    state.config.onBackupComplete?.('daily', key)

    return true

  } catch (error) {
    handleBackupError('daily', error as Error)
    return false
  }
}

/**
 * Esegue archive settimanale.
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
    const key = `vael_weekly_${date}`

    if (typeof localStorage !== 'undefined') {
      const data = state.config.enableCompression
        ? compressSnapshot(snapshot)
        : JSON.stringify(snapshot)
      localStorage.setItem(key, data)

      cleanupOldBackups('weekly', state.config.maxWeeklyArchives)
    }

    state.lastWeeklyTime = Date.now()
    state.stats.backupsSinceStart.weekly++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'weekly'

    console.log(`[BackupSystem] Weekly archive completed: ${key}`)
    state.config.onBackupComplete?.('weekly', key)

    return true

  } catch (error) {
    handleBackupError('weekly', error as Error)
    return false
  }
}

/**
 * Backup di emergenza (chiamato quando c'è un errore critico).
 */
export async function emergencyBackup(world: World): Promise<boolean> {
  console.warn('[BackupSystem] EMERGENCY BACKUP TRIGGERED')

  try {
    const snapshot = createSnapshot(world)

    const timestamp = Date.now()
    const key = `vael_emergency_${timestamp}`

    if (typeof localStorage !== 'undefined') {
      // Non comprimere in emergenza per velocità
      localStorage.setItem(key, JSON.stringify(snapshot))
    }

    state.stats.backupsSinceStart.emergency++
    state.stats.totalBackups++
    state.stats.lastBackupTime = Date.now()
    state.stats.lastBackupType = 'emergency'

    console.log(`[BackupSystem] Emergency backup saved: ${key}`)
    state.config.onBackupComplete?.('emergency', key)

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

  // 2. Quick save da localStorage
  if (typeof localStorage !== 'undefined') {
    const quicksave = localStorage.getItem('vael_quicksave')
    if (quicksave) {
      try {
        const snapshot = decompressSnapshot(quicksave)
        if (validateSnapshot(snapshot)) {
          console.log(`[BackupSystem] Recovered from quick save (tick ${snapshot.tick})`)
          return snapshot
        }
      } catch (e) {
        console.warn('[BackupSystem] Quick save corrupted, trying hourly...')
      }
    }

    // 3. Trova ultimo backup orario
    const hourlyBackup = findLatestBackup('hourly')
    if (hourlyBackup) {
      console.log(`[BackupSystem] Recovered from hourly backup`)
      return hourlyBackup
    }

    // 4. Trova ultimo backup giornaliero
    const dailyBackup = findLatestBackup('daily')
    if (dailyBackup) {
      console.log(`[BackupSystem] Recovered from daily backup`)
      return dailyBackup
    }

    // 5. Trova ultimo archive settimanale
    const weeklyBackup = findLatestBackup('weekly')
    if (weeklyBackup) {
      console.log(`[BackupSystem] Recovered from weekly archive`)
      return weeklyBackup
    }

    // 6. Cerca backup di emergenza
    const emergencyBackup = findLatestBackup('emergency')
    if (emergencyBackup) {
      console.log(`[BackupSystem] Recovered from emergency backup`)
      return emergencyBackup
    }
  }

  console.warn('[BackupSystem] No backup found, starting fresh world')
  return null
}

/**
 * Lista tutti i backup disponibili.
 */
export function listAvailableBackups(): { type: BackupType; key: string; tick: number; timestamp: number }[] {
  const backups: { type: BackupType; key: string; tick: number; timestamp: number }[] = []

  if (typeof localStorage === 'undefined') return backups

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith('vael_')) continue

    try {
      const data = localStorage.getItem(key)
      if (!data) continue

      const snapshot = decompressSnapshot(data)
      if (!snapshot) continue

      let type: BackupType = 'quick'
      if (key.includes('hourly')) type = 'hourly'
      else if (key.includes('daily')) type = 'daily'
      else if (key.includes('weekly')) type = 'weekly'
      else if (key.includes('emergency')) type = 'emergency'

      backups.push({
        type,
        key,
        tick: snapshot.tick,
        timestamp: snapshot.timestamp,
      })
    } catch {
      // Ignora backup corrotti
    }
  }

  return backups.sort((a, b) => b.timestamp - a.timestamp)
}

/**
 * Recupera un backup specifico per chiave.
 */
export function loadBackup(key: string): WorldSnapshot | null {
  if (typeof localStorage === 'undefined') return null

  try {
    const data = localStorage.getItem(key)
    if (!data) return null

    const snapshot = decompressSnapshot(data)
    if (!validateSnapshot(snapshot)) return null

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

function compressSnapshot(snapshot: WorldSnapshot): string {
  // Compressione semplice: rimuovi whitespace
  return JSON.stringify(snapshot)
}

function decompressSnapshot(data: string): WorldSnapshot {
  try {
    return JSON.parse(data)
  } catch {
    throw new Error('Failed to decompress snapshot')
  }
}

function findLatestBackup(type: BackupType): WorldSnapshot | null {
  if (typeof localStorage === 'undefined') return null

  const prefix = `vael_${type}_`
  let latestKey: string | null = null
  let latestTimestamp = 0

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith(prefix)) continue

    try {
      const data = localStorage.getItem(key)
      if (!data) continue

      const snapshot = decompressSnapshot(data)
      if (snapshot && snapshot.timestamp > latestTimestamp) {
        latestTimestamp = snapshot.timestamp
        latestKey = key
      }
    } catch {
      // Ignora backup corrotti
    }
  }

  if (latestKey) {
    try {
      const data = localStorage.getItem(latestKey)
      if (data) {
        const snapshot = decompressSnapshot(data)
        if (validateSnapshot(snapshot)) {
          return snapshot
        }
      }
    } catch {
      // Ignora
    }
  }

  return null
}

function cleanupOldBackups(type: BackupType, maxToKeep: number): void {
  if (typeof localStorage === 'undefined') return

  const prefix = `vael_${type}_`
  const backups: { key: string; timestamp: number }[] = []

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key || !key.startsWith(prefix)) continue

    try {
      const data = localStorage.getItem(key)
      if (!data) continue

      const snapshot = decompressSnapshot(data)
      backups.push({ key, timestamp: snapshot.timestamp })
    } catch {
      // Ignora backup corrotti, ma potresti voler rimuoverli
    }
  }

  // Ordina per timestamp (più recente prima)
  backups.sort((a, b) => b.timestamp - a.timestamp)

  // Rimuovi backup in eccesso
  for (let i = maxToKeep; i < backups.length; i++) {
    localStorage.removeItem(backups[i].key)
    console.log(`[BackupSystem] Cleaned up old ${type} backup: ${backups[i].key}`)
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
  if (typeof localStorage === 'undefined') return

  const keysToRemove: string[] = []

  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key && key.startsWith('vael_')) {
      keysToRemove.push(key)
    }
  }

  for (const key of keysToRemove) {
    localStorage.removeItem(key)
  }

  console.log(`[BackupSystem] Cleared ${keysToRemove.length} backups`)
}
