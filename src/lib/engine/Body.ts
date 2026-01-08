/**
 * VAEL - Body System
 *
 * Sistema per generare e gestire il corpo fisico delle Animae.
 * Include appendici, adattamenti ai biomi, e stato fisico.
 *
 * Le appendici evolvono in modo casuale basandosi su:
 * - Generazione (appendici più complesse emergono col tempo)
 * - Bioma (selezione naturale favorisce appendici adatte)
 * - Ereditarietà (appendici ereditate dai genitori con mutazioni)
 */

import {
  Body,
  Appendage,
  AppendageType,
  AppendageCategory,
  PhysicsState,
  BiomeType,
  Vector2D,
  Vector3D,
} from '../types'
import {
  calculateFlightCapability,
  calculateSwimCapability,
  calculateDigCapability,
} from './Physics3D'
import { APPENDAGES, EVOLUTION, PHYSICS, BIOMES } from './constants'
import { generateId, randomBetween, randomChance, randomInt, clamp } from './utils'

// ============================================================================
// TIPI APPENDICE PER CATEGORIA
// ============================================================================

const APPENDAGE_BY_CATEGORY: Record<AppendageCategory, AppendageType[]> = {
  locomotion: ['fin', 'leg', 'wing', 'cilia', 'membrane', 'jet', 'pseudopod'],
  manipulation: ['tendril', 'claw', 'sucker', 'proboscis'],
  sensory: ['eye', 'antenna', 'ear', 'nose', 'whisker'],
  feeding: ['mouth', 'filter', 'stinger', 'absorber', 'root'],
  defense: ['spike', 'shell', 'camouflage', 'toxin'],
  communication: ['biolume', 'vibrator', 'chromato'],
  exotic: ['gravisen', 'magnesen', 'timesen', 'echomind', 'aurasen', 'voidtouch', 'quantum', 'dreamlink'],
}

// ============================================================================
// GENERAZIONE CORPO PRIMORDIALE
// ============================================================================

/**
 * Genera un corpo primordiale per Anima Gen 0.
 * Corpo semplice con poche appendici base.
 */
export function generatePrimordialBody(tick: number): Body {
  const appendages: Appendage[] = []

  // Primordiali hanno appendici molto semplici
  // 50% chance di avere ciglia (locomozione base)
  if (randomChance(0.5)) {
    appendages.push(createAppendage('cilia', tick, 0))
  }

  // 40% chance di avere un assorbitore (alimentazione passiva)
  if (randomChance(0.4)) {
    appendages.push(createAppendage('absorber', tick, 0))
  }

  // 30% chance di antenna (percezione base)
  if (randomChance(0.3)) {
    appendages.push(createAppendage('antenna', tick, 0))
  }

  // 20% chance di filtro
  if (randomChance(0.2)) {
    appendages.push(createAppendage('filter', tick, 0))
  }

  return createBodyFromAppendages(appendages)
}

/**
 * Genera un corpo per Anima figlia.
 * Eredita appendici dai genitori con possibili mutazioni.
 */
export function generateChildBody(
  parentBody: Body,
  generation: number,
  tick: number,
  currentBiome: BiomeType,
  otherParentBody?: Body
): Body {
  const appendages: Appendage[] = []

  // Eredita appendici dal genitore principale (80% chance per appendice)
  for (const app of parentBody.appendages) {
    if (randomChance(0.8)) {
      appendages.push(inheritAppendage(app, tick, generation))
    }
  }

  // Se c'è secondo genitore, eredita anche da lì (50% chance)
  if (otherParentBody) {
    for (const app of otherParentBody.appendages) {
      // Evita duplicati dello stesso tipo
      if (!appendages.some(a => a.type === app.type) && randomChance(0.5)) {
        appendages.push(inheritAppendage(app, tick, generation))
      }
    }
  }

  // Chance di sviluppare nuova appendice
  const mutationChance = calculateMutationChance(generation, currentBiome)
  if (randomChance(mutationChance) && appendages.length < EVOLUTION.MAX_APPENDAGES) {
    const newApp = evolveNewAppendage(generation, tick, currentBiome, appendages)
    if (newApp) {
      appendages.push(newApp)
    }
  }

  // Limita numero appendici
  const limitedAppendages = appendages.slice(0, EVOLUTION.MAX_APPENDAGES)

  return createBodyFromAppendages(limitedAppendages)
}

