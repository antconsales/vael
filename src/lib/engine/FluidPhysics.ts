/**
 * VAEL - Fluid Physics System
 *
 * Sistema di fisica fluida per movimenti organici e naturali.
 * Le Animae si muovono come creature viventi, non come punti rigidi.
 *
 * Features:
 * - Smooth interpolation (lerp/slerp)
 * - Organic movement patterns (wiggle, undulation, pulsing)
 * - Improved collision response with momentum transfer
 * - Visual easing and acceleration curves
 * - Appendage-based movement styles
 */

import { Vector2D, Vector3D, Body, PhysicsState, BiomeType } from '../types'
import { clamp, randomBetween } from './utils'

// ============================================================================
// CONSTANTS
// ============================================================================

export const FLUID_PHYSICS = {
  // Interpolation
  POSITION_LERP: 0.15,        // Quanto smooth è il movimento (0.1 = molto smooth, 0.5 = reattivo)
  VELOCITY_LERP: 0.2,         // Smoothing velocità
  ROTATION_LERP: 0.1,         // Smoothing rotazione

  // Organic Movement
  WIGGLE_AMPLITUDE: 0.3,      // Quanto "wiggla" la creatura
  WIGGLE_FREQUENCY: 0.05,     // Frequenza wiggle (più basso = più lento)
  UNDULATION_AMPLITUDE: 0.5,  // Ampiezza ondulazione
  UNDULATION_SPEED: 0.03,     // Velocità ondulazione
  PULSE_AMPLITUDE: 0.1,       // Ampiezza pulsazione
  PULSE_FREQUENCY: 0.02,      // Frequenza pulsazione

  // Collision
  COLLISION_SOFTNESS: 0.3,    // Quanto "soft" sono le collisioni (0 = dure, 1 = molto soft)
  RESTITUTION: 0.5,           // Quanto rimbalzano (0 = niente, 1 = perfetto elastico)
  MOMENTUM_TRANSFER: 0.8,     // Quanto momentum viene trasferito

  // Movement Styles
  SWIMMER_THRUST: 1.2,        // Boost nuotatori
  FLYER_LIFT: 0.8,            // Lift per volatori
  WALKER_STRIDE: 1.0,         // Passo camminatori
  FLOATER_DRIFT: 0.5,         // Drift fluttuatori

  // Damping
  ANGULAR_DAMPING: 0.95,      // Smorzamento rotazione
  LINEAR_DAMPING: 0.98,       // Smorzamento lineare
  WATER_DAMPING: 0.92,        // Smorzamento in acqua
  AIR_DAMPING: 0.99,          // Smorzamento in aria
}

// ============================================================================
// TYPES
// ============================================================================

export interface FluidState {
  // Position interpolation
  targetPosition: Vector2D
  smoothPosition: Vector2D

  // Velocity smoothing
  targetVelocity: Vector2D
  smoothVelocity: Vector2D

  // Rotation
  rotation: number           // Direzione verso cui guarda
  targetRotation: number
  angularVelocity: number

  // Organic movement phase
  wigglePhase: number        // Fase attuale del wiggle
  undulationPhase: number    // Fase ondulazione
  pulsePhase: number         // Fase pulsazione

  // Movement style
  movementStyle: 'swim' | 'fly' | 'walk' | 'float' | 'root'

  // Collision state
  lastCollisionTick: number
  collisionNormal: Vector2D | null
}

