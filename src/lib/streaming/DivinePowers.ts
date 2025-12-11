/**
 * VAEL - Divine Powers System
 *
 * Sistema che permette ai viewer di influenzare il mondo come divinità.
 * Bits/donazioni → Calamità o Benedizioni
 *
 * FILOSOFIA:
 * - Ogni calamità può portare benefici nascosti
 * - Ogni benedizione ha un costo
 * - L'equilibrio dell'ecosistema viene sempre preservato nel lungo termine
 */

import type {
  Anima,
  Resource,
  WeatherEvent,
  WorldBounds,
  Vector2D,
  ZoneType,
} from '../types'
import { generateId, randomBetween, randomChance } from '../engine/utils'
import { createResource, spawnResourceOfType } from '../engine/Resources'
import { WORLD, WEATHER_EFFECTS } from '../engine/constants'

// ============================================================================
// COSTANTI
// ============================================================================

export const DIVINE_POWER_CONFIG = {
  /** Cooldown globale tra poteri (ticks) */
  GLOBAL_COOLDOWN: 30,

  /** Cooldown per singolo potere (ticks) */
  POWER_COOLDOWN: 100,

  /** Durata base eventi (ticks) */
  BASE_DURATION: 60,

  /** Raggio base effetti */
  BASE_RADIUS: 15,

  /** Conversione bits → potenza */
  BITS_TO_POWER_RATIO: 0.01,

  /** Massimo poteri attivi contemporaneamente */
  MAX_ACTIVE_POWERS: 5,
} as const

// ============================================================================
// TIPI
// ============================================================================

export type DivinePowerType =
  // Tier 1 (100-300 bits)
  | 'meteor_shower'
  | 'bloom_season'
  | 'gentle_rain'
  | 'energy_burst'
  // Tier 2 (300-700 bits)
  | 'volcanic_eruption'
  | 'golden_age'
  | 'plague'
  | 'time_warp'
  | 'dream_wave'
  // Tier 3 (700-1500 bits)
  | 'apocalypse'
  | 'genesis_spark'
  | 'divine_intervention'
  | 'evolution_surge'
  // Special (1500+ bits)
  | 'reality_shift'
  | 'creator_touch'

export type PowerCategory = 'calamity' | 'blessing' | 'neutral' | 'chaos'

export interface DivinePower {
  type: DivinePowerType
  name: string
  description: string
  category: PowerCategory
  minBits: number
  maxBits: number
  baseDuration: number  // ticks
  baseRadius: number
  cooldown: number
  effects: DivinePowerEffect[]
  visual: {
    color: string
    icon: string
    particleType: string
  }
}

export interface DivinePowerEffect {
  type: EffectType
  value: number
  duration?: number
  target?: 'all' | 'zone' | 'random' | 'nearest'
  subtype?: string
}

export type EffectType =
  | 'spawn_resources'
  | 'remove_resources'
  | 'damage_zone'
  | 'heal_zone'
  | 'energy_modifier'
  | 'reproduction_modifier'
  | 'evolution_modifier'
  | 'weather_spawn'
  | 'mass_extinction'
  | 'mass_birth'
  | 'spawn_legendary'
  | 'create_zone'
  | 'modify_terrain'
  | 'time_scale'
  | 'cognitive_boost'
  | 'dream_inducer'
  | 'mutation_surge'

export interface ActivePower {
  id: string
  power: DivinePowerType
  triggeredBy: string  // Username
  triggeredByAmount: number  // Bits
  position: Vector2D
  radius: number
  startTick: number
  endTick: number
  intensity: number  // 0-1 basato su bits
  effects: DivinePowerEffect[]
  affectedAnimae: string[]
  resourcesSpawned: number
  damageDealt: number
  healingDone: number
}

export interface DivinePowerEvent {
  id: string
  tick: number
  power: DivinePowerType
  triggeredBy: string
  bits: number
  position: Vector2D
  outcome: {
    animaeAffected: number
    resourcesCreated: number
    damage: number
    healing: number
  }
}

// ============================================================================
// CATALOGO POTERI DIVINI
// ============================================================================

