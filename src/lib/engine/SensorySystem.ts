/**
 * VAEL - Sistema Sensoriale Evoluto
 *
 * Gestisce i sensi emergenti delle Animae:
 * - TATTO: collisioni, tipo terreno, contatti, impatti
 * - OLFATTO: odore cibo, feromoni, scie chimiche
 *
 * I feromoni sono chimici che le Animae emettono e percepiscono.
 * Evolvono attraverso NEAT - le Animae "imparano" a usarli.
 */

import { EvolvedSenses, createDefaultSenses, NEATDecision } from './NEATEvolution'
import { WORLD } from './constants'

// ============================================================================
// TYPES
// ============================================================================

/** Posizione nel mondo */
export interface Position {
  x: number
  y: number
}

/** Tipo di feromone */
export type PheromoneType = 'attract' | 'danger' | 'trail'

/** Singolo deposito feromonico */
export interface PheromoneDeposit {
  type: PheromoneType
  position: Position
  intensity: number     // [0-1] Forza attuale
  sourceId: string      // Chi l'ha emesso
  sourceGeneration: number  // Generazione (per kin detection)
  tick: number          // Quando è stato emesso
}

/** Risorsa percepibile */
export interface PerceivableResource {
  position: Position
  type: 'organic' | 'inorganic' | 'alien'
  amount: number
}

/** Info su un'altra Anima (per contatto/odore) */
export interface NearbyAnima {
  id: string
  position: Position
  velocity: { x: number; y: number }
  generation: number
  parentId?: string
  energy: number
}

/** Tipo di terreno/bioma */
export type BiomeType = 'plains' | 'forest' | 'water' | 'mountain' | 'desert'

// ============================================================================
// CONSTANTS
// ============================================================================

/** Configurazione sensoriale */
const SENSORY_CONFIG = {
  // Tatto
  TOUCH_RADIUS: 2,              // Distanza per considerare contatto
  TOUCH_PRESSURE_MAX: 5,        // Numero max contatti per pressione max

  // Olfatto
  SMELL_RANGE: 15,              // Raggio percezione odori
  FOOD_SMELL_RANGE: 20,         // Raggio percezione cibo
  PHEROMONE_DECAY_RATE: 0.98,   // Decay per tick (2% per tick)
  PHEROMONE_MIN_INTENSITY: 0.01, // Sotto questa soglia viene rimosso
  PHEROMONE_MAX_PER_CELL: 3,    // Max feromoni per cella

  // Scie chimiche
  TRAIL_GRID_SIZE: 4,           // Dimensione cella griglia scie
  TRAIL_MAX_AGE: 500,           // Tick massimi per una scia

  // Kin detection
  KIN_GENERATION_THRESHOLD: 3,  // Generazioni per considerare parente
}

// ============================================================================
// PHEROMONE GRID - Sistema di scie chimiche
// ============================================================================

/**
 * Griglia di feromoni per scie chimiche efficienti
 */
export class PheromoneGrid {
  private deposits: Map<string, PheromoneDeposit[]> = new Map()
  private currentTick = 0

  /** Converte posizione in chiave griglia */
  private posToKey(pos: Position): string {
    const gx = Math.floor(pos.x / SENSORY_CONFIG.TRAIL_GRID_SIZE)
    const gy = Math.floor(pos.y / SENSORY_CONFIG.TRAIL_GRID_SIZE)
    return `${gx},${gy}`
  }

  /** Deposita un feromone */
  deposit(
    type: PheromoneType,
    position: Position,
    intensity: number,
    sourceId: string,
    sourceGeneration: number
  ): void {
    const key = this.posToKey(position)
    if (!this.deposits.has(key)) {
      this.deposits.set(key, [])
    }

    const cell = this.deposits.get(key)!

    // Limita feromoni per cella
    if (cell.length >= SENSORY_CONFIG.PHEROMONE_MAX_PER_CELL) {
      // Rimuovi il più debole
      cell.sort((a, b) => b.intensity - a.intensity)
      cell.pop()
    }

    cell.push({
      type,
      position: { ...position },
      intensity: Math.min(1, intensity),
      sourceId,
      sourceGeneration,
      tick: this.currentTick,
    })
  }

