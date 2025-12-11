/**
 * VAEL - Infinite World System
 *
 * Sistema di espansione procedurale del mondo:
 * - Il mondo si espande quando le Animae esplorano i bordi
 * - Nuovi biomi generati proceduralmente
 * - Isole scoperte, non predefinite
 * - Storia geologica (biomi cambiano nel tempo)
 * - Catastrofi naturali che rimodellano geografia
 */

import type {
  World,
  Island,
  BiomeType,
  BiomeCell,
  Vector2D,
  Resource,
  Anima,
} from '../types'
import { generateId } from './utils'

// ============================================================================
// TYPES
// ============================================================================

export interface ExpansionEvent {
  type: 'island_discovered' | 'biome_shift' | 'resource_spawn' | 'geological_event'
  position: Vector2D
  description: string
  tick: number
}

export interface GeologicalEvent {
  type: 'earthquake' | 'volcanic' | 'flood' | 'erosion' | 'crystallization'
  center: Vector2D
  radius: number
  intensity: number
  tick: number
}

export interface BiomeGenerator {
  seed: number
  noiseScale: number
  biomeThresholds: Record<BiomeType, { min: number; max: number }>
}

export interface WorldExpansionConfig {
  /** Distanza minima dal bordo per triggerare espansione */
  expansionTriggerDistance: number
  /** Dimensione di ogni chunk di espansione */
  chunkSize: number
  /** Probabilità di generare isola vs estendere continente */
  islandProbability: number
  /** Tempo minimo tra espansioni */
  expansionCooldown: number
  /** Scala del rumore per generazione biomi */
  noiseScale: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: WorldExpansionConfig = {
  expansionTriggerDistance: 3,
  chunkSize: 20,
  islandProbability: 0.3,
  expansionCooldown: 500,
  noiseScale: 0.1,
}

const BIOME_COLORS: Record<BiomeType, string> = {
  water: '#1a4d6e',
  shallows: '#3d7a9e',
  land: '#4a7c59',
  air: '#87ceeb',
  depths: '#0d2b3e',
  canopy: '#2d5a3d',
}

// ============================================================================
// NOISE FUNCTIONS
// ============================================================================

/**
 * Simplex-like noise (semplificato)
 */
function noise2D(x: number, y: number, seed: number): number {
  const hash = (n: number) => {
    const s = Math.sin(n) * 43758.5453123
    return s - Math.floor(s)
  }

  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy

  // Corner values
  const a = hash(ix + iy * 57 + seed)
  const b = hash(ix + 1 + iy * 57 + seed)
  const c = hash(ix + (iy + 1) * 57 + seed)
  const d = hash(ix + 1 + (iy + 1) * 57 + seed)

  // Smooth interpolation
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)

  return a * (1 - ux) * (1 - uy) +
         b * ux * (1 - uy) +
         c * (1 - ux) * uy +
         d * ux * uy
}

/**
 * Fractal noise (multiple octaves)
 */
function fractalNoise(x: number, y: number, seed: number, octaves: number = 4): number {
  let value = 0
  let amplitude = 1
  let frequency = 1
  let maxValue = 0

  for (let i = 0; i < octaves; i++) {
    value += noise2D(x * frequency, y * frequency, seed + i * 1000) * amplitude
    maxValue += amplitude
    amplitude *= 0.5
    frequency *= 2
  }

  return value / maxValue
}

// ============================================================================
// BIOME GENERATION
// ============================================================================

/**
 * Determina il bioma per una posizione
 */
export function determineBiome(
  x: number,
  y: number,
  seed: number,
  scale: number = 0.1
): BiomeType {
  // Elevation noise
  const elevation = fractalNoise(x * scale, y * scale, seed, 4)

  // Moisture noise
  const moisture = fractalNoise(x * scale * 1.5, y * scale * 1.5, seed + 5000, 3)

  // Temperature based on distance from "equator" (center y)
  const temperature = 1 - Math.abs(y * scale * 0.01)

  // Determine biome
  if (elevation < 0.3) {
    return elevation < 0.15 ? 'depths' : 'water'
  }

  if (elevation < 0.4) {
    return 'shallows'
  }

  if (elevation > 0.8) {
    return moisture > 0.5 ? 'canopy' : 'air'
  }

  return 'land'
}