export const DIVINE_POWERS: Record<DivinePowerType, DivinePower> = {
  // === TIER 1: 100-300 bits ===

  meteor_shower: {
    type: 'meteor_shower',
    name: 'Pioggia di Meteore',
    description: 'Meteore cadono dal cielo, portando cristalli ma anche distruzione',
    category: 'neutral',
    minBits: 100,
    maxBits: 300,
    baseDuration: 45,
    baseRadius: 12,
    cooldown: 60,
    effects: [
      { type: 'spawn_resources', value: 15, subtype: 'crystalEnergy' },
      { type: 'spawn_resources', value: 5, subtype: 'timeSand' },
      { type: 'damage_zone', value: 8, target: 'zone' },
    ],
    visual: {
      color: '#ff6600',
      icon: '☄️',
      particleType: 'meteor',
    },
  },

  bloom_season: {
    type: 'bloom_season',
    name: 'Stagione della Fioritura',
    description: 'La natura esplode di vita, risorse abbondanti ovunque',
    category: 'blessing',
    minBits: 100,
    maxBits: 250,
    baseDuration: 90,
    baseRadius: 25,
    cooldown: 80,
    effects: [
      { type: 'spawn_resources', value: 30, subtype: 'organic' },
      { type: 'spawn_resources', value: 10, subtype: 'dreamEssence' },
      { type: 'reproduction_modifier', value: 2.0, duration: 90 },
    ],
    visual: {
      color: '#00ff88',
      icon: '🌸',
      particleType: 'petal',
    },
  },

  gentle_rain: {
    type: 'gentle_rain',
    name: 'Pioggia Gentile',
    description: 'Una pioggia rigenerante che cura e rinfresca',
    category: 'blessing',
    minBits: 100,
    maxBits: 200,
    baseDuration: 60,
    baseRadius: 20,
    cooldown: 50,
    effects: [
      { type: 'heal_zone', value: 15, target: 'all' },
      { type: 'spawn_resources', value: 10, subtype: 'liquid' },
      { type: 'weather_spawn', value: 1, subtype: 'rain' },
    ],
    visual: {
      color: '#4488ff',
      icon: '🌧️',
      particleType: 'rain',
    },
  },

  energy_burst: {
    type: 'energy_burst',
    name: 'Esplosione Energetica',
    description: 'Un\'onda di energia pura si propaga dal punto scelto',
    category: 'neutral',
    minBits: 150,
    maxBits: 300,
    baseDuration: 30,
    baseRadius: 18,
    cooldown: 45,
    effects: [
      { type: 'energy_modifier', value: 25, target: 'zone' },
      { type: 'damage_zone', value: 5, target: 'nearest' },
    ],
    visual: {
      color: '#ffff00',
      icon: '⚡',
      particleType: 'spark',
    },
  },

  // === TIER 2: 300-700 bits ===

  volcanic_eruption: {
    type: 'volcanic_eruption',
    name: 'Eruzione Vulcanica',
    description: 'Un vulcano emerge dalla terra, distruzione e nuove risorse',
    category: 'calamity',
    minBits: 300,
    maxBits: 600,
    baseDuration: 120,
    baseRadius: 20,
    cooldown: 150,
    effects: [
      { type: 'create_zone', value: 1, subtype: 'volcanic' },
      { type: 'spawn_resources', value: 40, subtype: 'crystalEnergy' },
      { type: 'spawn_resources', value: 20, subtype: 'mineral' },
      { type: 'damage_zone', value: 25, target: 'zone' },
      { type: 'remove_resources', value: 15, subtype: 'organic' },
    ],
    visual: {
      color: '#ff3300',
      icon: '🌋',
      particleType: 'lava',
    },
  },

  golden_age: {
    type: 'golden_age',
    name: 'Età dell\'Oro',
    description: 'Un\'era di prosperità e pace, evoluzione accelerata',
    category: 'blessing',
    minBits: 500,
    maxBits: 700,
    baseDuration: 180,
    baseRadius: 40,
    cooldown: 200,
    effects: [
      { type: 'evolution_modifier', value: 2.5, duration: 180 },
      { type: 'cognitive_boost', value: 1.8, duration: 180 },
      { type: 'reproduction_modifier', value: 1.5, duration: 180 },
      { type: 'energy_modifier', value: 10, target: 'all', duration: 180 },
    ],
    visual: {
      color: '#ffd700',
      icon: '👑',
      particleType: 'gold',
    },
  },

  plague: {
    type: 'plague',
    name: 'Pestilenza',
    description: 'Una malattia si diffonde, i deboli periscono, i forti sopravvivono',
    category: 'calamity',
    minBits: 300,
    maxBits: 500,
    baseDuration: 100,
    baseRadius: 30,
    cooldown: 180,
    effects: [
      { type: 'energy_modifier', value: -2, target: 'all', duration: 100 },
      { type: 'damage_zone', value: 15, target: 'all' },
      { type: 'evolution_modifier', value: 1.5, duration: 100 }, // I sopravvissuti evolvono
    ],
    visual: {
      color: '#88ff00',
      icon: '☠️',
      particleType: 'toxic',
    },
  },

  time_warp: {
    type: 'time_warp',
    name: 'Distorsione Temporale',
    description: 'Il tempo scorre diversamente in questa zona',
    category: 'chaos',
    minBits: 400,
    maxBits: 600,
    baseDuration: 90,
    baseRadius: 15,
    cooldown: 120,
    effects: [
      { type: 'time_scale', value: 0.3, duration: 90 },
      { type: 'spawn_resources', value: 10, subtype: 'timeSand' },
      { type: 'weather_spawn', value: 1, subtype: 'timeRipple' },
    ],
    visual: {
      color: '#9966ff',
      icon: '⏳',
      particleType: 'clock',
    },
  },

  dream_wave: {
    type: 'dream_wave',
    name: 'Onda Onirica',
    description: 'Un\'onda di sogni invade il mondo, rivelazioni e visioni',
    category: 'neutral',
    minBits: 350,
    maxBits: 550,
    baseDuration: 75,
    baseRadius: 25,
    cooldown: 100,
    effects: [
      { type: 'dream_inducer', value: 1, target: 'all' },
      { type: 'cognitive_boost', value: 2.0, duration: 75 },
      { type: 'spawn_resources', value: 15, subtype: 'dreamEssence' },
      { type: 'weather_spawn', value: 1, subtype: 'dreamFog' },
    ],
    visual: {
      color: '#66ccff',
      icon: '💭',
      particleType: 'dream',
    },
  },

  // === TIER 3: 700-1500 bits ===

  apocalypse: {
    type: 'apocalypse',
    name: 'Apocalisse',
    description: 'La fine di un\'era. Dalla cenere nascerà un nuovo mondo',
    category: 'calamity',
    minBits: 1000,
    maxBits: 1500,
    baseDuration: 60,
    baseRadius: 50,
    cooldown: 500,
    effects: [
      { type: 'mass_extinction', value: 0.6 }, // 60% sopravvive
      { type: 'remove_resources', value: 50, subtype: 'all' },
      { type: 'spawn_legendary', value: 1 }, // Nasce leggenda dalla cenere
      { type: 'spawn_resources', value: 30, subtype: 'voidMatter' },
    ],
    visual: {
      color: '#ff0000',
      icon: '💀',
      particleType: 'apocalypse',
    },
  },

  genesis_spark: {
    type: 'genesis_spark',
    name: 'Scintilla della Genesi',
    description: 'Una nuova creazione dal nulla, vita dove prima era vuoto',
    category: 'blessing',
    minBits: 1000,
    maxBits: 1500,
    baseDuration: 120,
    baseRadius: 35,
    cooldown: 400,
    effects: [
      { type: 'mass_birth', value: 10 }, // 10 nuove Animae
      { type: 'spawn_resources', value: 50, subtype: 'organic' },
      { type: 'spawn_resources', value: 20, subtype: 'crystalEnergy' },
      { type: 'create_zone', value: 1, subtype: 'grove' },
    ],
    visual: {
      color: '#ffffff',
      icon: '✨',
      particleType: 'genesis',
    },
  },

  divine_intervention: {
    type: 'divine_intervention',
    name: 'Intervento Divino',
    description: 'Il Creatore tocca direttamente il mondo',
    category: 'blessing',
    minBits: 800,
    maxBits: 1200,
    baseDuration: 150,
    baseRadius: 30,
    cooldown: 300,
    effects: [
      { type: 'heal_zone', value: 50, target: 'all' },
      { type: 'energy_modifier', value: 30, target: 'all' },
      { type: 'cognitive_boost', value: 2.5, duration: 150 },
      { type: 'evolution_modifier', value: 2.0, duration: 150 },
    ],
    visual: {
      color: '#ffffcc',
      icon: '🌟',
      particleType: 'divine',
    },
  },

  evolution_surge: {
    type: 'evolution_surge',
    name: 'Ondata Evolutiva',
    description: 'Le mutazioni si scatenano, nuove forme emergono',
    category: 'chaos',
    minBits: 700,
    maxBits: 1000,
    baseDuration: 100,
    baseRadius: 35,
    cooldown: 250,
    effects: [
      { type: 'mutation_surge', value: 10, target: 'all' },
      { type: 'evolution_modifier', value: 5.0, duration: 100 },
      { type: 'spawn_resources', value: 15, subtype: 'quantumFlux' },
    ],
    visual: {
      color: '#ff66ff',
      icon: '🧬',
      particleType: 'dna',
    },
  },

  // === SPECIAL: 1500+ bits ===

  reality_shift: {
    type: 'reality_shift',
    name: 'Spostamento della Realtà',
    description: 'Le leggi della fisica cambiano temporaneamente',
    category: 'chaos',
    minBits: 1500,
    maxBits: 3000,
    baseDuration: 90,
    baseRadius: 60,
    cooldown: 600,
    effects: [
      { type: 'time_scale', value: 0.5, duration: 90 },
      { type: 'spawn_resources', value: 25, subtype: 'quantumFlux' },
      { type: 'spawn_resources', value: 20, subtype: 'voidMatter' },
      { type: 'mutation_surge', value: 20, target: 'all' },
      { type: 'weather_spawn', value: 1, subtype: 'quantumFlicker' },
    ],
    visual: {
      color: '#ff00ff',
      icon: '🌀',
      particleType: 'reality',
    },
  },

  creator_touch: {
    type: 'creator_touch',
    name: 'Tocco del Creatore',
    description: 'La mano del Creatore trasforma direttamente il mondo',
    category: 'blessing',
    minBits: 2000,
    maxBits: 5000,
    baseDuration: 200,
    baseRadius: 50,
    cooldown: 1000,
    effects: [
      { type: 'heal_zone', value: 100, target: 'all' },
      { type: 'energy_modifier', value: 50, target: 'all' },
      { type: 'mass_birth', value: 5 },
      { type: 'spawn_legendary', value: 1 },
      { type: 'spawn_resources', value: 100, subtype: 'mixed' },
      { type: 'cognitive_boost', value: 3.0, duration: 200 },
      { type: 'evolution_modifier', value: 3.0, duration: 200 },
    ],
    visual: {
      color: '#ffffff',
      icon: '👆',
      particleType: 'creator',
    },
  },
}

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

