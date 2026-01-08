/**
 * VAEL - Chunk Manager
 *
 * Sistema di gestione chunk per mondo infinito:
 * - Chunk 20x20 unità, generati on-demand
 * - Max 25 chunk attivi simultaneamente (performance)
 * - Load/unload basato su visibilità camera
 * - Biomi generati proceduralmente per chunk
 */

import type {
  Anima,
  Resource,
  BiomeCell,
  Vector2D,
} from '../types'
import { generateBiomeGrid } from './InfiniteWorld'
import { LIMITS } from './constants'

// ============================================================================
// TYPES
// ============================================================================

export interface Chunk {
  /** Identificativo univoco: "chunkX,chunkY" */
  id: string
  /** Coordinata X del chunk (in unità chunk, non world) */
  chunkX: number
  /** Coordinata Y del chunk (in unità chunk, non world) */
  chunkY: number
  /** Coordinata X nel mondo */
  worldX: number
  /** Coordinata Y nel mondo */
  worldY: number
  /** Griglia biomi del chunk */
  biomeGrid: BiomeCell[][]
  /** Risorse in questo chunk */
  resources: Resource[]
  /** Se il chunk è attualmente caricato */
  loaded: boolean
  /** Se il chunk è stato generato */
  generated: boolean
  /** Ultimo tick in cui il chunk è stato acceduto */
  lastAccessTick: number
  /** Se ha modifiche non salvate */
  isDirty: boolean
}

export interface ChunkBounds {
  minChunkX: number
  minChunkY: number
  maxChunkX: number
  maxChunkY: number
}

export interface ChunkManagerConfig {
  /** Dimensione chunk in unità mondo */
  chunkSize: number
  /** Max chunk attivi */
  maxActiveChunks: number
  /** Seed per generazione */
  worldSeed: number
  /** Scala noise per biomi */
  noiseScale: number
}

// ============================================================================
// DEFAULT CONFIG
// ============================================================================

const DEFAULT_CONFIG: ChunkManagerConfig = {
  chunkSize: 20,
  maxActiveChunks: LIMITS.WORLD.MAX_ACTIVE_CHUNKS,
  worldSeed: Date.now(),
  noiseScale: 0.1,
}

// ============================================================================
// CHUNK MANAGER CLASS
// ============================================================================

export class ChunkManager {
  private chunks: Map<string, Chunk> = new Map()
  private activeChunks: Set<string> = new Set()
  private config: ChunkManagerConfig
  private currentTick: number = 0