// ============================================================================
// APPENDICE FACTORY
// ============================================================================

/**
 * Crea una nuova appendice di un tipo specifico.
 */
function createAppendage(
  type: AppendageType,
  tick: number,
  generation: number
): Appendage {
  const config = APPENDAGES[type]
  const category = config.category as AppendageCategory

  // Sviluppo base - più alto per appendici semplici
  const baseDevelopment = 1 - (config.minGeneration / 10)
  const development = clamp(baseDevelopment + randomBetween(-0.2, 0.2), 0.1, 1)

  // Dimensione base
  const size = randomBetween(0.5, 1.5)

  // Posizione casuale sul corpo (angolo)
  const position = randomBetween(0, Math.PI * 2)

  // Colore shift - AUMENTATO per generazioni più alte (più divergenza visiva)
  const generationColorBoost = Math.min(generation / 10, 2) * 30 // fino a +60 per gen 20+
  const hueShift = randomBetween(-30 - generationColorBoost, 30 + generationColorBoost)

  // Simmetria
  const symmetric = randomChance(EVOLUTION.SYMMETRY_CHANCE)

  // Numero (occhi in coppia, zampe multiple, etc)
  let count = 1
  if (symmetric) count = 2
  if (type === 'leg') count = randomChance(0.5) ? 4 : 2
  if (type === 'cilia') count = randomInt(10, 50)
  if (type === 'spike') count = randomInt(3, 12)
  if (type === 'whisker') count = randomInt(4, 12)

  // Mutazioni visuali - PROBABILITÀ AUMENTATE per generazioni più alte
  // Questo rende l'evoluzione VISIVAMENTE EVIDENTE
  const genMutBoost = 1 + Math.min(generation / 5, 2) // fino a 3x per gen 10+
  const mutations: string[] = []
  if (randomChance(0.1 * genMutBoost)) mutations.push('enlarged')
  if (randomChance(0.1 * genMutBoost)) mutations.push('glowing')
  if (randomChance(0.05 * genMutBoost)) mutations.push('translucent')
  if (randomChance(0.05 * genMutBoost)) mutations.push('segmented')
  if (randomChance(0.04) && generation > 3) mutations.push('crystalline')
  if (randomChance(0.03) && generation > 5) mutations.push('ethereal')
  // Mutazioni avanzate - più comuni nelle generazioni tarde
  if (randomChance(0.06) && generation > 2) mutations.push('prismatic')      // Rainbow shimmer
  if (randomChance(0.05) && generation > 4) mutations.push('bioluminescent') // Pulsing glow
  if (randomChance(0.03) && generation > 6) mutations.push('metamorphic')    // Shape-shifting
  if (randomChance(0.015) && generation > 10) mutations.push('transcendent') // Otherworldly aura

  return {
    type,
    category,
    development,
    position,
    size,
    hueShift,
    symmetric,
    evolvedAtTick: tick,
    count,
    mutations,
  }
}

/**
 * Eredita un'appendice dal genitore con mutazioni.
 */
function inheritAppendage(
  parent: Appendage,
  tick: number,
  generation: number
): Appendage {
  // Sviluppo può migliorare o peggiorare
  const devMutation = randomBetween(-EVOLUTION.DEVELOPMENT_MUTATION, EVOLUTION.DEVELOPMENT_MUTATION)
  const development = clamp(parent.development + devMutation, 0.1, 1)

  // Dimensione muta leggermente
  const sizeMutation = randomBetween(-EVOLUTION.SIZE_MUTATION, EVOLUTION.SIZE_MUTATION)
  const size = clamp(parent.size + sizeMutation, 0.2, 2.0)

  // Posizione può spostarsi leggermente
  const position = (parent.position + randomBetween(-0.3, 0.3)) % (Math.PI * 2)

  // Colore muta
  const hueShift = parent.hueShift + randomBetween(-10, 10)

  // Numero può cambiare leggermente
  let count = parent.count
  if (randomChance(0.1)) {
    count = Math.max(1, count + randomInt(-1, 1))
  }

  // Nuove mutazioni possibili
  const mutations = [...parent.mutations]
  if (randomChance(0.05) && !mutations.includes('enlarged')) {
    mutations.push('enlarged')
  }
  if (randomChance(0.03) && generation > 4 && !mutations.includes('crystalline')) {
    mutations.push('crystalline')
  }

  return {
    type: parent.type,
    category: parent.category,
    development,
    position,
    size,
    hueShift,
    symmetric: parent.symmetric,
    evolvedAtTick: tick,
    count,
    mutations,
  }
}