export interface CollisionResult {
  newPhysicsA: PhysicsState
  newPhysicsB: PhysicsState
  impulse: Vector2D
  damage: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato fluido iniziale per un'Anima.
 */
export function createFluidState(
  position: Vector2D,
  body: Body,
  tick: number
): FluidState {
  const movementStyle = determineMovementStyle(body)

  return {
    targetPosition: { ...position },
    smoothPosition: { ...position },
    targetVelocity: { x: 0, y: 0 },
    smoothVelocity: { x: 0, y: 0 },
    rotation: Math.random() * Math.PI * 2,
    targetRotation: 0,
    angularVelocity: 0,
    wigglePhase: Math.random() * Math.PI * 2,
    undulationPhase: Math.random() * Math.PI * 2,
    pulsePhase: Math.random() * Math.PI * 2,
    movementStyle,
    lastCollisionTick: 0,
    collisionNormal: null,
  }
}

/**
 * Determina lo stile di movimento basato sulle appendici.
 */
function determineMovementStyle(body: Body): FluidState['movementStyle'] {
  const types = body.appendages.map(a => a.type)

  // Radici = immobile
  if (types.includes('root') && body.appendages.find(a => a.type === 'root')!.development > 0.5) {
    return 'root'
  }

  // Ali = volo
  if (types.some(t => ['wing', 'membrane', 'jet'].includes(t))) {
    return 'fly'
  }

  // Pinne/cilia = nuoto
  if (types.some(t => ['fin', 'cilia', 'paddle', 'tentacle'].includes(t))) {
    return 'swim'
  }

  // Zampe = cammino
  if (types.some(t => ['leg', 'pseudopod'].includes(t))) {
    return 'walk'
  }

  // Default = fluttuare
  return 'float'
}

// ============================================================================
// SMOOTH INTERPOLATION
// ============================================================================

/**
 * Lerp (Linear interpolation) per Vector2D.
 */
function lerpVector(a: Vector2D, b: Vector2D, t: number): Vector2D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
  }
}

/**
 * Lerp per numeri singoli.
 */
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/**
 * Lerp angolare (tiene conto del wrap-around).
 */
function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a

  // Normalizza differenza a [-PI, PI]
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2

  return a + diff * t
}

/**
 * Easing function: ease-out quad (decelerazione smooth).
 */
function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t)
}

/**
 * Easing function: ease-in-out sine (movimento naturale).
 */
