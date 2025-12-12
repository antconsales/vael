/**
 * VAEL - 3D Physics System
 *
 * Handles true 3D movement for Animae:
 * - Flying (wings enable altitude gain)
 * - Swimming/diving (fins enable depth exploration)
 * - Digging (claws enable underground movement)
 * - Gravity and buoyancy in 3D
 * - Altitude constraints per biome
 */

import { Vector3D, Vector2D, AltitudeLayer, Anima, BiomeType, AppendageType } from '../types'

// ============================================================================
// CONSTANTS
// ============================================================================

/** Gravity force (negative z = downward) */
export const GRAVITY = -0.015

/** Air resistance factor */
export const AIR_DRAG = 0.02

/** Water drag (much higher than air) */
export const WATER_DRAG = 0.08

/** Underground movement drag */
export const UNDERGROUND_DRAG = 0.15

/** Maximum altitude (high sky) */
export const MAX_ALTITUDE = 20

/** Minimum altitude (deep underground/water) */
export const MIN_ALTITUDE = -10

/** Surface level */
export const SURFACE_LEVEL = 0

// ============================================================================
// VECTOR3D UTILITIES
// ============================================================================

/** Create a Vector3D from components */
export function vec3(x: number, y: number, z: number): Vector3D {
  return { x, y, z }
}

/** Create a Vector3D from Vector2D with z=0 */
export function vec3From2D(v: Vector2D, z: number = 0): Vector3D {
  return { x: v.x, y: v.y, z }
}

/** Extract Vector2D (x, y) from Vector3D */
export function vec2From3D(v: Vector3D): Vector2D {
  return { x: v.x, y: v.y }
}

/** Add two Vector3D */
export function add3D(a: Vector3D, b: Vector3D): Vector3D {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }
}

/** Subtract Vector3D: a - b */
export function sub3D(a: Vector3D, b: Vector3D): Vector3D {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }
}

/** Scale Vector3D by scalar */
export function scale3D(v: Vector3D, s: number): Vector3D {
  return { x: v.x * s, y: v.y * s, z: v.z * s }
}

/** Magnitude of Vector3D */
export function mag3D(v: Vector3D): number {
  return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z)
}

/** Normalize Vector3D to unit length */
export function normalize3D(v: Vector3D): Vector3D {
  const m = mag3D(v)
  if (m === 0) return { x: 0, y: 0, z: 0 }
  return { x: v.x / m, y: v.y / m, z: v.z / m }
}

/** Dot product of two Vector3D */
export function dot3D(a: Vector3D, b: Vector3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z
}

/** Linear interpolation between two Vector3D */
export function lerp3D(a: Vector3D, b: Vector3D, t: number): Vector3D {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  }
}

/** Distance between two Vector3D points */
export function dist3D(a: Vector3D, b: Vector3D): number {
  return mag3D(sub3D(a, b))
}

/** Horizontal distance (ignoring z) */
export function distHorizontal(a: Vector3D, b: Vector3D): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return Math.sqrt(dx * dx + dy * dy)
}

/** Clamp a value between min and max */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Clamp altitude to valid range */
export function clampAltitude(z: number): number {
  return clamp(z, MIN_ALTITUDE, MAX_ALTITUDE)
}

// ============================================================================
// ALTITUDE LAYER DETECTION
// ============================================================================

/** Get the altitude layer for a given z coordinate */
export function getAltitudeLayer(z: number): AltitudeLayer {
  if (z < -2) return 'underground'
  if (z < 0) return 'underwater'
  if (z === 0) return 'surface'
  if (z <= 3) return 'low_air'
  if (z <= 10) return 'sky'
  return 'high_sky'
}

/** Check if altitude is in water */
export function isInWater(z: number, biome: BiomeType): boolean {
  // Water biomes allow underwater movement
  const waterBiomes: BiomeType[] = ['water', 'shallows', 'depths']
  if (!waterBiomes.includes(biome)) return false
  return z < 0
}

/** Check if altitude is underground */
export function isUnderground(z: number): boolean {
  return z < -2
}

/** Check if altitude is in air (flying) */
export function isFlying(z: number): boolean {
  return z > 0
}

// ============================================================================
// APPENDAGE-BASED CAPABILITIES
// ============================================================================