/**
 * Genera griglia di biomi per un'area
 */
export function generateBiomeGrid(
  startX: number,
  startY: number,
  width: number,
  height: number,
  seed: number,
  scale: number = 0.1
): BiomeCell[][] {
  const grid: BiomeCell[][] = []

  for (let y = 0; y < height; y++) {
    const row: BiomeCell[] = []
    for (let x = 0; x < width; x++) {
      const worldX = startX + x
      const worldY = startY + y
      const biomeType = determineBiome(worldX, worldY, seed, scale)

      // Flow based on elevation gradient
      const elevHere = fractalNoise(worldX * scale, worldY * scale, seed, 4)
      const elevRight = fractalNoise((worldX + 1) * scale, worldY * scale, seed, 4)
      const elevDown = fractalNoise(worldX * scale, (worldY + 1) * scale, seed, 4)

      row.push({
        type: biomeType,
        intensity: elevHere,
        resources: Math.random() * 0.5 + 0.3,
        flow: {
          x: (elevHere - elevRight) * 0.1,
          y: (elevHere - elevDown) * 0.1,
        },
      })
    }
    grid.push(row)
  }

  return grid
}

// ============================================================================
// WORLD EXPANSION
// ============================================================================

/**
 * Controlla se serve espandere il mondo
 */
export function checkExpansionNeeded(
  animae: Anima[],
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  config: WorldExpansionConfig = DEFAULT_CONFIG
): { direction: 'north' | 'south' | 'east' | 'west'; position: Vector2D } | null {
  for (const anima of animae) {
    // Vicino al bordo nord
    if (anima.position.y <= bounds.minY + config.expansionTriggerDistance) {
      return { direction: 'north', position: anima.position }
    }
    // Vicino al bordo sud
    if (anima.position.y >= bounds.maxY - config.expansionTriggerDistance) {
      return { direction: 'south', position: anima.position }
    }
    // Vicino al bordo ovest
    if (anima.position.x <= bounds.minX + config.expansionTriggerDistance) {
      return { direction: 'west', position: anima.position }
    }
    // Vicino al bordo est
    if (anima.position.x >= bounds.maxX - config.expansionTriggerDistance) {
      return { direction: 'east', position: anima.position }
    }
  }
  return null
}

/**
 * Espande il mondo in una direzione
 */
export function expandWorld(
  world: World,
  direction: 'north' | 'south' | 'east' | 'west',
  config: WorldExpansionConfig = DEFAULT_CONFIG
): { world: World; event: ExpansionEvent } {
  const seed = Date.now()
  let newBounds = { ...world.bounds }
  let newBiomeGrid = world.biomeGrid.map(row => [...row])
  let description = ''

  switch (direction) {
    case 'north':
      newBounds.minY -= config.chunkSize
      description = 'Nuovi territori scoperti a nord'
      break
    case 'south':
      newBounds.maxY += config.chunkSize
      description = 'Nuovi territori scoperti a sud'
      break
    case 'west':
      newBounds.minX -= config.chunkSize
      description = 'Nuovi territori scoperti a ovest'
      break
    case 'east':
      newBounds.maxX += config.chunkSize
      description = 'Nuovi territori scoperti a est'
      break
  }

  // Genera nuova isola o estendi?
  const createIsland = Math.random() < config.islandProbability

  let newIsland: Island | null = null

  if (createIsland) {
    const islandId = generateId()
    const islandPosition = calculateIslandPosition(direction, world.bounds, config.chunkSize)

    newIsland = {
      id: islandId,
      name: generateIslandName(world.islands.length),
      position: islandPosition,
      width: config.chunkSize * 0.8,
      height: config.chunkSize * 0.6,
      createdAtTick: world.time.tick,
      parentIslandId: world.islands[0]?.id || null,
      bridge: {
        fromX: world.bounds.maxX / 2,
        fromY: world.bounds.maxY / 2,
        toX: islandPosition.x + config.chunkSize * 0.4,
        toY: islandPosition.y + config.chunkSize * 0.3,
        width: 2,
      },
    }

    description = `Nuova isola scoperta: ${newIsland.name}`
  }

  const event: ExpansionEvent = {
    type: newIsland ? 'island_discovered' : 'biome_shift',
    position: { x: (newBounds.minX + newBounds.maxX) / 2, y: (newBounds.minY + newBounds.maxY) / 2 },
    description,
    tick: world.time.tick,
  }

  return {
    world: {
      ...world,
      width: newBounds.maxX - newBounds.minX,
      height: newBounds.maxY - newBounds.minY,
      bounds: newBounds,
      islands: newIsland ? [...world.islands, newIsland] : world.islands,
    },
    event,
  }
}

