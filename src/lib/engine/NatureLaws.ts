/**
 * VAEL - Natural Laws System
 *
 * Le leggi fondamentali che governano l'universo VAEL.
 * Ispirate alla termodinamica, ecologia e fisica, ma con twist alieni.
 *
 * PRINCIPI:
 * 1. Conservazione dell'energia - L'energia non si crea né distrugge
 * 2. Entropia - Il disordine aumenta, la vita lo combatte
 * 3. Carrying Capacity - Ogni zona ha un limite di supporto
 * 4. Flusso trofico - Produttori → Consumatori → Decompositori
 * 5. Competizione - Risorse limitate = selezione naturale
 * 6. Simbiosi - Cooperazione può essere più efficiente
 */

import type {
  Anima,
  Resource,
  Zone,
  ZoneType,
  WorldBounds,
  Vector2D,
} from '../types'
import { WORLD, ZONES, RESOURCES, ANIMA } from './constants'
import { generateId, randomBetween, randomChance, distance } from './utils'

// ============================================================================
// COSTANTI LEGGI NATURALI
// ============================================================================

export const NATURE_LAWS = {
  // === TERMODINAMICA ===
  /** Efficienza conversione energia (niente è 100% efficiente) */
  ENERGY_TRANSFER_EFFICIENCY: 0.7,

  /** Energia persa come "calore" per tick */
  ENTROPY_LOSS_RATE: 0.02,

  /** Energia minima per esistere */
  EXISTENCE_THRESHOLD: 5,

  /** Energia solare/ambientale che entra nel sistema per tick */
  AMBIENT_ENERGY_INPUT: 50,

  // === CARRYING CAPACITY ===
  /** Animae per unità di area (base) */
  BASE_DENSITY_LIMIT: 0.02,

  /** Moltiplicatore carrying capacity per zona fertile (Grove) */
  FERTILE_ZONE_MULTIPLIER: 2.0,

  /** Moltiplicatore carrying capacity per zona ostile (Depths) */
  HOSTILE_ZONE_MULTIPLIER: 0.5,

  /** Penalità nascite quando vicino al limite */
  OVERCROWDING_BIRTH_PENALTY: 0.1,

  /** Penalità energia quando oltre il limite */
  OVERCROWDING_ENERGY_PENALTY: 0.5,

  // === CATENA TROFICA ===
  /** Livelli trofici */
  TROPHIC_LEVELS: {
    PRODUCER: 1,      // Genera energia (tipo piante)
    PRIMARY: 2,       // Mangia produttori
    SECONDARY: 3,     // Mangia primari
    APEX: 4,          // Predatore apicale
    DECOMPOSER: 0,    // Ricicla materia morta
  },

  /** Perdita energia per livello trofico (10% rule) */
  TROPHIC_EFFICIENCY: 0.1,

  // === COMPETIZIONE ===
  /** Raggio competizione per risorse */
  COMPETITION_RADIUS: 8,

  /** Penalità fitness per competitor nella stessa nicchia */
  COMPETITION_PENALTY: 0.05,

  /** Bonus cooperazione se stessa specie/famiglia */
  KIN_COOPERATION_BONUS: 0.1,

  // === TERRITORIO ===
  /** Raggio territorio base */
  BASE_TERRITORY_RADIUS: 5,

  /** Energia necessaria per mantenere territorio */
  TERRITORY_MAINTENANCE_COST: 0.1,

  /** Bonus risorse nel proprio territorio */
  TERRITORY_RESOURCE_BONUS: 1.3,

  // === AGGREGAZIONE CELLULARE ===
  /** Distanza massima per aggregazione */
  AGGREGATION_DISTANCE: 2,

  /** Tick minimi insieme per iniziare aggregazione */
  AGGREGATION_TIME_THRESHOLD: 100,

  /** Compatibilità genetica minima per aggregarsi */
  GENETIC_COMPATIBILITY_THRESHOLD: 0.6,

  /** Massimo cellule per organismo */
  MAX_ORGANISM_SIZE: 20,

  /** Bonus efficienza per organismo aggregato */
  ORGANISM_EFFICIENCY_BONUS: 0.15,
} as const

// ============================================================================
// TIPI
// ============================================================================

export interface CarryingCapacity {
  zone: ZoneType
  maxPopulation: number
  currentPopulation: number
  utilizationRate: number  // 0-1, quanto è "piena"
  stressLevel: number      // 0-1, stress da sovrappopolazione
}

export interface TrophicLevel {
  level: number
  name: string
  energySource: 'ambient' | 'producer' | 'consumer' | 'decomposition'
  efficiency: number
}

