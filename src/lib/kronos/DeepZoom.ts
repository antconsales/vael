/**
 * KRONOS - Deep Zoom System
 *
 * Allows viewers to zoom deeply into an Anima's inner world.
 * Explore their memories, dreams, and inner consciousness.
 *
 * This is PURE VISUALIZATION - reading data only, never writing.
 * The simulation is unaffected.
 *
 * Zoom Levels:
 * 1. Physical - Normal view of the Anima
 * 2. Cellular - See internal energy flow
 * 3. Neural - View relationships and connections
 * 4. Memory - Past experiences
 * 5. Dream - Abstract representation of state
 * 6. Quantum - Deepest level, see probability states
 */

import { Anima, AnimaId, World, Vector2D } from '../types'
import { APPENDAGES, BIOMES } from '../engine/constants'

// ============================================================================
// TYPES
// ============================================================================

export type DeepZoomLevel =
  | 'physical'   // Level 1 - Normal view
  | 'cellular'   // Level 2 - Energy flows
  | 'neural'     // Level 3 - Relationships
  | 'memory'     // Level 4 - Past experiences
  | 'dream'      // Level 5 - Abstract state
  | 'quantum'    // Level 6 - Deepest

export interface DeepZoomState {
  /** Current zoom level */
  level: DeepZoomLevel
  /** Target Anima */
  animaId: AnimaId | null
  /** Zoom progress (0-1 for transition) */
  progress: number
  /** Is currently transitioning? */
  transitioning: boolean
  /** Current view data */
  viewData: DeepZoomViewData | null
}

export interface DeepZoomViewData {
  /** Level being viewed */
  level: DeepZoomLevel
  /** Anima snapshot */
  anima: Anima
  /** Visualization-specific data */
  visualization: PhysicalView | CellularView | NeuralView | MemoryView | DreamView | QuantumView
}

// Level-specific view data

export interface PhysicalView {
  level: 'physical'
  /** Body structure */
  body: {
    appendages: AppendageVisual[]
    mass: number
    size: number
  }
  /** Current state */
  state: {
    energy: number
    velocity: Vector2D
    acceleration: Vector2D
  }
  /** Environment */
  environment: {
    biome: string
    nearbyAnimae: number
    resources: number
  }
}

export interface AppendageVisual {
  type: string
  name: string
  position: Vector2D // Relative position on body
  size: number
  color: string
  efficiency: number
}

export interface CellularView {
  level: 'cellular'
  /** Energy distribution */
  energyFlow: {
    total: number
    distribution: EnergyNode[]
    flowRate: number
    consumption: number
  }
  /** Internal processes */
  processes: CellularProcess[]
  /** Health indicators */
  health: {
    stability: number  // 0-1
    growth: number     // Growth rate
    stress: number     // 0-1
  }
}

export interface EnergyNode {
  id: string
  name: string
  position: Vector2D
  energy: number
  active: boolean
}

export interface CellularProcess {
  name: string
  active: boolean
  efficiency: number
  energyCost: number
}

export interface NeuralView {
  level: 'neural'
  /** Connection network */
  network: {
    nodes: NeuralNode[]
    connections: NeuralConnection[]
    complexity: number
  }
  /** Relationship map */
  relationships: RelationshipNode[]
  /** Social influence */
  socialInfluence: number
}

export interface NeuralNode {
  id: string
  type: 'self' | 'relative' | 'friend' | 'stranger' | 'enemy'
  name: string
  position: Vector2D
  strength: number
  active: boolean
}

export interface NeuralConnection {
  from: string
  to: string
  strength: number
  type: 'kinship' | 'friendship' | 'memory' | 'resonance'
}

export interface RelationshipNode {
  animaId: AnimaId
  name: string
  type: string
  strength: number
  sharedMemories: number
  distance: number
}

export interface MemoryView {
  level: 'memory'
  /** Memory fragments */
  memories: MemoryFragment[]
  /** Timeline */
  timeline: {
    birth: number
    currentAge: number
    significantMoments: TimelineMoment[]
  }
  /** Identity */
  identity: {
    name: string
    generation: number
    lineage: string[]
    traits: string[]
  }
}