interface DivinePowersState {
  activePowers: ActivePower[]
  cooldowns: Map<DivinePowerType, number>
  globalCooldown: number
  history: DivinePowerEvent[]
  modifiers: {
    evolutionMultiplier: number
    reproductionMultiplier: number
    cognitiveMultiplier: number
    timeScale: number
    energyModifier: number
  }
}

let state: DivinePowersState | null = null

function getState(): DivinePowersState {
  if (!state) {
    state = {
      activePowers: [],
      cooldowns: new Map(),
      globalCooldown: 0,
      history: [],
      modifiers: {
        evolutionMultiplier: 1.0,
        reproductionMultiplier: 1.0,
        cognitiveMultiplier: 1.0,
        timeScale: 1.0,
        energyModifier: 0,
      },
    }
  }
  return state
}

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Verifica se un potere può essere attivato.
 */
export function canTriggerPower(
  powerType: DivinePowerType,
  bits: number,
  tick: number
): { canTrigger: boolean; reason?: string } {
  const s = getState()
  const power = DIVINE_POWERS[powerType]

  if (!power) {
    return { canTrigger: false, reason: 'Potere non valido' }
  }

  // Check bits sufficienti
  if (bits < power.minBits) {
    return { canTrigger: false, reason: `Servono almeno ${power.minBits} bits` }
  }

  // Check cooldown globale
  if (tick < s.globalCooldown) {
    return { canTrigger: false, reason: `Cooldown globale: ${s.globalCooldown - tick} ticks` }
  }

  // Check cooldown specifico
  const powerCooldown = s.cooldowns.get(powerType) || 0
  if (tick < powerCooldown) {
    return { canTrigger: false, reason: `Cooldown potere: ${powerCooldown - tick} ticks` }
  }

  // Check massimo poteri attivi
  if (s.activePowers.length >= DIVINE_POWER_CONFIG.MAX_ACTIVE_POWERS) {
    return { canTrigger: false, reason: 'Troppi poteri attivi' }
  }

  return { canTrigger: true }
}

