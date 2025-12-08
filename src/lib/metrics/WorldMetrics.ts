/**
 * VAEL - World Metrics
 *
 * Sistema di metriche scientifiche per analizzare l'ecosistema.
 * Calcola statistiche avanzate su popolazione, diversità, complessità sociale.
 *
 * PURE OBSERVATION - Non modifica mai la simulazione.
 */

import { Anima, World, WorldEvent, Personality } from '../types'
import { EmergentRole, computeRole, RoleAnalysis } from '../engine/Roles'

// ============================================================================
// TYPES - Metriche
// ============================================================================

/**
 * Snapshot completo delle metriche del mondo.
 */
export interface WorldMetrics {
  // Timestamp
  tick: number
  calculatedAt: number

  // Population Metrics
  population: PopulationMetrics

  // Diversity Metrics
  diversity: DiversityMetrics

  // Social Metrics
  social: SocialMetrics

  // Energy Metrics
  energy: EnergyMetrics

  // Evolution Metrics
  evolution: EvolutionMetrics

  // Spatial Metrics
  spatial: SpatialMetrics

  // Trend Analysis
  trends: TrendMetrics
}

/**
 * Metriche sulla popolazione.
 */
export interface PopulationMetrics {
  total: number
  byGeneration: Map<number, number>
  maxGeneration: number
  averageAge: number
  medianAge: number
  birthRate: number           // Nascite per 100 tick
  deathRate: number           // Trascendenze per 100 tick
  growthRate: number          // (births - deaths) / population

  // Age distribution
  young: number               // < 1000 tick
  mature: number              // 1000-5000 tick
  elder: number               // > 5000 tick
}

/**
 * Metriche sulla diversità.
 */
export interface DiversityMetrics {
  // Personality diversity (Shannon entropy)
  personalityEntropy: number          // 0-1, quanto sono diverse le personalità

  // Morphological diversity
  morphologicalDiversity: number      // 0-1, diversità corporea
  appendageTypes: Map<string, number> // Distribuzione tipi appendici

  // Role diversity
  roleDistribution: Map<EmergentRole, number>
  roleEntropy: number                 // 0-1, diversità ruoli

  // Behavioral diversity
  stateDistribution: Map<string, number>
  emotionDistribution: Map<string, number>

  // Overall diversity index
  overallDiversity: number            // 0-1, indice composito
}

/**
 * Metriche sociali.
 */
export interface SocialMetrics {
  // Relationships
  totalBonds: number
  averageBondsPerAnima: number
  maxBonds: number
  isolatedCount: number               // Animae senza legami

  // Network analysis
  clusterCoefficient: number          // Quanto sono connessi i gruppi
  averagePathLength: number           // Gradi di separazione medi
  networkDensity: number              // Legami esistenti / possibili

  // Social complexity
  socialComplexity: number            // Indice composito 0-1

  // Memory/Experience
  totalMemories: number
  averageMemoriesPerAnima: number
  sharedExperienceRatio: number       // % memorie con altri
}

/**
 * Metriche energetiche.
 */
export interface EnergyMetrics {
  totalEnergy: number
  averageEnergy: number
  medianEnergy: number
  energyVariance: number

  // Distribution
  lowEnergy: number                   // < 30%
  mediumEnergy: number                // 30-70%
  highEnergy: number                  // > 70%

  // Flow
  energyFlowRate: number              // Energia scambiata per tick
}

/**
 * Metriche evolutive.
 */
export interface EvolutionMetrics {
  // Generational
  generationSpan: number              // Differenza tra max e min generation
  generationalDiversity: number       // Entropia generazionale

  // Traits evolution
  traitDrift: number                  // Quanto cambiano i tratti nel tempo
  dominantTraits: string[]            // Tratti più comuni
  rareTraits: string[]                // Tratti più rari

  // Body evolution
  averageAppendages: number
  appendageEvolutionRate: number      // Nuove appendici per 100 tick

  // Legends
  legendCount: number
  legendRatio: number                 // % popolazione leggendaria
}

/**
 * Metriche spaziali.
 */
export interface SpatialMetrics {
  // Distribution
  centerOfMass: { x: number; y: number }
  spreadRadius: number                // Quanto è dispersa la popolazione

  // Zone occupancy
  zoneDistribution: Map<string, number>
  preferredZone: string

  // Movement
  averageSpeed: number
  mobilityIndex: number               // Quanto si muovono

