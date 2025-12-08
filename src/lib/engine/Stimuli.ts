/**
 * VAEL - Stimuli System
 *
 * Sistema di stimoli astratti che l'utente può applicare al mondo.
 * Gli stimoli non modificano direttamente le Animae, ma influenzano
 * sottilmente le probabilità delle loro azioni.
 *
 * PRINCIPIO FONDAMENTALE:
 * - Gli stimoli sono INFLUENZE, non COMANDI
 * - Le Animae rimangono autonome
 * - L'effetto è statistico, non deterministico
 * - Nessun tracciamento dell'utente
 */

import { Anima, World } from '../types'

// ============================================================================
// TYPES - Stimoli
// ============================================================================

/**
 * Tipi di stimoli disponibili.
 */
export type StimulusType =
  | 'harmony'      // Favorisce la socializzazione e i legami
  | 'chaos'        // Aumenta movimento e variabilità
  | 'warmth'       // Aumenta energia e resilienza
  | 'silence'      // Favorisce il riposo e la contemplazione
  | 'light'        // Aumenta esplorazione e curiosità
  | 'gravity'      // Attrae verso il centro/zone
  | 'wind'         // Spinge in una direzione
  | 'pulse'        // Crea onde di attività
  | 'memory'       // Rinforza i ricordi e le connessioni
  | 'growth'       // Favorisce la riproduzione

/**
 * Uno stimolo applicato al mondo.
 */
export interface Stimulus {
  type: StimulusType
  intensity: number           // 0.0 - 1.0
  position?: {                // Centro dello stimolo (opzionale)
    x: number
    y: number
  }
  radius?: number             // Raggio d'effetto (default: globale)
  appliedAt: number           // Tick di applicazione
  duration: number            // Tick di durata
  decay: 'linear' | 'exponential' | 'sudden'
}

/**
 * Stato degli stimoli nel mondo.
 */
export interface StimuliState {
  active: Stimulus[]
  history: StimulusRecord[]
  globalMood: GlobalMood
}

/**
 * Record storico di uno stimolo.
 */
export interface StimulusRecord {
  type: StimulusType
  appliedAt: number
  endedAt: number
  intensity: number
  effectStrength: number      // Quanto ha influenzato effettivamente
}

/**
 * Mood globale derivato dagli stimoli attivi.
 */
export interface GlobalMood {
  // Dimensioni del mood (-1 a +1)
  energy: number              // -1 = calmo, +1 = energico
  social: number              // -1 = isolamento, +1 = connessione
  movement: number            // -1 = stasi, +1 = dinamismo
  creativity: number          // -1 = routine, +1 = innovazione

  // Mood dominante
  dominant: 'peaceful' | 'energetic' | 'contemplative' | 'social' | 'chaotic' | 'neutral'
}

/**
 * Modificatori di comportamento risultanti dagli stimoli.
 */
export interface BehaviorModifiers {
  moveChance: number          // Moltiplicatore probabilità movimento
  restChance: number          // Moltiplicatore probabilità riposo
  socializeChance: number     // Moltiplicatore probabilità socializzazione
  createChance: number        // Moltiplicatore probabilità creazione

  energyGain: number          // Bonus/malus energia
  bondStrength: number        // Moltiplicatore forza legami

  directionBias?: {           // Bias direzionale (per wind)
    x: number
    y: number
    strength: number
  }

  centerAttraction?: number   // Attrazione verso centro (per gravity)
}

// ============================================================================
// STIMULUS DESCRIPTIONS
// ============================================================================

/**
 * Descrizioni degli stimoli per UI.
 */