/**
 * Attiva un potere divino.
 */
export function triggerDivinePower(
  powerType: DivinePowerType,
  triggeredBy: string,
  bits: number,
  position: Vector2D,
  tick: number,
  bounds: WorldBounds
): ActivePower | null {
  const s = getState()
  const power = DIVINE_POWERS[powerType]

  const check = canTriggerPower(powerType, bits, tick)
  if (!check.canTrigger) {
    console.warn(`[DivinePowers] Cannot trigger ${powerType}: ${check.reason}`)
    return null
  }

  // Calcola intensità basata su bits
  const bitsRange = power.maxBits - power.minBits
  const normalizedBits = Math.min(bits, power.maxBits) - power.minBits
  const intensity = bitsRange > 0 ? normalizedBits / bitsRange : 0.5

  // Scala durata e raggio con intensità
  const duration = Math.floor(power.baseDuration * (0.7 + intensity * 0.6))
  const radius = Math.floor(power.baseRadius * (0.8 + intensity * 0.4))

  // Clamp position to bounds
  const clampedPosition = {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, position.x)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, position.y)),
  }

  const activePower: ActivePower = {
    id: generateId(),
    power: powerType,
    triggeredBy,
    triggeredByAmount: bits,
    position: clampedPosition,
    radius,
    startTick: tick,
    endTick: tick + duration,
    intensity: 0.5 + intensity * 0.5,
    effects: power.effects.map(e => ({ ...e })),
    affectedAnimae: [],
    resourcesSpawned: 0,
    damageDealt: 0,
    healingDone: 0,
  }

  // Aggiungi a attivi
  s.activePowers.push(activePower)

  // Imposta cooldowns
  s.globalCooldown = tick + DIVINE_POWER_CONFIG.GLOBAL_COOLDOWN
  s.cooldowns.set(powerType, tick + power.cooldown)

  // Log evento
  s.history.push({
    id: activePower.id,
    tick,
    power: powerType,
    triggeredBy,
    bits,
    position: clampedPosition,
    outcome: { animaeAffected: 0, resourcesCreated: 0, damage: 0, healing: 0 },
  })

  // Limita storia
  if (s.history.length > 100) {
    s.history = s.history.slice(-100)
  }

  console.log(`[DivinePowers] ${triggeredBy} triggered ${powerType} with ${bits} bits at (${position.x.toFixed(1)}, ${position.y.toFixed(1)})`)

  return activePower
}