  // Clustering
  clusterCount: number
  averageClusterSize: number
}

/**
 * Trend analysis over time.
 */
export interface TrendMetrics {
  populationTrend: 'growing' | 'stable' | 'declining'
  diversityTrend: 'increasing' | 'stable' | 'decreasing'
  socialTrend: 'connecting' | 'stable' | 'fragmenting'
  energyTrend: 'rising' | 'stable' | 'falling'

  // Prediction (simple linear)
  predictedPopulation10: number       // In 10 tick
  predictedPopulation100: number      // In 100 tick
}

/**
 * Historical data point for trend analysis.
 */
export interface MetricsSnapshot {
  tick: number
  population: number
  diversity: number
  socialComplexity: number
  averageEnergy: number
}

// ============================================================================
// METRICS CALCULATOR
// ============================================================================

/**
 * Classe per calcolare le metriche del mondo.
 */
export class MetricsCalculator {
  private history: MetricsSnapshot[] = []
  private readonly maxHistory = 1000

  /**
   * Calcola tutte le metriche.
   */
  calculate(
    world: World,
    animae: Anima[],
    recentEvents: WorldEvent[] = []
  ): WorldMetrics {
    const tick = world.time.tick

    // Calculate all metric categories
    const population = this.calculatePopulationMetrics(animae, recentEvents)
    const diversity = this.calculateDiversityMetrics(animae)
    const social = this.calculateSocialMetrics(animae)
    const energy = this.calculateEnergyMetrics(animae)
    const evolution = this.calculateEvolutionMetrics(animae, recentEvents)
    const spatial = this.calculateSpatialMetrics(animae, world)

    // Store snapshot for trends
    this.addSnapshot({
      tick,
      population: animae.length,
      diversity: diversity.overallDiversity,
      socialComplexity: social.socialComplexity,
      averageEnergy: energy.averageEnergy,
    })

    const trends = this.calculateTrends()

    return {
      tick,
      calculatedAt: Date.now(),
      population,
      diversity,
      social,
      energy,
      evolution,
      spatial,
      trends,
    }
  }

  /**
   * Population metrics.
   */
  private calculatePopulationMetrics(
    animae: Anima[],
    events: WorldEvent[]
  ): PopulationMetrics {
    const total = animae.length

    // By generation
    const byGeneration = new Map<number, number>()
    let maxGen = 0
    let totalAge = 0
    const ages: number[] = []

    for (const a of animae) {
      byGeneration.set(a.generation, (byGeneration.get(a.generation) || 0) + 1)
      maxGen = Math.max(maxGen, a.generation)
      totalAge += a.age
      ages.push(a.age)
    }

    ages.sort((a, b) => a - b)
    const medianAge = ages.length > 0
      ? ages[Math.floor(ages.length / 2)]
      : 0

    // Birth/death rates (per 100 tick window)
    const recentBirths = events.filter(e => e.type === 'birth').length
    const recentDeaths = events.filter(e => e.type === 'transcendence').length
    const tickWindow = Math.max(1, events.length > 0
      ? events[events.length - 1].tick - events[0].tick
      : 1)

    const birthRate = (recentBirths / tickWindow) * 100
    const deathRate = (recentDeaths / tickWindow) * 100
    const growthRate = total > 0 ? (recentBirths - recentDeaths) / total : 0

    // Age distribution
    const young = animae.filter(a => a.age < 1000).length
    const mature = animae.filter(a => a.age >= 1000 && a.age < 5000).length
    const elder = animae.filter(a => a.age >= 5000).length

    return {
      total,
      byGeneration,
      maxGeneration: maxGen,
      averageAge: total > 0 ? totalAge / total : 0,
      medianAge,
      birthRate,
      deathRate,
      growthRate,
      young,
      mature,
      elder,
    }
  }

