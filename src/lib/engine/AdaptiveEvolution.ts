/**
 * VAEL - Adaptive Evolution System
 *
 * Il sistema di evoluzione adattiva permette al mondo VAEL di:
 * 1. Misurare le performance hardware in tempo reale
 * 2. Adattare dinamicamente i limiti di popolazione
 * 3. Ottimizzare i parametri in base alle capacità del sistema
 *
 * "Il codice evolve insieme alle creature" - Meta-evoluzione
 */

import { WORLD, PERFORMANCE } from './constants'

// ============================================================================
// TYPES
// ============================================================================

export interface PerformanceMetrics {
  /** Tempo medio per tick (ms) */
  avgTickTime: number
  /** Tempo massimo per tick (ms) */
  maxTickTime: number
  /** Tick al secondo effettivi */
  ticksPerSecond: number
  /** Memoria heap usata (MB) */
  heapUsedMB: number
  /** Popolazione attuale */
  currentPopulation: number
  /** Timestamp ultimo update */
  lastUpdated: number
}

export interface AdaptiveLimits {
  /** Popolazione massima dinamica */
  maxPopulation: number
  /** Soft cap dinamico */
  softCapPopulation: number
  /** Batch size per tick */
  batchSize: number
  /** Frequenza Soul Systems */
  soulFrequency: number
  /** Livello di dettaglio rendering */
  renderLOD: 'full' | 'medium' | 'low' | 'minimal'
  /** Score performance (0-1) */
  performanceScore: number
}