function calculateIslandPosition(
  direction: 'north' | 'south' | 'east' | 'west',
  bounds: { minX: number; minY: number; maxX: number; maxY: number },
  chunkSize: number
): Vector2D {
  switch (direction) {
    case 'north':
      return { x: (bounds.minX + bounds.maxX) / 2, y: bounds.minY - chunkSize / 2 }
    case 'south':
      return { x: (bounds.minX + bounds.maxX) / 2, y: bounds.maxY + chunkSize / 2 }
    case 'west':
      return { x: bounds.minX - chunkSize / 2, y: (bounds.minY + bounds.maxY) / 2 }
    case 'east':
      return { x: bounds.maxX + chunkSize / 2, y: (bounds.minY + bounds.maxY) / 2 }
  }
}

function generateIslandName(index: number): string {
  const prefixes = ['Nova', 'Eco', 'Ori', 'Zen', 'Aura', 'Nex', 'Sol', 'Luna', 'Vex', 'Kira']
  const suffixes = ['terra', 'haven', 'nexus', 'prime', 'core', 'drift', 'reach', 'veil', 'spark']

  const prefix = prefixes[index % prefixes.length]
  const suffix = suffixes[Math.floor(index / prefixes.length) % suffixes.length]

  return `${prefix}${suffix}`
}

// ============================================================================
// GEOLOGICAL EVENTS
// ============================================================================

/**
 * Genera evento geologico casuale
 */
export function generateGeologicalEvent(
  world: World,
  tick: number
): GeologicalEvent | null {
  // Probabilità basata su era e tempo
  const baseChance = 0.001 + (world.time.era * 0.0001)
  if (Math.random() > baseChance) return null

  const eventTypes: GeologicalEvent['type'][] = [
    'earthquake', 'volcanic', 'flood', 'erosion', 'crystallization'
  ]

  const type = eventTypes[Math.floor(Math.random() * eventTypes.length)]

  // Posizione casuale nel mondo
  const center: Vector2D = {
    x: world.bounds.minX + Math.random() * (world.bounds.maxX - world.bounds.minX),
    y: world.bounds.minY + Math.random() * (world.bounds.maxY - world.bounds.minY),
  }

  return {
    type,
    center,
    radius: 5 + Math.random() * 15,
    intensity: 0.3 + Math.random() * 0.7,
    tick,
  }
}

/**
 * Applica evento geologico al mondo
 */
export function applyGeologicalEvent(
  world: World,
  event: GeologicalEvent
): World {
  const resources = [...world.resources]

  switch (event.type) {
    case 'earthquake':
      // Shake positions slightly, no permanent change
      break

    case 'volcanic':
      // Spawn crystal energy resources
      for (let i = 0; i < Math.floor(event.intensity * 5); i++) {
        const angle = Math.random() * Math.PI * 2
        const distance = Math.random() * event.radius
        resources.push(createResource(
          'crystalEnergy',
          {
            x: event.center.x + Math.cos(angle) * distance,
            y: event.center.y + Math.sin(angle) * distance,
          },
          event.tick
        ))
      }
      break

    case 'flood':
      // Nothing permanent
      break

    case 'erosion':
      // Remove some resources in area
      break

    case 'crystallization':
      // Spawn rare resources
      resources.push(createResource(
        'quantumFlux',
        event.center,
        event.tick
      ))
      break
  }

  return {
    ...world,
    resources,
  }
}