export interface Territory {
  id: string
  ownerId: string
  ownerName: string
  center: Vector2D
  radius: number
  claimedAtTick: number
  strength: number      // 0-1, quanto è difeso
  resources: string[]   // ID risorse nel territorio
}

export interface Organism {
  id: string
  name: string
  cells: string[]       // ID Animae che compongono l'organismo
  leader: string        // ID cellula leader
  formation: 'cluster' | 'line' | 'ring' | 'star'
  cohesion: number      // 0-1, quanto sono unite
  specializations: Map<string, CellRole>
  createdAtTick: number
  age: number
}

export type CellRole =
  | 'locomotion'    // Movimento
  | 'sensing'       // Percezione
  | 'feeding'       // Alimentazione
  | 'defense'       // Difesa
  | 'reproduction'  // Riproduzione
  | 'coordination'  // Cervello/coordinamento
  | 'storage'       // Riserva energia
  | 'general'       // Non specializzata

export interface EcosystemState {
  totalEnergy: number
  energyFlow: {
    input: number       // Energia che entra (ambientale)
    consumed: number    // Energia usata dalle Animae
    lost: number        // Energia persa (entropia)
    recycled: number    // Energia recuperata (decomposizione)
  }
  carryingCapacities: Map<ZoneType, CarryingCapacity>
  territories: Territory[]
  organisms: Organism[]
  trophicDistribution: Map<number, number>  // Livello → conteggio
}

// ============================================================================
// SINGLETON STATE
// ============================================================================

let ecosystemState: EcosystemState | null = null

export function getEcosystemState(): EcosystemState {
  if (!ecosystemState) {
    ecosystemState = createInitialEcosystemState()
  }
  return ecosystemState
}

function createInitialEcosystemState(): EcosystemState {
  const capacities = new Map<ZoneType, CarryingCapacity>()

  for (const [zoneType, zoneConfig] of Object.entries(ZONES)) {
    const baseCapacity = calculateZoneCapacity(zoneType as ZoneType)
    capacities.set(zoneType as ZoneType, {
      zone: zoneType as ZoneType,
      maxPopulation: baseCapacity,
      currentPopulation: 0,
      utilizationRate: 0,
      stressLevel: 0,
    })
  }

  return {
    totalEnergy: WORLD.TOTAL_WORLD_ENERGY,
    energyFlow: {
      input: 0,
      consumed: 0,
      lost: 0,
      recycled: 0,
    },
    carryingCapacities: capacities,
    territories: [],
    organisms: [],
    trophicDistribution: new Map([
      [0, 0],  // Decomposers
      [1, 0],  // Producers
      [2, 0],  // Primary
      [3, 0],  // Secondary
      [4, 0],  // Apex
    ]),
  }
}

// ============================================================================
// TERMODINAMICA - Conservazione e flusso energia
// ============================================================================

/**
 * Calcola il flusso di energia nel sistema per un tick.
 * L'energia totale deve essere conservata (input - output = delta).
 */
export function calculateEnergyFlow(
  animae: Anima[],
  resources: Resource[],
  tick: number
): { input: number; consumed: number; lost: number; recycled: number } {
  const living = animae.filter(a => a.transcendedAtTick === null)

  // Input: energia ambientale (sole, geotermica, etc)
  const input = NATURE_LAWS.AMBIENT_ENERGY_INPUT

  // Consumo: energia usata dalle Animae per vivere
  const consumed = living.reduce((sum, a) => {
    const baseDrain = ANIMA.BASE_ENERGY_DRAIN
    const activityCost = a.state === 'resting' ? 0.5 : 1.0
    return sum + baseDrain * activityCost
  }, 0)

  // Persa: entropia, inefficienza
  const lost = consumed * NATURE_LAWS.ENTROPY_LOSS_RATE

  // Riciclata: decomposizione scarti → nuove risorse
  // (calcolato altrove, qui è una stima)
  const recycled = resources
    .filter(r => r.type === 'organic')
    .reduce((sum, r) => sum + r.regenerationRate, 0)

  // Aggiorna stato globale
  const state = getEcosystemState()
  state.energyFlow = { input, consumed, lost, recycled }
  state.totalEnergy = Math.max(0, state.totalEnergy + input - consumed - lost + recycled)

  return { input, consumed, lost, recycled }
}

/**
 * Trasferimento energia tra Animae (es. sharing, predazione).
 * Applica efficienza < 100%.
 */