// ============================================================================
// EVOLUZIONE NUOVE APPENDICI
// ============================================================================

/**
 * Calcola la probabilità di sviluppare una nuova appendice.
 */
function calculateMutationChance(generation: number, biome: BiomeType): number {
  let chance = EVOLUTION.BASE_MUTATION_CHANCE

  // Più generazioni = più mutazioni
  chance *= 1 + (generation * 0.1)

  // Bioma Depths aumenta mutazioni
  if (biome === 'depths') {
    chance *= EVOLUTION.DEPTHS_MUTATION_BONUS
  }

  // Cap a 10%
  return Math.min(0.1, chance)
}

/**
 * Evolve una nuova appendice adatta al bioma e alla generazione.
 */
function evolveNewAppendage(
  generation: number,
  tick: number,
  biome: BiomeType,
  existingAppendages: Appendage[]
): Appendage | null {
  const biomeConfig = BIOMES[biome]
  const existingTypes = existingAppendages.map(a => a.type)

  // Raccogli appendici disponibili per questa generazione
  const availableTypes: AppendageType[] = []

  for (const [type, config] of Object.entries(APPENDAGES)) {
    const appType = type as AppendageType

    // Già presente?
    if (existingTypes.includes(appType)) continue

    // Generazione sufficiente?
    if (generation < config.minGeneration) continue

    // Calcola peso basato su bioma e rarità
    let weight = config.rarity

    // Bonus se appendice preferita nel bioma
    if ((biomeConfig.preferredAppendages as readonly AppendageType[]).includes(appType)) {
      weight *= 3
    }
    if ((biomeConfig.bonusAppendages as readonly AppendageType[]).includes(appType)) {
      weight *= 2
    }

    // Aggiungi con peso
    for (let i = 0; i < Math.ceil(weight * 10); i++) {
      availableTypes.push(appType)
    }
  }

  if (availableTypes.length === 0) return null

  // Scegli tipo casuale (pesato)
  const chosenType = availableTypes[randomInt(0, availableTypes.length - 1)]

  return createAppendage(chosenType, tick, generation)
}

// ============================================================================
// CALCOLO CAPACITÀ CORPO
// ============================================================================

/**
 * Crea un oggetto Body da una lista di appendici.
 * Calcola tutte le capacità derivate.
 */
function createBodyFromAppendages(appendages: Appendage[]): Body {
  let aquaticAdaptation = 0
  let terrestrialAdaptation = 0
  let aerialAdaptation = 0
  let manipulationAbility = 0
  let perceptionAbility = 0
  let defenseAbility = 0

  for (const app of appendages) {
    const config = APPENDAGES[app.type]
    const effectiveness = app.development * (app.size / 1.0)

    // Adattamento ambientale
    if ('aquaticBonus' in config) {
      aquaticAdaptation += (config.aquaticBonus as number) * effectiveness
    }
    if ('terrestrialBonus' in config) {
      terrestrialAdaptation += (config.terrestrialBonus as number) * effectiveness
    }
    if ('aerialBonus' in config) {
      aerialAdaptation += (config.aerialBonus as number) * effectiveness
    }

    // Manipolazione
    if ('manipulationBonus' in config) {
      manipulationAbility += (config.manipulationBonus as number) * effectiveness
    }

    // Percezione
    if ('perceptionBonus' in config) {
      perceptionAbility += (config.perceptionBonus as number) * effectiveness
    }

    // Difesa
    if ('defenseBonus' in config) {
      defenseAbility += (config.defenseBonus as number) * effectiveness
    }
  }

  // Normalizza a 0-1
  return {
    appendages,
    aquaticAdaptation: clamp(aquaticAdaptation, -1, 1),
    terrestrialAdaptation: clamp(terrestrialAdaptation, -1, 1),
    aerialAdaptation: clamp(aerialAdaptation, -1, 1),
    manipulationAbility: clamp(manipulationAbility, 0, 1),
    perceptionAbility: clamp(perceptionAbility, 0, 1),
    defenseAbility: clamp(defenseAbility, 0, 1),
  }
}

