/**
 * VAEL - Species System
 *
 * Multiple species with different ecological roles.
 * Creates predator-prey dynamics, symbiosis, and evolutionary arms races.
 *
 * SPECIES TYPES:
 * - Animae (default): Balanced, social, learners
 * - Predators: Hunt other species, faster, less social
 * - Grazers: Consume resources, slower, very social
 * - Symbionts: Attach to others, provide benefits
 * - Mystics: Rare, high cognitive, influence world
 *
 * DYNAMICS:
 * - Predation creates selection pressure
 * - Symbiosis creates cooperation
 * - Coevolution drives complexity
 */

import { generateId } from './utils'

// ============================================================================
// TYPES
// ============================================================================

export type SpeciesType =
  | 'anima'      // Default balanced species
  | 'predator'   // Hunts others
  | 'grazer'     // Consumes resources efficiently
  | 'symbiont'   // Lives with others, mutual benefit
  | 'mystic'     // Rare, powerful, mysterious

export type EcologicalRole =
  | 'apex_predator'
  | 'predator'
  | 'omnivore'
  | 'herbivore'
  | 'decomposer'
  | 'symbiotic'
  | 'parasitic'

export interface SpeciesDefinition {
  type: SpeciesType
  name: string
  description: string

  // Base stats (multipliers relative to Anima)
  baseSpeed: number
  baseSize: number
  baseEnergy: number
  baseCognition: number
  baseSociability: number
  baseAggression: number

  // Ecological
  role: EcologicalRole
  diet: ('resources' | 'anima' | 'predator' | 'grazer' | 'symbiont')[]
  predators: SpeciesType[]   // What can hunt this species

  // Visuals
  hueRange: [number, number]  // Min/max hue
  sizeRange: [number, number]
  glowIntensity: number
  shape: 'circle' | 'diamond' | 'triangle' | 'star' | 'hexagon'

  // Behavior
  packSize: number           // Preferred group size
  territorialRadius: number
  fleeDistance: number
  huntDistance: number

  // Reproduction
  matingRitual: boolean
  birthRate: number          // Multiplier
  offspringCount: [number, number]  // Min/max per birth

  // Special abilities
  abilities: SpeciesAbility[]
}

export type SpeciesAbility =
  | 'camouflage'      // Harder to detect
  | 'venom'           // Damage over time
  | 'regeneration'    // Heal faster
  | 'pack_hunting'    // Bonus when hunting with others
  | 'echolocation'    // Detect prey from far
  | 'symbiotic_bond'  // Bond with other species
  | 'telepathy'       // Communicate without signals
  | 'phase_shift'     // Temporarily intangible
  | 'energy_siphon'   // Drain energy from others
  | 'hive_mind'       // Share knowledge instantly

export interface SpeciesInteraction {
  speciesA: SpeciesType
  speciesB: SpeciesType
  type: 'predation' | 'competition' | 'symbiosis' | 'parasitism' | 'mutualism' | 'neutral'
  strength: number  // 0-1, how strong the interaction
  effects: {
    onA: InteractionEffect
    onB: InteractionEffect
  }
}

export interface InteractionEffect {
  energyModifier: number
  speedModifier: number
  reproductionModifier: number
  mortalityModifier: number
}

export interface HuntEvent {
  id: string
  hunterId: string
  hunterSpecies: SpeciesType
  preyId: string
  preySpecies: SpeciesType
  tick: number
  success: boolean
  energyTransferred: number
  location: { x: number; y: number }
}

export interface SpeciesPopulation {
  species: SpeciesType
  count: number
  avgEnergy: number
  avgAge: number
  births: number
  deaths: number
  kills: number
  trend: 'growing' | 'stable' | 'declining'
}

// ============================================================================
// SPECIES DEFINITIONS
// ============================================================================