  /**
   * Diversity metrics using Shannon entropy.
   */
  private calculateDiversityMetrics(animae: Anima[]): DiversityMetrics {
    const n = animae.length
    if (n === 0) {
      return this.emptyDiversityMetrics()
    }

    // Personality entropy
    const personalityEntropy = this.calculatePersonalityEntropy(animae)

    // Morphological diversity
    const appendageTypes = new Map<string, number>()
    let totalAppendages = 0

    for (const a of animae) {
      if (a.body?.appendages) {
        for (const app of a.body.appendages) {
          appendageTypes.set(app.type, (appendageTypes.get(app.type) || 0) + 1)
          totalAppendages++
        }
      }
    }

    const morphologicalDiversity = this.calculateMapEntropy(appendageTypes)

    // Role distribution & entropy
    const roleDistribution = new Map<EmergentRole, number>()
    for (const a of animae) {
      const roleAnalysis = computeRole(a, 0, 0)
      const role = roleAnalysis.role
      roleDistribution.set(role, (roleDistribution.get(role) || 0) + 1)
    }
    const roleEntropy = this.calculateMapEntropy(roleDistribution)

    // State and emotion distribution
    const stateDistribution = new Map<string, number>()
    const emotionDistribution = new Map<string, number>()

    for (const a of animae) {
      stateDistribution.set(a.state, (stateDistribution.get(a.state) || 0) + 1)
      emotionDistribution.set(a.emotion, (emotionDistribution.get(a.emotion) || 0) + 1)
    }

    // Overall diversity (weighted average)
    const overallDiversity = (
      personalityEntropy * 0.3 +
      morphologicalDiversity * 0.2 +
      roleEntropy * 0.3 +
      this.calculateMapEntropy(stateDistribution) * 0.1 +
      this.calculateMapEntropy(emotionDistribution) * 0.1
    )

    return {
      personalityEntropy,
      morphologicalDiversity,
      appendageTypes,
      roleDistribution,
      roleEntropy,
      stateDistribution,
      emotionDistribution,
      overallDiversity,
    }
  }

  /**
   * Calculate Shannon entropy for personality traits.
   */
  private calculatePersonalityEntropy(animae: Anima[]): number {
    const traitSums: Record<string, number> = {
      curiosity: 0,
      sociality: 0,
      creativity: 0,
      resilience: 0,
      empathy: 0,
    }

    for (const a of animae) {
      const p = a.personality
      traitSums.curiosity += p.curiosity
      traitSums.sociality += p.sociality
      traitSums.creativity += p.creativity
      traitSums.resilience += (p as unknown as Record<string, number>).resilience || 0
      traitSums.empathy += (p as unknown as Record<string, number>).empathy || 0
    }

    // Normalize
    const total = Object.values(traitSums).reduce((a, b) => a + b, 0)
    if (total === 0) return 0

    // Shannon entropy
    let entropy = 0
    for (const sum of Object.values(traitSums)) {
      if (sum > 0) {
        const p = sum / total
        entropy -= p * Math.log2(p)
      }
    }

    // Normalize to 0-1 (max entropy for 5 traits is log2(5))
    return entropy / Math.log2(5)
  }

  /**
   * Calculate entropy from a distribution map.
   */
  private calculateMapEntropy<T>(map: Map<T, number>): number {
    const total = Array.from(map.values()).reduce((a, b) => a + b, 0)
    if (total === 0 || map.size === 0) return 0

    let entropy = 0
    for (const count of map.values()) {
      if (count > 0) {
        const p = count / total
        entropy -= p * Math.log2(p)
      }
    }

    // Normalize by max possible entropy
    const maxEntropy = Math.log2(map.size)
    return maxEntropy > 0 ? entropy / maxEntropy : 0
  }

  /**
   * Social network metrics.
   */
  private calculateSocialMetrics(animae: Anima[]): SocialMetrics {
    const n = animae.length
    if (n === 0) {
      return this.emptySocialMetrics()
    }

    // Basic bond stats
    let totalBonds = 0
    let maxBonds = 0
    let isolatedCount = 0
    let totalMemories = 0
    let sharedMemories = 0

    const bondCounts: number[] = []

    for (const a of animae) {
      const bonds = a.relationships.length
      totalBonds += bonds
      maxBonds = Math.max(maxBonds, bonds)
      bondCounts.push(bonds)

      if (bonds === 0) isolatedCount++

      totalMemories += a.memories.length
      sharedMemories += a.memories.filter(m =>
        m.data.targetId || m.data.targetName
      ).length
    }

    // Network density
    const maxPossibleBonds = n * (n - 1) / 2
    const networkDensity = maxPossibleBonds > 0
      ? (totalBonds / 2) / maxPossibleBonds
      : 0

    // Cluster coefficient (simplified)
    const clusterCoefficient = this.calculateClusterCoefficient(animae)

    // Average path length (approximation)
    const averagePathLength = networkDensity > 0
      ? Math.log(n) / Math.log(totalBonds / n + 1)
      : Infinity

    // Social complexity index
    const socialComplexity = Math.min(1, (
      (1 - isolatedCount / n) * 0.3 +
      Math.min(1, totalBonds / (n * 2)) * 0.3 +
      clusterCoefficient * 0.2 +
      networkDensity * 0.2
    ))

    return {
      totalBonds: totalBonds / 2, // Each bond counted twice
      averageBondsPerAnima: n > 0 ? totalBonds / n : 0,
      maxBonds,
      isolatedCount,
      clusterCoefficient,
      averagePathLength: isFinite(averagePathLength) ? averagePathLength : 0,
      networkDensity,
      socialComplexity,
      totalMemories,
      averageMemoriesPerAnima: n > 0 ? totalMemories / n : 0,
      sharedExperienceRatio: totalMemories > 0 ? sharedMemories / totalMemories : 0,
    }
  }