// ============================================================================
// FISICA
// ============================================================================

/**
 * Genera stato fisico iniziale per un'Anima.
 */
export function generatePhysicsState(
  body: Body,
  size: number,
  energy: number,
  biome: BiomeType
): PhysicsState {
  const biomeConfig = BIOMES[biome]

  // Massa base da dimensione + appendici
  const appendageMass = body.appendages.reduce((sum, a) => sum + a.size * 0.1, 0)
  const mass = size + appendageMass + (energy * PHYSICS.ENERGY_MASS_RATIO)

  // Galleggiamento dipende da adattamento acquatico e densità bioma
  const buoyancy = (body.aquaticAdaptation - biomeConfig.density) * 0.5

  // Attrito dipende da guscio, radici, etc
  let friction = PHYSICS.BASE_FRICTION
  if (body.appendages.some(a => a.type === 'shell')) {
    friction *= 1.5
  }
  if (body.appendages.some(a => a.type === 'root')) {
    friction *= 3
  }

  // Ancorato se ha radici sviluppate
  const anchored = body.appendages.some(
    a => a.type === 'root' && a.development > 0.5
  )

  // Profondità iniziale con variazione continua per vero 3D
  // Range: -100 a +100 per distribuzione nello spazio Z
  let baseDepth = 0

  // Bioma influenza la "zona" di profondità
  if (biome === 'air') baseDepth = 60 + Math.random() * 40  // 60-100 (alto in cielo)
  else if (biome === 'canopy') baseDepth = 30 + Math.random() * 40  // 30-70 (tra alberi)
  else if (biome === 'shallows') baseDepth = -10 + Math.random() * 30  // -10 to 20
  else if (biome === 'water') baseDepth = -30 + Math.random() * 40  // -30 to 10
  else if (biome === 'depths') baseDepth = -80 + Math.random() * 40  // -80 to -40 (profondo)
  else baseDepth = -20 + Math.random() * 40  // -20 to 20 (superficie)

  // Appendici modificano la profondità
  const hasWings = body.appendages.some(a => a.type === 'wing')
  const hasFins = body.appendages.some(a => a.type === 'fin')
  const hasRoots = body.appendages.some(a => a.type === 'root')
  const hasTendrils = body.appendages.some(a => a.type === 'tendril')

  if (hasWings) baseDepth += 20 + Math.random() * 30  // Vola più in alto
  if (hasFins) baseDepth -= 15 + Math.random() * 20  // Nuota più in basso
  if (hasRoots) baseDepth = -5 + Math.random() * 10  // Ancorato vicino al suolo
  if (hasTendrils) baseDepth -= 10 + Math.random() * 15  // Creature abissali

  // Variazione casuale individuale per evitare clustering
  const depth = baseDepth + (Math.random() - 0.5) * 30

  // Get appendage types for 3D capability calculation
  const appendageTypes = body.appendages.map(a => a.type)

  // Calculate 3D capabilities based on appendages
  const flightCapability = calculateFlightCapability(appendageTypes)
  const swimCapability = calculateSwimCapability(appendageTypes)
  const digCapability = calculateDigCapability(appendageTypes)

  // Initial target altitude based on capabilities and biome
  let targetAltitude = 0
  if (flightCapability > 1) targetAltitude = 3 + Math.random() * 5  // Flyers prefer sky
  else if (swimCapability > 1 && biome === 'water') targetAltitude = -2 - Math.random() * 3  // Swimmers dive
  else if (digCapability > 1) targetAltitude = -1 - Math.random() * 2  // Diggers burrow

  return {
    // TRUE 3D: velocity and acceleration now have z component!
    velocity: { x: 0, y: 0, z: 0 },
    acceleration: { x: 0, y: 0, z: 0 },
    mass,
    buoyancy,
    friction,
    anchored,
    // 3D CAPABILITIES - determined by appendages
    flightCapability,    // Wings enable flight
    swimCapability,      // Fins enable diving
    digCapability,       // Claws enable tunneling
    targetAltitude,      // Where the Anima wants to be in Z
  }
}