export const SPECIES_DEFINITIONS: Record<SpeciesType, SpeciesDefinition> = {
  anima: {
    type: 'anima',
    name: 'Anima',
    description: 'The balanced, social, learning species',
    baseSpeed: 1.0,
    baseSize: 1.0,
    baseEnergy: 100,
    baseCognition: 1.0,
    baseSociability: 0.7,
    baseAggression: 0.2,
    role: 'omnivore',
    diet: ['resources'],
    predators: ['predator'],
    hueRange: [0, 360],
    sizeRange: [0.5, 1.5],
    glowIntensity: 0.6,
    shape: 'circle',
    packSize: 5,
    territorialRadius: 15,
    fleeDistance: 20,
    huntDistance: 0,
    matingRitual: true,
    birthRate: 1.0,
    offspringCount: [1, 2],
    abilities: [],
  },

  predator: {
    type: 'predator',
    name: 'Vorax',
    description: 'Swift hunters that prey on others',
    baseSpeed: 1.4,
    baseSize: 1.3,
    baseEnergy: 80,
    baseCognition: 0.7,
    baseSociability: 0.3,
    baseAggression: 0.9,
    role: 'predator',
    diet: ['anima', 'grazer'],
    predators: [],  // Apex
    hueRange: [0, 40],  // Red-orange
    sizeRange: [1.0, 2.0],
    glowIntensity: 0.8,
    shape: 'diamond',
    packSize: 3,
    territorialRadius: 30,
    fleeDistance: 0,
    huntDistance: 25,
    matingRitual: false,
    birthRate: 0.6,  // Slower reproduction
    offspringCount: [1, 1],
    abilities: ['pack_hunting', 'echolocation'],
  },

  grazer: {
    type: 'grazer',
    name: 'Pacis',
    description: 'Peaceful resource gatherers',
    baseSpeed: 0.7,
    baseSize: 0.8,
    baseEnergy: 120,
    baseCognition: 0.5,
    baseSociability: 0.9,
    baseAggression: 0.0,
    role: 'herbivore',
    diet: ['resources'],
    predators: ['predator', 'anima'],
    hueRange: [90, 150],  // Green
    sizeRange: [0.4, 1.0],
    glowIntensity: 0.4,
    shape: 'hexagon',
    packSize: 10,
    territorialRadius: 10,
    fleeDistance: 30,
    huntDistance: 0,
    matingRitual: true,
    birthRate: 1.5,  // Faster reproduction
    offspringCount: [1, 3],
    abilities: ['regeneration', 'camouflage'],
  },

  symbiont: {
    type: 'symbiont',
    name: 'Nexus',
    description: 'Bond with others for mutual benefit',
    baseSpeed: 0.5,
    baseSize: 0.4,
    baseEnergy: 60,
    baseCognition: 0.8,
    baseSociability: 1.0,
    baseAggression: 0.0,
    role: 'symbiotic',
    diet: [],  // Gets energy from host
    predators: ['predator'],
    hueRange: [270, 330],  // Purple
    sizeRange: [0.2, 0.6],
    glowIntensity: 0.9,
    shape: 'star',
    packSize: 1,
    territorialRadius: 5,
    fleeDistance: 15,
    huntDistance: 0,
    matingRitual: false,
    birthRate: 0.8,
    offspringCount: [1, 2],
    abilities: ['symbiotic_bond', 'telepathy', 'energy_siphon'],
  },

  mystic: {
    type: 'mystic',
    name: 'Aether',
    description: 'Rare beings of great power and mystery',
    baseSpeed: 0.9,
    baseSize: 1.2,
    baseEnergy: 150,
    baseCognition: 2.0,
    baseSociability: 0.4,
    baseAggression: 0.1,
    role: 'omnivore',
    diet: ['resources'],
    predators: [],  // Too powerful to hunt
    hueRange: [180, 240],  // Blue-cyan
    sizeRange: [1.0, 1.8],
    glowIntensity: 1.0,
    shape: 'triangle',
    packSize: 2,
    territorialRadius: 50,
    fleeDistance: 0,
    huntDistance: 0,
    matingRitual: true,
    birthRate: 0.2,  // Very rare
    offspringCount: [1, 1],
    abilities: ['phase_shift', 'telepathy', 'hive_mind'],
  },
}