export function transferEnergy(
  from: Anima,
  to: Anima,
  amount: number,
  type: 'share' | 'predation' | 'symbiosis'
): { fromEnergy: number; toEnergy: number; lost: number } {
  const efficiency = type === 'symbiosis'
    ? NATURE_LAWS.ENERGY_TRANSFER_EFFICIENCY + 0.1  // Simbiosi più efficiente
    : NATURE_LAWS.ENERGY_TRANSFER_EFFICIENCY

  const actualTransfer = Math.min(amount, from.energy - NATURE_LAWS.EXISTENCE_THRESHOLD)
  const received = actualTransfer * efficiency
  const lost = actualTransfer - received

  return {
    fromEnergy: from.energy - actualTransfer,
    toEnergy: Math.min(ANIMA.MAX_ENERGY, to.energy + received),
    lost,
  }
}

// ============================================================================
// CARRYING CAPACITY - Limiti popolazione per zona
// ============================================================================

/**
 * Calcola la capacità di supporto per una zona.
 */
function calculateZoneCapacity(zoneType: ZoneType): number {
  const zoneConfig = ZONES[zoneType]
  const baseArea = (WORLD.WIDTH * WORLD.HEIGHT) / 6  // Assumendo ~6 zone
  const baseCapacity = baseArea * NATURE_LAWS.BASE_DENSITY_LIMIT

  // Modifica basata su tipo zona
  let multiplier = 1.0
  switch (zoneType) {
    case 'grove':
      multiplier = NATURE_LAWS.FERTILE_ZONE_MULTIPLIER
      break
    case 'depths':
      multiplier = NATURE_LAWS.HOSTILE_ZONE_MULTIPLIER
      break
    case 'frontier':
      multiplier = 1.5  // Frontiere hanno spazio ma poche risorse
      break
    case 'peaks':
      multiplier = 0.7
      break
  }

  return Math.floor(baseCapacity * multiplier)
}

/**
 * Aggiorna le carrying capacity basandosi sulla popolazione attuale.
 */
export function updateCarryingCapacities(
  animae: Anima[],
  getZoneAt: (pos: Vector2D) => ZoneType
): Map<ZoneType, CarryingCapacity> {
  const state = getEcosystemState()
  const living = animae.filter(a => a.transcendedAtTick === null)

  // Reset conteggi
  for (const cap of state.carryingCapacities.values()) {
    cap.currentPopulation = 0
  }

  // Conta Animae per zona
  for (const anima of living) {
    const zone = getZoneAt(anima.position)
    const cap = state.carryingCapacities.get(zone)
    if (cap) {
      cap.currentPopulation++
    }
  }

  // Calcola utilizzo e stress
  for (const cap of state.carryingCapacities.values()) {
    cap.utilizationRate = cap.maxPopulation > 0
      ? cap.currentPopulation / cap.maxPopulation
      : 0

    // Stress aumenta esponenzialmente quando oltre il 80%
    if (cap.utilizationRate > 0.8) {
      cap.stressLevel = Math.pow((cap.utilizationRate - 0.8) * 5, 2)
    } else {
      cap.stressLevel = 0
    }
  }

  return state.carryingCapacities
}

/**
 * Ottieni modificatore nascite basato su carrying capacity.
 */
export function getBirthModifierFromCapacity(zone: ZoneType): number {
  const state = getEcosystemState()
  const cap = state.carryingCapacities.get(zone)

  if (!cap) return 1.0

  // Oltre il 100%: nascite quasi impossibili
  if (cap.utilizationRate >= 1.0) {
    return NATURE_LAWS.OVERCROWDING_BIRTH_PENALTY
  }

  // 80-100%: nascite ridotte linearmente
  if (cap.utilizationRate >= 0.8) {
    return 1.0 - (cap.utilizationRate - 0.8) * 4
  }

  // Sotto 50%: bonus nascite (la natura riempie i vuoti)
  if (cap.utilizationRate < 0.5) {
    return 1.0 + (0.5 - cap.utilizationRate) * 0.5
  }

  return 1.0
}

/**
 * Ottieni modificatore energia basato su densità.
 */
export function getEnergyModifierFromDensity(zone: ZoneType): number {
  const state = getEcosystemState()
  const cap = state.carryingCapacities.get(zone)

  if (!cap) return 1.0

  // Sovrappopolazione: più competizione = più energia spesa
  if (cap.utilizationRate > 1.0) {
    return 1.0 + (cap.utilizationRate - 1.0) * NATURE_LAWS.OVERCROWDING_ENERGY_PENALTY
  }

  return 1.0
}