/**
 * Aggiorna lo stato fisico per un tick.
 * NOW WITH TRUE 3D PHYSICS!
 */
export function updatePhysics(
  physics: PhysicsState,
  body: Body,
  biome: BiomeType,
  forces: Vector3D[] = [],
  currentZ: number = 0  // FIX: Added current Z position for altitude seeking
): PhysicsState {
  if (physics.anchored) {
    // Ancorato - non si muove
    return { ...physics, velocity: { x: 0, y: 0, z: 0 }, acceleration: { x: 0, y: 0, z: 0 } }
  }

  const biomeConfig = BIOMES[biome]
  const { flightCapability, swimCapability, digCapability, targetAltitude } = physics

  // Accumula forze 3D
  let totalForce: Vector3D = { x: 0, y: 0, z: 0 }

  // Gravità orizzontale (molto leggera in VAEL)
  totalForce.x += PHYSICS.GRAVITY_DIRECTION.x * PHYSICS.GRAVITY
  totalForce.y += PHYSICS.GRAVITY_DIRECTION.y * PHYSICS.GRAVITY

  // Gravità verticale (Z) - modified by flight capability
  const effectiveGravity = -0.01 * (1 - flightCapability * 0.3)
  totalForce.z += effectiveGravity

  // Drift casuale 3D - le Animae fluttuano naturalmente
  const driftStrength = (PHYSICS as { DRIFT_STRENGTH?: number }).DRIFT_STRENGTH ?? 2.5
  totalForce.x += (Math.random() - 0.5) * driftStrength * 2
  totalForce.y += (Math.random() - 0.5) * driftStrength * 2
  totalForce.z += (Math.random() - 0.5) * driftStrength * 0.3  // Vertical drift

  // Altitude seeking behavior - move toward target altitude
  // FIX: Was using velocity.z instead of actual position - now uses currentZ parameter
  const altitudeDiff = targetAltitude - currentZ
  if (Math.abs(altitudeDiff) > 0.1) {
    const canAscend = flightCapability > 0
    const canDescend = true  // Gravity helps
    const canDive = swimCapability > 0 && (biome === 'water' || biome === 'depths')
    const canDig = digCapability > 0

    if ((altitudeDiff > 0 && canAscend) || (altitudeDiff < 0 && canDescend)) {
      const seekStrength = Math.sign(altitudeDiff) * 0.02 * Math.min(Math.abs(altitudeDiff), 1)
      if (altitudeDiff > 0) {
        totalForce.z += seekStrength * flightCapability
      } else if (targetAltitude < 0 && canDive) {
        totalForce.z += seekStrength * swimCapability
      } else if (targetAltitude < -2 && canDig) {
        totalForce.z += seekStrength * digCapability
      } else {
        totalForce.z += seekStrength  // Just gravity
      }
    }
  }

  // Galleggiamento (spinge verso l'alto in acqua)
  if (biome === 'water' || biome === 'shallows' || biome === 'depths') {
    totalForce.z += physics.buoyancy * 0.02
    totalForce.x -= PHYSICS.GRAVITY_DIRECTION.x * physics.buoyancy * 2
    totalForce.y -= PHYSICS.GRAVITY_DIRECTION.y * physics.buoyancy * 2
  }

  // Forze esterne 3D
  for (const force of forces) {
    totalForce.x += force.x
    totalForce.y += force.y
    totalForce.z += force.z
  }

  // Accelerazione 3D = Forza / Massa
  const acceleration: Vector3D = {
    x: totalForce.x / physics.mass,
    y: totalForce.y / physics.mass,
    z: totalForce.z / physics.mass,
  }

  // Velocità 3D = Velocità precedente + Accelerazione
  let velocity: Vector3D = {
    x: physics.velocity.x + acceleration.x,
    y: physics.velocity.y + acceleration.y,
    z: physics.velocity.z + acceleration.z,
  }

  // Drag 3D (resistenza del medium)
  const dragFactor = 1 - (biomeConfig.viscosity * 0.1)
  velocity.x *= dragFactor
  velocity.y *= dragFactor
  velocity.z *= dragFactor * 0.95  // Slightly more drag vertically

  // Attrito
  velocity.x *= (1 - physics.friction)
  velocity.y *= (1 - physics.friction)
  velocity.z *= (1 - physics.friction * 0.5)

  // Limita a velocità terminale 3D
  const speed = Math.sqrt(velocity.x ** 2 + velocity.y ** 2 + velocity.z ** 2)
  if (speed > PHYSICS.TERMINAL_VELOCITY) {
    const scale = PHYSICS.TERMINAL_VELOCITY / speed
    velocity.x *= scale
    velocity.y *= scale
    velocity.z *= scale
  }

  // Vertical speed limits based on capabilities
  const maxUpSpeed = flightCapability > 0 ? 0.3 * flightCapability : 0.1
  const maxDownSpeed = 0.4  // Gravity helps
  velocity.z = Math.max(-maxDownSpeed, Math.min(maxUpSpeed, velocity.z))

  return {
    ...physics,
    velocity,
    acceleration,
  }
}