function easeInOutSine(t: number): number {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

// ============================================================================
// ORGANIC MOVEMENT
// ============================================================================

/**
 * Calcola offset wiggle basato su stile di movimento.
 */
export function calculateWiggle(
  fluidState: FluidState,
  tick: number,
  speed: number
): Vector2D {
  const { movementStyle, wigglePhase } = fluidState
  const phase = wigglePhase + tick * FLUID_PHYSICS.WIGGLE_FREQUENCY

  // Wiggle proporzionale alla velocità (più veloce = più wiggle)
  const speedFactor = Math.min(1, speed * 2)

  let offsetX = 0
  let offsetY = 0

  switch (movementStyle) {
    case 'swim':
      // Nuotatori: movimento sinusoidale laterale (come un pesce)
      offsetX = Math.sin(phase * 2) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * speedFactor
      offsetY = Math.sin(phase) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.3 * speedFactor
      break

    case 'fly':
      // Volatori: movimento più irregolare (come un insetto)
      offsetX = Math.sin(phase * 3) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.5 * speedFactor
      offsetY = Math.sin(phase * 2) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.8 * speedFactor
      break

    case 'walk':
      // Camminatori: bobbing verticale (come chi cammina)
      offsetX = 0
      offsetY = Math.abs(Math.sin(phase * 4)) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.4 * speedFactor
      break

    case 'float':
      // Fluttuatori: movimento lento e fluido
      offsetX = Math.sin(phase * 0.5) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.3
      offsetY = Math.cos(phase * 0.3) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.3
      break

    case 'root':
      // Radicati: leggera oscillazione come piante
      offsetX = Math.sin(phase * 0.2) * FLUID_PHYSICS.WIGGLE_AMPLITUDE * 0.1
      offsetY = 0
      break
  }

  return { x: offsetX, y: offsetY }
}

/**
 * Calcola ondulazione del corpo (per creature allungate).
 */
export function calculateUndulation(
  fluidState: FluidState,
  tick: number,
  bodyLength: number = 1
): number[] {
  const phase = fluidState.undulationPhase + tick * FLUID_PHYSICS.UNDULATION_SPEED
  const segments = Math.ceil(bodyLength * 3) // 3 segmenti per unità di lunghezza
  const offsets: number[] = []

  for (let i = 0; i < segments; i++) {
    // Onda che si propaga dalla testa alla coda
    const segmentPhase = phase - (i * 0.5)
    const amplitude = FLUID_PHYSICS.UNDULATION_AMPLITUDE * (1 - i / segments * 0.3) // Diminuisce verso la coda
    offsets.push(Math.sin(segmentPhase) * amplitude)
  }

  return offsets
}

/**
 * Calcola pulsazione (per creature che si espandono/contraggono).
 */
export function calculatePulse(
  fluidState: FluidState,
  tick: number
): number {
  const phase = fluidState.pulsePhase + tick * FLUID_PHYSICS.PULSE_FREQUENCY
  // Ritorna un fattore di scala tra 0.9 e 1.1
  return 1 + Math.sin(phase) * FLUID_PHYSICS.PULSE_AMPLITUDE
}

// ============================================================================
// PHYSICS UPDATE
// ============================================================================

/**
 * Aggiorna stato fluido per un tick.
 * Questa funzione viene chiamata ogni tick per smoothare il movimento.
 */
export function updateFluidState(
  fluidState: FluidState,
  physics: PhysicsState,
  position: Vector2D,
  biome: BiomeType,
  tick: number
): FluidState {
  // Determina damping basato su biome
  let damping = FLUID_PHYSICS.LINEAR_DAMPING
  if (biome === 'water' || biome === 'depths' || biome === 'shallows') {
    damping = FLUID_PHYSICS.WATER_DAMPING
  } else if (biome === 'air') {
    damping = FLUID_PHYSICS.AIR_DAMPING
  }

  // Smooth position
  const smoothPosition = lerpVector(
    fluidState.smoothPosition,
    position,
    FLUID_PHYSICS.POSITION_LERP
  )

  // Smooth velocity
  const smoothVelocity = lerpVector(
    fluidState.smoothVelocity,
    physics.velocity,
    FLUID_PHYSICS.VELOCITY_LERP
  )

  // Calcola rotazione target (direzione del movimento)
  let targetRotation = fluidState.rotation
  const speed = Math.sqrt(physics.velocity.x ** 2 + physics.velocity.y ** 2)
  if (speed > 0.1) {
    targetRotation = Math.atan2(physics.velocity.y, physics.velocity.x)
  }

  // Smooth rotation
  const rotation = lerpAngle(
    fluidState.rotation,
    targetRotation,
    FLUID_PHYSICS.ROTATION_LERP
  )

  // Angular velocity damping
  const angularVelocity = fluidState.angularVelocity * FLUID_PHYSICS.ANGULAR_DAMPING

  // Avanza fasi organiche
  const wigglePhase = fluidState.wigglePhase + FLUID_PHYSICS.WIGGLE_FREQUENCY
  const undulationPhase = fluidState.undulationPhase + FLUID_PHYSICS.UNDULATION_SPEED
  const pulsePhase = fluidState.pulsePhase + FLUID_PHYSICS.PULSE_FREQUENCY

  return {
    ...fluidState,
    targetPosition: { ...position },
    smoothPosition,
    targetVelocity: { ...physics.velocity },
    smoothVelocity,
    rotation,
    targetRotation,
    angularVelocity,
    wigglePhase,
    undulationPhase,
    pulsePhase,
  }
}

// ============================================================================
// IMPROVED COLLISIONS
// ============================================================================

/**
 * Risolve collisione tra due Animae con fisica realistica.
 */
export function resolveFluidCollision(
  posA: Vector2D,
  posB: Vector2D,
  physicsA: PhysicsState,
  physicsB: PhysicsState,
  radiusA: number,
  radiusB: number,
  tick: number
): CollisionResult | null {
  // Calcola distanza
  const dx = posB.x - posA.x
  const dy = posB.y - posA.y
  const dist = Math.sqrt(dx * dx + dy * dy)

  const minDist = radiusA + radiusB

  // No collision se troppo lontane
  if (dist >= minDist || dist < 0.001) {
    return null
  }

  // Normale della collisione
  const nx = dx / dist
  const ny = dy / dist

  // Velocità relativa lungo la normale
  const dvx = physicsA.velocity.x - physicsB.velocity.x
  const dvy = physicsA.velocity.y - physicsB.velocity.y
  const relVelAlongNormal = dvx * nx + dvy * ny

  // Se si stanno allontanando, no collision
  if (relVelAlongNormal > 0) {
    return null
  }

  // Calcola impulso con restitution
  const e = FLUID_PHYSICS.RESTITUTION
  const invMassA = 1 / physicsA.mass
  const invMassB = 1 / physicsB.mass

  let j = -(1 + e) * relVelAlongNormal
  j /= invMassA + invMassB

  // Softness: riduci impulso per collisioni più morbide
  j *= (1 - FLUID_PHYSICS.COLLISION_SOFTNESS)

  // Impulso vettoriale
  const impulse: Vector2D = {
    x: j * nx,
    y: j * ny,
  }

  // Nuove velocità
  const newVelA: Vector3D = {
    x: physicsA.velocity.x + impulse.x * invMassA * FLUID_PHYSICS.MOMENTUM_TRANSFER,
    y: physicsA.velocity.y + impulse.y * invMassA * FLUID_PHYSICS.MOMENTUM_TRANSFER,
    z: physicsA.velocity.z, // Preserve z velocity
  }

  const newVelB: Vector3D = {
    x: physicsB.velocity.x - impulse.x * invMassB * FLUID_PHYSICS.MOMENTUM_TRANSFER,
    y: physicsB.velocity.y - impulse.y * invMassB * FLUID_PHYSICS.MOMENTUM_TRANSFER,
    z: physicsB.velocity.z, // Preserve z velocity
  }

  // Separazione (evita compenetrazione)
  const overlap = minDist - dist
  const separationFactor = 0.5 * overlap / (invMassA + invMassB)

  const newPosA: Vector2D = {
    x: posA.x - nx * separationFactor * invMassA,
    y: posA.y - ny * separationFactor * invMassA,
  }

  const newPosB: Vector2D = {
    x: posB.x + nx * separationFactor * invMassB,
    y: posB.y + ny * separationFactor * invMassB,
  }

  // Danno basato su velocità impatto (solo se molto veloce)
  const impactSpeed = Math.abs(relVelAlongNormal)
  const damage = impactSpeed > 2 ? (impactSpeed - 2) * 2 : 0

  return {
    newPhysicsA: {
      ...physicsA,
      velocity: newVelA,
    },
    newPhysicsB: {
      ...physicsB,
      velocity: newVelB,
    },
    impulse,
    damage,
  }
}

// ============================================================================
// MOVEMENT STYLE FORCES
// ============================================================================

/**
 * Applica forze basate sullo stile di movimento.
 */
export function applyMovementStyleForces(
  physics: PhysicsState,
  fluidState: FluidState,
  body: Body,
  biome: BiomeType,
  thrustDirection: Vector2D,
  thrustMagnitude: number
): PhysicsState {
  const { movementStyle } = fluidState
  let fx = thrustDirection.x * thrustMagnitude
  let fy = thrustDirection.y * thrustMagnitude

  switch (movementStyle) {
    case 'swim':
      // Nuotatori: thrust ondulatorio, boost in acqua
      const swimBoost = biome === 'water' || biome === 'depths' ? FLUID_PHYSICS.SWIMMER_THRUST : 0.5
      fx *= swimBoost
      fy *= swimBoost
      break

    case 'fly':
      // Volatori: lift naturale, thrust orizzontale più forte
      const inAir = biome === 'air' || biome === 'canopy'
      fx *= inAir ? FLUID_PHYSICS.FLYER_LIFT * 1.5 : 0.7
      fy *= inAir ? FLUID_PHYSICS.FLYER_LIFT : 0.5
      // Lift passivo in aria
      if (inAir) {
        fy -= 0.1 * body.aerialAdaptation // Counteract gravity
      }
      break

    case 'walk':
      // Camminatori: movimento discreto, solo su terra
      const onGround = biome === 'land' || biome === 'shallows'
      if (onGround) {
        fx *= FLUID_PHYSICS.WALKER_STRIDE
        fy *= FLUID_PHYSICS.WALKER_STRIDE * 0.3 // Meno movimento verticale
      } else {
        fx *= 0.3 // Goffo fuori dalla terra
        fy *= 0.3
      }
      break

    case 'float':
      // Fluttuatori: movimento lento ma costante
      fx *= FLUID_PHYSICS.FLOATER_DRIFT
      fy *= FLUID_PHYSICS.FLOATER_DRIFT
      break

    case 'root':
      // Radicati: nessun movimento attivo
      fx = 0
      fy = 0
      break
  }

  return {
    ...physics,
    acceleration: {
      x: physics.acceleration.x + fx / physics.mass,
      y: physics.acceleration.y + fy / physics.mass,
      z: physics.acceleration.z, // Preserve z acceleration
    },
  }
}

// ============================================================================
// VISUAL INTERPOLATION
// ============================================================================

/**
 * Ottiene posizione interpolata per rendering smooth.
 * Usa il tempo tra tick per interpolare.
 */
export function getInterpolatedPosition(
  fluidState: FluidState,
  tick: number,
  tickProgress: number // 0-1, quanto del tick corrente è passato
): Vector2D {
  // Interpola tra posizione smooth attuale e target
  const t = easeInOutSine(tickProgress)

  // Posizione base interpolata
  const basePos = lerpVector(fluidState.smoothPosition, fluidState.targetPosition, t)

  // Aggiungi wiggle
  const speed = Math.sqrt(
    fluidState.smoothVelocity.x ** 2 +
    fluidState.smoothVelocity.y ** 2
  )
  const wiggle = calculateWiggle(fluidState, tick + tickProgress, speed)

  return {
    x: basePos.x + wiggle.x,
    y: basePos.y + wiggle.y,
  }
}

/**
 * Ottiene rotazione interpolata per rendering smooth.
 */
export function getInterpolatedRotation(
  fluidState: FluidState,
  tickProgress: number
): number {
  const t = easeOutQuad(tickProgress)
  return lerpAngle(fluidState.rotation, fluidState.targetRotation, t)
}

/**
 * Ottiene scala con pulsazione per rendering.
 */
export function getInterpolatedScale(
  fluidState: FluidState,
  baseScale: number,
  tick: number,
  tickProgress: number
): number {
  const pulse = calculatePulse(fluidState, tick + tickProgress)
  return baseScale * pulse
}

// ============================================================================
// BATCH COLLISION RESOLUTION
// ============================================================================

interface CollisionEntity {
  id: string
  position: Vector2D
  physics: PhysicsState
  radius: number
}

/**
 * Risolve collisioni per un batch di entità.
 * Usa spatial hashing per efficienza.
 */
export function resolveAllCollisions(
  entities: CollisionEntity[],
  tick: number
): Map<string, PhysicsState> {
  const updates = new Map<string, PhysicsState>()

  // Simple O(n²) per ora - ottimizzare con spatial hash se necessario
  for (let i = 0; i < entities.length; i++) {
    const a = entities[i]

    for (let j = i + 1; j < entities.length; j++) {
      const b = entities[j]

      const result = resolveFluidCollision(
        a.position,
        b.position,
        updates.get(a.id) || a.physics,
        updates.get(b.id) || b.physics,
        a.radius,
        b.radius,
        tick
      )

      if (result) {
        updates.set(a.id, result.newPhysicsA)
        updates.set(b.id, result.newPhysicsB)
      }
    }
  }

  return updates
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  lerpVector,
  lerp,
  lerpAngle,
  easeOutQuad,
  easeInOutSine,
}