/**
 * Ottieni modificatore morte basato su densità popolazione.
 * Quando la popolazione supera la carrying capacity, la morte naturale aumenta.
 * Questo permette auto-bilanciamento senza hard cap.
 */
export function getDeathModifierFromDensity(zone: ZoneType): number {
  const state = getEcosystemState()
  const cap = state.carryingCapacities.get(zone)

  if (!cap) return 1.0

  // Sotto il 100%: nessun aumento di morte
  if (cap.utilizationRate <= 1.0) {
    return 1.0
  }

  // Oltre 100%: morte aumenta esponenzialmente (più aggressivo per auto-bilanciamento)
  // 110% → 1.8x morte
  // 120% → 2.6x morte
  // 150% → 5.0x morte
  const overpopulationFactor = cap.utilizationRate - 1.0
  return 1.0 + overpopulationFactor * 8.0
}

/**
 * Ottieni modificatore morte globale basato su popolazione totale.
 * Usato quando non si conosce la zona specifica.
 */
export function getGlobalDeathModifier(totalPopulation: number, softCap: number): number {
  if (totalPopulation <= softCap) {
    return 1.0
  }

  // Oltre soft cap: morte aumenta gradualmente
  const overRatio = totalPopulation / softCap
  // 1.5x softCap → 1.5x morte
  // 2x softCap → 2x morte
  return Math.min(overRatio, 3.0)
}

// ============================================================================
// COMPETIZIONE E NICCHIE ECOLOGICHE
// ============================================================================

export interface CompetitionResult {
  competitorIds: string[]
  competitionIntensity: number  // 0-1
  resourcesContested: number
  winner?: string  // ID del più forte
}

/**
 * Calcola la competizione tra Animae vicine.
 */
export function calculateCompetition(
  anima: Anima,
  nearby: Anima[],
  resources: Resource[]
): CompetitionResult {
  const competitors: string[] = []
  let intensity = 0

  // Trova competitor nella stessa nicchia
  for (const other of nearby) {
    if (other.id === anima.id) continue

    const dist = distance(anima.position, other.position)
    if (dist > NATURE_LAWS.COMPETITION_RADIUS) continue

    // Nicchia simile = più competizione
    const nicheSimilarity = calculateNicheSimilarity(anima, other)
    if (nicheSimilarity > 0.5) {
      competitors.push(other.id)
      intensity += nicheSimilarity * (1 - dist / NATURE_LAWS.COMPETITION_RADIUS)
    }
  }

  // Conta risorse contese
  const resourcesNearby = resources.filter(r =>
    distance(anima.position, r.position) < NATURE_LAWS.COMPETITION_RADIUS
  )

  // Normalizza intensità
  intensity = Math.min(1, intensity / Math.max(1, competitors.length))

  // Determina vincitore (se competizione alta)
  let winner: string | undefined
  if (intensity > 0.7 && competitors.length > 0) {
    const allCompetitors = [anima, ...nearby.filter(n => competitors.includes(n.id))]
    const strongest = allCompetitors.reduce((best, curr) =>
      calculateCompetitiveStrength(curr) > calculateCompetitiveStrength(best) ? curr : best
    )
    winner = strongest.id
  }

  return {
    competitorIds: competitors,
    competitionIntensity: intensity,
    resourcesContested: resourcesNearby.length,
    winner,
  }
}

/**
 * Calcola similarità di nicchia ecologica tra due Animae.
 */
function calculateNicheSimilarity(a: Anima, b: Anima): number {
  let similarity = 0
  let factors = 0

  // Dimensione simile = stessa nicchia alimentare
  const sizeDiff = Math.abs(a.size - b.size) / ANIMA.MAX_SIZE
  similarity += 1 - sizeDiff
  factors++

  // Personalità simili = comportamenti simili
  const curiosityDiff = Math.abs(a.personality.curiosity - b.personality.curiosity)
  const socialDiff = Math.abs(a.personality.sociality - b.personality.sociality)
  similarity += 1 - (curiosityDiff + socialDiff) / 2
  factors++

  // Stessa profondità = stesso habitat
  const depthMatch = a.position.z === b.position.z ? 1 : 0.5
  similarity += depthMatch
  factors++

  // Cibo preferito simile
  const foodA = new Set(a.metabolism?.preferredFood || [])
  const foodB = new Set(b.metabolism?.preferredFood || [])
  const foodOverlap = [...foodA].filter(f => foodB.has(f)).length
  const foodSimilarity = foodOverlap / Math.max(1, Math.max(foodA.size, foodB.size))
  similarity += foodSimilarity
  factors++

  return similarity / factors
}

