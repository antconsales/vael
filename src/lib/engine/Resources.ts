/**
 * VAEL - Resource System
 *
 * Sistema per generare e gestire le risorse fisiche nel mondo VAEL.
 * Le risorse sono oggetti con cui le Animae possono interagire:
 * - Cibo (organic, dreamEssence, crystalEnergy)
 * - Materiali (mineral, liquid)
 * - Materiali alieni (voidMatter, timeSand, quantumFlux)
 *
 * Ciclo di vita:
 * Resource -> consumata -> Anima guadagna energia -> produce Waste
 * Waste -> decomposizione -> fertilizer -> nuova Resource
 */

import {
  Resource,
  MaterialType,
  ResourcePhysics,
  ResourceVisual,
  Waste,
  Vector2D,
  Vector3D,
  WorldBounds,
} from '../types'
import { RESOURCES, MATERIAL_PROPERTIES, METABOLISM } from './constants'
import { generateId, randomBetween, randomChance, clamp } from './utils'

// ============================================================================
// GENERAZIONE RISORSE
// ============================================================================

/**
 * Genera le risorse iniziali per un mondo.
 * Distribuzione bilanciata: centro + bordi + angoli per incoraggiare espansione Game of Life.
 */
export function generateInitialResources(
  bounds: WorldBounds,
  tick: number,
  count: number = RESOURCES.INITIAL_COUNT
): Resource[] {
  const resources: Resource[] = []
  const width = bounds.maxX - bounds.minX
  const height = bounds.maxY - bounds.minY

  // 40% risorse al centro (come prima)
  const centerCount = Math.floor(count * 0.4)
  for (let i = 0; i < centerCount; i++) {
    const type = selectRandomMaterialType()
    const resource = createResource(type, bounds, tick)
    if (!isTooClose(resources, resource.position)) {
      resources.push(resource)
    }
  }

  // 30% risorse ai bordi (NUOVE - per attirare le Animae verso l'esterno)
  const borderCount = Math.floor(count * 0.3)
  for (let i = 0; i < borderCount; i++) {
    const type = selectRandomMaterialType()
    const borderPosition = generateBorderPosition(bounds, width, height)
    const resource = createResource(type, bounds, tick, borderPosition)
    if (!isTooClose(resources, resource.position)) {
      resources.push(resource)
    }
  }

  // 20% risorse agli angoli (zone "frontier" - risorse rare e preziose)
  const cornerCount = Math.floor(count * 0.2)
  for (let i = 0; i < cornerCount; i++) {
    // Agli angoli spawn risorse più rare (dreamEssence, crystalEnergy)
    const type = selectFrontierMaterialType()
    const cornerPosition = generateCornerPosition(bounds, width, height)
    const resource = createResource(type, bounds, tick, cornerPosition)
    // Risorse frontier sono più abbondanti per attirare le Animae
    resource.quantity = Math.floor(resource.quantity * 1.5)
    resource.maxQuantity = Math.floor(resource.maxQuantity * 1.5)
    if (!isTooClose(resources, resource.position)) {
      resources.push(resource)
    }
  }

  // 10% sparse ovunque per varietà
  const sparseCount = Math.floor(count * 0.1)
  for (let i = 0; i < sparseCount; i++) {
    const type = selectRandomMaterialType()
    const resource = createResource(type, bounds, tick)
    if (!isTooClose(resources, resource.position)) {
      resources.push(resource)
    }
  }

  return resources
}

/**
 * Genera una posizione casuale lungo i bordi del mondo.
 */
function generateBorderPosition(bounds: WorldBounds, width: number, height: number): Vector2D {
  const borderWidth = 8 // Spessore della zona bordo
  const side = Math.floor(Math.random() * 4)

  switch (side) {
    case 0: // Top
      return {
        x: bounds.minX + randomBetween(borderWidth, width - borderWidth),
        y: bounds.minY + randomBetween(2, borderWidth),
      }
    case 1: // Bottom
      return {
        x: bounds.minX + randomBetween(borderWidth, width - borderWidth),
        y: bounds.maxY - randomBetween(2, borderWidth),
      }
    case 2: // Left
      return {
        x: bounds.minX + randomBetween(2, borderWidth),
        y: bounds.minY + randomBetween(borderWidth, height - borderWidth),
      }
    case 3: // Right
    default:
      return {
        x: bounds.maxX - randomBetween(2, borderWidth),
        y: bounds.minY + randomBetween(borderWidth, height - borderWidth),
      }
  }
}

/**
 * Genera una posizione negli angoli del mondo (zone frontier).
 */