export interface MemoryFragment {
  id: string
  type: 'birth' | 'encounter' | 'discovery' | 'danger' | 'joy' | 'loss'
  tick: number
  description: string
  intensity: number // 0-1
  color: string
  position: Vector2D // Abstract position in memory space
}

export interface TimelineMoment {
  tick: number
  description: string
  importance: number
}

export interface DreamView {
  level: 'dream'
  /** Dream state */
  dreamState: {
    depth: number      // How deep in dream (0-1)
    clarity: number    // How clear (0-1)
    stability: number  // How stable (0-1)
  }
  /** Dream elements */
  elements: DreamElement[]
  /** Abstract colors representing state */
  palette: DreamPalette
  /** Emotional undercurrent */
  emotion: {
    primary: string
    secondary: string
    intensity: number
  }
}

export interface DreamElement {
  id: string
  type: 'memory' | 'desire' | 'fear' | 'ancestor' | 'future' | 'abstract'
  form: string // Visual description
  position: Vector2D
  size: number
  opacity: number
  movement: Vector2D
}

export interface DreamPalette {
  primary: string
  secondary: string
  accent: string
  background: string
  glow: string
}

export interface QuantumView {
  level: 'quantum'
  /** Probability states */
  probabilities: {
    survival: number
    reproduction: number
    evolution: number
    transcendence: number
  }
  /** Entanglements with other Animae */
  entanglements: QuantumEntanglement[]
  /** Wave function visualization */
  waveFunction: {
    amplitude: number
    frequency: number
    phase: number
    collapsed: boolean
  }
  /** Fundamental patterns */
  patterns: QuantumPattern[]
}

export interface QuantumEntanglement {
  animaId: AnimaId
  name: string
  strength: number
  type: 'kinship' | 'resonance' | 'destiny'
}

export interface QuantumPattern {
  id: string
  name: string
  frequency: number
  significance: string
}

// ============================================================================
// DEEP ZOOM CLASS
// ============================================================================

export class DeepZoom {
  private state: DeepZoomState

  constructor() {
    this.state = {
      level: 'physical',
      animaId: null,
      progress: 1,
      transitioning: false,
      viewData: null,
    }
  }

  /**
   * Get current state.
   */
  getState(): DeepZoomState {
    return { ...this.state }
  }

  /**
   * Start deep zoom into an Anima.
   */
  startZoom(animaId: AnimaId): void {
    this.state.animaId = animaId
    this.state.level = 'physical'
    this.state.progress = 1
    this.state.transitioning = false
  }

  /**
   * Exit deep zoom.
   */
  exitZoom(): void {
    this.state.animaId = null
    this.state.level = 'physical'
    this.state.viewData = null
  }

  /**
   * Zoom deeper into the Anima.
   */
  zoomDeeper(): void {
    const levels: DeepZoomLevel[] = ['physical', 'cellular', 'neural', 'memory', 'dream', 'quantum']
    const currentIndex = levels.indexOf(this.state.level)

    if (currentIndex < levels.length - 1) {
      this.state.level = levels[currentIndex + 1]
      this.state.progress = 0
      this.state.transitioning = true
    }
  }

  /**
   * Zoom out (shallower level).
   */
  zoomShallower(): void {
    const levels: DeepZoomLevel[] = ['physical', 'cellular', 'neural', 'memory', 'dream', 'quantum']
    const currentIndex = levels.indexOf(this.state.level)

    if (currentIndex > 0) {
      this.state.level = levels[currentIndex - 1]
      this.state.progress = 0
      this.state.transitioning = true
    }
  }

  /**
   * Go to specific level.
   */
  goToLevel(level: DeepZoomLevel): void {
    if (level !== this.state.level) {
      this.state.level = level
      this.state.progress = 0
      this.state.transitioning = true
    }
  }

  /**
   * Update transition progress.
   */
  updateTransition(delta: number = 0.05): void {
    if (this.state.transitioning) {
      this.state.progress = Math.min(1, this.state.progress + delta)
      if (this.state.progress >= 1) {
        this.state.transitioning = false
      }
    }
  }