/**
 * Calcola forza competitiva di un'Anima.
 */
function calculateCompetitiveStrength(anima: Anima): number {
  let strength = 0

  // Energia
  strength += anima.energy / ANIMA.MAX_ENERGY * 0.3

  // Dimensione
  strength += anima.size / ANIMA.MAX_SIZE * 0.2

  // Età (esperienza)
  strength += Math.min(1, anima.age / 5000) * 0.2

  // Appendici difensive/offensive
  const appendages = anima.body?.appendages || []
  const defensiveCount = appendages.filter(a =>
    ['spike', 'shell', 'claw', 'stinger', 'toxin'].includes(a.type)
  ).length
  strength += Math.min(0.3, defensiveCount * 0.1)

  return strength
}

/**
 * Calcola bonus/malus fitness da competizione.
 */
export function getCompetitionFitnessModifier(
  competition: CompetitionResult,
  isWinner: boolean
): number {
  if (competition.competitionIntensity < 0.3) return 0

  const basePenalty = competition.competitionIntensity * NATURE_LAWS.COMPETITION_PENALTY

  if (isWinner) {
    // Vincitore: penalty ridotto + bonus risorse
    return -basePenalty * 0.3 + 0.05
  } else {
    // Perdente: penalty pieno
    return -basePenalty
  }
}

// ============================================================================
// COOPERAZIONE E SIMBIOSI
// ============================================================================

/**
 * Verifica se due Animae possono cooperare (parentela o legame).
 */
export function canCooperate(a: Anima, b: Anima): boolean {
  // Parenti stretti
  if (a.lineage.some(id => b.lineage.includes(id))) return true

  // Legame esistente
  if (a.relationships.some(r => r.targetId === b.id && r.strength > 0.5)) return true

  // Generazione simile (stessa "coorte")
  if (Math.abs(a.generation - b.generation) <= 1) return true

  return false
}

/**
 * Calcola bonus cooperazione.
 */
export function getCooperationBonus(a: Anima, b: Anima): number {
  if (!canCooperate(a, b)) return 0

  let bonus = NATURE_LAWS.KIN_COOPERATION_BONUS

  // Bonus extra per parenti diretti
  if (a.lineage[0] === b.id || b.lineage[0] === a.id) {
    bonus *= 2
  }

  // Bonus per legami forti
  const relationship = a.relationships.find(r => r.targetId === b.id)
  if (relationship && relationship.strength > 0.7) {
    bonus *= 1.5
  }

  return bonus
}

// ============================================================================
// AGGREGAZIONE CELLULARE → ORGANISMI
// ============================================================================

// Mappa di tracking per aggregazione (Anima ID → tick prima vicinanza)
const aggregationTracking = new Map<string, Map<string, number>>()

/**
 * Verifica se due Animae sono geneticamente compatibili per aggregazione.
 */
export function areGeneticallyCompatible(a: Anima, b: Anima): boolean {
  // Stessa generazione ±2
  if (Math.abs(a.generation - b.generation) > 2) return false

  // Colore simile (stesso "ceppo")
  const hueDiff = Math.abs(a.hue - b.hue)
  const normalizedHueDiff = Math.min(hueDiff, 360 - hueDiff) / 180
  if (normalizedHueDiff > 0.3) return false

  // Dimensioni compatibili
  const sizeDiff = Math.abs(a.size - b.size) / ANIMA.MAX_SIZE
  if (sizeDiff > 0.5) return false

  return true
}

/**
 * Processa aggregazione cellulare per un tick.
 */