/**
 * Calcola la velocità di movimento basata su corpo e bioma.
 */
export function calculateMovementSpeed(
  body: Body,
  biome: BiomeType
): number {
  const biomeConfig = BIOMES[biome]
  let baseSpeed = 1.0

  // Adattamento al bioma
  switch (biome) {
    case 'water':
    case 'depths':
      baseSpeed *= 1 + body.aquaticAdaptation
      break
    case 'shallows':
      baseSpeed *= 1 + (body.aquaticAdaptation + body.terrestrialAdaptation) / 2
      break
    case 'land':
      baseSpeed *= 1 + body.terrestrialAdaptation
      break
    case 'air':
    case 'canopy':
      baseSpeed *= 1 + body.aerialAdaptation
      break
  }

  // Costo movimento bioma
  baseSpeed /= biomeConfig.movementCost

  // Minimo 0.1, massimo 3.0
  return clamp(baseSpeed, 0.1, 3.0)
}

/**
 * Determina il bioma in cui l'Anima può sopravvivere meglio.
 */
export function getPreferredBiome(body: Body): BiomeType {
  const adaptations = [
    { biome: 'water' as BiomeType, value: body.aquaticAdaptation },
    { biome: 'land' as BiomeType, value: body.terrestrialAdaptation },
    { biome: 'air' as BiomeType, value: body.aerialAdaptation },
  ]

  adaptations.sort((a, b) => b.value - a.value)
  return adaptations[0].biome
}

/**
 * Calcola il costo energetico per sopravvivere in un bioma.
 */
export function calculateBiomeSurvivalCost(
  body: Body,
  biome: BiomeType
): number {
  const biomeConfig = BIOMES[biome]
  let cost = 1.0

  // Costo base del bioma
  cost *= biomeConfig.movementCost

  // Riduzione se adattato
  switch (biome) {
    case 'water':
    case 'depths':
      cost *= 1 - (body.aquaticAdaptation * 0.5)
      break
    case 'shallows':
      cost *= 1 - ((body.aquaticAdaptation + body.terrestrialAdaptation) * 0.25)
      break
    case 'land':
      cost *= 1 - (body.terrestrialAdaptation * 0.5)
      break
    case 'air':
    case 'canopy':
      cost *= 1 - (body.aerialAdaptation * 0.5)
      break
  }

  return clamp(cost, 0.5, 3.0)
}