// ============================================================================
// INTERACTIONS
// ============================================================================

const SPECIES_INTERACTIONS: SpeciesInteraction[] = [
  // Predator hunts Anima
  {
    speciesA: 'predator',
    speciesB: 'anima',
    type: 'predation',
    strength: 0.7,
    effects: {
      onA: { energyModifier: 1.3, speedModifier: 1.0, reproductionModifier: 1.2, mortalityModifier: 0.9 },
      onB: { energyModifier: 0.8, speedModifier: 1.1, reproductionModifier: 0.9, mortalityModifier: 1.3 },
    },
  },
  // Predator hunts Grazer
  {
    speciesA: 'predator',
    speciesB: 'grazer',
    type: 'predation',
    strength: 0.9,
    effects: {
      onA: { energyModifier: 1.4, speedModifier: 1.0, reproductionModifier: 1.3, mortalityModifier: 0.8 },
      onB: { energyModifier: 0.7, speedModifier: 1.2, reproductionModifier: 1.1, mortalityModifier: 1.5 },
    },
  },
  // Symbiont bonds with Anima
  {
    speciesA: 'symbiont',
    speciesB: 'anima',
    type: 'mutualism',
    strength: 0.8,
    effects: {
      onA: { energyModifier: 1.2, speedModifier: 1.1, reproductionModifier: 1.0, mortalityModifier: 0.7 },
      onB: { energyModifier: 1.1, speedModifier: 1.05, reproductionModifier: 1.1, mortalityModifier: 0.9 },
    },
  },
  // Anima competes with Grazer for resources
  {
    speciesA: 'anima',
    speciesB: 'grazer',
    type: 'competition',
    strength: 0.4,
    effects: {
      onA: { energyModifier: 0.95, speedModifier: 1.0, reproductionModifier: 0.95, mortalityModifier: 1.0 },
      onB: { energyModifier: 0.9, speedModifier: 1.0, reproductionModifier: 0.9, mortalityModifier: 1.05 },
    },
  },
  // Mystic is neutral to all
  {
    speciesA: 'mystic',
    speciesB: 'anima',
    type: 'neutral',
    strength: 0.1,
    effects: {
      onA: { energyModifier: 1.0, speedModifier: 1.0, reproductionModifier: 1.0, mortalityModifier: 1.0 },
      onB: { energyModifier: 1.05, speedModifier: 1.0, reproductionModifier: 1.0, mortalityModifier: 0.95 },
    },
  },
]

// ============================================================================
// STATE
// ============================================================================

let huntEvents: HuntEvent[] = []
let speciesPopulations: Map<SpeciesType, SpeciesPopulation> = new Map()
let symbioticBonds: Map<string, string> = new Map()  // symbiontId -> hostId

// Initialize populations
for (const type of Object.keys(SPECIES_DEFINITIONS) as SpeciesType[]) {
  speciesPopulations.set(type, {
    species: type,
    count: 0,
    avgEnergy: 0,
    avgAge: 0,
    births: 0,
    deaths: 0,
    kills: 0,
    trend: 'stable',
  })
}

// ============================================================================
// SPECIES UTILITIES
// ============================================================================

/**
 * Get species definition
 */
export function getSpeciesDefinition(type: SpeciesType): SpeciesDefinition {
  return SPECIES_DEFINITIONS[type]
}

/**
 * Get interaction between two species
 */
export function getInteraction(speciesA: SpeciesType, speciesB: SpeciesType): SpeciesInteraction | null {
  return SPECIES_INTERACTIONS.find(i =>
    (i.speciesA === speciesA && i.speciesB === speciesB) ||
    (i.speciesA === speciesB && i.speciesB === speciesA)
  ) || null
}

/**
 * Check if speciesA can hunt speciesB
 */
export function canHunt(hunter: SpeciesType, prey: SpeciesType): boolean {
  const hunterDef = SPECIES_DEFINITIONS[hunter]
  return hunterDef.diet.includes(prey as any)
}