export function processAggregation(
  animae: Anima[],
  tick: number
): { newOrganisms: Organism[]; updatedAnimae: Anima[] } {
  const state = getEcosystemState()
  const newOrganisms: Organism[] = []
  const cellsInOrganisms = new Set<string>()

  // Raccogli tutte le cellule già in organismi
  for (const org of state.organisms) {
    for (const cellId of org.cells) {
      cellsInOrganisms.add(cellId)
    }
  }

  const living = animae.filter(a =>
    a.transcendedAtTick === null &&
    !cellsInOrganisms.has(a.id)
  )

  // Trova cluster di Animae vicine
  const clusters = findClusters(living, NATURE_LAWS.AGGREGATION_DISTANCE)

  for (const cluster of clusters) {
    if (cluster.length < 2) continue
    if (cluster.length > NATURE_LAWS.MAX_ORGANISM_SIZE) continue

    // Verifica compatibilità genetica del cluster
    let compatible = true
    for (let i = 0; i < cluster.length && compatible; i++) {
      for (let j = i + 1; j < cluster.length && compatible; j++) {
        if (!areGeneticallyCompatible(cluster[i], cluster[j])) {
          compatible = false
        }
      }
    }

    if (!compatible) continue

    // Traccia tempo insieme
    const clusterKey = cluster.map(a => a.id).sort().join('-')

    if (!aggregationTracking.has(clusterKey)) {
      aggregationTracking.set(clusterKey, new Map())
    }
    const tracking = aggregationTracking.get(clusterKey)!

    // Prima volta insieme? Registra tick
    for (const anima of cluster) {
      if (!tracking.has(anima.id)) {
        tracking.set(anima.id, tick)
      }
    }

    // Verifica se sono insieme da abbastanza tempo
    const allTogether = cluster.every(a => {
      const startTick = tracking.get(a.id) || tick
      return tick - startTick >= NATURE_LAWS.AGGREGATION_TIME_THRESHOLD
    })

    if (allTogether) {
      // Crea organismo!
      const organism = createOrganism(cluster, tick)
      newOrganisms.push(organism)
      state.organisms.push(organism)

      // Pulisci tracking
      aggregationTracking.delete(clusterKey)
    }
  }

  // Pulisci tracking vecchi
  for (const [key, tracking] of aggregationTracking.entries()) {
    for (const [id, startTick] of tracking.entries()) {
      if (tick - startTick > NATURE_LAWS.AGGREGATION_TIME_THRESHOLD * 2) {
        tracking.delete(id)
      }
    }
    if (tracking.size === 0) {
      aggregationTracking.delete(key)
    }
  }

  return { newOrganisms, updatedAnimae: animae }
}

/**
 * Trova cluster di Animae vicine usando algoritmo di clustering.
 */
function findClusters(animae: Anima[], maxDistance: number): Anima[][] {
  const clusters: Anima[][] = []
  const visited = new Set<string>()

  for (const anima of animae) {
    if (visited.has(anima.id)) continue

    const cluster: Anima[] = []
    const queue: Anima[] = [anima]

    while (queue.length > 0) {
      const current = queue.shift()!
      if (visited.has(current.id)) continue

      visited.add(current.id)
      cluster.push(current)

      // Trova vicini
      for (const other of animae) {
        if (visited.has(other.id)) continue
        if (distance(current.position, other.position) <= maxDistance) {
          queue.push(other)
        }
      }
    }

    if (cluster.length > 0) {
      clusters.push(cluster)
    }
  }

  return clusters
}

/**
 * Crea un nuovo organismo multicellulare.
 */
function createOrganism(cells: Anima[], tick: number): Organism {
  // Trova leader (più energia + più vecchio)
  const leader = cells.reduce((best, curr) => {
    const bestScore = best.energy * 0.6 + best.age * 0.4
    const currScore = curr.energy * 0.6 + curr.age * 0.4
    return currScore > bestScore ? curr : best
  })

  // Assegna ruoli basati su caratteristiche
  const specializations = new Map<string, CellRole>()
  for (const cell of cells) {
    specializations.set(cell.id, determineCellRole(cell, leader))
  }

  // Determina formazione basata su numero cellule
  let formation: Organism['formation'] = 'cluster'
  if (cells.length >= 5) {
    formation = 'ring'
  } else if (cells.length >= 3) {
    formation = 'line'
  }

  // Genera nome composto
  const name = generateOrganismName(cells)

  return {
    id: generateId(),
    name,
    cells: cells.map(c => c.id),
    leader: leader.id,
    formation,
    cohesion: 0.5,  // Inizia a 50%
    specializations,
    createdAtTick: tick,
    age: 0,
  }
}

/**
 * Determina il ruolo di una cellula nell'organismo.
 */
function determineCellRole(cell: Anima, leader: Anima): CellRole {
  if (cell.id === leader.id) return 'coordination'

  // Basato su appendici
  const appendages = cell.body?.appendages || []
  const hasLocomotion = appendages.some(a =>
    ['fin', 'leg', 'wing', 'jet'].includes(a.type)
  )
  const hasSensing = appendages.some(a =>
    ['eye', 'antenna', 'ear'].includes(a.type)
  )
  const hasFeeding = appendages.some(a =>
    ['mouth', 'filter', 'proboscis'].includes(a.type)
  )
  const hasDefense = appendages.some(a =>
    ['spike', 'shell', 'toxin'].includes(a.type)
  )

  if (hasDefense) return 'defense'
  if (hasSensing) return 'sensing'
  if (hasLocomotion) return 'locomotion'
  if (hasFeeding) return 'feeding'
  if (cell.energy > 80) return 'storage'

  return 'general'
}