function generateCornerPosition(bounds: WorldBounds, width: number, height: number): Vector2D {
  const cornerSize = 12 // Dimensione area angolo
  const corner = Math.floor(Math.random() * 4)

  switch (corner) {
    case 0: // Top-Left
      return {
        x: bounds.minX + randomBetween(3, cornerSize),
        y: bounds.minY + randomBetween(3, cornerSize),
      }
    case 1: // Top-Right
      return {
        x: bounds.maxX - randomBetween(3, cornerSize),
        y: bounds.minY + randomBetween(3, cornerSize),
      }
    case 2: // Bottom-Left
      return {
        x: bounds.minX + randomBetween(3, cornerSize),
        y: bounds.maxY - randomBetween(3, cornerSize),
      }
    case 3: // Bottom-Right
    default:
      return {
        x: bounds.maxX - randomBetween(3, cornerSize),
        y: bounds.maxY - randomBetween(3, cornerSize),
      }
  }
}

/**
 * Seleziona un tipo di materiale per le zone frontier (più preziosi).
 */
function selectFrontierMaterialType(): MaterialType {
  const frontierWeights = {
    dreamEssence: 30,
    crystalEnergy: 25,
    organic: 20,
    liquid: 15,
    quantumFlux: 10,
  }

  const total = Object.values(frontierWeights).reduce((sum, w) => sum + w, 0)
  let random = Math.random() * total

  for (const [type, weight] of Object.entries(frontierWeights)) {
    random -= weight
    if (random <= 0) {
      return type as MaterialType
    }
  }

  return 'dreamEssence'
}

/**
 * Verifica se una posizione è troppo vicina alle risorse esistenti.
 */
function isTooClose(resources: Resource[], position: Vector2D): boolean {
  return resources.some(r =>
    distance(r.position, position) < RESOURCES.MIN_SPACING
  )
}

/**
 * Crea una nuova risorsa di un tipo specifico.
 */
export function createResource(
  type: MaterialType,
  bounds: WorldBounds,
  tick: number,
  position?: Vector2D
): Resource {
  const props = MATERIAL_PROPERTIES[type]
  const depthPreference = RESOURCES.DEPTH_PREFERENCE[type]

  // Posizione casuale se non specificata
  const pos = position || {
    x: randomBetween(bounds.minX + 2, bounds.maxX - 2),
    y: randomBetween(bounds.minY + 2, bounds.maxY - 2),
  }

  // Profondità basata sulla preferenza del tipo
  let depth = depthPreference
  // Variazione casuale del 20% per depth 0
  if (depthPreference === 0 && randomChance(0.2)) {
    depth = randomChance(0.5) ? 1 : -1
  }

  // Quantità iniziale (70-100% del max)
  const quantity = Math.floor(props.maxQuantity * randomBetween(0.7, 1.0))

  // Proprietà fisiche
  const physics: ResourcePhysics = {
    mass: props.mass,
    isMovable: props.isMovable,
    emitsForce: props.emitsForce,
    forceType: ('forceType' in props ? props.forceType : undefined) as ResourcePhysics['forceType'],
    forceStrength: 'forceStrength' in props ? props.forceStrength : undefined,
    forceRadius: 'forceRadius' in props ? props.forceRadius : undefined,
  }

  // Proprietà visive
  const visual: ResourceVisual = {
    hue: type === 'quantumFlux'
      ? Math.floor(Math.random() * 360) // Colore casuale per quantum
      : props.hue,
    saturation: props.glowing ? 80 : 60,
    lightness: props.glowing ? 60 : 45,
    shape: props.shape,
    glowing: props.glowing,
    glowIntensity: props.glowing ? randomBetween(0.5, 1.0) : 0,
    pulseRate: props.glowing ? randomBetween(0.5, 2.0) : 0,
    scale: randomBetween(0.8, 1.2),
  }

  return {
    id: generateId(),
    type,
    position: pos,
    depth,
    quantity,
    maxQuantity: props.maxQuantity,
    regenerationRate: props.regenerationRate,
    createdAtTick: tick,
    physics,
    visual,
  }
}

/**
 * Seleziona un tipo di materiale casuale basato sui pesi di spawn.
 */
function selectRandomMaterialType(): MaterialType {
  const weights = RESOURCES.SPAWN_WEIGHTS
  const total = Object.values(weights).reduce((sum, w) => sum + w, 0)
  let random = Math.random() * total

  for (const [type, weight] of Object.entries(weights)) {
    random -= weight
    if (random <= 0) {
      return type as MaterialType
    }
  }

  return 'organic' // Fallback
}

// ============================================================================
// TICK RISORSE
// ============================================================================

/**
 * Aggiorna tutte le risorse per un tick.
 * - Rigenera quantità
 * - Gestisce effetti speciali (quantum)
 * - Rimuove risorse esaurite
 */