  constructor(config: Partial<ChunkManagerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config }
  }

  // --------------------------------------------------------------------------
  // CHUNK ACCESS
  // --------------------------------------------------------------------------

  /**
   * Genera chiave chunk da coordinate mondo
   */
  private getChunkKey(worldX: number, worldY: number): string {
    const chunkX = Math.floor(worldX / this.config.chunkSize)
    const chunkY = Math.floor(worldY / this.config.chunkSize)
    return `${chunkX},${chunkY}`
  }

  /**
   * Ottiene coordinate chunk da coordinate mondo
   */
  getChunkCoords(worldX: number, worldY: number): { chunkX: number; chunkY: number } {
    return {
      chunkX: Math.floor(worldX / this.config.chunkSize),
      chunkY: Math.floor(worldY / this.config.chunkSize),
    }
  }

  /**
   * Ottiene chunk per coordinate mondo, lo genera se necessario
   */
  getChunkAt(worldX: number, worldY: number): Chunk {
    const key = this.getChunkKey(worldX, worldY)
    let chunk = this.chunks.get(key)

    if (!chunk) {
      chunk = this.generateChunk(
        Math.floor(worldX / this.config.chunkSize),
        Math.floor(worldY / this.config.chunkSize)
      )
      this.chunks.set(key, chunk)
    }

    chunk.lastAccessTick = this.currentTick
    return chunk
  }

  /**
   * Ottiene chunk per coordinate chunk
   */
  getChunk(chunkX: number, chunkY: number): Chunk {
    const key = `${chunkX},${chunkY}`
    let chunk = this.chunks.get(key)

    if (!chunk) {
      chunk = this.generateChunk(chunkX, chunkY)
      this.chunks.set(key, chunk)
    }

    chunk.lastAccessTick = this.currentTick
    return chunk
  }

  // --------------------------------------------------------------------------
  // CHUNK GENERATION
  // --------------------------------------------------------------------------

  /**
   * Genera un nuovo chunk
   */
  private generateChunk(chunkX: number, chunkY: number): Chunk {
    const worldX = chunkX * this.config.chunkSize
    const worldY = chunkY * this.config.chunkSize

    // Genera biomi per questo chunk
    const biomeGrid = generateBiomeGrid(
      worldX,
      worldY,
      this.config.chunkSize,
      this.config.chunkSize,
      this.config.worldSeed,
      this.config.noiseScale
    )

    return {
      id: `${chunkX},${chunkY}`,
      chunkX,
      chunkY,
      worldX,
      worldY,
      biomeGrid,
      resources: [],
      loaded: false,
      generated: true,
      lastAccessTick: this.currentTick,
      isDirty: true,
    }
  }

  // --------------------------------------------------------------------------
  // VISIBILITY & LOADING
  // --------------------------------------------------------------------------

  /**
   * Aggiorna tick corrente
   */
  setTick(tick: number): void {
    this.currentTick = tick
  }

  /**
   * Aggiorna visibilità chunk basata su camera/viewport
   */
  updateVisibility(
    cameraX: number,
    cameraY: number,
    viewportWidth: number,
    viewportHeight: number,
    zoom: number = 1
  ): void {
    // Calcola bounds visibili in unità mondo
    const halfWidth = (viewportWidth / zoom) / 2
    const halfHeight = (viewportHeight / zoom) / 2

    const minX = cameraX - halfWidth
    const maxX = cameraX + halfWidth
    const minY = cameraY - halfHeight
    const maxY = cameraY + halfHeight

    // Calcola chunk visibili (con buffer di 1 chunk)
    const minChunkX = Math.floor(minX / this.config.chunkSize) - 1
    const maxChunkX = Math.ceil(maxX / this.config.chunkSize) + 1
    const minChunkY = Math.floor(minY / this.config.chunkSize) - 1
    const maxChunkY = Math.ceil(maxY / this.config.chunkSize) + 1

    // Segna chunk da caricare
    const chunksToLoad = new Set<string>()

    for (let cx = minChunkX; cx <= maxChunkX; cx++) {
      for (let cy = minChunkY; cy <= maxChunkY; cy++) {
        const key = `${cx},${cy}`
        chunksToLoad.add(key)

        if (!this.activeChunks.has(key)) {
          this.loadChunk(cx, cy)
        }
      }
    }

    // Scarica chunk non più visibili (ma mantieni in cache)
    for (const key of this.activeChunks) {
      if (!chunksToLoad.has(key)) {
        this.unloadChunk(key)
      }
    }

    // Limita chunk attivi
    this.enforceChunkLimit()
  }

  /**
   * Carica un chunk (lo rende attivo)
   */
  loadChunk(chunkX: number, chunkY: number): Chunk {
    const key = `${chunkX},${chunkY}`
    let chunk = this.chunks.get(key)

    if (!chunk) {
      chunk = this.generateChunk(chunkX, chunkY)
      this.chunks.set(key, chunk)
    }

    chunk.loaded = true
    this.activeChunks.add(key)
    return chunk
  }

  /**
   * Scarica un chunk (lo rende inattivo ma lo mantiene in cache)
   */
  unloadChunk(key: string): void {
    const chunk = this.chunks.get(key)
    if (chunk) {
      chunk.loaded = false
    }
    this.activeChunks.delete(key)
  }

  /**
   * Limita il numero di chunk attivi
   */
  private enforceChunkLimit(): void {
    if (this.activeChunks.size <= this.config.maxActiveChunks) {
      return
    }

    // Ordina chunk per ultimo accesso
    const sorted = Array.from(this.activeChunks)
      .map(key => ({ key, chunk: this.chunks.get(key)! }))
      .filter(({ chunk }) => chunk)
      .sort((a, b) => a.chunk.lastAccessTick - b.chunk.lastAccessTick)

    // Rimuovi i più vecchi
    const toRemove = sorted.slice(0, sorted.length - this.config.maxActiveChunks)
    for (const { key } of toRemove) {
      this.unloadChunk(key)
    }
  }

  // --------------------------------------------------------------------------
  // ENTITY MANAGEMENT
  // --------------------------------------------------------------------------

  /**
   * Ottiene il chunk di un'Anima
   */
  getAnimaChunk(anima: Anima): Chunk {
    return this.getChunkAt(anima.position.x, anima.position.y)
  }

  /**
   * Aggiunge risorsa al chunk appropriato
   */
  addResource(resource: Resource): void {
    const chunk = this.getChunkAt(resource.position.x, resource.position.y)
    chunk.resources.push(resource)
    chunk.isDirty = true
  }

  /**
   * Rimuove risorsa dal chunk
   */
  removeResource(resourceId: string, position: Vector2D): boolean {
    const chunk = this.getChunkAt(position.x, position.y)
    const index = chunk.resources.findIndex(r => r.id === resourceId)
    if (index >= 0) {
      chunk.resources.splice(index, 1)
      chunk.isDirty = true
      return true
    }
    return false
  }

  // --------------------------------------------------------------------------
  // QUERIES
  // --------------------------------------------------------------------------

  /**
   * Ottiene tutti i chunk attivi
   */
  getActiveChunks(): Chunk[] {
    return Array.from(this.activeChunks)
      .map(key => this.chunks.get(key)!)
      .filter(Boolean)
  }

  /**
   * Ottiene tutte le risorse nei chunk attivi
   */
  getActiveResources(): Resource[] {
    const resources: Resource[] = []
    for (const chunk of this.getActiveChunks()) {
      resources.push(...chunk.resources)
    }
    return resources
  }

  /**
   * Ottiene bounds dei chunk attivi
   */
  getActiveBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    let minX = Infinity, minY = Infinity
    let maxX = -Infinity, maxY = -Infinity

    for (const chunk of this.getActiveChunks()) {
      minX = Math.min(minX, chunk.worldX)
      minY = Math.min(minY, chunk.worldY)
      maxX = Math.max(maxX, chunk.worldX + this.config.chunkSize)
      maxY = Math.max(maxY, chunk.worldY + this.config.chunkSize)
    }

    if (minX === Infinity) {
      return { minX: 0, minY: 0, maxX: this.config.chunkSize, maxY: this.config.chunkSize }
    }

    return { minX, minY, maxX, maxY }
  }

  /**
   * Ottiene biome cell per posizione mondo
   */
  getBiomeAt(worldX: number, worldY: number): BiomeCell | null {
    const chunk = this.getChunkAt(worldX, worldY)
    const localX = Math.floor(worldX - chunk.worldX)
    const localY = Math.floor(worldY - chunk.worldY)

    if (localY >= 0 && localY < chunk.biomeGrid.length &&
        localX >= 0 && localX < (chunk.biomeGrid[0]?.length || 0)) {
      return chunk.biomeGrid[localY][localX]
    }

    return null
  }

  /**
   * Conta chunk totali (generati)
   */
  getTotalChunks(): number {
    return this.chunks.size
  }

  /**
   * Conta chunk attivi
   */
  getActiveChunkCount(): number {
    return this.activeChunks.size
  }

  /**
   * Ottiene statistiche
   */
  getStats(): {
    totalChunks: number
    activeChunks: number
    maxActiveChunks: number
    totalResources: number
    chunkSize: number
  } {
    let totalResources = 0
    for (const chunk of this.chunks.values()) {
      totalResources += chunk.resources.length
    }

    return {
      totalChunks: this.chunks.size,
      activeChunks: this.activeChunks.size,
      maxActiveChunks: this.config.maxActiveChunks,
      totalResources,
      chunkSize: this.config.chunkSize,
    }
  }

  // --------------------------------------------------------------------------
  // SERIALIZATION
  // --------------------------------------------------------------------------

  /**
   * Serializza i chunk dirty per salvataggio
   */
  getDirtyChunks(): Chunk[] {
    return Array.from(this.chunks.values()).filter(c => c.isDirty)
  }

  /**
   * Marca tutti i chunk come puliti
   */
  markAllClean(): void {
    for (const chunk of this.chunks.values()) {
      chunk.isDirty = false
    }
  }

  /**
   * Carica chunk da dati salvati
   */
  loadFromData(chunks: Chunk[]): void {
    for (const chunk of chunks) {
      this.chunks.set(chunk.id, chunk)
    }
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

let chunkManagerInstance: ChunkManager | null = null

export function getChunkManager(): ChunkManager {
  if (!chunkManagerInstance) {
    chunkManagerInstance = new ChunkManager()
  }
  return chunkManagerInstance
}

export function initChunkManager(config: Partial<ChunkManagerConfig> = {}): ChunkManager {
  chunkManagerInstance = new ChunkManager(config)
  return chunkManagerInstance
}

export function resetChunkManager(): void {
  chunkManagerInstance = null
}