// ============================================================================
// SISTEMA 3D CONTINUO - PROFONDITÀ
// ============================================================================

/**
 * Sistema 3D continuo per movimento fluido nello spazio:
 *
 * RANGE PROFONDITÀ: -3 a +5
 * -3 a -1: Sotterraneo (underground) - radici, creature scavatrici
 * -1 a +1: Superficie (surface) - la maggior parte delle Animae
 * +1 a +3: Aria bassa (low air) - creature volanti
 * +3 a +5: Alta quota (high air) - creature molto adattate al volo
 *
 * Il movimento verticale è CONTINUO, non discreto!
 */

export const DEPTH_LIMITS = {
  MIN_DEPTH: -3,
  MAX_DEPTH: 5,
  SURFACE_RANGE: { min: -1, max: 1 },
  UNDERGROUND_RANGE: { min: -3, max: -1 },
  AIR_RANGE: { min: 1, max: 5 },
}

/**
 * Calcola il depth massimo raggiungibile basato su appendici.
 * Ritorna range [minDepth, maxDepth] accessibile.
 */
export function getAccessibleDepthRange(body: Body): { min: number; max: number } {
  const appendageTypes = body.appendages.map(a => a.type)

  // Base: tutti possono stare in superficie [-0.5, 0.5]
  let minDepth = -0.5
  let maxDepth = 0.5

  // Volo - espande verso l'alto
  const hasFlightAppendages = appendageTypes.some(t =>
    ['wing', 'membrane', 'jet'].includes(t)
  )
  if (hasFlightAppendages || body.aerialAdaptation > 0.3) {
    // Altezza massima dipende da adattamento aereo
    maxDepth = 1 + body.aerialAdaptation * 4 // Max +5 con adattamento pieno
  }

  // Scavo - espande verso il basso
  const hasDiggingAppendages = appendageTypes.some(t =>
    ['root', 'biolume', 'voidtouch', 'pseudopod'].includes(t)
  )
  if (hasDiggingAppendages) {
    minDepth = -3 // Può scendere fino a -3
  }

  // Nuotatori possono andare un po' sotto la superficie
  const hasSwimmingAppendages = appendageTypes.some(t =>
    ['fin', 'cilia', 'paddle', 'tentacle'].includes(t)
  )
  if (hasSwimmingAppendages || body.aquaticAdaptation > 0.3) {
    minDepth = Math.min(minDepth, -1 - body.aquaticAdaptation)
  }

  return {
    min: clamp(minDepth, DEPTH_LIMITS.MIN_DEPTH, DEPTH_LIMITS.MAX_DEPTH),
    max: clamp(maxDepth, DEPTH_LIMITS.MIN_DEPTH, DEPTH_LIMITS.MAX_DEPTH),
  }
}

/**
 * Verifica se un'Anima può accedere a un certo livello di profondità.
 * ORA LAVORA CON DEPTH CONTINUO!
 */
export function canAccessDepth(body: Body, targetDepth: number): boolean {
  const range = getAccessibleDepthRange(body)
  return targetDepth >= range.min && targetDepth <= range.max
}

/**
 * Calcola il costo energetico per cambiare profondità.
 * ORA PROPORZIONALE ALLA DISTANZA (movimento continuo).
 */
export function getDepthChangeCost(
  body: Body,
  currentDepth: number,
  targetDepth: number
): number {
  const deltaDepth = Math.abs(targetDepth - currentDepth)
  if (deltaDepth < 0.01) return 0

  const baseCostPerUnit = 1 // Costo per unità di depth

  // Salire richiede più energia (contro gravità)
  if (targetDepth > currentDepth) {
    const flyAbility = body.aerialAdaptation
    return deltaDepth * baseCostPerUnit * (1.5 - flyAbility * 0.8) // Adattati = meno costo
  } else {
    // Scendere è più facile ma richiede comunque energia
    const digAbility = body.appendages.some(a => a.type === 'root') ? 0.5 : 0
    return deltaDepth * baseCostPerUnit * (0.8 - digAbility * 0.3)
  }
}