/** Calculate flight capability from appendages */
export function calculateFlightCapability(appendages: AppendageType[]): number {
  let capability = 0

  for (const app of appendages) {
    switch (app) {
      case 'wing':
        capability += 2  // True flight
        break
      case 'membrane':
        capability += 1  // Gliding/hovering
        break
      case 'tendril':
        capability += 0.3  // Slight lift
        break
      case 'cilia':
        capability += 0.5  // Hovering in water/air
        break
    }
  }

  return Math.min(capability, 3)  // Cap at 3
}

/** Calculate swimming/diving capability from appendages */
export function calculateSwimCapability(appendages: AppendageType[]): number {
  let capability = 0

  for (const app of appendages) {
    switch (app) {
      case 'fin':
        capability += 2  // Deep diving
        break
      case 'tendril':
        capability += 1.5  // Good swimming
        break
      case 'cilia':
        capability += 1  // Decent swimming
        break
      case 'membrane':
        capability += 0.5  // Surface swimming
        break
      case 'pseudopod':
        capability += 0.3  // Basic water movement
        break
    }
  }

  return Math.min(capability, 3)
}

/** Calculate digging capability from appendages */
export function calculateDigCapability(appendages: AppendageType[]): number {
  let capability = 0

  for (const app of appendages) {
    switch (app) {
      case 'claw':
        capability += 2  // Deep tunneling
        break
      case 'pseudopod':
        capability += 1  // Burrowing
        break
      case 'tendril':
        capability += 0.5  // Shallow digging
        break
      case 'spike':
        capability += 0.3  // Can push through soft ground
        break
    }
  }

  return Math.min(capability, 3)
}

// ============================================================================
// BIOME ALTITUDE CONSTRAINTS
// ============================================================================

interface AltitudeConstraints {
  minZ: number
  maxZ: number
  preferredZ: number
  hasWater: boolean
  hasUnderground: boolean
}

/** Get altitude constraints for a biome */
export function getBiomeAltitudeConstraints(biome: BiomeType): AltitudeConstraints {
  switch (biome) {
    case 'water':
      return { minZ: -8, maxZ: 2, preferredZ: -2, hasWater: true, hasUnderground: false }
    case 'shallows':
      return { minZ: -3, maxZ: 2, preferredZ: 0, hasWater: true, hasUnderground: false }
    case 'depths':
      return { minZ: -10, maxZ: 0, preferredZ: -5, hasWater: true, hasUnderground: true }
    case 'air':
      return { minZ: 0, maxZ: 20, preferredZ: 5, hasWater: false, hasUnderground: false }
    case 'canopy':
      return { minZ: -2, maxZ: 8, preferredZ: 3, hasWater: false, hasUnderground: false }
    case 'land':
      return { minZ: -5, maxZ: 15, preferredZ: 0, hasWater: false, hasUnderground: true }
    default:
      return { minZ: -5, maxZ: 15, preferredZ: 0, hasWater: false, hasUnderground: true }
  }
}

// ============================================================================
// 3D PHYSICS UPDATE
// ============================================================================

interface Physics3DUpdate {
  position: Vector3D
  velocity: Vector3D
  acceleration: Vector3D
}

/**
 * Update 3D physics for an Anima.
 * Handles gravity, drag, altitude constraints, and capability-based movement.
 */