export interface EvolutionConfig {
  /** Target ms per tick (default 100ms = ~10 TPS) */
  targetTickTime: number
  /** Massima memoria heap consentita (MB) */
  maxHeapMB: number
  /** Popolazione base (sempre garantita) */
  basePopulation: number
  /** Popolazione bonus massima per hardware veloce */
  maxBonusPopulation: number
  /** Smoothing factor per medie (0-1) */
  smoothingFactor: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: EvolutionConfig = {
  targetTickTime: 100,      // 100ms per tick = 10 TPS
  maxHeapMB: 512,           // 512MB max heap
  basePopulation: 200,      // Sempre almeno 200 Animae possibili
  maxBonusPopulation: 1500, // Fino a 1700 totali su hardware veloce
  smoothingFactor: 0.1,     // Media mobile lenta per stabilità
}

// ============================================================================
// STATE - Singleton per tracciare metriche globali
// ============================================================================

let currentMetrics: PerformanceMetrics = {
  avgTickTime: 50,
  maxTickTime: 100,
  ticksPerSecond: 10,
  heapUsedMB: 100,
  currentPopulation: 0,
  lastUpdated: Date.now(),
}

let currentLimits: AdaptiveLimits = {
  maxPopulation: WORLD.MAX_POPULATION,
  softCapPopulation: WORLD.SOFT_CAP_POPULATION,
  batchSize: PERFORMANCE.BATCH_SIZES.SMALL,
  soulFrequency: PERFORMANCE.SOUL_FREQUENCY.SMALL,
  renderLOD: 'full',
  performanceScore: 1.0,
}

let config: EvolutionConfig = { ...DEFAULT_CONFIG }

// Storico tick times per calcolare media
const tickTimeHistory: number[] = []
const MAX_HISTORY = 100

// ============================================================================
// PERFORMANCE TRACKING
// ============================================================================

/**
 * Registra il tempo di un tick completato
 */
export function recordTickTime(tickTimeMs: number, population: number): void {
  // Aggiungi a storico
  tickTimeHistory.push(tickTimeMs)
  if (tickTimeHistory.length > MAX_HISTORY) {
    tickTimeHistory.shift()
  }

  // Calcola metriche
  const avgTickTime = tickTimeHistory.reduce((a, b) => a + b, 0) / tickTimeHistory.length
  const maxTickTime = Math.max(...tickTimeHistory)
  const ticksPerSecond = 1000 / avgTickTime

  // Stima memoria (Node.js/browser)
  let heapUsedMB = currentMetrics.heapUsedMB
  if (typeof process !== 'undefined' && process.memoryUsage) {
    heapUsedMB = process.memoryUsage().heapUsed / 1024 / 1024
  } else if (typeof performance !== 'undefined' && (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory) {
    heapUsedMB = (performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize / 1024 / 1024
  }

  // Aggiorna metriche con smoothing
  const sf = config.smoothingFactor
  currentMetrics = {
    avgTickTime: currentMetrics.avgTickTime * (1 - sf) + avgTickTime * sf,
    maxTickTime: Math.max(currentMetrics.maxTickTime * 0.9, maxTickTime),
    ticksPerSecond: currentMetrics.ticksPerSecond * (1 - sf) + ticksPerSecond * sf,
    heapUsedMB: currentMetrics.heapUsedMB * (1 - sf) + heapUsedMB * sf,
    currentPopulation: population,
    lastUpdated: Date.now(),
  }

  // Ricalcola limiti adattivi
  updateAdaptiveLimits()
}

/**
 * Ricalcola i limiti adattivi basandosi sulle metriche
 */
function updateAdaptiveLimits(): void {
  const m = currentMetrics
  const c = config

  // === PERFORMANCE SCORE (0-1) ===
  // Basato su quanto siamo lontani dai target
  const tickTimeScore = Math.min(1, c.targetTickTime / Math.max(m.avgTickTime, 10))
  const heapScore = Math.min(1, c.maxHeapMB / Math.max(m.heapUsedMB, 50))

  // Score combinato (tick time più importante)
  const performanceScore = tickTimeScore * 0.7 + heapScore * 0.3

  // === POPOLAZIONE DINAMICA ===
  // Se performance eccellente (>0.8), possiamo avere più Animae
  // Se performance scarsa (<0.5), riduciamo
  let bonusPopulation = 0
  if (performanceScore > 0.8) {
    // Performance ottima: bonus proporzionale
    bonusPopulation = Math.floor(c.maxBonusPopulation * (performanceScore - 0.8) / 0.2)
  } else if (performanceScore < 0.5) {
    // Performance scarsa: penalità
    bonusPopulation = -Math.floor(c.basePopulation * (0.5 - performanceScore))
  }

  const maxPopulation = Math.max(100, c.basePopulation + bonusPopulation)
  const softCapPopulation = Math.floor(maxPopulation * 0.625) // 62.5% del max

  // === BATCH SIZE E FREQUENZE ===
  // Adatta batch size in base a popolazione e performance
  const pop = m.currentPopulation
  let batchSize: number
  let soulFrequency: number
  let renderLOD: 'full' | 'medium' | 'low' | 'minimal'

  if (performanceScore > 0.8 && pop < 100) {
    // Performance ottima, pochi Animae: tutto full
    batchSize = 999
    soulFrequency = 1
    renderLOD = 'full'
  } else if (performanceScore > 0.6 && pop < 300) {
    // Performance buona, popolazione media
    batchSize = 150
    soulFrequency = 3
    renderLOD = 'medium'
  } else if (performanceScore > 0.4 || pop < 500) {
    // Performance accettabile o popolazione alta
    batchSize = 75
    soulFrequency = 5
    renderLOD = 'low'
  } else {
    // Performance scarsa o popolazione molto alta
    batchSize = 30
    soulFrequency = 10
    renderLOD = 'minimal'
  }

  // === AGGIORNA LIMITI ===
  currentLimits = {
    maxPopulation,
    softCapPopulation,
    batchSize,
    soulFrequency,
    renderLOD,
    performanceScore,
  }

  // Log periodico per debug (ogni 10 secondi)
  if (Date.now() - lastLogTime > 10000) {
    console.log('[AdaptiveEvolution] Performance:', {
      score: Math.round(performanceScore * 100) + '%',
      avgTick: Math.round(m.avgTickTime) + 'ms',
      maxPop: maxPopulation,
      currentPop: pop,
      lod: renderLOD,
    })
    lastLogTime = Date.now()
  }
}

let lastLogTime = 0

// ============================================================================
// GETTERS
// ============================================================================

/**
 * Ottiene i limiti adattivi correnti
 */
export function getAdaptiveLimits(): AdaptiveLimits {
  return { ...currentLimits }
}

/**
 * Ottiene le metriche performance correnti
 */
export function getPerformanceMetrics(): PerformanceMetrics {
  return { ...currentMetrics }
}

/**
 * Ottiene la popolazione massima adattiva
 */
export function getAdaptiveMaxPopulation(): number {
  return currentLimits.maxPopulation
}

/**
 * Ottiene il soft cap adattivo
 */
export function getAdaptiveSoftCap(): number {
  return currentLimits.softCapPopulation
}

/**
 * Ottiene lo score performance (0-1)
 */
export function getPerformanceScore(): number {
  return currentLimits.performanceScore
}

/**
 * Verifica se possiamo aggiungere più Animae
 */
export function canGrow(currentPopulation: number): boolean {
  // Permetti crescita se:
  // 1. Sotto il max adattivo
  // 2. Performance decente (>0.4)
  return currentPopulation < currentLimits.maxPopulation &&
         currentLimits.performanceScore > 0.4
}

/**
 * Calcola il modificatore nascita basato su performance
 * Usato in handleBirths per regolare la probabilità
 */
export function getBirthModifierFromPerformance(currentPopulation: number): number {
  const limits = currentLimits

  // Se sotto soft cap e performance buona: nessun modificatore
  if (currentPopulation < limits.softCapPopulation && limits.performanceScore > 0.6) {
    return 1.0
  }

  // Se tra soft cap e max: riduzione graduale
  if (currentPopulation < limits.maxPopulation) {
    const ratio = (currentPopulation - limits.softCapPopulation) /
                  (limits.maxPopulation - limits.softCapPopulation)
    return Math.max(0.1, 1 - ratio * 0.9) * limits.performanceScore
  }

  // Sopra max: quasi impossibile
  return 0.01
}

// ============================================================================
// CONFIGURATION
// ============================================================================

/**
 * Configura il sistema adattivo
 */
export function configureAdaptiveEvolution(newConfig: Partial<EvolutionConfig>): void {
  config = { ...config, ...newConfig }
  console.log('[AdaptiveEvolution] Config updated:', config)
}

/**
 * Reset metriche (utile per test)
 */
export function resetAdaptiveMetrics(): void {
  tickTimeHistory.length = 0
  currentMetrics = {
    avgTickTime: 50,
    maxTickTime: 100,
    ticksPerSecond: 10,
    heapUsedMB: 100,
    currentPopulation: 0,
    lastUpdated: Date.now(),
  }
  currentLimits = {
    maxPopulation: config.basePopulation,
    softCapPopulation: Math.floor(config.basePopulation * 0.625),
    batchSize: 100,
    soulFrequency: 3,
    renderLOD: 'full',
    performanceScore: 1.0,
  }
}

// ============================================================================
// NEAT FITNESS ENHANCEMENT - Premia efficienza computazionale
// ============================================================================

/**
 * Calcola bonus fitness per Animae "efficienti"
 * Animae che usano meno risorse computazionali sono premiate
 */
export function calculateEfficiencyBonus(
  genome: {
    nodes: { id: number }[]
    connections: { enabled: boolean }[]
  }
): number {
  // Conta nodi e connessioni attive
  const nodeCount = genome.nodes.length
  const activeConnections = genome.connections.filter(c => c.enabled).length

  // Baseline: 40 input + 25 output = 65 nodi minimi
  const baselineNodes = 65
  const baselineConnections = 100

  // Bonus per reti più compatte
  // - Meno nodi = più efficiente = bonus
  // - Meno connessioni = meno calcoli = bonus

  const nodePenalty = Math.max(0, nodeCount - baselineNodes) * 0.001
  const connectionPenalty = Math.max(0, activeConnections - baselineConnections) * 0.0005

  // Bonus base 0.1, ridotto da complessità
  const bonus = Math.max(0, 0.1 - nodePenalty - connectionPenalty)

  return bonus
}

/**
 * Calcola penalità fitness per Animae "costose"
 * Animae che rallentano il mondo sono penalizzate
 */
export function calculateComputeCost(
  activationsPerTick: number,
  avgActivations: number
): number {
  // Se usa più della media, penalizza
  if (activationsPerTick > avgActivations * 1.5) {
    return (activationsPerTick / avgActivations - 1) * 0.1
  }
  return 0
}

// ============================================================================
// META-EVOLUTION - Il sistema può evolvere i propri parametri
// ============================================================================

interface MetaParameters {
  /** Soglia tick time per ridurre popolazione */
  tickTimeThreshold: number
  /** Aggressività riduzione popolazione */
  reductionAggressiveness: number
  /** Velocità adattamento */
  adaptationSpeed: number
}

let metaParams: MetaParameters = {
  tickTimeThreshold: 100,
  reductionAggressiveness: 0.5,
  adaptationSpeed: 0.1,
}

/**
 * Evolve i meta-parametri basandosi sul successo storico
 * Chiamato periodicamente (ogni ~1000 ticks)
 */
export function evolveMetaParameters(): void {
  const m = currentMetrics

  // Se performance costantemente buona (>0.8), sii meno aggressivo
  if (currentLimits.performanceScore > 0.8) {
    metaParams.reductionAggressiveness *= 0.95
    metaParams.tickTimeThreshold *= 1.05  // Tollera tick più lunghi
  }

  // Se performance costantemente scarsa (<0.5), sii più aggressivo
  if (currentLimits.performanceScore < 0.5) {
    metaParams.reductionAggressiveness = Math.min(1, metaParams.reductionAggressiveness * 1.1)
    metaParams.tickTimeThreshold *= 0.95  // Richiedi tick più veloci
  }

  // Limiti di sicurezza
  metaParams.tickTimeThreshold = Math.max(50, Math.min(200, metaParams.tickTimeThreshold))
  metaParams.reductionAggressiveness = Math.max(0.1, Math.min(1, metaParams.reductionAggressiveness))
}

/**
 * Ottiene i meta-parametri attuali
 */
export function getMetaParameters(): MetaParameters {
  return { ...metaParams }
}

// ============================================================================
// EXPORTS
// ============================================================================

export default {
  recordTickTime,
  getAdaptiveLimits,
  getPerformanceMetrics,
  getAdaptiveMaxPopulation,
  getAdaptiveSoftCap,
  getPerformanceScore,
  canGrow,
  getBirthModifierFromPerformance,
  configureAdaptiveEvolution,
  resetAdaptiveMetrics,
  calculateEfficiencyBonus,
  calculateComputeCost,
  evolveMetaParameters,
  getMetaParameters,
}