  /** Aggiorna decay e rimuove feromoni morti */
  update(tick: number): void {
    this.currentTick = tick

    for (const [key, deposits] of this.deposits.entries()) {
      // Applica decay
      for (const deposit of deposits) {
        deposit.intensity *= SENSORY_CONFIG.PHEROMONE_DECAY_RATE
      }

      // Rimuovi morti
      const alive = deposits.filter(d =>
        d.intensity > SENSORY_CONFIG.PHEROMONE_MIN_INTENSITY &&
        (tick - d.tick) < SENSORY_CONFIG.TRAIL_MAX_AGE
      )

      if (alive.length === 0) {
        this.deposits.delete(key)
      } else {
        this.deposits.set(key, alive)
      }
    }
  }

  /** Query feromoni in un raggio */
  queryRadius(
    center: Position,
    radius: number
  ): PheromoneDeposit[] {
    const results: PheromoneDeposit[] = []
    const gridRadius = Math.ceil(radius / SENSORY_CONFIG.TRAIL_GRID_SIZE)

    const cx = Math.floor(center.x / SENSORY_CONFIG.TRAIL_GRID_SIZE)
    const cy = Math.floor(center.y / SENSORY_CONFIG.TRAIL_GRID_SIZE)

    for (let dx = -gridRadius; dx <= gridRadius; dx++) {
      for (let dy = -gridRadius; dy <= gridRadius; dy++) {
        const key = `${cx + dx},${cy + dy}`
        const cell = this.deposits.get(key)
        if (!cell) continue

        for (const deposit of cell) {
          const dist = Math.sqrt(
            (deposit.position.x - center.x) ** 2 +
            (deposit.position.y - center.y) ** 2
          )
          if (dist <= radius) {
            results.push(deposit)
          }
        }
      }
    }

    return results
  }

  /** Ottieni intensità totale per tipo in un'area */
  getIntensity(center: Position, radius: number, type: PheromoneType): number {
    const deposits = this.queryRadius(center, radius)
    return deposits
      .filter(d => d.type === type)
      .reduce((sum, d) => sum + d.intensity, 0)
  }

  /** Statistiche per debug */
  getStats(): { totalDeposits: number; activeCells: number } {
    let totalDeposits = 0
    for (const deposits of this.deposits.values()) {
      totalDeposits += deposits.length
    }
    return {
      totalDeposits,
      activeCells: this.deposits.size,
    }
  }

  /** Reset completo */
  clear(): void {
    this.deposits.clear()
  }
}

// ============================================================================
// SENSORY SYSTEM - Calcola tutti i sensi
// ============================================================================

/**
 * Sistema sensoriale principale
 * Calcola gli input sensoriali per ogni Anima
 */
export class SensorySystem {
  private pheromoneGrid: PheromoneGrid

  constructor() {
    this.pheromoneGrid = new PheromoneGrid()
  }

  /** Aggiorna sistema (decay feromoni, etc.) */
  update(tick: number): void {
    this.pheromoneGrid.update(tick)
  }

  /** Processa output sensoriale di un'Anima (emissione feromoni) */
  processOutput(
    animaId: string,
    generation: number,
    position: Position,
    decision: NEATDecision
  ): void {
    // Emetti feromoni se output sopra soglia
    if (decision.emitPheromoneAttract > 0.5) {
      this.pheromoneGrid.deposit(
        'attract',
        position,
        decision.emitPheromoneAttract,
        animaId,
        generation
      )
    }

    if (decision.emitPheromoneDanger > 0.5) {
      this.pheromoneGrid.deposit(
        'danger',
        position,
        decision.emitPheromoneDanger,
        animaId,
        generation
      )
    }

    if (decision.emitPheromoneTrail > 0.3) {
      // Scie sono più frequenti ma meno intense
      this.pheromoneGrid.deposit(
        'trail',
        position,
        decision.emitPheromoneTrail * 0.5,
        animaId,
        generation
      )
    }
  }

  /**
   * Calcola tutti gli input sensoriali per un'Anima
   */
  calculateSenses(
    animaId: string,
    position: Position,
    velocity: { x: number; y: number },
    generation: number,
    parentId: string | undefined,
    // Contesto mondo
    nearbyAnimae: NearbyAnima[],
    nearbyResources: PerceivableResource[],
    biomeAtPosition: BiomeType
  ): EvolvedSenses {
    const senses = createDefaultSenses()

    // === TATTO ===
    this.calculateTouch(
      senses,
      position,
      velocity,
      nearbyAnimae,
      biomeAtPosition
    )

    // === OLFATTO ===
    this.calculateSmell(
      senses,
      position,
      generation,
      parentId,
      nearbyAnimae,
      nearbyResources
    )

    return senses
  }