export function updatePhysics3D(
  anima: Anima,
  deltaTime: number = 1
): Physics3DUpdate {
  const { position, physics } = anima
  const { velocity, acceleration, flightCapability, swimCapability, digCapability, targetAltitude, buoyancy, mass } = physics

  // Get biome constraints
  const biomeConstraints = getBiomeAltitudeConstraints(anima.currentBiome)
  const layer = getAltitudeLayer(position.z)

  // Start with current acceleration
  let newAccel: Vector3D = { ...acceleration }

  // Apply gravity (modified by buoyancy and flight capability)
  let effectiveGravity = GRAVITY

  if (layer === 'underwater' || layer === 'underground') {
    // Buoyancy counters gravity in water
    effectiveGravity = GRAVITY + (buoyancy * 0.02)
  } else if (flightCapability > 0 && position.z > 0) {
    // Flight capability reduces gravity effect
    effectiveGravity = GRAVITY * (1 - flightCapability * 0.3)
  }

  newAccel.z += effectiveGravity

  // Apply altitude seeking behavior (move toward target altitude if capable)
  const altitudeDiff = targetAltitude - position.z
  const canReachTarget = (
    (altitudeDiff > 0 && flightCapability > 0) ||  // Want to go up, can fly
    (altitudeDiff < 0 && position.z > 0) ||         // Want to go down from air (gravity helps)
    (altitudeDiff < 0 && swimCapability > 0 && biomeConstraints.hasWater) ||  // Want to dive, can swim
    (altitudeDiff < 0 && digCapability > 0 && biomeConstraints.hasUnderground)  // Want to dig
  )

  if (canReachTarget && Math.abs(altitudeDiff) > 0.1) {
    // Apply thrust toward target altitude
    const thrustStrength = 0.01 * Math.sign(altitudeDiff)
    if (altitudeDiff > 0) {
      newAccel.z += thrustStrength * flightCapability
    } else if (position.z < 0) {
      newAccel.z += thrustStrength * swimCapability
    } else if (position.z < -2) {
      newAccel.z += thrustStrength * digCapability
    }
  }

  // Calculate drag based on medium
  let drag = AIR_DRAG
  if (layer === 'underwater') drag = WATER_DRAG
  if (layer === 'underground') drag = UNDERGROUND_DRAG

  // Apply drag to velocity
  const dragForce = scale3D(velocity, -drag)
  newAccel = add3D(newAccel, dragForce)

  // Update velocity
  let newVelocity = add3D(velocity, scale3D(newAccel, deltaTime))

  // Clamp velocity based on capabilities
  const maxHorizontalSpeed = 0.5
  const maxVerticalSpeed = flightCapability > 0 ? 0.3 : 0.15

  newVelocity.x = clamp(newVelocity.x, -maxHorizontalSpeed, maxHorizontalSpeed)
  newVelocity.y = clamp(newVelocity.y, -maxHorizontalSpeed, maxHorizontalSpeed)
  newVelocity.z = clamp(newVelocity.z, -maxVerticalSpeed, maxVerticalSpeed)

  // Update position
  let newPosition = add3D(position, scale3D(newVelocity, deltaTime))

  // Apply biome altitude constraints
  newPosition.z = clamp(newPosition.z, biomeConstraints.minZ, biomeConstraints.maxZ)

  // Ground collision: can't go below surface unless can swim/dig
  if (newPosition.z < 0) {
    if (!biomeConstraints.hasWater && swimCapability < 0.5) {
      newPosition.z = Math.max(newPosition.z, 0)
      if (newVelocity.z < 0) newVelocity.z = 0
    }
    if (!biomeConstraints.hasUnderground && digCapability < 0.5 && newPosition.z < -2) {
      newPosition.z = Math.max(newPosition.z, -2)
      if (newVelocity.z < 0) newVelocity.z = 0
    }
  }

  // Global altitude limits
  newPosition.z = clampAltitude(newPosition.z)

  return {
    position: newPosition,
    velocity: newVelocity,
    acceleration: newAccel,
  }
}

// ============================================================================
// INITIALIZATION HELPERS
// ============================================================================

/** Create default 3D physics state */
export function createDefaultPhysics3D(appendages: AppendageType[] = []): {
  velocity: Vector3D
  acceleration: Vector3D
  flightCapability: number
  swimCapability: number
  digCapability: number
  targetAltitude: number
} {
  return {
    velocity: vec3(0, 0, 0),
    acceleration: vec3(0, 0, 0),
    flightCapability: calculateFlightCapability(appendages),
    swimCapability: calculateSwimCapability(appendages),
    digCapability: calculateDigCapability(appendages),
    targetAltitude: 0,  // Start wanting to be at surface
  }
}

/** Create initial 3D position (at surface level) */
export function createInitialPosition3D(x: number, y: number): Vector3D {
  return vec3(x, y, 0)  // Start at surface
}

/** Convert legacy 2D position to 3D */
export function migratePosition2Dto3D(pos: Vector2D): Vector3D {
  return vec3(pos.x, pos.y, 0)
}

/** Convert legacy 2D velocity to 3D */
export function migrateVelocity2Dto3D(vel: Vector2D): Vector3D {
  return vec3(vel.x, vel.y, 0)
}