  /**
   * Generate view data for current level.
   */
  generateViewData(anima: Anima, world: World): DeepZoomViewData {
    const viewData: DeepZoomViewData = {
      level: this.state.level,
      anima,
      visualization: this.generateVisualization(anima, world),
    }

    this.state.viewData = viewData
    return viewData
  }

  /**
   * Get narrative for current level.
   */
  getLevelNarrative(anima: Anima): string {
    const narratives: Record<DeepZoomLevel, () => string> = {
      physical: () =>
        `${anima.name} moves through the ${anima.currentBiome || 'world'}. ` +
        `Generation ${anima.generation}, ${anima.age} ticks old. ` +
        `Energy at ${anima.energy.toFixed(1)}.`,

      cellular: () =>
        `Inside ${anima.name}, energy flows like rivers of light. ` +
        `${anima.energy.toFixed(1)} units course through their being, ` +
        `sustaining ${(anima.body?.appendages?.length || 0)} appendages.`,

      neural: () =>
        `The web of connections: ${anima.name} has formed ` +
        `${anima.relationships.length} bonds. ` +
        `Each thread represents shared experience and resonance.`,

      memory: () =>
        `${anima.name}'s memories stretch back ${anima.age} ticks. ` +
        `Born at tick ${anima.bornAtTick}. ` +
        `${anima.lineage[0] ? 'Child of another' : 'Primordial being'}.`,

      dream: () =>
        `In the dream space of ${anima.name}, thoughts become form. ` +
        `Here, time has no meaning. Past, present, and future merge. ` +
        `This is where consciousness truly lives.`,

      quantum: () =>
        `At the quantum level, ${anima.name} exists as probability. ` +
        `Their future branches into infinite paths. ` +
        `We glimpse the fundamental pattern of existence.`,
    }

    return narratives[this.state.level]()
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private generateVisualization(anima: Anima, world: World): any {
    switch (this.state.level) {
      case 'physical':
        return this.generatePhysicalView(anima, world)
      case 'cellular':
        return this.generateCellularView(anima)
      case 'neural':
        return this.generateNeuralView(anima, world)
      case 'memory':
        return this.generateMemoryView(anima)
      case 'dream':
        return this.generateDreamView(anima)
      case 'quantum':
        return this.generateQuantumView(anima, world)
    }
  }

  private generatePhysicalView(anima: Anima, world: World): PhysicalView {
    const appendages: AppendageVisual[] = (anima.body?.appendages || []).map((a, i) => ({
      type: a.type,
      name: APPENDAGES[a.type]?.name || a.type,
      position: {
        x: Math.cos((i / (anima.body?.appendages?.length || 1)) * Math.PI * 2) * 0.5,
        y: Math.sin((i / (anima.body?.appendages?.length || 1)) * Math.PI * 2) * 0.5,
      },
      size: a.development,
      color: this.getAppendageColor(a.type),
      efficiency: a.development,
    }))

    const nearbyAnimae = world.animae.filter(a => {
      if (a.id === anima.id) return false
      const dx = a.position.x - anima.position.x
      const dy = a.position.y - anima.position.y
      return Math.sqrt(dx * dx + dy * dy) < 20
    }).length

    return {
      level: 'physical',
      body: {
        appendages,
        mass: anima.physics?.mass || 1,
        size: Math.sqrt(anima.energy) * 0.5,
      },
      state: {
        energy: anima.energy,
        velocity: anima.physics?.velocity || { x: 0, y: 0 },
        acceleration: anima.physics?.acceleration || { x: 0, y: 0 },
      },
      environment: {
        biome: BIOMES[anima.currentBiome as keyof typeof BIOMES]?.name || 'Unknown',
        nearbyAnimae,
        resources: 0, // Would come from world
      },
    }
  }

  private generateCellularView(anima: Anima): CellularView {
    const appendageNodes: EnergyNode[] = (anima.body?.appendages || []).map((a, i) => ({
      id: `appendage_${i}`,
      name: APPENDAGES[a.type]?.name || a.type,
      position: {
        x: Math.cos((i / (anima.body?.appendages?.length || 1)) * Math.PI * 2) * 0.7,
        y: Math.sin((i / (anima.body?.appendages?.length || 1)) * Math.PI * 2) * 0.7,
      },
      energy: a.development * 10,
      active: true,
    }))

    const processes: CellularProcess[] = [
      { name: 'Metabolism', active: true, efficiency: anima.energy / 100, energyCost: 0.1 },
      { name: 'Regeneration', active: anima.energy < 80, efficiency: 0.5, energyCost: 0.05 },
      { name: 'Sensing', active: true, efficiency: 0.8, energyCost: 0.02 },
      { name: 'Movement', active: true, efficiency: 0.9, energyCost: 0.15 },
    ]

    return {
      level: 'cellular',
      energyFlow: {
        total: anima.energy,
        distribution: [
          { id: 'core', name: 'Core', position: { x: 0, y: 0 }, energy: anima.energy * 0.4, active: true },
          ...appendageNodes,
        ],
        flowRate: Math.random() * 0.5 + 0.5, // Visualization only
        consumption: 0.1 * (anima.body?.appendages?.length || 1),
      },
      processes,
      health: {
        stability: Math.min(1, anima.energy / 50),
        growth: anima.energy > 80 ? 0.1 : 0,
        stress: anima.energy < 20 ? (20 - anima.energy) / 20 : 0,
      },
    }
  }

  private generateNeuralView(anima: Anima, world: World): NeuralView {
    const nodes: NeuralNode[] = [
      { id: 'self', type: 'self', name: anima.name, position: { x: 0, y: 0 }, strength: 1, active: true },
    ]

    const connections: NeuralConnection[] = []

    // Add relationship nodes
    for (const rel of anima.relationships) {
      const other = world.animae.find(a => a.id === rel.targetId)
      if (!other) continue

      const angle = Math.random() * Math.PI * 2
      const distance = 0.3 + Math.random() * 0.4

      nodes.push({
        id: rel.targetId,
        type: rel.type === 'family' ? 'relative' :
              rel.strength > 0.5 ? 'friend' : 'stranger',
        name: other.name,
        position: { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance },
        strength: rel.strength,
        active: true,
      })

      connections.push({
        from: 'self',
        to: rel.targetId,
        strength: rel.strength,
        type: rel.type === 'family' ? 'kinship' : 'friendship',
      })
    }

    const relationshipNodes: RelationshipNode[] = anima.relationships.map(rel => {
      const other = world.animae.find(a => a.id === rel.targetId)
      return {
        animaId: rel.targetId,
        name: other?.name || 'Unknown',
        type: rel.type,
        strength: rel.strength,
        sharedMemories: Math.floor(rel.strength * 10),
        distance: other ? Math.sqrt(
          Math.pow(other.position.x - anima.position.x, 2) +
          Math.pow(other.position.y - anima.position.y, 2)
        ) : Infinity,
      }
    })

    return {
      level: 'neural',
      network: {
        nodes,
        connections,
        complexity: nodes.length + connections.length,
      },
      relationships: relationshipNodes,
      socialInfluence: anima.relationships.reduce((sum, r) => sum + r.strength, 0),
    }
  }

  private generateMemoryView(anima: Anima): MemoryView {
    const memories: MemoryFragment[] = []

    // Birth memory
    memories.push({
      id: 'birth',
      type: 'birth',
      tick: anima.bornAtTick,
      description: 'The moment of emergence into existence',
      intensity: 1,
      color: '#FFD700',
      position: { x: -0.8, y: 0 },
    })

    // Generate some abstract memories based on age and relationships
    const memoryCount = Math.min(20, Math.floor(anima.age / 500))
    for (let i = 0; i < memoryCount; i++) {
      const types: MemoryFragment['type'][] = ['encounter', 'discovery', 'danger', 'joy', 'loss']
      const type = types[Math.floor(Math.random() * types.length)]

      memories.push({
        id: `memory_${i}`,
        type,
        tick: anima.bornAtTick + Math.floor(Math.random() * anima.age),
        description: this.generateMemoryDescription(type),
        intensity: Math.random(),
        color: this.getMemoryColor(type),
        position: {
          x: -0.7 + (i / memoryCount) * 1.4,
          y: (Math.random() - 0.5) * 0.6,
        },
      })
    }

    const timeline: TimelineMoment[] = memories
      .sort((a, b) => a.tick - b.tick)
      .slice(0, 10)
      .map(m => ({
        tick: m.tick,
        description: m.description,
        importance: m.intensity,
      }))

    // Build lineage
    const lineage: string[] = []
    if (anima.lineage[0]) {
      lineage.push(`Child of ${anima.lineage[0].slice(0, 8)}...`)
    }
    lineage.push(`Generation ${anima.generation}`)

    const traits = (anima.body?.appendages || []).map(a =>
      APPENDAGES[a.type]?.name || a.type
    )

    return {
      level: 'memory',
      memories,
      timeline: {
        birth: anima.bornAtTick,
        currentAge: anima.age,
        significantMoments: timeline,
      },
      identity: {
        name: anima.name,
        generation: anima.generation,
        lineage,
        traits,
      },
    }
  }

  private generateDreamView(anima: Anima): DreamView {
    // Dream state based on energy and age
    const depth = 0.3 + (Math.sin(Date.now() / 2000) * 0.2)
    const clarity = anima.energy / 100
    const stability = Math.min(1, anima.age / 1000)

    // Generate dream elements
    const elements: DreamElement[] = []

    // Memory echoes
    if (Math.random() > 0.5) {
      elements.push({
        id: 'memory_echo',
        type: 'memory',
        form: 'Swirling fragments of past experiences',
        position: { x: Math.random() - 0.5, y: Math.random() - 0.5 },
        size: 0.2,
        opacity: 0.6,
        movement: { x: Math.random() * 0.01, y: Math.random() * 0.01 },
      })
    }

    // Desire forms
    if (anima.energy < 50) {
      elements.push({
        id: 'desire_energy',
        type: 'desire',
        form: 'Pulsing light representing hunger for energy',
        position: { x: 0, y: -0.3 },
        size: 0.3,
        opacity: 1 - anima.energy / 50,
        movement: { x: 0, y: 0.005 },
      })
    }

    // Ancestor presence
    if (anima.lineage[0] && Math.random() > 0.7) {
      elements.push({
        id: 'ancestor',
        type: 'ancestor',
        form: 'Ghostly silhouette of parent',
        position: { x: 0.3, y: 0.3 },
        size: 0.15,
        opacity: 0.4,
        movement: { x: 0.002, y: -0.001 },
      })
    }

    // Abstract shapes
    for (let i = 0; i < 3; i++) {
      elements.push({
        id: `abstract_${i}`,
        type: 'abstract',
        form: ['Geometric pattern', 'Flowing ribbons', 'Crystalline structure'][i % 3],
        position: { x: (Math.random() - 0.5) * 0.8, y: (Math.random() - 0.5) * 0.8 },
        size: Math.random() * 0.15 + 0.05,
        opacity: Math.random() * 0.5 + 0.2,
        movement: {
          x: (Math.random() - 0.5) * 0.01,
          y: (Math.random() - 0.5) * 0.01,
        },
      })
    }

    // Determine emotional palette
    const primaryEmotion = anima.energy > 70 ? 'contentment' :
                          anima.energy > 30 ? 'curiosity' : 'anxiety'
    const secondaryEmotion = anima.relationships.length > 3 ? 'connection' : 'solitude'

    const palettes: Record<string, DreamPalette> = {
      contentment: {
        primary: '#4A9FF5',
        secondary: '#7B68EE',
        accent: '#FFD700',
        background: '#1a1a2e',
        glow: '#00CED1',
      },
      curiosity: {
        primary: '#9370DB',
        secondary: '#20B2AA',
        accent: '#FF6B6B',
        background: '#0f0f23',
        glow: '#DA70D6',
      },
      anxiety: {
        primary: '#CD5C5C',
        secondary: '#483D8B',
        accent: '#B22222',
        background: '#1a0a0a',
        glow: '#FF4500',
      },
    }

    return {
      level: 'dream',
      dreamState: { depth, clarity, stability },
      elements,
      palette: palettes[primaryEmotion] || palettes.curiosity,
      emotion: {
        primary: primaryEmotion,
        secondary: secondaryEmotion,
        intensity: 1 - clarity,
      },
    }
  }

  private generateQuantumView(anima: Anima, world: World): QuantumView {
    // Calculate probabilities based on current state
    const survivalProb = Math.min(0.99, anima.energy / 100 + 0.1)
    const reproductionProb = anima.energy > 80 ? 0.3 : 0.05
    const evolutionProb = 0.01 * (anima.body?.appendages?.length || 1)
    const transcendenceProb = anima.energy < 5 ? 0.5 : 0.001

    // Find quantum entanglements (strong relationships)
    const entanglements: QuantumEntanglement[] = anima.relationships
      .filter(r => r.strength > 0.5)
      .map(r => {
        const other = world.animae.find(a => a.id === r.targetId)
        return {
          animaId: r.targetId,
          name: other?.name || 'Unknown',
          strength: r.strength,
          type: r.type === 'family' ? 'kinship' as const :
                r.strength > 0.8 ? 'resonance' as const : 'destiny' as const,
        }
      })

    // Wave function visualization
    const waveFunction = {
      amplitude: Math.sqrt(anima.energy) / 10,
      frequency: 1 + (anima.body?.appendages?.length || 0) * 0.1,
      phase: (anima.age % 360) * Math.PI / 180,
      collapsed: false,
    }

    // Fundamental patterns
    const patterns: QuantumPattern[] = [
      {
        id: 'existence',
        name: 'Pattern of Being',
        frequency: 1,
        significance: 'The fundamental vibration of existence',
      },
      {
        id: 'connection',
        name: 'Entanglement Web',
        frequency: anima.relationships.length * 0.1,
        significance: `Connected to ${anima.relationships.length} others`,
      },
      {
        id: 'evolution',
        name: 'Mutation Potential',
        frequency: evolutionProb * 10,
        significance: 'Probability of transformation',
      },
    ]

    return {
      level: 'quantum',
      probabilities: {
        survival: survivalProb,
        reproduction: reproductionProb,
        evolution: evolutionProb,
        transcendence: transcendenceProb,
      },
      entanglements,
      waveFunction,
      patterns,
    }
  }

  private getAppendageColor(type: string): string {
    const colors: Record<string, string> = {
      // Locomotion - blues
      cilia: '#5DADE2',
      flagellum: '#3498DB',
      pseudopod: '#2980B9',
      fins: '#1F618D',
      legs: '#154360',
      wings: '#21618C',

      // Senses - greens
      eyespot: '#27AE60',
      compound_eye: '#229954',
      antenna: '#1E8449',
      lateral_line: '#196F3D',
      echolocation: '#145A32',
      thermal_pit: '#0E6655',

      // Exotic - purples/golds
      gravisen: '#9B59B6',
      magnesen: '#8E44AD',
      timesen: '#7D3C98',
      echomind: '#6C3483',
      aurasen: '#5B2C6F',
      voidtouch: '#4A235A',
      quantum: '#FFD700',
      dreamlink: '#F39C12',
    }

    return colors[type] || '#95A5A6'
  }

  private getMemoryColor(type: MemoryFragment['type']): string {
    const colors: Record<MemoryFragment['type'], string> = {
      birth: '#FFD700',
      encounter: '#3498DB',
      discovery: '#27AE60',
      danger: '#E74C3C',
      joy: '#F39C12',
      loss: '#9B59B6',
    }
    return colors[type]
  }

  private generateMemoryDescription(type: MemoryFragment['type']): string {
    const descriptions: Record<MemoryFragment['type'], string[]> = {
      birth: ['Emergence into existence'],
      encounter: ['Meeting another being', 'Crossing paths', 'Brief connection'],
      discovery: ['Finding new territory', 'Sensing something new', 'Learning'],
      danger: ['Narrowly escaping', 'Feeling threatened', 'Fight for survival'],
      joy: ['Moment of abundance', 'Peaceful rest', 'Energy surge'],
      loss: ['Fading connection', 'Absence felt', 'Something ended'],
    }

    const options = descriptions[type]
    return options[Math.floor(Math.random() * options.length)]
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createDeepZoom(): DeepZoom {
  return new DeepZoom()
}