  /**
   * Calcola sensi tattili
   */
  private calculateTouch(
    senses: EvolvedSenses,
    position: Position,
    velocity: { x: number; y: number },
    nearbyAnimae: NearbyAnima[],
    biome: BiomeType
  ): void {
    // Conta contatti (altri Animae entro raggio tocco)
    const contacts = nearbyAnimae.filter(a => {
      const dist = Math.sqrt(
        (a.position.x - position.x) ** 2 +
        (a.position.y - position.y) ** 2
      )
      return dist < SENSORY_CONFIG.TOUCH_RADIUS
    })

    // Touch contact count [0-1]
    senses.touchContactCount = Math.min(1, contacts.length / SENSORY_CONFIG.TOUCH_PRESSURE_MAX)

    // Touch pressure (basato su quanti ti toccano e loro velocità)
    let pressure = 0
    for (const contact of contacts) {
      // Velocità relativa = impatto
      const relVelX = contact.velocity.x - velocity.x
      const relVelY = contact.velocity.y - velocity.y
      const relSpeed = Math.sqrt(relVelX ** 2 + relVelY ** 2)
      pressure += relSpeed * 0.2
    }
    senses.touchPressure = Math.min(1, pressure)

    // Velocity impact (quanto veloce ti stai muovendo tu)
    const speed = Math.sqrt(velocity.x ** 2 + velocity.y ** 2)
    senses.touchVelocityImpact = Math.min(1, speed / 3)

    // Ground type (biome encoded)
    const biomeMap: Record<BiomeType, number> = {
      plains: 0.2,
      forest: 0.4,
      water: 0.6,
      mountain: 0.8,
      desert: 1.0,
    }
    senses.touchGroundType = biomeMap[biome] || 0.5
  }

  /**
   * Calcola sensi olfattivi
   */
  private calculateSmell(
    senses: EvolvedSenses,
    position: Position,
    generation: number,
    parentId: string | undefined,
    nearbyAnimae: NearbyAnima[],
    nearbyResources: PerceivableResource[]
  ): void {
    // === ODORE CIBO ===
    const foodInRange = nearbyResources.filter(r => {
      const dist = Math.sqrt(
        (r.position.x - position.x) ** 2 +
        (r.position.y - position.y) ** 2
      )
      return dist < SENSORY_CONFIG.FOOD_SMELL_RANGE
    })

    if (foodInRange.length > 0) {
      // Trova cibo più vicino/abbondante
      let bestFood: PerceivableResource | null = null
      let bestScore = 0

      for (const food of foodInRange) {
        const dist = Math.sqrt(
          (food.position.x - position.x) ** 2 +
          (food.position.y - position.y) ** 2
        )
        // Score = amount / distance
        const score = food.amount / (dist + 1)
        if (score > bestScore) {
          bestScore = score
          bestFood = food
        }
      }

      if (bestFood) {
        const dist = Math.sqrt(
          (bestFood.position.x - position.x) ** 2 +
          (bestFood.position.y - position.y) ** 2
        )

        // Intensità inversamente proporzionale alla distanza
        senses.smellFoodIntensity = Math.max(0, 1 - dist / SENSORY_CONFIG.FOOD_SMELL_RANGE)

        // Direzione normalizzata
        if (dist > 0.1) {
          senses.smellFoodDirectionX = (bestFood.position.x - position.x) / dist
          senses.smellFoodDirectionY = (bestFood.position.y - position.y) / dist
        }
      }
    }

    // === FEROMONI ===
    const attractPheromones = this.pheromoneGrid.getIntensity(
      position,
      SENSORY_CONFIG.SMELL_RANGE,
      'attract'
    )
    senses.smellPheromoneAttract = Math.min(1, attractPheromones)

    const dangerPheromones = this.pheromoneGrid.getIntensity(
      position,
      SENSORY_CONFIG.SMELL_RANGE,
      'danger'
    )
    senses.smellPheromoneDanger = Math.min(1, dangerPheromones)

    // === SCIA CHIMICA ===
    const trailPheromones = this.pheromoneGrid.getIntensity(
      position,
      SENSORY_CONFIG.SMELL_RANGE / 2, // Scie percepite da più vicino
      'trail'
    )
    senses.smellTrailStrength = Math.min(1, trailPheromones)

    // === ODORE PARENTI ===
    // Animae della stessa linea genetica hanno un "odore familiare"
    const kin = nearbyAnimae.filter(a => {
      // Stesso genitore o generazione simile nella stessa linea
      const isSameParent = parentId && a.parentId === parentId
      const isSimilarGeneration = Math.abs(a.generation - generation) <= SENSORY_CONFIG.KIN_GENERATION_THRESHOLD

      const dist = Math.sqrt(
        (a.position.x - position.x) ** 2 +
        (a.position.y - position.y) ** 2
      )

      return dist < SENSORY_CONFIG.SMELL_RANGE && (isSameParent || isSimilarGeneration)
    })

    if (kin.length > 0) {
      // Odore kin più forte se più parenti vicini
      senses.smellKinScent = Math.min(1, kin.length * 0.3)
    }
  }