export const STIMULUS_INFO: Record<StimulusType, {
  name: string
  nameEn: string
  description: string
  descriptionEn: string
  icon: string
  color: string
}> = {
  harmony: {
    name: 'Armonia',
    nameEn: 'Harmony',
    description: 'Favorisce la socializzazione e la formazione di legami',
    descriptionEn: 'Encourages socialization and bond formation',
    icon: '🕊️',
    color: '#88c0d0',
  },
  chaos: {
    name: 'Caos',
    nameEn: 'Chaos',
    description: 'Aumenta il movimento e la variabilità comportamentale',
    descriptionEn: 'Increases movement and behavioral variability',
    icon: '🌀',
    color: '#bf616a',
  },
  warmth: {
    name: 'Calore',
    nameEn: 'Warmth',
    description: 'Aumenta l\'energia e la resilienza delle Animae',
    descriptionEn: 'Increases energy and resilience of Animae',
    icon: '☀️',
    color: '#ebcb8b',
  },
  silence: {
    name: 'Silenzio',
    nameEn: 'Silence',
    description: 'Favorisce il riposo e la contemplazione',
    descriptionEn: 'Encourages rest and contemplation',
    icon: '🌙',
    color: '#4c566a',
  },
  light: {
    name: 'Luce',
    nameEn: 'Light',
    description: 'Aumenta l\'esplorazione e la curiosità',
    descriptionEn: 'Increases exploration and curiosity',
    icon: '✨',
    color: '#eceff4',
  },
  gravity: {
    name: 'Gravità',
    nameEn: 'Gravity',
    description: 'Attrae le Animae verso zone specifiche',
    descriptionEn: 'Attracts Animae toward specific zones',
    icon: '🎯',
    color: '#5e81ac',
  },
  wind: {
    name: 'Vento',
    nameEn: 'Wind',
    description: 'Crea una corrente che spinge in una direzione',
    descriptionEn: 'Creates a current pushing in a direction',
    icon: '💨',
    color: '#8fbcbb',
  },
  pulse: {
    name: 'Pulsazione',
    nameEn: 'Pulse',
    description: 'Crea onde di attività che si propagano',
    descriptionEn: 'Creates waves of activity that propagate',
    icon: '💓',
    color: '#b48ead',
  },
  memory: {
    name: 'Memoria',
    nameEn: 'Memory',
    description: 'Rinforza i ricordi e le connessioni esistenti',
    descriptionEn: 'Strengthens memories and existing connections',
    icon: '🧠',
    color: '#a3be8c',
  },
  growth: {
    name: 'Crescita',
    nameEn: 'Growth',
    description: 'Favorisce la riproduzione e la nascita di nuove Animae',
    descriptionEn: 'Encourages reproduction and birth of new Animae',
    icon: '🌱',
    color: '#a3be8c',
  },
}

/**
 * Definizioni complete degli stimoli con effetti e durata.
 * Usato dal pannello UI per mostrare l'impatto degli stimoli.
 */
export const STIMULUS_DEFINITIONS: Record<StimulusType, {
  description: string
  duration: number
  effects: Record<string, number>
}> = {
  harmony: {
    description: 'Favorisce la socializzazione e i legami',
    duration: 500,
    effects: {
      social: 0.5,
      bond: 0.3,
      create: 0.2,
    },
  },
  chaos: {
    description: 'Aumenta movimento e variabilità',
    duration: 300,
    effects: {
      move: 0.8,
      rest: -0.3,
      create: 0.3,
    },
  },
  warmth: {
    description: 'Aumenta energia e resilienza',
    duration: 400,
    effects: {
      energy: 0.5,
      rest: 0.2,
      social: 0.1,
    },
  },
  silence: {
    description: 'Favorisce riposo e contemplazione',
    duration: 600,
    effects: {
      rest: 0.6,
      move: -0.3,
      social: -0.2,
    },
  },
  light: {
    description: 'Aumenta esplorazione e curiosità',
    duration: 400,
    effects: {
      move: 0.4,
      create: 0.3,
      social: 0.2,
    },
  },
  gravity: {
    description: 'Attrae verso zone specifiche',
    duration: 300,
    effects: {
      attract: 0.5,
      move: 0.2,
    },
  },
  wind: {
    description: 'Crea correnti direzionali',
    duration: 200,
    effects: {
      direction: 0.5,
      move: 0.3,
    },
  },
  pulse: {
    description: 'Crea onde di attività',
    duration: 250,
    effects: {
      energy: 0.3,
      move: 0.2,
      social: 0.2,
    },
  },
  memory: {
    description: 'Rinforza ricordi e connessioni',
    duration: 700,
    effects: {
      bond: 0.4,
      rest: 0.1,
    },
  },
  growth: {
    description: 'Favorisce riproduzione',
    duration: 500,
    effects: {
      create: 0.6,
      social: 0.3,
      energy: 0.2,
    },
  },
}