/**
 * Check if species should flee from another
 */
export function shouldFlee(fleeing: SpeciesType, from: SpeciesType): boolean {
  const fleeingDef = SPECIES_DEFINITIONS[fleeing]
  return fleeingDef.predators.includes(from)
}

/**
 * Calculate hunt success probability
 */
export function calculateHuntSuccess(
  hunter: { species: SpeciesType; energy: number; speed: number },
  prey: { species: SpeciesType; energy: number; speed: number },
  distance: number,
  packSize: number = 1
): number {
  const hunterDef = SPECIES_DEFINITIONS[hunter.species]
  const preyDef = SPECIES_DEFINITIONS[prey.species]

  // Base success from speed differential
  let success = 0.3 + (hunter.speed - prey.speed) * 0.2

  // Energy advantage
  success += (hunter.energy - prey.energy) / 200

  // Distance penalty
  success -= distance / 50

  // Pack hunting bonus
  if (hunterDef.abilities.includes('pack_hunting') && packSize > 1) {
    success += packSize * 0.1
  }

  // Camouflage defense
  if (preyDef.abilities.includes('camouflage')) {
    success -= 0.2
  }

  // Echolocation helps find prey
  if (hunterDef.abilities.includes('echolocation')) {
    success += 0.1
  }

  return Math.max(0.05, Math.min(0.9, success))
}

// ============================================================================
// HUNTING
// ============================================================================

/**
 * Attempt a hunt
 */
export function attemptHunt(
  hunter: { id: string; species: SpeciesType; energy: number; speed: number; position: { x: number; y: number } },
  prey: { id: string; species: SpeciesType; energy: number; speed: number; position: { x: number; y: number } },
  tick: number,
  nearbyPredators: number = 0
): HuntEvent {
  const distance = Math.hypot(
    hunter.position.x - prey.position.x,
    hunter.position.y - prey.position.y
  )

  const successChance = calculateHuntSuccess(hunter, prey, distance, nearbyPredators + 1)
  const success = Math.random() < successChance

  // Energy transferred on success (portion of prey's energy)
  const energyTransferred = success ? prey.energy * 0.6 : 0

  const event: HuntEvent = {
    id: generateId(),
    hunterId: hunter.id,
    hunterSpecies: hunter.species,
    preyId: prey.id,
    preySpecies: prey.species,
    tick,
    success,
    energyTransferred,
    location: { ...prey.position },
  }

  huntEvents.push(event)

  // Limit history
  if (huntEvents.length > 200) {
    huntEvents = huntEvents.slice(-150)
  }

  // Update populations
  if (success) {
    const hunterPop = speciesPopulations.get(hunter.species)
    if (hunterPop) hunterPop.kills++
  }

  return event
}

// ============================================================================
// SYMBIOSIS
// ============================================================================

/**
 * Form a symbiotic bond
 */
export function formSymbioticBond(symbiontId: string, hostId: string): boolean {
  // Check if already bonded
  if (symbioticBonds.has(symbiontId)) {
    return false
  }

  // Check host doesn't have too many symbionts
  const hostSymbionts = Array.from(symbioticBonds.entries())
    .filter(([_, hId]) => hId === hostId).length

  if (hostSymbionts >= 2) {
    return false
  }

  symbioticBonds.set(symbiontId, hostId)
  return true
}

/**
 * Break a symbiotic bond
 */
export function breakSymbioticBond(symbiontId: string): void {
  symbioticBonds.delete(symbiontId)
}

/**
 * Get host for a symbiont
 */
export function getHost(symbiontId: string): string | null {
  return symbioticBonds.get(symbiontId) || null
}

/**
 * Get symbionts for a host
 */
export function getSymbionts(hostId: string): string[] {
  return Array.from(symbioticBonds.entries())
    .filter(([_, hId]) => hId === hostId)
    .map(([sId]) => sId)
}

// ============================================================================
// POPULATION TRACKING
// ============================================================================

