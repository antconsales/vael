/**
 * VAEL - Environment Effects System
 *
 * Gestisce effetti ambientali visivi e fisici:
 * - Correnti (influenzano leggermente il movimento)
 * - Campi energetici (zone con proprietà speciali)
 * - Vortici, onde, gradienti
 *
 * NOTA: Gli effetti sono PURAMENTE VISIVI per ora.
 * In futuro possono influenzare leggermente il movimento.
 */

import { Vector2D } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface EnvironmentState {
  currents: Current[]
  fields: EnergyField[]
  waves: Wave[]
  tick: number
  season: string
  timeOfDay: number  // 0-1, ciclo giorno/notte
}

export interface Current {
  id: string
  type: 'stream' | 'vortex' | 'drift' | 'pulse'
  origin: Vector2D
  direction: Vector2D      // Per stream/drift
  center?: Vector2D        // Per vortex
  strength: number         // 0-1
  radius: number           // Area di influenza
  speed: number            // Velocità visiva
  color: string
  opacity: number
  lifetime: number         // -1 = permanente
  age: number
}

export interface EnergyField {
  id: string
  type: 'nexus' | 'grove' | 'depths' | 'peaks' | 'harmony' | 'chaos'
  center: Vector2D
  radius: number
  intensity: number        // 0-1
  color: string
  pulseSpeed: number
  active: boolean
}

export interface Wave {
  id: string
  origin: Vector2D
  radius: number           // Raggio corrente
  maxRadius: number
  speed: number
  thickness: number
  color: string
  opacity: number
  age: number
}

// ============================================================================
// ENVIRONMENT STATE MANAGEMENT
// ============================================================================

/**
 * Crea lo stato ambiente iniziale.
 */
export function createEnvironmentState(
  worldWidth: number,
  worldHeight: number
): EnvironmentState {
  return {
    currents: generateInitialCurrents(worldWidth, worldHeight),
    fields: generateEnergyFields(worldWidth, worldHeight),
    waves: [],
    tick: 0,
    season: 'spring',
    timeOfDay: 0.5,
  }
}

/**
 * Aggiorna lo stato ambiente per il tick corrente.
 */
export function updateEnvironment(
  state: EnvironmentState,
  tick: number,
  season: string
): EnvironmentState {
  const timeOfDay = (tick % 1000) / 1000  // Ciclo di 1000 tick

  // Aggiorna correnti
  const currents = state.currents
    .map(c => updateCurrent(c, tick))
    .filter(c => c.lifetime === -1 || c.age < c.lifetime)

  // Aggiorna onde
  const waves = state.waves
    .map(w => updateWave(w))
    .filter(w => w.radius < w.maxRadius)

  // Aggiorna campi
  const fields = state.fields.map(f => updateField(f, tick, season))

  // Aggiungi nuove correnti occasionalmente
  if (tick % 500 === 0 && currents.length < 5) {
    const newCurrent = generateRandomCurrent(80, 60, tick)
    if (newCurrent) currents.push(newCurrent)
  }

  return {
    ...state,
    currents,
    fields,
    waves,
    tick,
    season,
    timeOfDay,
  }
}

// ============================================================================
// CURRENT GENERATION & UPDATE
// ============================================================================

function generateInitialCurrents(width: number, height: number): Current[] {
  const currents: Current[] = []

  // Corrente principale orizzontale (leggera)
  currents.push({
    id: 'main-stream',
    type: 'stream',
    origin: { x: 0, y: height * 0.5 },
    direction: { x: 1, y: 0 },
    strength: 0.2,
    radius: height * 0.4,
    speed: 0.3,
    color: 'rgba(100, 180, 255, 0.1)',
    opacity: 0.15,
    lifetime: -1,
    age: 0,
  })

  // Vortice nel nexus
  currents.push({
    id: 'nexus-vortex',
    type: 'vortex',
    origin: { x: width * 0.22, y: height * 0.5 },
    center: { x: width * 0.22, y: height * 0.5 },
    direction: { x: 0, y: 0 },
    strength: 0.15,
    radius: width * 0.12,
    speed: 0.5,
    color: 'rgba(147, 112, 219, 0.15)',
    opacity: 0.2,
    lifetime: -1,
    age: 0,
  })

  // Drift verso l'alto nel grove
  currents.push({
    id: 'grove-drift',
    type: 'drift',
    origin: { x: width * 0.7, y: height * 0.6 },
    direction: { x: 0, y: -0.3 },
    strength: 0.1,
    radius: width * 0.15,
    speed: 0.2,
    color: 'rgba(100, 200, 150, 0.1)',
    opacity: 0.12,
    lifetime: -1,
    age: 0,
  })

  return currents
}