// ============================================================================
// STIMULI MANAGER
// ============================================================================

/**
 * Gestisce gli stimoli attivi nel mondo.
 */
export class StimuliManager {
  private state: StimuliState = {
    active: [],
    history: [],
    globalMood: this.neutralMood(),
  }

  private readonly maxHistory = 100
  private readonly maxActiveStimuli = 5

  /**
   * Applica un nuovo stimolo.
   */
  applyStimulus(
    type: StimulusType,
    intensity: number = 0.5,
    options: {
      position?: { x: number; y: number }
      radius?: number
      duration?: number
      decay?: 'linear' | 'exponential' | 'sudden'
    } = {}
  ): boolean {
    // Limit active stimuli
    if (this.state.active.length >= this.maxActiveStimuli) {
      // Remove oldest
      const oldest = this.state.active.shift()
      if (oldest) {
        this.archiveStimulus(oldest, 0)
      }
    }

    const stimulus: Stimulus = {
      type,
      intensity: Math.max(0, Math.min(1, intensity)),
      position: options.position,
      radius: options.radius,
      appliedAt: Date.now(),
      duration: options.duration || 500, // Default 500 ticks
      decay: options.decay || 'linear',
    }

    this.state.active.push(stimulus)
    this.updateGlobalMood()

    return true
  }

  /**
   * Rimuove uno stimolo attivo.
   */
  removeStimulus(type: StimulusType): boolean {
    const index = this.state.active.findIndex(s => s.type === type)
    if (index >= 0) {
      const removed = this.state.active.splice(index, 1)[0]
      this.archiveStimulus(removed, Date.now() - removed.appliedAt)
      this.updateGlobalMood()
      return true
    }
    return false
  }

  /**
   * Aggiorna gli stimoli (chiamato ogni tick).
   */
  update(currentTick: number): void {
    const now = Date.now()
    const toRemove: number[] = []

    for (let i = 0; i < this.state.active.length; i++) {
      const stimulus = this.state.active[i]
      const elapsed = now - stimulus.appliedAt

      // Check expiration (using ms for simplicity)
      if (elapsed > stimulus.duration * 100) { // Rough conversion
        toRemove.push(i)
      }
    }

    // Remove expired (in reverse order)
    for (const i of toRemove.reverse()) {
      const removed = this.state.active.splice(i, 1)[0]
      this.archiveStimulus(removed, 1)
    }

    if (toRemove.length > 0) {
      this.updateGlobalMood()
    }
  }

  /**
   * Calcola i modificatori di comportamento per un'Anima.
   */
  getModifiersForAnima(
    anima: Anima,
    currentTick: number
  ): BehaviorModifiers {
    const modifiers: BehaviorModifiers = {
      moveChance: 1.0,
      restChance: 1.0,
      socializeChance: 1.0,
      createChance: 1.0,
      energyGain: 0,
      bondStrength: 1.0,
    }

    for (const stimulus of this.state.active) {
      // Calculate effective intensity (considering position and decay)
      const effectiveIntensity = this.calculateEffectiveIntensity(
        stimulus,
        anima.position,
        currentTick
      )

      if (effectiveIntensity <= 0) continue

      // Apply stimulus effects
      this.applyStimulusEffects(modifiers, stimulus.type, effectiveIntensity)
    }

    return modifiers
  }