/**
 * Processa tick per poteri divini attivi.
 */
export function tickDivinePowers(
  animae: Anima[],
  resources: Resource[],
  tick: number,
  bounds: WorldBounds
): {
  updatedAnimae: Anima[]
  newResources: Resource[]
  removedResourceIds: string[]
  newAnimae: Anima[]
  weatherEvents: Partial<WeatherEvent>[]
  expiredPowers: ActivePower[]
} {
  const s = getState()

  let updatedAnimae = [...animae]
  const newResources: Resource[] = []
  const removedResourceIds: string[] = []
  const newAnimae: Anima[] = []
  const weatherEvents: Partial<WeatherEvent>[] = []
  const expiredPowers: ActivePower[] = []

  // Reset modifiers
  s.modifiers = {
    evolutionMultiplier: 1.0,
    reproductionMultiplier: 1.0,
    cognitiveMultiplier: 1.0,
    timeScale: 1.0,
    energyModifier: 0,
  }

  // Processa ogni potere attivo
  for (const activePower of s.activePowers) {
    // Check se scaduto
    if (tick >= activePower.endTick) {
      expiredPowers.push(activePower)
      continue
    }

    // Trova Animae nel raggio
    const affectedAnimae = updatedAnimae.filter(a => {
      if (a.transcendedAtTick !== null) return false
      const dist = Math.sqrt(
        Math.pow(a.position.x - activePower.position.x, 2) +
        Math.pow(a.position.y - activePower.position.y, 2)
      )
      return dist <= activePower.radius
    })

    // Processa ogni effetto
    for (const effect of activePower.effects) {
      const result = processEffect(
        effect,
        activePower,
        affectedAnimae,
        updatedAnimae,
        resources,
        tick,
        bounds
      )

      // Merge results
      if (result.updatedAnimae) {
        updatedAnimae = result.updatedAnimae
      }
      if (result.newResources) {
        newResources.push(...result.newResources)
      }
      if (result.removedResourceIds) {
        removedResourceIds.push(...result.removedResourceIds)
      }
      if (result.newAnimae) {
        newAnimae.push(...result.newAnimae)
      }
      if (result.weatherEvent) {
        weatherEvents.push(result.weatherEvent)
      }

      // Update stats
      activePower.resourcesSpawned += result.newResources?.length || 0
      activePower.damageDealt += result.damageDealt || 0
      activePower.healingDone += result.healingDone || 0
    }

    // Track affected animae
    activePower.affectedAnimae = [...new Set([
      ...activePower.affectedAnimae,
      ...affectedAnimae.map(a => a.id)
    ])]
  }

  // Rimuovi poteri scaduti
  s.activePowers = s.activePowers.filter(p => tick < p.endTick)

  // Aggiorna storia con outcome finale per poteri scaduti
  for (const expired of expiredPowers) {
    const historyEntry = s.history.find(h => h.id === expired.id)
    if (historyEntry) {
      historyEntry.outcome = {
        animaeAffected: expired.affectedAnimae.length,
        resourcesCreated: expired.resourcesSpawned,
        damage: expired.damageDealt,
        healing: expired.healingDone,
      }
    }
  }

  return {
    updatedAnimae,
    newResources,
    removedResourceIds,
    newAnimae,
    weatherEvents,
    expiredPowers,
  }
}