export function tickResources(
  resources: Resource[],
  tick: number,
  bounds: WorldBounds
): { resources: Resource[]; spawned: Resource[] } {
  const updatedResources: Resource[] = []
  const spawnedResources: Resource[] = []

  for (const resource of resources) {
    // Rigenerazione
    if (resource.regenerationRate > 0 && resource.quantity < resource.maxQuantity) {
      resource.quantity = Math.min(
        resource.maxQuantity,
        resource.quantity + resource.regenerationRate
      )
    }

    // Effetti speciali per quantumFlux
    if (resource.type === 'quantumFlux') {
      const quantumProps = MATERIAL_PROPERTIES.quantumFlux

      // Cambio colore
      resource.visual.hue = (resource.visual.hue + 5) % 360

      // Possibilità di duplicarsi o svanire
      if (randomChance(quantumProps.quantumChance)) {
        if (randomChance(0.5)) {
          // Duplica
          const clone = createResource('quantumFlux', bounds, tick, {
            x: resource.position.x + randomBetween(-3, 3),
            y: resource.position.y + randomBetween(-3, 3),
          })
          clone.quantity = Math.floor(resource.quantity / 2)
          resource.quantity = Math.ceil(resource.quantity / 2)
          spawnedResources.push(clone)
        } else {
          // Svanisce (dimezza quantità)
          resource.quantity = Math.floor(resource.quantity / 2)
        }
      }
    }

    // Mantieni solo risorse con quantità > 0
    if (resource.quantity > 0) {
      updatedResources.push(resource)
    }
  }

  return { resources: updatedResources, spawned: spawnedResources }
}

// ============================================================================
// CONSUMO RISORSE
// ============================================================================

/**
 * Tenta di consumare una risorsa.
 * Ritorna l'energia guadagnata e la quantità consumata.
 */
export function consumeResource(
  resource: Resource,
  amount: number,
  preferredFood: MaterialType[]
): { energyGained: number; consumed: number; remaining: number } {
  const props = MATERIAL_PROPERTIES[resource.type]

  // Limita alla quantità disponibile
  const consumed = Math.min(amount, resource.quantity)
  resource.quantity -= consumed

  // Calcola energia base
  let energyGained = props.energyValue * consumed

  // Bonus se cibo preferito
  if (preferredFood.includes(resource.type)) {
    energyGained *= METABOLISM.PREFERRED_FOOD_BONUS
  }

  // Penalità se non commestibile (mineral)
  if (props.energyValue === 0) {
    energyGained = -5 * consumed // Mangiare rocce fa male!
  }

  return {
    energyGained,
    consumed,
    remaining: resource.quantity,
  }
}

/**
 * Trova le risorse nel raggio di una posizione.
 */
export function findResourcesNearby(
  resources: Resource[],
  position: Vector2D,
  radius: number,
  depth?: number
): Resource[] {
  return resources.filter(r => {
    const dist = distance(r.position, position)
    const depthMatch = depth === undefined || r.depth === depth
    return dist <= radius && depthMatch
  })
}

/**
 * Trova la risorsa più vicina di un certo tipo.
 */
export function findNearestResource(
  resources: Resource[],
  position: Vector2D,
  types?: MaterialType[],
  depth?: number
): Resource | null {
  let nearest: Resource | null = null
  let nearestDist = Infinity

  for (const resource of resources) {
    // Filtra per tipo se specificato
    if (types && !types.includes(resource.type)) continue

    // Filtra per depth se specificato
    if (depth !== undefined && resource.depth !== depth) continue

    const dist = distance(resource.position, position)
    if (dist < nearestDist) {
      nearestDist = dist
      nearest = resource
    }
  }

  return nearest
}

// ============================================================================
// SISTEMA WASTE
// ============================================================================

/**
 * Crea un nuovo scarto.
 */
export function createWaste(
  position: Vector2D,
  depth: number,
  quantity: number,
  sourceMaterial: MaterialType,
  tick: number
): Waste {
  return {
    id: generateId(),
    position: { ...position },
    depth,
    quantity,
    sourceMaterial,
    createdAtTick: tick,
    decompositionProgress: 0,
  }
}

/**
 * Aggiorna tutti gli scarti per un tick.
 * - Avanza decomposizione
 * - Converte in fertilizer (nuove risorse)
 */
export function tickWastes(
  wastes: Waste[],
  tick: number,
  bounds: WorldBounds
): { wastes: Waste[]; newResources: Resource[] } {
  const updatedWastes: Waste[] = []
  const newResources: Resource[] = []

  for (const waste of wastes) {
    // Avanza decomposizione
    waste.decompositionProgress += 1 / METABOLISM.WASTE_DECOMPOSITION_TIME

    if (waste.decompositionProgress >= 1) {
      // Completamente decomposto - possibilità di diventare fertilizer
      if (randomChance(METABOLISM.FERTILIZER_CHANCE)) {
        // Crea nuova risorsa organic
        const newResource = createResource('organic', bounds, tick, waste.position)
        newResource.quantity = Math.floor(waste.quantity * 0.5)
        newResource.depth = waste.depth
        newResources.push(newResource)
      }
      // Non aggiungere waste a updatedWastes (rimosso)
    } else {
      updatedWastes.push(waste)
    }
  }

  return { wastes: updatedWastes, newResources }
}