  /**
   * Calcola l'intensità effettiva considerando posizione e decadimento.
   */
  private calculateEffectiveIntensity(
    stimulus: Stimulus,
    position: { x: number; y: number },
    currentTick: number
  ): number {
    let intensity = stimulus.intensity

    // Position-based falloff
    if (stimulus.position && stimulus.radius) {
      const dx = position.x - stimulus.position.x
      const dy = position.y - stimulus.position.y
      const distance = Math.sqrt(dx * dx + dy * dy)

      if (distance > stimulus.radius) {
        intensity = 0
      } else {
        // Linear falloff from center
        intensity *= 1 - (distance / stimulus.radius)
      }
    }

    // Time-based decay
    const elapsed = Date.now() - stimulus.appliedAt
    const progress = elapsed / (stimulus.duration * 100)

    switch (stimulus.decay) {
      case 'linear':
        intensity *= Math.max(0, 1 - progress)
        break
      case 'exponential':
        intensity *= Math.exp(-progress * 3)
        break
      case 'sudden':
        // No decay until end
        if (progress >= 1) intensity = 0
        break
    }

    return intensity
  }

  /**
   * Applica gli effetti di uno stimolo ai modificatori.
   */
  private applyStimulusEffects(
    modifiers: BehaviorModifiers,
    type: StimulusType,
    intensity: number
  ): void {
    switch (type) {
      case 'harmony':
        modifiers.socializeChance += intensity * 0.5
        modifiers.bondStrength += intensity * 0.3
        modifiers.createChance += intensity * 0.2
        break

      case 'chaos':
        modifiers.moveChance += intensity * 0.8
        modifiers.restChance -= intensity * 0.3
        modifiers.socializeChance += intensity * 0.1 * (Math.random() - 0.5)
        modifiers.createChance += intensity * 0.3 * Math.random()
        break

      case 'warmth':
        modifiers.energyGain += intensity * 5
        modifiers.restChance += intensity * 0.2
        modifiers.socializeChance += intensity * 0.1
        break

      case 'silence':
        modifiers.restChance += intensity * 0.6
        modifiers.moveChance -= intensity * 0.3
        modifiers.socializeChance -= intensity * 0.2
        break

      case 'light':
        modifiers.moveChance += intensity * 0.4
        modifiers.createChance += intensity * 0.3
        modifiers.socializeChance += intensity * 0.2
        break

      case 'gravity':
        modifiers.centerAttraction = (modifiers.centerAttraction || 0) + intensity * 0.5
        modifiers.moveChance += intensity * 0.2
        break

      case 'wind':
        // Direction would be set separately
        modifiers.moveChance += intensity * 0.3
        break

      case 'pulse':
        // Oscillating effect
        const phase = Math.sin(Date.now() / 1000 * Math.PI * 2)
        modifiers.moveChance += intensity * 0.3 * phase
        modifiers.socializeChance += intensity * 0.2 * phase
        break

      case 'memory':
        modifiers.bondStrength += intensity * 0.4
        modifiers.restChance += intensity * 0.1
        break

      case 'growth':
        modifiers.createChance += intensity * 0.6
        modifiers.socializeChance += intensity * 0.3
        modifiers.energyGain += intensity * 2
        break
    }
  }

  /**
   * Archive expired stimulus.
   */
  private archiveStimulus(stimulus: Stimulus, effectStrength: number): void {
    this.state.history.push({
      type: stimulus.type,
      appliedAt: stimulus.appliedAt,
      endedAt: Date.now(),
      intensity: stimulus.intensity,
      effectStrength,
    })

    // Trim history
    if (this.state.history.length > this.maxHistory) {
      this.state.history = this.state.history.slice(-this.maxHistory)
    }
  }

