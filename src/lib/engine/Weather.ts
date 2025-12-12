/**
 * VAEL - Weather System
 *
 * Sistema meteorologico con eventi atmosferici sia normali che alieni.
 * Il meteo influenza:
 * - Fisica (gravità, forze)
 * - Risorse (spawn durante pioggia/crystal shower)
 * - Animae (stato forzato, energia)
 *
 * Eventi alieni unici di VAEL:
 * - gravityStorm: la gravità impazzisce
 * - timeRipple: il tempo scorre diversamente
 * - voidBreeze: anti-gravità
 * - crystalShower: pioggia di cristalli energetici
 * - dreamFog: nebbia che induce sogni
 * - quantumFlicker: posizioni incerte
 */

import {
  WeatherEvent,
  WeatherType,
  WeatherEffects,
  Vector2D,
  Vector3D,
  WorldBounds,
  MaterialType,
  AnimaState,
} from '../types'
import { WEATHER, WEATHER_EFFECTS } from './constants'
import { generateId, randomBetween, randomChance, clamp } from './utils'

// ============================================================================
// GENERAZIONE EVENTI
// ============================================================================

/**
 * Genera un nuovo evento meteorologico casuale.
 */
export function generateWeatherEvent(
  bounds: WorldBounds,
  tick: number
): WeatherEvent {
  const type = selectRandomWeatherType()
  return createWeatherEvent(type, bounds, tick)
}

/**
 * Crea un evento meteorologico di un tipo specifico.
 */
export function createWeatherEvent(
  type: WeatherType,
  bounds: WorldBounds,
  tick: number,
  position?: Vector2D
): WeatherEvent {
  const effectConfig = WEATHER_EFFECTS[type]

  // Posizione casuale se non specificata
  const pos = position || {
    x: randomBetween(bounds.minX + 10, bounds.maxX - 10),
    y: randomBetween(bounds.minY + 10, bounds.maxY - 10),
  }

  // Raggio casuale
  const radius = randomBetween(WEATHER.MIN_RADIUS, WEATHER.MAX_RADIUS)

  // Durata casuale
  const duration = Math.floor(randomBetween(WEATHER.MIN_DURATION, WEATHER.MAX_DURATION))

  // Intensità casuale (0.5-1.0)
  const intensity = randomBetween(0.5, 1.0)

  // Costruisci effetti
  const effects = buildWeatherEffects(type, effectConfig, intensity)

  return {
    id: generateId(),
    type,
    position: pos,
    radius,
    intensity,
    duration,
    startedAtTick: tick,
    effects,
  }
}

/**
 * Seleziona un tipo di meteo casuale basato sui pesi.
 */
function selectRandomWeatherType(): WeatherType {
  const weights = WEATHER.TYPE_WEIGHTS
  const total = Object.values(weights).reduce((sum, w) => sum + w, 0)
  let random = Math.random() * total

  for (const [type, weight] of Object.entries(weights)) {
    random -= weight
    if (random <= 0) {
      return type as WeatherType
    }
  }

  return 'clear' // Fallback
}

/**
 * Costruisce gli effetti per un evento meteo.
 */