  /**
   * Calculate local clustering coefficient.
   */
  private calculateClusterCoefficient(animae: Anima[]): number {
    if (animae.length < 3) return 0

    // Build adjacency set
    const neighbors = new Map<string, Set<string>>()
    for (const a of animae) {
      neighbors.set(a.id, new Set(a.relationships.map(r => r.targetId)))
    }

    let totalCoeff = 0
    let counted = 0

    for (const a of animae) {
      const myNeighbors = neighbors.get(a.id) || new Set()
      const k = myNeighbors.size

      if (k < 2) continue

      // Count edges between neighbors
      let triangles = 0
      const neighborArray = Array.from(myNeighbors)

      for (let i = 0; i < neighborArray.length; i++) {
        for (let j = i + 1; j < neighborArray.length; j++) {
          const neighborSet = neighbors.get(neighborArray[i])
          if (neighborSet?.has(neighborArray[j])) {
            triangles++
          }
        }
      }

      const possibleTriangles = k * (k - 1) / 2
      totalCoeff += triangles / possibleTriangles
      counted++
    }

    return counted > 0 ? totalCoeff / counted : 0
  }

  /**
   * Energy metrics.
   */
  private calculateEnergyMetrics(animae: Anima[]): EnergyMetrics {
    const n = animae.length
    if (n === 0) {
      return this.emptyEnergyMetrics()
    }

    const energies = animae.map(a => a.energy)
    const totalEnergy = energies.reduce((a, b) => a + b, 0)
    const averageEnergy = totalEnergy / n

    energies.sort((a, b) => a - b)
    const medianEnergy = energies[Math.floor(n / 2)]

    // Variance
    const variance = energies.reduce((sum, e) =>
      sum + Math.pow(e - averageEnergy, 2), 0) / n

    // Distribution
    const lowEnergy = animae.filter(a => a.energy < 30).length
    const mediumEnergy = animae.filter(a => a.energy >= 30 && a.energy < 70).length
    const highEnergy = animae.filter(a => a.energy >= 70).length

    return {
      totalEnergy,
      averageEnergy,
      medianEnergy,
      energyVariance: variance,
      lowEnergy,
      mediumEnergy,
      highEnergy,
      energyFlowRate: 0, // Would need event tracking
    }
  }

  /**
   * Evolution metrics.
   */
  private calculateEvolutionMetrics(
    animae: Anima[],
    events: WorldEvent[]
  ): EvolutionMetrics {
    const n = animae.length
    if (n === 0) {
      return this.emptyEvolutionMetrics()
    }

    // Generational
    const generations = animae.map(a => a.generation)
    const minGen = Math.min(...generations)
    const maxGen = Math.max(...generations)

    const genDistribution = new Map<number, number>()
    for (const gen of generations) {
      genDistribution.set(gen, (genDistribution.get(gen) || 0) + 1)
    }

    // Trait frequency
    const traitCounts: Record<string, number> = {}
    for (const a of animae) {
      for (const [trait, value] of Object.entries(a.personality)) {
        if (!traitCounts[trait]) traitCounts[trait] = 0
        traitCounts[trait] += value as number
      }
    }

    const sortedTraits = Object.entries(traitCounts)
      .sort((a, b) => b[1] - a[1])

    // Body evolution
    let totalAppendages = 0
    for (const a of animae) {
      totalAppendages += a.body?.appendages?.length || 0
    }

    // Legends
    const legends = animae.filter(a =>
      a.age > 3000 || a.relationships.length > 5
    )

    return {
      generationSpan: maxGen - minGen,
      generationalDiversity: this.calculateMapEntropy(genDistribution),
      traitDrift: 0, // Would need historical comparison
      dominantTraits: sortedTraits.slice(0, 2).map(t => t[0]),
      rareTraits: sortedTraits.slice(-2).map(t => t[0]),
      averageAppendages: n > 0 ? totalAppendages / n : 0,
      appendageEvolutionRate: 0, // Would need event tracking
      legendCount: legends.length,
      legendRatio: n > 0 ? legends.length / n : 0,
    }
  }