  /**
   * Update global mood based on active stimuli.
   */
  private updateGlobalMood(): void {
    const mood: GlobalMood = this.neutralMood()

    for (const stimulus of this.state.active) {
      const i = stimulus.intensity

      switch (stimulus.type) {
        case 'harmony':
          mood.social += i * 0.6
          mood.energy += i * 0.1
          break
        case 'chaos':
          mood.movement += i * 0.7
          mood.creativity += i * 0.3
          mood.energy += i * 0.5
          break
        case 'warmth':
          mood.energy += i * 0.5
          mood.social += i * 0.2
          break
        case 'silence':
          mood.energy -= i * 0.5
          mood.movement -= i * 0.4
          break
        case 'light':
          mood.creativity += i * 0.4
          mood.movement += i * 0.3
          break
        case 'gravity':
          mood.movement += i * 0.2
          break
        case 'wind':
          mood.movement += i * 0.5
          break
        case 'pulse':
          mood.energy += i * 0.3
          mood.movement += i * 0.2
          break
        case 'memory':
          mood.social += i * 0.3
          break
        case 'growth':
          mood.energy += i * 0.3
          mood.creativity += i * 0.4
          break
      }
    }

    // Clamp values
    mood.energy = Math.max(-1, Math.min(1, mood.energy))
    mood.social = Math.max(-1, Math.min(1, mood.social))
    mood.movement = Math.max(-1, Math.min(1, mood.movement))
    mood.creativity = Math.max(-1, Math.min(1, mood.creativity))

    // Determine dominant mood
    const abs = {
      energy: Math.abs(mood.energy),
      social: Math.abs(mood.social),
      movement: Math.abs(mood.movement),
      creativity: Math.abs(mood.creativity),
    }

    const maxDim = Math.max(abs.energy, abs.social, abs.movement, abs.creativity)

    if (maxDim < 0.2) {
      mood.dominant = 'neutral'
    } else if (abs.movement === maxDim && mood.movement > 0) {
      mood.dominant = mood.energy > 0.3 ? 'chaotic' : 'energetic'
    } else if (abs.social === maxDim) {
      mood.dominant = 'social'
    } else if (abs.energy === maxDim && mood.energy < 0) {
      mood.dominant = 'contemplative'
    } else if (abs.energy === maxDim && mood.energy > 0) {
      mood.dominant = 'energetic'
    } else {
      mood.dominant = 'peaceful'
    }

    this.state.globalMood = mood
  }

  private neutralMood(): GlobalMood {
    return {
      energy: 0,
      social: 0,
      movement: 0,
      creativity: 0,
      dominant: 'neutral',
    }
  }

  // ============================================================================
  // GETTERS
  // ============================================================================

  getActiveStimuli(): Stimulus[] {
    return [...this.state.active]
  }

  getGlobalMood(): GlobalMood {
    return { ...this.state.globalMood }
  }

  getHistory(): StimulusRecord[] {
    return [...this.state.history]
  }

  getState(): StimuliState {
    return {
      active: [...this.state.active],
      history: [...this.state.history],
      globalMood: { ...this.state.globalMood },
    }
  }

  /**
   * Clear all active stimuli.
   */
  clearAll(): void {
    for (const stimulus of this.state.active) {
      this.archiveStimulus(stimulus, 0)
    }
    this.state.active = []
    this.updateGlobalMood()
  }
}

// ============================================================================
// FACTORY & SINGLETON
// ============================================================================

let globalStimuliManager: StimuliManager | null = null

/**
 * Get or create the global stimuli manager.
 */
export function getStimuliManager(): StimuliManager {
  if (!globalStimuliManager) {
    globalStimuliManager = new StimuliManager()
  }
  return globalStimuliManager
}

/**
 * Apply a stimulus to the world.
 */
export function applyStimulus(
  type: StimulusType,
  intensity?: number,
  options?: {
    position?: { x: number; y: number }
    radius?: number
    duration?: number
  }
): boolean {
  return getStimuliManager().applyStimulus(type, intensity, options)
}

/**
 * Get behavior modifiers for an Anima.
 */
export function getStimuliModifiers(
  anima: Anima,
  currentTick: number
): BehaviorModifiers {
  return getStimuliManager().getModifiersForAnima(anima, currentTick)
}

/**
 * Get current global mood.
 */
export function getGlobalMood(): GlobalMood {
  return getStimuliManager().getGlobalMood()
}

/**
 * Update stimuli state (call each tick).
 */
export function updateStimuli(currentTick: number): void {
  getStimuliManager().update(currentTick)
}