// ============================================================================
// SPAWN RISORSE
// ============================================================================

/**
 * Spawna una risorsa casuale se sotto il limite.
 */
export function maybeSpawnResource(
  resources: Resource[],
  bounds: WorldBounds,
  tick: number,
  maxResources: number = RESOURCES.MAX_PER_ISLAND
): Resource | null {
  // Non spawnare se al limite
  if (resources.length >= maxResources) return null

  // Probabilità più alta di spawn per incoraggiare espansione
  if (!randomChance(0.003)) return null

  const width = bounds.maxX - bounds.minX
  const height = bounds.maxY - bounds.minY

  // 50% chance di spawnare ai bordi/frontiere per attirare Animae verso l'esterno
  if (randomChance(0.5)) {
    // Spawn frontier resource
    const type = selectFrontierMaterialType()
    const position = randomChance(0.5)
      ? generateBorderPosition(bounds, width, height)
      : generateCornerPosition(bounds, width, height)
    const resource = createResource(type, bounds, tick, position)
    resource.quantity = Math.floor(resource.quantity * 1.3) // Bonus quantità
    return resource
  }

  // 50% spawn normale casuale
  const type = selectRandomMaterialType()
  return createResource(type, bounds, tick)
}

/**
 * Spawna una risorsa specifica (per effetti meteo).
 */
export function spawnResourceOfType(
  type: MaterialType,
  bounds: WorldBounds,
  tick: number,
  nearPosition?: Vector2D
): Resource {
  const position = nearPosition
    ? {
        x: clamp(nearPosition.x + randomBetween(-5, 5), bounds.minX, bounds.maxX),
        y: clamp(nearPosition.y + randomBetween(-5, 5), bounds.minY, bounds.maxY),
      }
    : undefined

  return createResource(type, bounds, tick, position)
}

// ============================================================================
// EFFETTI FISICI
// ============================================================================

/**
 * Calcola la forza esercitata da una risorsa su una posizione.
 */
export function getResourceForce(
  resource: Resource,
  position: Vector2D
): Vector2D | null {
  if (!resource.physics.emitsForce) return null

  const dist = distance(resource.position, position)
  const radius = resource.physics.forceRadius || 5

  if (dist > radius || dist < 0.1) return null

  // Forza inversamente proporzionale alla distanza
  const strength = (resource.physics.forceStrength || 1) * (1 - dist / radius)

  // Direzione dalla risorsa alla posizione
  const dx = position.x - resource.position.x
  const dy = position.y - resource.position.y
  const len = Math.sqrt(dx * dx + dy * dy)

  if (len < 0.1) return null

  const dirX = dx / len
  const dirY = dy / len

  // Attrazione o repulsione
  const sign = resource.physics.forceType === 'repulsion' ? 1 : -1

  return {
    x: dirX * strength * sign,
    y: dirY * strength * sign,
  }
}

/**
 * Calcola la forza totale da tutte le risorse vicine.
 */
export function getTotalResourceForce(
  resources: Resource[],
  position: Vector2D,
  depth: number
): Vector3D {
  const totalForce = { x: 0, y: 0, z: 0 }

  for (const resource of resources) {
    // Solo risorse allo stesso depth
    if (resource.depth !== depth) continue

    const force = getResourceForce(resource, position)
    if (force) {
      totalForce.x += force.x
      totalForce.y += force.y
    }
  }

  return totalForce
}

// ============================================================================
// UTILITY
// ============================================================================

function distance(a: Vector2D, b: Vector2D): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

/**
 * Verifica se una posizione è adatta per spawn (non troppo vicina ad altre risorse).
 */
export function isValidSpawnPosition(
  position: Vector2D,
  resources: Resource[],
  minSpacing: number = RESOURCES.MIN_SPACING
): boolean {
  return !resources.some(r => distance(r.position, position) < minSpacing)
}

/**
 * Ottiene info su una risorsa per la UI.
 */
export function getResourceInfo(resource: Resource): {
  name: string
  energyValue: number
  isEdible: boolean
  isHazardous: boolean
} {
  const props = MATERIAL_PROPERTIES[resource.type]
  return {
    name: props.name,
    energyValue: props.energyValue,
    isEdible: props.energyValue > 0,
    isHazardous: props.energyValue < 0 || resource.type === 'voidMatter',
  }
}