/**
 * Processa un singolo effetto.
 */
function processEffect(
  effect: DivinePowerEffect,
  activePower: ActivePower,
  affectedAnimae: Anima[],
  allAnimae: Anima[],
  resources: Resource[],
  tick: number,
  bounds: WorldBounds
): {
  updatedAnimae?: Anima[]
  newResources?: Resource[]
  removedResourceIds?: string[]
  newAnimae?: Anima[]
  weatherEvent?: Partial<WeatherEvent>
  damageDealt?: number
  healingDone?: number
} {
  const s = getState()
  const intensity = activePower.intensity

  switch (effect.type) {
    case 'spawn_resources': {
      const count = Math.floor(effect.value * intensity)
      const newResources: Resource[] = []

      for (let i = 0; i < count; i++) {
        // Posizione casuale nel raggio
        const angle = Math.random() * Math.PI * 2
        const dist = Math.random() * activePower.radius
        const pos = {
          x: activePower.position.x + Math.cos(angle) * dist,
          y: activePower.position.y + Math.sin(angle) * dist,
        }

        const resourceType = effect.subtype === 'mixed'
          ? ['organic', 'liquid', 'crystalEnergy', 'dreamEssence'][Math.floor(Math.random() * 4)] as any
          : effect.subtype || 'organic'

        const resource = spawnResourceOfType(resourceType, bounds, tick, pos)
        newResources.push(resource)
      }

      return { newResources }
    }

    case 'remove_resources': {
      const count = Math.floor(effect.value * intensity)
      const removedResourceIds: string[] = []

      // Trova risorse nel raggio
      const nearbyResources = resources.filter(r => {
        const dist = Math.sqrt(
          Math.pow(r.position.x - activePower.position.x, 2) +
          Math.pow(r.position.y - activePower.position.y, 2)
        )
        return dist <= activePower.radius
      })

      // Rimuovi fino a count
      for (let i = 0; i < Math.min(count, nearbyResources.length); i++) {
        if (effect.subtype === 'all' || nearbyResources[i].type === effect.subtype) {
          removedResourceIds.push(nearbyResources[i].id)
        }
      }

      return { removedResourceIds }
    }

    case 'damage_zone': {
      const damage = effect.value * intensity
      let totalDamage = 0

      const targets = effect.target === 'nearest'
        ? affectedAnimae.slice(0, 1)
        : affectedAnimae

      const updatedAnimae = allAnimae.map(a => {
        if (targets.some(t => t.id === a.id)) {
          const newEnergy = Math.max(0, a.energy - damage)
          totalDamage += a.energy - newEnergy
          return { ...a, energy: newEnergy }
        }
        return a
      })

      return { updatedAnimae, damageDealt: totalDamage }
    }

    case 'heal_zone': {
      const healing = effect.value * intensity
      let totalHealing = 0

      const updatedAnimae = allAnimae.map(a => {
        if (affectedAnimae.some(t => t.id === a.id)) {
          const oldEnergy = a.energy
          const newEnergy = Math.min(100, a.energy + healing)
          totalHealing += newEnergy - oldEnergy
          return { ...a, energy: newEnergy }
        }
        return a
      })

      return { updatedAnimae, healingDone: totalHealing }
    }

    case 'energy_modifier': {
      s.modifiers.energyModifier += effect.value * intensity
      return {}
    }

    case 'reproduction_modifier': {
      s.modifiers.reproductionMultiplier *= effect.value
      return {}
    }

    case 'evolution_modifier': {
      s.modifiers.evolutionMultiplier *= effect.value
      return {}
    }

    case 'cognitive_boost': {
      s.modifiers.cognitiveMultiplier *= effect.value
      return {}
    }

    case 'time_scale': {
      s.modifiers.timeScale *= effect.value
      return {}
    }

    case 'weather_spawn': {
      const weatherEvent: Partial<WeatherEvent> = {
        id: generateId(),
        type: effect.subtype as any || 'rain',
        position: { ...activePower.position },
        radius: activePower.radius,
        intensity: intensity,
        duration: activePower.endTick - tick,
        startedAtTick: tick,
        effects: {},
      }
      return { weatherEvent }
    }

    case 'mass_extinction': {
      const survivalRate = effect.value
      const updatedAnimae = allAnimae.map(a => {
        if (a.transcendedAtTick !== null) return a
        if (affectedAnimae.some(t => t.id === a.id)) {
          // Probabilità di sopravvivenza basata su fitness
          const fitness = a.fitness?.total || 0.5
          const adjustedSurvival = survivalRate * (0.7 + fitness * 0.6)
          if (!randomChance(adjustedSurvival)) {
            return {
              ...a,
              energy: 0,
              transcendenceCause: 'divine_extinction' as any,
            }
          }
        }
        return a
      })
      return { updatedAnimae }
    }

    case 'mass_birth': {
      // Genera nuove Animae (implementato separatamente)
      // Questo flag verrà gestito dal World.ts
      return {}
    }

    case 'spawn_legendary': {
      // Genera Anima leggendaria (implementato separatamente)
      return {}
    }

    case 'mutation_surge': {
      s.modifiers.evolutionMultiplier *= 2 + effect.value * 0.1
      return {}
    }

    case 'dream_inducer': {
      const updatedAnimae = allAnimae.map(a => {
        if (affectedAnimae.some(t => t.id === a.id)) {
          return { ...a, state: 'dreaming' as const }
        }
        return a
      })
      return { updatedAnimae }
    }

    default:
      return {}
  }
}