function createResource(
  type: Resource['type'],
  position: Vector2D,
  tick: number
): Resource {
  return {
    id: generateId(),
    type,
    position,
    depth: 0,
    quantity: 50 + Math.random() * 50,
    maxQuantity: 100,
    regenerationRate: 0.1,
    createdAtTick: tick,
    physics: {
      mass: 10,
      isMovable: false,
      emitsForce: type === 'crystalEnergy',
      forceType: type === 'crystalEnergy' ? 'attraction' : undefined,
      forceStrength: type === 'crystalEnergy' ? 0.5 : undefined,
      forceRadius: type === 'crystalEnergy' ? 5 : undefined,
    },
    visual: {
      hue: type === 'crystalEnergy' ? 280 : type === 'quantumFlux' ? 180 : 120,
      saturation: 70,
      lightness: 60,
      shape: type === 'crystalEnergy' ? 'crystal' : 'vortex',
      glowing: true,
      glowIntensity: 0.7,
      pulseRate: 0.5,
      scale: 1,
    },
  }
}

// ============================================================================
// BIOME EVOLUTION
// ============================================================================

/**
 * Evolvi biomi nel tempo
 */
export function evolveBiomes(
  biomeGrid: BiomeCell[][],
  tick: number,
  era: number
): BiomeCell[][] {
  // Ogni 10000 ticks, possibilità di shift bioma
  if (tick % 10000 !== 0) return biomeGrid

  return biomeGrid.map((row, y) =>
    row.map((cell, x) => {
      // Piccola probabilità di cambio bioma
      if (Math.random() > 0.01) return cell

      // Determina nuovo bioma basato su vicini e era
      const neighbors = getNeighborBiomes(biomeGrid, x, y)
      const dominantNeighbor = getMostCommon(neighbors)

      if (dominantNeighbor && dominantNeighbor !== cell.type) {
        return {
          ...cell,
          type: dominantNeighbor,
          intensity: cell.intensity * 0.9, // Nuovo bioma inizia debole
        }
      }

      return cell
    })
  )
}

function getNeighborBiomes(grid: BiomeCell[][], x: number, y: number): BiomeType[] {
  const neighbors: BiomeType[] = []
  const offsets = [[-1, 0], [1, 0], [0, -1], [0, 1]]

  for (const [dx, dy] of offsets) {
    const nx = x + dx
    const ny = y + dy
    if (ny >= 0 && ny < grid.length && nx >= 0 && nx < (grid[0]?.length || 0)) {
      neighbors.push(grid[ny][nx].type)
    }
  }

  return neighbors
}

function getMostCommon<T>(arr: T[]): T | null {
  if (arr.length === 0) return null

  const counts = new Map<T, number>()
  for (const item of arr) {
    counts.set(item, (counts.get(item) || 0) + 1)
  }

  let maxItem = arr[0]
  let maxCount = 0
  for (const [item, count] of counts) {
    if (count > maxCount) {
      maxCount = count
      maxItem = item
    }
  }

  return maxItem
}

// ============================================================================
// UTILITY
// ============================================================================

/**
 * Ottieni descrizione della regione
 */
export function getRegionDescription(
  position: Vector2D,
  biomeGrid: BiomeCell[][],
  bounds: { minX: number; minY: number; maxX: number; maxY: number }
): string {
  const gridX = Math.floor(position.x - bounds.minX)
  const gridY = Math.floor(position.y - bounds.minY)

  if (gridY < 0 || gridY >= biomeGrid.length || gridX < 0 || gridX >= (biomeGrid[0]?.length || 0)) {
    return 'Territorio inesplorato'
  }

  const cell = biomeGrid[gridY][gridX]
  const biomeDescriptions: Record<BiomeType, string> = {
    water: 'Acque profonde',
    shallows: 'Acque basse e tranquille',
    land: 'Terra fertile',
    air: 'Altezze ventose',
    depths: 'Abissi oscuri',
    canopy: 'Chioma rigogliosa',
  }

  return biomeDescriptions[cell.type] || 'Regione sconosciuta'
}

/**
 * Trova l'isola più vicina a una posizione
 */
export function findNearestIsland(
  position: Vector2D,
  islands: Island[]
): Island | null {
  if (islands.length === 0) return null

  let nearest = islands[0]
  let minDist = Infinity

  for (const island of islands) {
    const dx = position.x - (island.position.x + island.width / 2)
    const dy = position.y - (island.position.y + island.height / 2)
    const dist = Math.sqrt(dx * dx + dy * dy)

    if (dist < minDist) {
      minDist = dist
      nearest = island
    }
  }

  return nearest
}