  /**
   * Spatial distribution metrics.
   */
  private calculateSpatialMetrics(animae: Anima[], world: World): SpatialMetrics {
    const n = animae.length
    if (n === 0) {
      return this.emptySpatialMetrics()
    }

    // Center of mass
    let sumX = 0, sumY = 0
    for (const a of animae) {
      sumX += a.position.x
      sumY += a.position.y
    }
    const centerOfMass = { x: sumX / n, y: sumY / n }

    // Spread radius
    let totalDist = 0
    for (const a of animae) {
      const dx = a.position.x - centerOfMass.x
      const dy = a.position.y - centerOfMass.y
      totalDist += Math.sqrt(dx * dx + dy * dy)
    }
    const spreadRadius = totalDist / n

    // Zone distribution
    const zoneDistribution = new Map<string, number>()
    for (const a of animae) {
      const zone = this.getZone(a.position, world)
      zoneDistribution.set(zone, (zoneDistribution.get(zone) || 0) + 1)
    }

    let preferredZone = 'Void'
    let maxCount = 0
    for (const [zone, count] of zoneDistribution) {
      if (count > maxCount) {
        maxCount = count
        preferredZone = zone
      }
    }

    // Simple clustering (grid-based)
    const { clusterCount, averageClusterSize } = this.calculateClusters(animae)

    return {
      centerOfMass,
      spreadRadius,
      zoneDistribution,
      preferredZone,
      averageSpeed: 0, // Would need velocity tracking
      mobilityIndex: 0,
      clusterCount,
      averageClusterSize,
    }
  }

  /**
   * Get zone name from position.
   */
  private getZone(pos: { x: number; y: number }, world: World): string {
    const { x, y } = pos
    const w = 80  // Default world width
    const h = 60  // Default world height

    if (x >= w * 0.1 && x <= w * 0.35 && y >= h * 0.35 && y <= h * 0.65) return 'Nexus'
    if (x >= w * 0.55 && x <= w * 0.85 && y >= h * 0.3 && y <= h * 0.55) return 'Grove'
    if (x >= w * 0.25 && x <= w * 0.75 && y >= h * 0.65 && y <= h * 0.9) return 'Depths'
    if (x >= w * 0.3 && x <= w * 0.7 && y >= h * 0.05 && y <= h * 0.3) return 'Peaks'
    return 'Void'
  }

  /**
   * Simple grid-based clustering.
   */
  private calculateClusters(animae: Anima[]): {
    clusterCount: number
    averageClusterSize: number
  } {
    const cellSize = 10
    const grid = new Map<string, number>()

    for (const a of animae) {
      const cellX = Math.floor(a.position.x / cellSize)
      const cellY = Math.floor(a.position.y / cellSize)
      const key = `${cellX},${cellY}`
      grid.set(key, (grid.get(key) || 0) + 1)
    }

    // Count cells with 2+ animae as clusters
    const clusters = Array.from(grid.values()).filter(c => c >= 2)

    return {
      clusterCount: clusters.length,
      averageClusterSize: clusters.length > 0
        ? clusters.reduce((a, b) => a + b, 0) / clusters.length
        : 0,
    }
  }

  /**
   * Add snapshot to history.
   */
  private addSnapshot(snapshot: MetricsSnapshot): void {
    this.history.push(snapshot)

    // Trim old history
    if (this.history.length > this.maxHistory) {
      this.history = this.history.slice(-this.maxHistory)
    }
  }