function buildWeatherEffects(
  type: WeatherType,
  config: typeof WEATHER_EFFECTS[WeatherType],
  intensity: number
): WeatherEffects {
  const effects: WeatherEffects = {}

  switch (type) {
    case 'clear':
      // Nessun effetto
      break

    case 'wind':
      if ('forceDirection' in config && config.forceDirection) {
        // Direzione vento casuale
        const angle = Math.random() * Math.PI * 2
        effects.forceField = {
          id: generateId(),
          type: 'wind',
          center: { x: 0, y: 0 },
          strength: (config.forceStrength || 1) * intensity,
          radius: 100, // Globale
          direction: {
            x: Math.cos(angle),
            y: Math.sin(angle),
          },
          falloff: 0.2,
          turbulence: 0.3,
        }
      }
      break

    case 'rain':
      if ('resourceSpawn' in config) {
        effects.resourceSpawn = config.resourceSpawn as MaterialType
        effects.spawnChance = (config.spawnChance || 0.05) * intensity
      }
      if ('energyModifier' in config) {
        effects.energyModifier = (config.energyModifier as number) * intensity
      }
      break

    case 'gravityStorm':
      // Gravità impazzita - direzione casuale che cambia
      const randomAngle = Math.random() * Math.PI * 2
      effects.gravityModifier = {
        x: Math.cos(randomAngle) * (('gravityMultiplier' in config ? config.gravityMultiplier : 2) as number),
        y: Math.sin(randomAngle) * (('gravityMultiplier' in config ? config.gravityMultiplier : 2) as number),
      }
      break

    case 'timeRipple':
      if ('timeScale' in config) {
        effects.timeScale = config.timeScale as number
      }
      break

    case 'voidBreeze':
      if ('gravityModifier' in config) {
        effects.gravityModifier = config.gravityModifier as Vector2D
      }
      break

    case 'crystalShower':
      if ('resourceSpawn' in config) {
        effects.resourceSpawn = config.resourceSpawn as MaterialType
        effects.spawnChance = (config.spawnChance || 0.1) * intensity
      }
      if ('energyModifier' in config) {
        effects.energyModifier = (config.energyModifier as number) * intensity
      }
      break

    case 'dreamFog':
      if ('resourceSpawn' in config) {
        effects.resourceSpawn = config.resourceSpawn as MaterialType
        effects.spawnChance = (config.spawnChance || 0.03) * intensity
      }
      if ('visionModifier' in config) {
        effects.visionModifier = config.visionModifier as number
      }
      if ('forcedState' in config) {
        effects.forcedState = config.forcedState as AnimaState
      }
      break

    case 'quantumFlicker':
      // Effetti gestiti direttamente nel tick (posizioni casuali)
      break
  }

  return effects
}

// ============================================================================
// TICK METEO
// ============================================================================

/**
 * Aggiorna tutti gli eventi meteo per un tick.
 * - Decrementa durata
 * - Aggiorna effetti dinamici (gravityStorm)
 * - Rimuove eventi terminati
 */
export function tickWeather(
  weather: WeatherEvent[],
  tick: number
): { weather: WeatherEvent[]; expired: WeatherEvent[] } {
  const active: WeatherEvent[] = []
  const expired: WeatherEvent[] = []

  for (const event of weather) {
    // Decrementa durata
    event.duration -= 1

    // Aggiorna effetti dinamici
    if (event.type === 'gravityStorm' && event.effects.gravityModifier) {
      // La gravità cambia direzione gradualmente
      const angle = Math.random() * Math.PI * 2
      const currentMag = Math.sqrt(
        event.effects.gravityModifier.x ** 2 +
        event.effects.gravityModifier.y ** 2
      )
      event.effects.gravityModifier = {
        x: Math.cos(angle) * currentMag,
        y: Math.sin(angle) * currentMag,
      }
    }

    // Check se terminato
    if (event.duration <= 0) {
      expired.push(event)
    } else {
      active.push(event)
    }
  }

  return { weather: active, expired }
}

/**
 * Tenta di spawnare un nuovo evento meteo.
 */
export function maybeSpawnWeather(
  weather: WeatherEvent[],
  bounds: WorldBounds,
  tick: number
): WeatherEvent | null {
  // Non spawnare se al limite
  if (weather.length >= WEATHER.MAX_EVENTS) return null

  // Probabilità di spawn
  if (!randomChance(WEATHER.SPAWN_CHANCE)) return null

  return generateWeatherEvent(bounds, tick)
}

// ============================================================================
// QUERY METEO
// ============================================================================

/**
 * Trova gli eventi meteo che influenzano una posizione.
 */
export function getWeatherAt(
  weather: WeatherEvent[],
  position: Vector2D
): WeatherEvent[] {
  return weather.filter(event => {
    const dist = distance(event.position, position)
    return dist <= event.radius
  })
}

/**
 * Calcola la forza meteo totale su una posizione.
 */
export function getWeatherForce(
  weather: WeatherEvent[],
  position: Vector2D
): Vector3D {
  const totalForce = { x: 0, y: 0, z: 0 }

  for (const event of weather) {
    const dist = distance(event.position, position)
    if (dist > event.radius) continue

    // Fattore di intensità basato sulla distanza dal centro
    const distFactor = 1 - (dist / event.radius)

    // Wind force
    if (event.effects.forceField && event.effects.forceField.direction) {
      totalForce.x += event.effects.forceField.direction.x * distFactor * event.intensity
      totalForce.y += event.effects.forceField.direction.y * distFactor * event.intensity
    }

    // Gravity modifier
    if (event.effects.gravityModifier) {
      totalForce.x += event.effects.gravityModifier.x * distFactor * event.intensity
      totalForce.y += event.effects.gravityModifier.y * distFactor * event.intensity
    }
  }

  return totalForce
}