function generateRandomCurrent(
  width: number,
  height: number,
  tick: number
): Current | null {
  // 30% chance di creare una corrente
  if (Math.random() > 0.3) return null

  const types: Current['type'][] = ['stream', 'vortex', 'drift', 'pulse']
  const type = types[Math.floor(Math.random() * types.length)]

  const x = Math.random() * width
  const y = Math.random() * height

  return {
    id: `current-${tick}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    origin: { x, y },
    center: type === 'vortex' ? { x, y } : undefined,
    direction: {
      x: (Math.random() - 0.5) * 2,
      y: (Math.random() - 0.5) * 2,
    },
    strength: 0.05 + Math.random() * 0.15,
    radius: 10 + Math.random() * 20,
    speed: 0.2 + Math.random() * 0.5,
    color: `rgba(${100 + Math.random() * 100}, ${150 + Math.random() * 100}, 255, 0.1)`,
    opacity: 0.1 + Math.random() * 0.1,
    lifetime: 500 + Math.floor(Math.random() * 1000),
    age: 0,
  }
}

function updateCurrent(current: Current, tick: number): Current {
  // Aggiorna età
  const age = current.age + 1

  // Per vortex, ruota leggermente il centro
  let center = current.center
  if (current.type === 'vortex' && center) {
    const wobble = Math.sin(tick * 0.01) * 2
    center = {
      x: current.origin.x + wobble,
      y: current.origin.y + Math.cos(tick * 0.01) * 2,
    }
  }

  // Fade out verso la fine del lifetime
  let opacity = current.opacity
  if (current.lifetime > 0 && age > current.lifetime * 0.8) {
    const fadeProgress = (age - current.lifetime * 0.8) / (current.lifetime * 0.2)
    opacity = current.opacity * (1 - fadeProgress)
  }

  return {
    ...current,
    center,
    opacity,
    age,
  }
}

// ============================================================================
// ENERGY FIELDS
// ============================================================================

function generateEnergyFields(width: number, height: number): EnergyField[] {
  return [
    {
      id: 'nexus-field',
      type: 'nexus',
      center: { x: width * 0.22, y: height * 0.5 },
      radius: width * 0.12,
      intensity: 0.6,
      color: 'rgba(147, 112, 219, 0.08)',
      pulseSpeed: 0.5,
      active: true,
    },
    {
      id: 'grove-field',
      type: 'grove',
      center: { x: width * 0.7, y: height * 0.42 },
      radius: width * 0.15,
      intensity: 0.5,
      color: 'rgba(100, 200, 150, 0.06)',
      pulseSpeed: 0.3,
      active: true,
    },
    {
      id: 'depths-field',
      type: 'depths',
      center: { x: width * 0.5, y: height * 0.77 },
      radius: width * 0.25,
      intensity: 0.4,
      color: 'rgba(50, 80, 120, 0.1)',
      pulseSpeed: 0.2,
      active: true,
    },
    {
      id: 'peaks-field',
      type: 'peaks',
      center: { x: width * 0.5, y: height * 0.17 },
      radius: width * 0.2,
      intensity: 0.5,
      color: 'rgba(255, 220, 150, 0.05)',
      pulseSpeed: 0.4,
      active: true,
    },
  ]
}

function updateField(field: EnergyField, tick: number, season: string): EnergyField {
  // Intensità varia con la stagione
  let intensityMod = 1.0
  if (season === 'summer' && (field.type === 'grove' || field.type === 'peaks')) {
    intensityMod = 1.2
  } else if (season === 'winter' && field.type === 'depths') {
    intensityMod = 1.3
  }

  // Pulse
  const pulsePhase = Math.sin(tick * field.pulseSpeed * 0.01) * 0.5 + 0.5
  const intensity = field.intensity * intensityMod * (0.8 + pulsePhase * 0.2)

  return {
    ...field,
    intensity: Math.min(1, intensity),
  }
}

// ============================================================================
// WAVES
// ============================================================================

/**
 * Crea un'onda (es. da un evento).
 */
export function createWave(
  origin: Vector2D,
  color: string = 'rgba(255, 255, 255, 0.3)',
  maxRadius: number = 50
): Wave {
  return {
    id: `wave-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    origin,
    radius: 0,
    maxRadius,
    speed: 0.5,
    thickness: 2,
    color,
    opacity: 0.5,
    age: 0,
  }
}