  /**
   * Calculate trends from history.
   */
  private calculateTrends(): TrendMetrics {
    const h = this.history

    if (h.length < 2) {
      return {
        populationTrend: 'stable',
        diversityTrend: 'stable',
        socialTrend: 'stable',
        energyTrend: 'stable',
        predictedPopulation10: h.length > 0 ? h[h.length - 1].population : 0,
        predictedPopulation100: h.length > 0 ? h[h.length - 1].population : 0,
      }
    }

    // Use last 10 snapshots for trend
    const recent = h.slice(-10)
    const first = recent[0]
    const last = recent[recent.length - 1]

    // Calculate trend directions
    const popChange = (last.population - first.population) / first.population
    const divChange = last.diversity - first.diversity
    const socialChange = last.socialComplexity - first.socialComplexity
    const energyChange = last.averageEnergy - first.averageEnergy

    const threshold = 0.05

    // Linear extrapolation for predictions
    const popSlope = (last.population - first.population) / recent.length

    return {
      populationTrend: popChange > threshold ? 'growing'
        : popChange < -threshold ? 'declining' : 'stable',

      diversityTrend: divChange > threshold ? 'increasing'
        : divChange < -threshold ? 'decreasing' : 'stable',

      socialTrend: socialChange > threshold ? 'connecting'
        : socialChange < -threshold ? 'fragmenting' : 'stable',

      energyTrend: energyChange > threshold ? 'rising'
        : energyChange < -threshold ? 'falling' : 'stable',

      predictedPopulation10: Math.max(0, Math.round(last.population + popSlope * 10)),
      predictedPopulation100: Math.max(0, Math.round(last.population + popSlope * 100)),
    }
  }

  // Empty metrics helpers
  private emptyDiversityMetrics(): DiversityMetrics {
    return {
      personalityEntropy: 0,
      morphologicalDiversity: 0,
      appendageTypes: new Map(),
      roleDistribution: new Map(),
      roleEntropy: 0,
      stateDistribution: new Map(),
      emotionDistribution: new Map(),
      overallDiversity: 0,
    }
  }

  private emptySocialMetrics(): SocialMetrics {
    return {
      totalBonds: 0,
      averageBondsPerAnima: 0,
      maxBonds: 0,
      isolatedCount: 0,
      clusterCoefficient: 0,
      averagePathLength: 0,
      networkDensity: 0,
      socialComplexity: 0,
      totalMemories: 0,
      averageMemoriesPerAnima: 0,
      sharedExperienceRatio: 0,
    }
  }

  private emptyEnergyMetrics(): EnergyMetrics {
    return {
      totalEnergy: 0,
      averageEnergy: 0,
      medianEnergy: 0,
      energyVariance: 0,
      lowEnergy: 0,
      mediumEnergy: 0,
      highEnergy: 0,
      energyFlowRate: 0,
    }
  }

  private emptyEvolutionMetrics(): EvolutionMetrics {
    return {
      generationSpan: 0,
      generationalDiversity: 0,
      traitDrift: 0,
      dominantTraits: [],
      rareTraits: [],
      averageAppendages: 0,
      appendageEvolutionRate: 0,
      legendCount: 0,
      legendRatio: 0,
    }
  }

  private emptySpatialMetrics(): SpatialMetrics {
    return {
      centerOfMass: { x: 0, y: 0 },
      spreadRadius: 0,
      zoneDistribution: new Map(),
      preferredZone: 'Void',
      averageSpeed: 0,
      mobilityIndex: 0,
      clusterCount: 0,
      averageClusterSize: 0,
    }
  }

  /**
   * Get history for charting.
   */
  getHistory(): MetricsSnapshot[] {
    return [...this.history]
  }

  /**
   * Reset history.
   */
  resetHistory(): void {
    this.history = []
  }
}

// ============================================================================
// FACTORY
// ============================================================================

let globalCalculator: MetricsCalculator | null = null

/**
 * Get or create the global metrics calculator.
 */
export function getMetricsCalculator(): MetricsCalculator {
  if (!globalCalculator) {
    globalCalculator = new MetricsCalculator()
  }
  return globalCalculator
}

/**
 * Calculate metrics for the current world state.
 */
export function calculateWorldMetrics(
  world: World,
  animae: Anima[],
  recentEvents: WorldEvent[] = []
): WorldMetrics {
  return getMetricsCalculator().calculate(world, animae, recentEvents)
}

/**
 * Get metrics history for charting.
 */
export function getMetricsHistory(): MetricsSnapshot[] {
  return getMetricsCalculator().getHistory()
}
