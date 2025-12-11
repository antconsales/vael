/**
 * VAEL - Spatial Hash Grid
 *
 * Struttura dati per query spaziali O(1) invece di O(n²).
 * Divide il mondo in celle e tiene traccia di quali entità sono in ogni cella.
 */

import type { Vector2D } from '../types'

export interface SpatialEntity {
  id: string
  position: Vector2D
}

/**
 * Spatial Hash Grid per query efficienti di entità vicine.
 * Complessità: O(1) per query invece di O(n)
 */
export class SpatialHashGrid<T extends SpatialEntity> {
  private cellSize: number
  private cells: Map<string, T[]>
  private entityCells: Map<string, string> // entity id -> cell key

  constructor(cellSize: number = 10) {
    this.cellSize = cellSize
    this.cells = new Map()
    this.entityCells = new Map()
  }

  /** Genera chiave cella da posizione */
  private getCellKey(x: number, y: number): string {
    const cellX = Math.floor(x / this.cellSize)
    const cellY = Math.floor(y / this.cellSize)
    return `${cellX},${cellY}`
  }

  /** Pulisce la griglia */
  clear(): void {
    this.cells.clear()
    this.entityCells.clear()
  }

  /** Inserisce un'entità nella griglia */
  insert(entity: T): void {
    const key = this.getCellKey(entity.position.x, entity.position.y)

    // Rimuovi dalla cella precedente se esistente
    const oldKey = this.entityCells.get(entity.id)
    if (oldKey && oldKey !== key) {
      const oldCell = this.cells.get(oldKey)
      if (oldCell) {
        const idx = oldCell.findIndex(e => e.id === entity.id)
        if (idx >= 0) oldCell.splice(idx, 1)
      }
    }

    // Aggiungi alla nuova cella
    if (!this.cells.has(key)) {
      this.cells.set(key, [])
    }

    const cell = this.cells.get(key)!
    const existingIdx = cell.findIndex(e => e.id === entity.id)
    if (existingIdx >= 0) {
      cell[existingIdx] = entity
    } else {
      cell.push(entity)
    }

    this.entityCells.set(entity.id, key)
  }

  /** Rimuove un'entità dalla griglia */
  remove(entityId: string): void {
    const key = this.entityCells.get(entityId)
    if (key) {
      const cell = this.cells.get(key)
      if (cell) {
        const idx = cell.findIndex(e => e.id === entityId)
        if (idx >= 0) cell.splice(idx, 1)
      }
      this.entityCells.delete(entityId)
    }
  }

  /** Ricostruisce la griglia con tutte le entità */
  rebuild(entities: T[]): void {
    this.clear()
    for (const entity of entities) {
      this.insert(entity)
    }
  }

  /** Trova entità entro un certo raggio (O(1) average) */
  findNearby(position: Vector2D, radius: number): T[] {
    const results: T[] = []
    const radiusSquared = radius * radius

    // Calcola quali celle controllare
    const minCellX = Math.floor((position.x - radius) / this.cellSize)
    const maxCellX = Math.floor((position.x + radius) / this.cellSize)
    const minCellY = Math.floor((position.y - radius) / this.cellSize)
    const maxCellY = Math.floor((position.y + radius) / this.cellSize)

    // Controlla solo le celle nel raggio
    for (let cx = minCellX; cx <= maxCellX; cx++) {
      for (let cy = minCellY; cy <= maxCellY; cy++) {
        const cell = this.cells.get(`${cx},${cy}`)
        if (cell) {
          for (const entity of cell) {
            const dx = entity.position.x - position.x
            const dy = entity.position.y - position.y
            if (dx * dx + dy * dy <= radiusSquared) {
              results.push(entity)
            }
          }
        }
      }
    }

    return results
  }

  /** Trova entità vicine escludendo l'entità stessa */
  findNearbyExcluding(entity: T, radius: number): T[] {
    return this.findNearby(entity.position, radius)
      .filter(e => e.id !== entity.id)
  }

  /** Trova tutte le coppie di entità entro un certo raggio (per collisioni) */
  findAllPairs(radius: number): [T, T][] {
    const pairs: [T, T][] = []
    const checked = new Set<string>()

    for (const [key, cell] of this.cells) {
      // Controlla coppie nella stessa cella
      for (let i = 0; i < cell.length; i++) {
        for (let j = i + 1; j < cell.length; j++) {
          const pairKey = `${cell[i].id}-${cell[j].id}`
          if (!checked.has(pairKey)) {
            const dx = cell[i].position.x - cell[j].position.x
            const dy = cell[i].position.y - cell[j].position.y
            if (dx * dx + dy * dy <= radius * radius) {
              pairs.push([cell[i], cell[j]])
              checked.add(pairKey)
            }
          }
        }
      }

      // Controlla con celle adiacenti
      const [cx, cy] = key.split(',').map(Number)
      const adjacentKeys = [
        `${cx + 1},${cy}`,
        `${cx + 1},${cy + 1}`,
        `${cx},${cy + 1}`,
        `${cx - 1},${cy + 1}`,
      ]

      for (const adjKey of adjacentKeys) {
        const adjCell = this.cells.get(adjKey)
        if (adjCell) {
          for (const entityA of cell) {
            for (const entityB of adjCell) {
              const pairKey = entityA.id < entityB.id
                ? `${entityA.id}-${entityB.id}`
                : `${entityB.id}-${entityA.id}`
              if (!checked.has(pairKey)) {
                const dx = entityA.position.x - entityB.position.x
                const dy = entityA.position.y - entityB.position.y
                if (dx * dx + dy * dy <= radius * radius) {
                  pairs.push([entityA, entityB])
                  checked.add(pairKey)
                }
              }
            }
          }
        }
      }
    }

    return pairs
  }

  /** Statistiche per debug */
  getStats(): { cells: number; entities: number; avgPerCell: number } {
    let totalEntities = 0
    for (const cell of this.cells.values()) {
      totalEntities += cell.length
    }
    return {
      cells: this.cells.size,
      entities: totalEntities,
      avgPerCell: this.cells.size > 0 ? totalEntities / this.cells.size : 0,
    }
  }
}

// Singleton per uso nel tick
let spatialGrid: SpatialHashGrid<SpatialEntity> | null = null

export function getSpatialGrid(): SpatialHashGrid<SpatialEntity> {
  if (!spatialGrid) {
    spatialGrid = new SpatialHashGrid(10) // Celle da 10x10
  }
  return spatialGrid
}

export function rebuildSpatialGrid<T extends SpatialEntity>(entities: T[]): SpatialHashGrid<T> {
  const grid = new SpatialHashGrid<T>(10)
  grid.rebuild(entities)
  return grid
}