  /** Ottieni statistiche feromoni */
  getPheromoneStats(): { totalDeposits: number; activeCells: number } {
    return this.pheromoneGrid.getStats()
  }

  /** Reset sistema */
  reset(): void {
    this.pheromoneGrid.clear()
  }
}

// ============================================================================
// SINGLETON INSTANCE
// ============================================================================

/** Istanza globale del sistema sensoriale */
export const sensorySystem = new SensorySystem()

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Determina bioma dalla posizione (semplificato)
 * In futuro può usare noise map del mondo
 */
export function getBiomeAtPosition(
  x: number,
  y: number,
  worldWidth: number = WORLD.WIDTH,
  worldHeight: number = WORLD.HEIGHT
): BiomeType {
  // Bioma basato su posizione (semplice distribuzione)
  const nx = x / worldWidth
  const ny = y / worldHeight

  // Zone acqua ai bordi
  if (nx < 0.1 || nx > 0.9 || ny < 0.1 || ny > 0.9) {
    return 'water'
  }

  // Centro = pianure
  const distFromCenter = Math.sqrt((nx - 0.5) ** 2 + (ny - 0.5) ** 2)
  if (distFromCenter < 0.2) {
    return 'plains'
  }

  // Foreste in alcune zone
  if ((nx > 0.2 && nx < 0.4) || (nx > 0.6 && nx < 0.8)) {
    return 'forest'
  }

  // Montagne in alto
  if (ny < 0.3) {
    return 'mountain'
  }

  // Deserto in basso
  if (ny > 0.7) {
    return 'desert'
  }

  return 'plains'
}

/**
 * Modifica il movimento basato su risposte sensoriali
 * Chiamato dopo la decisione NEAT per applicare risposte tattili/olfattive
 */
export function applySensoryModifiers(
  decision: NEATDecision,
  senses: EvolvedSenses
): { moveX: number; moveY: number } {
  let moveX = decision.moveX
  let moveY = decision.moveY

  // Se tactileRetract alto e pressione alta, riduci movimento
  if (decision.tactileRetract > 0.5 && senses.touchPressure > 0.3) {
    const retractFactor = 1 - (decision.tactileRetract * senses.touchPressure)
    moveX *= retractFactor
    moveY *= retractFactor
  }

  // Se smellFollow alto e c'è odore cibo, modifica direzione
  if (decision.smellFollow > 0.5 && senses.smellFoodIntensity > 0.2) {
    const followStrength = decision.smellFollow * senses.smellFoodIntensity
    moveX = moveX * (1 - followStrength) + senses.smellFoodDirectionX * followStrength
    moveY = moveY * (1 - followStrength) + senses.smellFoodDirectionY * followStrength
  }

  // Se smellAvoid alto e c'è feromone pericolo, allontanati
  if (decision.smellAvoid > 0.5 && senses.smellPheromoneDanger > 0.3) {
    // Inverti direzione (fuga)
    const avoidStrength = decision.smellAvoid * senses.smellPheromoneDanger * 0.5
    moveX -= moveX * avoidStrength
    moveY -= moveY * avoidStrength
  }

  // Normalizza se troppo forte
  const magnitude = Math.sqrt(moveX ** 2 + moveY ** 2)
  if (magnitude > 1) {
    moveX /= magnitude
    moveY /= magnitude
  }

  return { moveX, moveY }
}