function updateWave(wave: Wave): Wave {
  const radius = wave.radius + wave.speed
  const progress = radius / wave.maxRadius
  const opacity = wave.opacity * (1 - progress)

  return {
    ...wave,
    radius,
    opacity,
    age: wave.age + 1,
  }
}

// ============================================================================
// INFLUENCE CALCULATIONS
// ============================================================================

/**
 * Calcola l'influenza totale delle correnti su un punto.
 * Restituisce un vettore di "spinta" visiva.
 */
export function calculateCurrentInfluence(
  position: Vector2D,
  currents: Current[]
): Vector2D {
  let totalX = 0
  let totalY = 0

  for (const current of currents) {
    const influence = calculateSingleCurrentInfluence(position, current)
    totalX += influence.x
    totalY += influence.y
  }

  // Limita l'influenza totale
  const magnitude = Math.sqrt(totalX * totalX + totalY * totalY)
  if (magnitude > 0.5) {
    const scale = 0.5 / magnitude
    totalX *= scale
    totalY *= scale
  }

  return { x: totalX, y: totalY }
}

function calculateSingleCurrentInfluence(
  position: Vector2D,
  current: Current
): Vector2D {
  const center = current.center || current.origin
  const dx = position.x - center.x
  const dy = position.y - center.y
  const distance = Math.sqrt(dx * dx + dy * dy)

  // Fuori dal raggio = nessuna influenza
  if (distance > current.radius) {
    return { x: 0, y: 0 }
  }

  // Forza decresce con la distanza
  const falloff = 1 - (distance / current.radius)
  const strength = current.strength * falloff

  switch (current.type) {
    case 'stream':
    case 'drift':
      return {
        x: current.direction.x * strength,
        y: current.direction.y * strength,
      }

    case 'vortex':
      // Rotazione attorno al centro
      const angle = Math.atan2(dy, dx) + Math.PI / 2
      return {
        x: Math.cos(angle) * strength,
        y: Math.sin(angle) * strength,
      }

    case 'pulse':
      // Espansione dal centro
      if (distance < 0.1) return { x: 0, y: 0 }
      return {
        x: (dx / distance) * strength * 0.5,
        y: (dy / distance) * strength * 0.5,
      }

    default:
      return { x: 0, y: 0 }
  }
}

/**
 * Verifica se un punto è dentro un campo energetico.
 */
export function getFieldAtPosition(
  position: Vector2D,
  fields: EnergyField[]
): EnergyField | null {
  for (const field of fields) {
    const dx = position.x - field.center.x
    const dy = position.y - field.center.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance <= field.radius && field.active) {
      return field
    }
  }
  return null
}

// ============================================================================
// RENDERING HELPERS
// ============================================================================

/**
 * Genera i dati per renderizzare una corrente.
 */
export function getCurrentRenderData(current: Current, time: number): {
  points: Vector2D[]
  color: string
  opacity: number
} {
  const points: Vector2D[] = []

  switch (current.type) {
    case 'stream':
    case 'drift':
      // Linee parallele animate
      for (let i = 0; i < 5; i++) {
        const offset = (time * current.speed + i * 0.2) % 1
        const perpX = -current.direction.y
        const perpY = current.direction.x
        const spread = (i - 2) * (current.radius / 5)

        points.push({
          x: current.origin.x + perpX * spread + current.direction.x * offset * current.radius,
          y: current.origin.y + perpY * spread + current.direction.y * offset * current.radius,
        })
      }
      break

    case 'vortex':
      // Spirale
      if (current.center) {
        for (let i = 0; i < 20; i++) {
          const angle = (i / 20) * Math.PI * 4 + time * current.speed
          const r = (i / 20) * current.radius
          points.push({
            x: current.center.x + Math.cos(angle) * r,
            y: current.center.y + Math.sin(angle) * r,
          })
        }
      }
      break

    case 'pulse':
      // Cerchi concentrici
      const pulseRadius = ((time * current.speed) % 1) * current.radius
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2
        points.push({
          x: current.origin.x + Math.cos(angle) * pulseRadius,
          y: current.origin.y + Math.sin(angle) * pulseRadius,
        })
      }
      break
  }

  return {
    points,
    color: current.color,
    opacity: current.opacity,
  }
}