/**
 * Calcola velocità verticale desiderata basata su rete neurale e appendici.
 * Ritorna impulso verticale continuo [-1, 1] che la rete neurale può modulare.
 */
export function calculateVerticalImpulse(
  body: Body,
  neuralThrustZ: number, // Output rete neurale [-1, 1]
  currentDepth: number
): number {
  const range = getAccessibleDepthRange(body)

  // Forza impulso entro i limiti accessibili
  const desiredMove = neuralThrustZ * 0.3 // Max 0.3 depth per tick
  const potentialNewDepth = currentDepth + desiredMove

  // Clamp al range accessibile
  if (potentialNewDepth < range.min) {
    return range.min - currentDepth
  }
  if (potentialNewDepth > range.max) {
    return range.max - currentDepth
  }

  // Efficienza basata su appendici
  let efficiency = 0.5 // Base senza appendici

  const appendageTypes = body.appendages.map(a => a.type)

  // Volo verso l'alto
  if (desiredMove > 0) {
    if (appendageTypes.some(t => ['wing', 'membrane', 'jet'].includes(t))) {
      efficiency = 1.0 + body.aerialAdaptation * 0.5
    }
  }
  // Scavo verso il basso
  else if (desiredMove < 0) {
    if (appendageTypes.some(t => ['root', 'pseudopod', 'biolume'].includes(t))) {
      efficiency = 1.0
    } else if (appendageTypes.some(t => ['fin', 'cilia'].includes(t))) {
      efficiency = 0.8 // Nuotatori scendono bene
    }
  }

  return desiredMove * efficiency
}

/**
 * Determina se l'Anima dovrebbe tentare di cambiare profondità.
 * ORA RITORNA VALORI CONTINUI per movimento fluido!
 */
export function shouldChangeDepth(
  body: Body,
  currentDepth: number,
  curiosity: number,
  hasResourcesAtCurrentDepth: boolean
): { shouldChange: boolean; targetDepth: number; verticalVelocity: number } {
  const range = getAccessibleDepthRange(body)

  // Se non ci sono risorse al livello attuale, più probabile esplorare
  const explorationChance = hasResourcesAtCurrentDepth
    ? curiosity * 0.15
    : curiosity * 0.4

  if (Math.random() > explorationChance) {
    return { shouldChange: false, targetDepth: currentDepth, verticalVelocity: 0 }
  }

  // Movimento verticale CONTINUO basato su tendenze
  let verticalBias = 0

  // Creature volanti tendono a salire
  if (body.aerialAdaptation > 0.5) {
    verticalBias += 0.3
  }

  // Creature scavatrici tendono a scendere
  const hasDigging = body.appendages.some(a =>
    ['root', 'biolume', 'voidtouch'].includes(a.type)
  )
  if (hasDigging) {
    verticalBias -= 0.2
  }

  // Aggiungi casualità
  const randomFactor = (Math.random() - 0.5) * curiosity

  // Calcola spostamento verticale continuo
  const verticalMove = (verticalBias + randomFactor) * 0.5

  // Target depth continuo
  let targetDepth = currentDepth + verticalMove

  // Clamp al range accessibile
  targetDepth = clamp(targetDepth, range.min, range.max)

  // Velocità verticale per raggiungere il target gradualmente
  const verticalVelocity = (targetDepth - currentDepth) * 0.2

  return {
    shouldChange: Math.abs(verticalVelocity) > 0.01,
    targetDepth,
    verticalVelocity,
  }
}

/**
 * Esegue il cambio di profondità.
 * Ritorna il nuovo PhysicsState con il depth aggiornato.
 */
export function changeDepth(
  physics: PhysicsState,
  body: Body,
  targetDepth: number
): { physics: PhysicsState; energyCost: number; success: boolean } {
  if (!canAccessDepth(body, targetDepth)) {
    return { physics, energyCost: 0, success: false }
  }

  const energyCost = getDepthChangeCost(body, physics.targetAltitude, targetDepth)

  return {
    physics: {
      ...physics,
      targetAltitude: targetDepth,
    },
    energyCost,
    success: true,
  }
}