/**
 * Update population counts
 */
export function updatePopulation(
  species: SpeciesType,
  count: number,
  avgEnergy: number,
  avgAge: number
): void {
  const pop = speciesPopulations.get(species)
  if (!pop) return

  const previousCount = pop.count
  pop.count = count
  pop.avgEnergy = avgEnergy
  pop.avgAge = avgAge

  // Determine trend
  if (count > previousCount * 1.1) {
    pop.trend = 'growing'
  } else if (count < previousCount * 0.9) {
    pop.trend = 'declining'
  } else {
    pop.trend = 'stable'
  }
}

/**
 * Record birth
 */
export function recordBirth(species: SpeciesType): void {
  const pop = speciesPopulations.get(species)
  if (pop) pop.births++
}

/**
 * Record death
 */
export function recordDeath(species: SpeciesType): void {
  const pop = speciesPopulations.get(species)
  if (pop) pop.deaths++
}

// ============================================================================
// GETTERS
// ============================================================================

/**
 * Get all hunt events
 */
export function getHuntEvents(): HuntEvent[] {
  return [...huntEvents]
}

/**
 * Get recent hunt events
 */
export function getRecentHunts(count: number = 20): HuntEvent[] {
  return huntEvents.slice(-count)
}

/**
 * Get population stats for all species
 */
export function getPopulationStats(): SpeciesPopulation[] {
  return Array.from(speciesPopulations.values())
}

/**
 * Get ecosystem balance metrics
 */
export function getEcosystemBalance(): {
  predatorPreyRatio: number
  diversity: number
  stability: number
} {
  const pops = Array.from(speciesPopulations.values())
  const totalPop = pops.reduce((sum, p) => sum + p.count, 0)

  if (totalPop === 0) {
    return { predatorPreyRatio: 0, diversity: 0, stability: 0 }
  }

  // Predator to prey ratio
  const predators = (speciesPopulations.get('predator')?.count || 0)
  const prey = (speciesPopulations.get('anima')?.count || 0) +
               (speciesPopulations.get('grazer')?.count || 0)
  const predatorPreyRatio = prey > 0 ? predators / prey : 0

  // Shannon diversity index
  let diversity = 0
  for (const pop of pops) {
    if (pop.count > 0) {
      const p = pop.count / totalPop
      diversity -= p * Math.log(p)
    }
  }
  diversity /= Math.log(pops.length)  // Normalize to 0-1

  // Stability (low variance in trends)
  const growing = pops.filter(p => p.trend === 'growing').length
  const declining = pops.filter(p => p.trend === 'declining').length
  const stability = 1 - Math.abs(growing - declining) / pops.length

  return { predatorPreyRatio, diversity, stability }
}

// ============================================================================
// SPAWN RATES
// ============================================================================

/**
 * Get spawn chance for a species (for natural births)
 */
export function getSpawnChance(species: SpeciesType, currentPop: number, targetPop: number): number {
  const def = SPECIES_DEFINITIONS[species]
  const popRatio = currentPop / Math.max(1, targetPop)

  // Base chance from birth rate
  let chance = def.birthRate * 0.01

  // Reduce if over-populated
  if (popRatio > 1) {
    chance *= 1 / popRatio
  }

  // Increase if under-populated
  if (popRatio < 0.5) {
    chance *= 2
  }

  // Mystics are very rare
  if (species === 'mystic') {
    chance *= 0.05
  }

  return Math.max(0.001, Math.min(0.1, chance))
}

// ============================================================================
// RESET
// ============================================================================

/**
 * Reset species system
 */
export function resetSpeciesSystem(): void {
  huntEvents = []
  symbioticBonds.clear()

  for (const type of Object.keys(SPECIES_DEFINITIONS) as SpeciesType[]) {
    speciesPopulations.set(type, {
      species: type,
      count: 0,
      avgEnergy: 0,
      avgAge: 0,
      births: 0,
      deaths: 0,
      kills: 0,
      trend: 'stable',
    })
  }
}