/**
 * Calcola il time scale per una posizione (per timeRipple).
 */
export function getTimeScale(
  weather: WeatherEvent[],
  position: Vector2D
): number {
  let timeScale = 1.0

  for (const event of weather) {
    if (event.type !== 'timeRipple') continue

    const dist = distance(event.position, position)
    if (dist > event.radius) continue

    // Time scale si applica al centro, sfuma verso l'esterno
    const distFactor = 1 - (dist / event.radius)
    const effectScale = event.effects.timeScale || 0.5

    // Interpola tra 1.0 e effectScale basato sulla distanza
    timeScale *= 1 - (distFactor * (1 - effectScale))
  }

  return timeScale
}

/**
 * Verifica se una posizione è in quantum flicker.
 */
export function isInQuantumFlicker(
  weather: WeatherEvent[],
  position: Vector2D
): { inFlicker: boolean; jitter: number } {
  for (const event of weather) {
    if (event.type !== 'quantumFlicker') continue

    const dist = distance(event.position, position)
    if (dist <= event.radius) {
      const config = WEATHER_EFFECTS.quantumFlicker
      return {
        inFlicker: true,
        jitter: ('positionJitter' in config ? config.positionJitter : 0.5) as number,
      }
    }
  }

  return { inFlicker: false, jitter: 0 }
}

/**
 * Verifica se una posizione è in dream fog.
 */
export function isInDreamFog(
  weather: WeatherEvent[],
  position: Vector2D
): boolean {
  return weather.some(event =>
    event.type === 'dreamFog' &&
    distance(event.position, position) <= event.radius
  )
}

/**
 * Ottiene il modificatore di energia per una posizione.
 */
export function getEnergyModifier(
  weather: WeatherEvent[],
  position: Vector2D
): number {
  let modifier = 0

  for (const event of weather) {
    const dist = distance(event.position, position)
    if (dist > event.radius) continue

    if (event.effects.energyModifier) {
      const distFactor = 1 - (dist / event.radius)
      modifier += event.effects.energyModifier * distFactor * event.intensity
    }
  }

  return modifier
}

// ============================================================================
// SPAWN RISORSE DA METEO
// ============================================================================

/**
 * Determina se spawnare risorse da un evento meteo.
 */
export function getWeatherResourceSpawn(
  weather: WeatherEvent[]
): { type: MaterialType; position: Vector2D } | null {
  for (const event of weather) {
    if (!event.effects.resourceSpawn || !event.effects.spawnChance) continue

    if (randomChance(event.effects.spawnChance)) {
      // Posizione casuale nel raggio dell'evento
      const angle = Math.random() * Math.PI * 2
      const dist = Math.random() * event.radius

      return {
        type: event.effects.resourceSpawn,
        position: {
          x: event.position.x + Math.cos(angle) * dist,
          y: event.position.y + Math.sin(angle) * dist,
        },
      }
    }
  }

  return null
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
 * Ottiene info su un evento meteo per la UI.
 */
export function getWeatherInfo(event: WeatherEvent): {
  name: string
  color: string
  isAlien: boolean
  isHazardous: boolean
} {
  const config = WEATHER_EFFECTS[event.type]
  const alienTypes: WeatherType[] = [
    'gravityStorm', 'timeRipple', 'voidBreeze',
    'crystalShower', 'dreamFog', 'quantumFlicker'
  ]

  return {
    name: 'name' in config ? config.name : event.type,
    color: 'color' in config ? config.color : 'transparent',
    isAlien: alienTypes.includes(event.type),
    isHazardous: event.type === 'gravityStorm' || event.type === 'voidBreeze',
  }
}

/**
 * Descrizione testuale di un evento meteo.
 */
export function describeWeather(weather: WeatherEvent[]): string {
  if (weather.length === 0) return 'Cielo sereno'

  const active = weather.filter(e => e.type !== 'clear')
  if (active.length === 0) return 'Cielo sereno'

  const names = active.map(e => {
    const config = WEATHER_EFFECTS[e.type]
    return 'name' in config ? config.name : e.type
  })

  return names.join(', ')
}