/**
 * Genera nome per organismo (combina nomi cellule).
 */
function generateOrganismName(cells: Anima[]): string {
  if (cells.length === 2) {
    return `${cells[0].name}-${cells[1].name}`
  }

  // Usa prefisso comune se esiste
  const names = cells.map(c => c.name)
  const firstChars = names.map(n => n.slice(0, 2))
  const mostCommon = firstChars.sort((a, b) =>
    firstChars.filter(c => c === a).length - firstChars.filter(c => c === b).length
  ).pop() || 'Or'

  return `${mostCommon}gano-${cells.length}`
}

/**
 * Aggiorna organismi esistenti.
 */
export function updateOrganisms(
  animae: Anima[],
  tick: number
): { organisms: Organism[]; dissolved: Organism[] } {
  const state = getEcosystemState()
  const dissolved: Organism[] = []
  const surviving: Organism[] = []

  for (const organism of state.organisms) {
    organism.age++

    // Verifica che tutte le cellule siano ancora vive
    const livingCells = organism.cells.filter(cellId => {
      const cell = animae.find(a => a.id === cellId)
      return cell && cell.transcendedAtTick === null
    })

    // Se troppe cellule morte, dissolvi
    if (livingCells.length < 2 || livingCells.length < organism.cells.length * 0.5) {
      dissolved.push(organism)
      continue
    }

    // Aggiorna cohesion basata su distanza
    const cells = livingCells
      .map(id => animae.find(a => a.id === id))
      .filter((c): c is Anima => c !== undefined)

    let avgDistance = 0
    let pairs = 0
    for (let i = 0; i < cells.length; i++) {
      for (let j = i + 1; j < cells.length; j++) {
        avgDistance += distance(cells[i].position, cells[j].position)
        pairs++
      }
    }
    avgDistance = pairs > 0 ? avgDistance / pairs : 0

    // Cohesion decresce se troppo distanti
    const distanceRatio = avgDistance / (NATURE_LAWS.AGGREGATION_DISTANCE * 2)
    organism.cohesion = Math.max(0, Math.min(1, 1 - distanceRatio * 0.5))

    // Se cohesion troppo bassa, dissolvi
    if (organism.cohesion < 0.2) {
      dissolved.push(organism)
      continue
    }

    // Aggiorna lista cellule
    organism.cells = livingCells

    surviving.push(organism)
  }

  state.organisms = surviving

  return { organisms: surviving, dissolved }
}

/**
 * Ottieni bonus efficienza per cellula in organismo.
 */
export function getOrganismBonus(animaId: string): number {
  const state = getEcosystemState()

  for (const organism of state.organisms) {
    if (organism.cells.includes(animaId)) {
      // Bonus base per essere in organismo
      let bonus = NATURE_LAWS.ORGANISM_EFFICIENCY_BONUS

      // Bonus extra basato su cohesion
      bonus *= organism.cohesion

      // Bonus per dimensione organismo (fino a un certo punto)
      const sizeBonus = Math.min(1, organism.cells.length / 10) * 0.1
      bonus += sizeBonus

      return bonus
    }
  }

  return 0
}

// ============================================================================
// TERRITORIO
// ============================================================================

/**
 * Tenta di rivendicare territorio.
 */
export function claimTerritory(
  anima: Anima,
  tick: number
): Territory | null {
  const state = getEcosystemState()

  // Energia minima per rivendicare
  if (anima.energy < 60) return null

  // Verifica se già in un territorio altrui
  for (const territory of state.territories) {
    if (distance(anima.position, territory.center) < territory.radius) {
      if (territory.ownerId !== anima.id) {
        return null  // Non può rivendicare su territorio altrui
      }
    }
  }

  // Calcola raggio basato su forza
  const radius = NATURE_LAWS.BASE_TERRITORY_RADIUS *
    (0.5 + anima.size / ANIMA.MAX_SIZE * 0.5)

  const territory: Territory = {
    id: generateId(),
    ownerId: anima.id,
    ownerName: anima.name,
    center: { ...anima.position },
    radius,
    claimedAtTick: tick,
    strength: anima.energy / ANIMA.MAX_ENERGY,
    resources: [],
  }

  state.territories.push(territory)
  return territory
}

/**
 * Aggiorna territori esistenti.
 */