// ============================================================================
// GETTERS
// ============================================================================

export function getActivePowers(): ActivePower[] {
  return getState().activePowers
}

export function getDivineModifiers() {
  return getState().modifiers
}

export function getDivineHistory(limit: number = 20): DivinePowerEvent[] {
  return getState().history.slice(-limit)
}

export function getPowerCooldown(powerType: DivinePowerType, tick: number): number {
  const cooldown = getState().cooldowns.get(powerType) || 0
  return Math.max(0, cooldown - tick)
}

export function getGlobalCooldown(tick: number): number {
  return Math.max(0, getState().globalCooldown - tick)
}

/**
 * Ottieni potere suggerito basato su bits.
 */
export function getSuggestedPower(bits: number): DivinePowerType | null {
  const available = Object.values(DIVINE_POWERS)
    .filter(p => bits >= p.minBits && bits <= p.maxBits * 1.5)
    .sort((a, b) => b.minBits - a.minBits)

  return available[0]?.type || null
}

/**
 * Ottieni lista poteri disponibili per bits.
 */
export function getAvailablePowers(bits: number): DivinePower[] {
  return Object.values(DIVINE_POWERS)
    .filter(p => bits >= p.minBits)
    .sort((a, b) => a.minBits - b.minBits)
}

// ============================================================================
// RESET
// ============================================================================

export function resetDivinePowers(): void {
  state = null
}