export function updateTerritories(
  animae: Anima[],
  resources: Resource[],
  tick: number
): Territory[] {
  const state = getEcosystemState()
  const surviving: Territory[] = []

  for (const territory of state.territories) {
    // Trova proprietario
    const owner = animae.find(a => a.id === territory.ownerId)

    // Se proprietario morto, territorio decade
    if (!owner || owner.transcendedAtTick !== null) {
      // Decade gradualmente
      territory.strength -= 0.1
      if (territory.strength <= 0) continue
    } else {
      // Proprietario vivo: mantieni territorio se nelle vicinanze
      const ownerDistance = distance(owner.position, territory.center)
      if (ownerDistance > territory.radius * 2) {
        // Troppo lontano, territorio si indebolisce
        territory.strength -= 0.05
      } else {
        // Vicino: rinforza se ha energia
        if (owner.energy > 50) {
          territory.strength = Math.min(1, territory.strength + 0.01)
        }
      }
    }

    // Aggiorna risorse nel territorio
    territory.resources = resources
      .filter(r => distance(r.position, territory.center) < territory.radius)
      .map(r => r.id)

    if (territory.strength > 0) {
      surviving.push(territory)
    }
  }

  state.territories = surviving
  return surviving
}

/**
 * Verifica se una posizione è in un territorio.
 */
export function isInTerritory(
  position: Vector2D,
  excludeOwnerId?: string
): Territory | null {
  const state = getEcosystemState()

  for (const territory of state.territories) {
    if (excludeOwnerId && territory.ownerId === excludeOwnerId) continue
    if (distance(position, territory.center) < territory.radius) {
      return territory
    }
  }

  return null
}

/**
 * Ottieni modificatore risorse per territorio.
 */
export function getTerritoryResourceModifier(
  animaId: string,
  position: Vector2D
): number {
  const state = getEcosystemState()

  for (const territory of state.territories) {
    if (distance(position, territory.center) < territory.radius) {
      if (territory.ownerId === animaId) {
        return NATURE_LAWS.TERRITORY_RESOURCE_BONUS
      } else {
        return 0.7  // Penalità in territorio altrui
      }
    }
  }

  return 1.0
}

// ============================================================================
// TICK PRINCIPALE LEGGI NATURALI
// ============================================================================

/**
 * Processa tutte le leggi naturali per un tick.
 */
export function tickNatureLaws(
  animae: Anima[],
  resources: Resource[],
  tick: number,
  getZoneAt: (pos: Vector2D) => ZoneType
): {
  energyFlow: EcosystemState['energyFlow']
  carryingCapacities: Map<ZoneType, CarryingCapacity>
  newOrganisms: Organism[]
  dissolvedOrganisms: Organism[]
  territories: Territory[]
} {
  // 1. Calcola flusso energia
  const energyFlow = calculateEnergyFlow(animae, resources, tick)

  // 2. Aggiorna carrying capacity
  const carryingCapacities = updateCarryingCapacities(animae, getZoneAt)

  // 3. Processa aggregazione cellulare (ogni 10 tick per performance)
  let newOrganisms: Organism[] = []
  let dissolvedOrganisms: Organism[] = []
  if (tick % 10 === 0) {
    const aggregationResult = processAggregation(animae, tick)
    newOrganisms = aggregationResult.newOrganisms

    const organismResult = updateOrganisms(animae, tick)
    dissolvedOrganisms = organismResult.dissolved
  }

  // 4. Aggiorna territori (ogni 5 tick)
  let territories: Territory[] = getEcosystemState().territories
  if (tick % 5 === 0) {
    territories = updateTerritories(animae, resources, tick)
  }

  return {
    energyFlow,
    carryingCapacities,
    newOrganisms,
    dissolvedOrganisms,
    territories,
  }
}

// ============================================================================
// UTILITY & EXPORT
// ============================================================================

export function getEcosystemStats(): {
  totalEnergy: number
  organisms: number
  territories: number
  avgCarryingCapacity: number
} {
  const state = getEcosystemState()

  let totalCapacity = 0
  let zoneCount = 0
  for (const cap of state.carryingCapacities.values()) {
    totalCapacity += cap.utilizationRate
    zoneCount++
  }

  return {
    totalEnergy: state.totalEnergy,
    organisms: state.organisms.length,
    territories: state.territories.length,
    avgCarryingCapacity: zoneCount > 0 ? totalCapacity / zoneCount : 0,
  }
}

export function resetEcosystemState(): void {
  ecosystemState = null
  aggregationTracking.clear()
}
