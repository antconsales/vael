/**
 * VAEL - Cinematic Camera System v2
 *
 * Rewritten for smooth, contemplative movements.
 * No more jarring cuts - everything flows like a documentary.
 *
 * PRINCIPLES:
 * - Slow, deliberate movements
 * - Long holds on subjects (10-30 seconds)
 * - Smooth interpolation with single easing pass
 * - Prefer populated areas over empty space
 * - Minimal mode switching
 */

// ============================================================================
// DEBUG FLAG - disable in production for performance
// ============================================================================

const DEBUG_CAMERA = process.env.NODE_ENV === 'development'

// ============================================================================
// TYPES
// ============================================================================

export type CameraMode =
  | 'overview'           // Zoomed out showing whole world
  | 'follow'             // Following a specific Anima
  | 'contemplative'      // Slow drift through populated areas
  | 'dramatic_follow'    // Dynamic follow with zoom variation
  | 'population_sweep'   // Sweeping pan across dense populations
  | 'zoom_reveal'        // Dramatic zoom out to show universe
  | 'cluster_follow'     // Follow densest cluster with dynamic framing
  | 'spiral_sweep'       // Spiral camera movement around population center
  | 'zoom_chase'         // Progressive zoom while following moving target
  | 'wide_to_close'      // Cinematic push-in from wide to closeup
  | 'patrol'             // Patrol between multiple points of interest

export interface CameraState {
  x: number
  y: number
  zoom: number
  mode: CameraMode
  targetId: string | null
  lastModeChange: number
  spiralAngle: number
  spiralRadius: number
  patrolPoints: Array<{ x: number; y: number }>
  currentPatrolIndex: number
}

export interface InterestPoint {
  id: string
  x: number
  y: number
  type: InterestType
  priority: number
  duration: number
  createdAt: number
  metadata?: Record<string, unknown>
}

export type InterestType =
  | 'birth'
  | 'death'
  | 'gathering'
  | 'ritual'
  | 'communication'
  | 'conflict'
  | 'discovery'
  | 'migration'
  | 'elder'
  | 'rare_mutation'
  | 'high_energy'

export interface CameraDirective {
  targetX: number
  targetY: number
  targetZoom: number
  mode: CameraMode
  duration: number
  reason: string
}

export interface CameraConfig {
  // Timing - much longer durations
  overviewInterval: number       // Ticks between overview shots
  overviewDuration: number       // How long overview lasts
  minFocusDuration: number       // Min ticks on one subject
  maxFocusDuration: number       // Max ticks before switching

  // Movement - very smooth
  smoothingFactor: number        // 0.01-0.05 for ultra smooth

  // Zoom levels
  overviewZoom: number
  standardZoom: number
  closeupZoom: number

  // Bounds
  worldBounds: { minX: number; minY: number; maxX: number; maxY: number }
}

// ============================================================================
// CONFIG - Tuned for smooth, contemplative viewing
// ============================================================================

const DEFAULT_CONFIG: CameraConfig = {
  // CINEMATIC: Hold long enough to appreciate, but not so long it's boring
  // NOTE: Each "tick" = one snapshot from server (~0.3-0.5s), NOT a frame
  overviewInterval: 120,         // ~40-60 seconds between overviews
  overviewDuration: 15,          // ~5 seconds for overview
  minFocusDuration: 20,          // ~7-10 seconds min on a subject
  maxFocusDuration: 40,          // ~20 seconds max before switching

  smoothingFactor: 0.04,         // Ultra smooth cinematic glide

  overviewZoom: 1.0,             // Wide view (~13 final zoom after world scaling)
  standardZoom: 1.8,             // Standard tracking (~23 final zoom - see individual animae)
  closeupZoom: 2.5,              // Closeup (~32 final zoom - see appendages and glow)

  // Default bounds matching typical VAEL world (80x60 centered at origin)
  // These will be auto-updated from animae positions if needed
  worldBounds: { minX: -50, minY: -40, maxX: 50, maxY: 40 },
}

/**
 * Auto-calculate world bounds from animae positions with padding
 */
function calculateBoundsFromAnimae(animae: AnimaData[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (animae.length === 0) return null

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity

  for (const a of animae) {
    if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) continue
    if (a.x < minX) minX = a.x
    if (a.y < minY) minY = a.y
    if (a.x > maxX) maxX = a.x
    if (a.y > maxY) maxY = a.y
  }

  if (!Number.isFinite(minX)) return null

  // Add 20% padding around the bounds
  const padX = Math.max(10, (maxX - minX) * 0.2)
  const padY = Math.max(10, (maxY - minY) * 0.2)

  return {
    minX: minX - padX,
    minY: minY - padY,
    maxX: maxX + padX,
    maxY: maxY + padY,
  }
}

// ============================================================================
// STATE
// ============================================================================

let config: CameraConfig = { ...DEFAULT_CONFIG }

let camera: CameraState = {
  x: 0,
  y: 0,
  zoom: 1.0,
  mode: 'overview',
  targetId: null,
  lastModeChange: 0,
  spiralAngle: 0,
  spiralRadius: 30,
  patrolPoints: [],
  currentPatrolIndex: 0,
}

// Momentum-based camera movement for natural feel
let velocityX = 0
let velocityY = 0
let velocityZoom = 0

// Target state - camera smoothly moves toward this
let target = {
  x: 0,
  y: 0,
  zoom: 1.0,
}

let interestPoints: InterestPoint[] = []
let ticksSinceOverview = 0
// Start high so camera immediately picks a target on first tick
let ticksSinceModeChange = 9999
let isAutoPilot = true
let currentTick = 0
let isFirstTick = true  // Flag to initialize camera position on first frame

// Dynamic zoom animation state
let zoomAnimationProgress = 0
let zoomAnimationDuration = 0
let zoomAnimationStartZoom = 1.0
let zoomAnimationTargetZoom = 1.0
let isDramaticMode = false  // Flag per modalità cinematiche

// ============================================================================
// CONFIGURATION
// ============================================================================

export function configureCamera(newConfig: Partial<CameraConfig>): void {
  config = { ...config, ...newConfig }
}

export function updateWorldBounds(bounds: { minX: number; minY: number; maxX: number; maxY: number }): void {
  config.worldBounds = bounds
}

export function setAutoPilot(enabled: boolean): void {
  isAutoPilot = enabled
}

export function isAutoPilotEnabled(): boolean {
  return isAutoPilot
}

// ============================================================================
// INTEREST POINTS
// ============================================================================

export function registerInterest(
  type: InterestType,
  x: number,
  y: number,
  tick: number,
  metadata?: Record<string, unknown>
): InterestPoint {
  const priority = getInterestPriority(type, metadata)
  const duration = getInterestDuration(type)

  const point: InterestPoint = {
    id: `interest_${tick}_${Math.random().toString(36).slice(2, 6)}`,
    x,
    y,
    type,
    priority,
    duration,
    createdAt: tick,
    metadata,
  }

  interestPoints.push(point)

  // Limit stored points
  if (interestPoints.length > 30) {
    interestPoints = interestPoints
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 20)
  }

  return point
}

function getInterestPriority(type: InterestType, metadata?: Record<string, unknown>): number {
  const basePriority: Record<InterestType, number> = {
    birth: 0.7,
    death: 0.6,
    gathering: 0.8,
    ritual: 0.9,
    communication: 0.4,
    conflict: 0.7,
    discovery: 0.8,
    migration: 0.5,
    elder: 0.6,
    rare_mutation: 0.85,
    high_energy: 0.5,
  }

  let priority = basePriority[type] || 0.5

  if (metadata) {
    if (metadata.isFirst) priority += 0.15
    if (metadata.participants && (metadata.participants as number) > 5) priority += 0.1
  }

  return Math.min(1, priority)
}

function getInterestDuration(type: InterestType): number {
  // Longer durations for more contemplative viewing
  const durations: Record<InterestType, number> = {
    birth: 200,
    death: 150,
    gathering: 400,
    ritual: 500,
    communication: 120,
    conflict: 250,
    discovery: 200,
    migration: 350,
    elder: 300,
    rare_mutation: 350,
    high_energy: 150,
  }

  return durations[type] || 200
}

function cleanupInterestPoints(tick: number): void {
  interestPoints = interestPoints.filter(p =>
    tick - p.createdAt < p.duration
  )
}

// ============================================================================
// FIND BEST TARGET
// ============================================================================

interface AnimaData {
  id: string
  x: number
  y: number
  energy: number
  age: number
  generation: number
}

/**
 * Find density-weighted center of population.
 * Each anima's contribution is weighted by how many neighbors it has nearby,
 * so the camera gravitates toward clusters, not empty space between groups.
 */
function findPopulationCenter(animae: AnimaData[]): { x: number; y: number } | null {
  if (animae.length === 0) return null

  const validAnimae = animae.filter(a =>
    Number.isFinite(a.x) && Number.isFinite(a.y)
  )

  if (validAnimae.length === 0) return null

  // For small populations, simple average works fine
  if (validAnimae.length <= 5) {
    let sumX = 0, sumY = 0
    for (const a of validAnimae) { sumX += a.x; sumY += a.y }
    return { x: sumX / validAnimae.length, y: sumY / validAnimae.length }
  }

  // For larger populations, weight by neighbor density
  const NEIGHBOR_RADIUS = 15
  const NEIGHBOR_RADIUS_SQ = NEIGHBOR_RADIUS * NEIGHBOR_RADIUS
  let weightedSumX = 0, weightedSumY = 0, totalWeight = 0

  for (const a of validAnimae) {
    let neighbors = 0
    for (const b of validAnimae) {
      if (a === b) continue
      const dx = a.x - b.x, dy = a.y - b.y
      if (dx * dx + dy * dy < NEIGHBOR_RADIUS_SQ) {
        neighbors++
      }
    }
    const weight = 1 + neighbors
    weightedSumX += a.x * weight
    weightedSumY += a.y * weight
    totalWeight += weight
  }

  if (totalWeight === 0) return null

  const result = {
    x: weightedSumX / totalWeight,
    y: weightedSumY / totalWeight,
  }

  if (!Number.isFinite(result.x) || !Number.isFinite(result.y)) return null
  return result
}

/**
 * Find the densest area with animae
 * Filters out invalid positions before processing
 */
function findDenseArea(animae: AnimaData[]): { x: number; y: number; density: number } | null {
  // Filter only valid positions first
  const validAnimae = animae.filter(a =>
    Number.isFinite(a.x) && Number.isFinite(a.y)
  )

  if (validAnimae.length < 2) return null

  // Calculate dynamic grid size based on world bounds and population
  // Smaller grid for small worlds, larger for big worlds
  const worldWidth = config.worldBounds.maxX - config.worldBounds.minX
  const worldHeight = config.worldBounds.maxY - config.worldBounds.minY
  const worldSize = Math.max(worldWidth, worldHeight)

  // Grid size scales with world: ~10-15 cells across the world
  // Also scale down for small populations to find smaller clusters
  const baseGridSize = Math.max(8, worldSize / 12)
  const populationFactor = validAnimae.length < 20 ? 0.6 : validAnimae.length < 50 ? 0.8 : 1.0
  const gridSize = Math.max(5, baseGridSize * populationFactor)
  const densityMap = new Map<string, { x: number; y: number; count: number; sumX: number; sumY: number }>()

  for (const a of validAnimae) {
    const gridX = Math.floor(a.x / gridSize)
    const gridY = Math.floor(a.y / gridSize)
    const key = `${gridX},${gridY}`

    const cell = densityMap.get(key) || { x: gridX, y: gridY, count: 0, sumX: 0, sumY: 0 }
    cell.count++
    cell.sumX += a.x
    cell.sumY += a.y
    densityMap.set(key, cell)
  }

  // Find densest cell
  let maxDensity = 0
  let bestCell: { x: number; y: number; count: number; sumX: number; sumY: number } | null = null

  for (const cell of Array.from(densityMap.values())) {
    if (cell.count > maxDensity) {
      maxDensity = cell.count
      bestCell = cell
    }
  }

  // Adaptive threshold: for small populations, accept smaller clusters
  // Pop < 15: accept 2+, Pop 15-40: accept 3+, Pop > 40: accept 4+
  const minDensityThreshold = validAnimae.length < 15 ? 2 : validAnimae.length < 40 ? 3 : 4

  if (!bestCell || maxDensity < minDensityThreshold) return null

  return {
    x: bestCell.sumX / bestCell.count,
    y: bestCell.sumY / bestCell.count,
    density: maxDensity,
  }
}

/**
 * Find multiple interesting clusters for patrol mode
 * Filters out invalid positions before processing
 */
function findInterestingClusters(animae: AnimaData[], minClusters: number = 3): Array<{ x: number; y: number; density: number }> {
  // Filter only valid positions first
  const validAnimae = animae.filter(a =>
    Number.isFinite(a.x) && Number.isFinite(a.y)
  )

  if (validAnimae.length < 3) return []

  // Dynamic grid size matching findDenseArea logic
  const worldWidth = config.worldBounds.maxX - config.worldBounds.minX
  const worldHeight = config.worldBounds.maxY - config.worldBounds.minY
  const worldSize = Math.max(worldWidth, worldHeight)
  const baseGridSize = Math.max(8, worldSize / 12)
  const populationFactor = validAnimae.length < 20 ? 0.6 : validAnimae.length < 50 ? 0.8 : 1.0
  const gridSize = Math.max(5, baseGridSize * populationFactor)
  const densityMap = new Map<string, { x: number; y: number; count: number; sumX: number; sumY: number }>()

  for (const a of validAnimae) {
    const gridX = Math.floor(a.x / gridSize)
    const gridY = Math.floor(a.y / gridSize)
    const key = `${gridX},${gridY}`

    const cell = densityMap.get(key) || { x: gridX, y: gridY, count: 0, sumX: 0, sumY: 0 }
    cell.count++
    cell.sumX += a.x
    cell.sumY += a.y
    densityMap.set(key, cell)
  }

  // Adaptive threshold for clusters
  const minClusterSize = validAnimae.length < 15 ? 2 : 3

  // Get all cells with enough animae, sorted by density
  const clusters = Array.from(densityMap.values())
    .filter(cell => cell.count >= minClusterSize)
    .map(cell => ({
      x: cell.sumX / cell.count,
      y: cell.sumY / cell.count,
      density: cell.count,
    }))
    .sort((a, b) => b.density - a.density)

  return clusters.slice(0, Math.max(minClusters, 5))
}

/**
 * Predict where a moving anima will be based on recent movement
 * Clamped to prevent overshoot when direction changes rapidly
 */
function predictAnimaPosition(anima: AnimaData, previousPositions: Map<string, { x: number; y: number }>): { x: number; y: number } {
  // Validate input position
  if (!Number.isFinite(anima.x) || !Number.isFinite(anima.y)) {
    return { x: 0, y: 0 }
  }

  const prevPos = previousPositions.get(anima.id)
  if (!prevPos) return { x: anima.x, y: anima.y }

  // Calculate velocity
  const vx = anima.x - prevPos.x
  const vy = anima.y - prevPos.y

  // Calculate speed (magnitude of velocity)
  const speed = Math.sqrt(vx * vx + vy * vy)

  // Clamp prediction: max 8 units ahead regardless of speed
  // This prevents wild overshoots when Animae move erratically
  const MAX_PREDICTION_DISTANCE = 8

  // If barely moving, don't predict - just use current position
  if (speed < 0.1) {
    return { x: anima.x, y: anima.y }
  }

  // Calculate prediction with clamping
  const predictionSteps = Math.min(3, MAX_PREDICTION_DISTANCE / speed)

  const predictedX = anima.x + vx * predictionSteps
  const predictedY = anima.y + vy * predictionSteps

  // Final validation
  if (!Number.isFinite(predictedX) || !Number.isFinite(predictedY)) {
    return { x: anima.x, y: anima.y }
  }

  return {
    x: predictedX,
    y: predictedY,
  }
}

// Track previous positions for prediction
const previousAnimaePositions = new Map<string, { x: number; y: number }>()

/**
 * Start a dramatic zoom animation
 */
function startZoomAnimation(fromZoom: number, toZoom: number, duration: number): void {
  zoomAnimationStartZoom = fromZoom
  zoomAnimationTargetZoom = toZoom
  zoomAnimationDuration = duration
  zoomAnimationProgress = 0
}

/**
 * Update zoom animation
 */
function updateZoomAnimation(): void {
  if (zoomAnimationProgress < zoomAnimationDuration) {
    zoomAnimationProgress++
    const t = Math.min(1, zoomAnimationProgress / zoomAnimationDuration)
    // Smooth easing
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    target.zoom = zoomAnimationStartZoom + (zoomAnimationTargetZoom - zoomAnimationStartZoom) * eased
  }
}

/**
 * Check if a tracked anima has wandered too far from the densest cluster.
 * Uses findDenseArea to locate the actual population cluster, not a statistical average.
 * Hard limit: tracked anima must be within MAX_TRACK_DISTANCE of the dense center.
 */
const MAX_TRACK_DISTANCE = 25  // Hard limit in world units
function isTargetTooFarFromPopulation(tracked: AnimaData, animae: AnimaData[]): boolean {
  if (animae.length < 3) return false
  // Use the densest area, not population center (which is skewed by outliers)
  const dense = findDenseArea(animae)
  const center = dense ? { x: dense.x, y: dense.y } : findPopulationCenter(animae)
  if (!center) return false
  const dx = tracked.x - center.x
  const dy = tracked.y - center.y
  const dist = Math.sqrt(dx * dx + dy * dy)
  return dist > MAX_TRACK_DISTANCE
}

/**
 * Update target position/zoom for the current camera mode.
 * Single source of truth - no duplication.
 */
function updateCurrentMode(animae: AnimaData[]): void {
  switch (camera.mode) {
    case 'zoom_chase': {
      if (!camera.targetId) break
      const followed = animae.find(a => a.id === camera.targetId)
      if (!followed || isTargetTooFarFromPopulation(followed, animae)) {
        ticksSinceModeChange = config.maxFocusDuration; break
      }
      const predicted = predictAnimaPosition(followed, previousAnimaePositions)
      target.x = predicted.x
      target.y = predicted.y
      const progress = Math.min(1, ticksSinceModeChange / config.minFocusDuration)
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2
      target.zoom = config.standardZoom + (config.closeupZoom - config.standardZoom) * eased
      break
    }

    case 'wide_to_close': {
      if (!camera.targetId) break
      const followed = animae.find(a => a.id === camera.targetId)
      if (!followed || isTargetTooFarFromPopulation(followed, animae)) {
        ticksSinceModeChange = config.maxFocusDuration; break
      }
      target.x = followed.x
      target.y = followed.y
      // Cinematic push-in: overview -> closeup over full duration
      const progress = Math.min(1, ticksSinceModeChange / config.maxFocusDuration)
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 2) / 2
      target.zoom = config.overviewZoom + (config.closeupZoom - config.overviewZoom) * eased
      break
    }

    case 'dramatic_follow': {
      if (!camera.targetId) break
      const followed = animae.find(a => a.id === camera.targetId)
      if (!followed || isTargetTooFarFromPopulation(followed, animae)) {
        ticksSinceModeChange = config.maxFocusDuration; break
      }
      target.x = followed.x
      target.y = followed.y
      const progress = Math.min(1, ticksSinceModeChange / config.minFocusDuration)
      target.zoom = config.standardZoom + (config.closeupZoom - config.standardZoom) * progress
      break
    }

    case 'follow': {
      if (!camera.targetId) break
      const followed = animae.find(a => a.id === camera.targetId)
      if (!followed || isTargetTooFarFromPopulation(followed, animae)) {
        ticksSinceModeChange = config.maxFocusDuration; break
      }
      target.x = followed.x
      target.y = followed.y
      target.zoom = config.standardZoom
      break
    }

    case 'spiral_sweep': {
      const center = findPopulationCenter(animae)
      if (!center) break
      camera.spiralAngle += 0.02
      const radiusPulse = Math.sin(ticksSinceModeChange * 0.05) * 10
      target.x = center.x + Math.cos(camera.spiralAngle) * (camera.spiralRadius + radiusPulse)
      target.y = center.y + Math.sin(camera.spiralAngle) * (camera.spiralRadius + radiusPulse)
      target.zoom = config.standardZoom * 0.8
      break
    }

    case 'cluster_follow': {
      const denseArea = findDenseArea(animae)
      if (!denseArea || denseArea.density < 2) {
        ticksSinceModeChange = config.maxFocusDuration
        break
      }
      target.x = denseArea.x
      target.y = denseArea.y
      const densityZoomFactor = Math.max(0.6, Math.min(1.2, 1 / Math.log10(denseArea.density + 1)))
      target.zoom = config.standardZoom * densityZoomFactor
      break
    }

    case 'patrol': {
      if (camera.patrolPoints.length === 0) break
      const pt = camera.patrolPoints[camera.currentPatrolIndex]
      target.x = pt.x
      target.y = pt.y
      target.zoom = config.standardZoom
      const dist = Math.sqrt((camera.x - pt.x) ** 2 + (camera.y - pt.y) ** 2)
      if (dist < 5 && ticksSinceModeChange > 60) {
        camera.currentPatrolIndex = (camera.currentPatrolIndex + 1) % camera.patrolPoints.length
      }
      break
    }

    case 'population_sweep': {
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y
        target.zoom = config.standardZoom
      } else {
        camera.mode = 'contemplative'
      }
      break
    }

    case 'contemplative': {
      const center = findPopulationCenter(animae)
      if (center) {
        target.x = center.x
        target.y = center.y
      }
      target.zoom = config.standardZoom * 0.8  // Slightly wider than standard for contemplative feel
      break
    }
  }
}

/**
 * Select a random camera mode after overview, heavily weighted toward tracking.
 * 75% individual tracking, 15% cluster/group, 10% ambient.
 */
function selectPostOverviewMode(animae: AnimaData[], tick: number): void {
  isDramaticMode = false
  const rand = Math.random()

  if (rand < 0.30 && animae.length > 0) {
    camera.mode = 'zoom_chase'
  } else if (rand < 0.55 && animae.length > 0) {
    camera.mode = 'dramatic_follow'
  } else if (rand < 0.75 && animae.length > 0) {
    camera.mode = 'follow'
  } else if (rand < 0.90) {
    camera.mode = 'cluster_follow'
  } else {
    camera.mode = 'population_sweep'
  }

  // For tracking modes, pick the most interesting anima (exclude outliers)
  if (['zoom_chase', 'dramatic_follow', 'follow', 'wide_to_close'].includes(camera.mode) && animae.length > 0) {
    const candidates = animae.filter(a => !isTargetTooFarFromPopulation(a, animae))
    const pool = candidates.length > 0 ? candidates : animae
    const scored = pool.map(a => ({
      ...a,
      score: (a.energy / 100) * 0.3 +
             (Math.min(a.age, 500) / 500) * 0.3 +
             (Math.min(a.generation, 20) / 20) * 0.2 +
             Math.random() * 0.2,
    })).sort((a, b) => b.score - a.score)
    camera.targetId = scored[0].id
    target.x = scored[0].x
    target.y = scored[0].y
    target.zoom = config.standardZoom
  } else {
    camera.targetId = null
  }

  camera.lastModeChange = tick
  ticksSinceModeChange = 0
}

/**
 * Pick next target - prioritizes populated areas and interesting events.
 * Uses single updateCurrentMode() for all mode-specific logic (no duplication).
 */
function chooseNextTarget(animae: AnimaData[], tick: number): void {
  cleanupInterestPoints(tick)

  // Check for overview time
  if (ticksSinceOverview >= config.overviewInterval) {
    ticksSinceOverview = 0
    ticksSinceModeChange = 0

    const center = findPopulationCenter(animae)
    target.x = center?.x ?? (config.worldBounds.minX + config.worldBounds.maxX) / 2
    target.y = center?.y ?? (config.worldBounds.minY + config.worldBounds.maxY) / 2

    if (Math.random() < 0.4) {
      camera.mode = 'zoom_reveal'
      startZoomAnimation(camera.zoom, config.overviewZoom, 180)
      isDramaticMode = true
    } else {
      camera.mode = 'overview'
      target.zoom = config.overviewZoom
    }

    camera.lastModeChange = tick
    return
  }

  // In overview mode, wait for duration to complete then transition
  if (camera.mode === 'overview' || camera.mode === 'zoom_reveal') {
    if (ticksSinceModeChange < config.overviewDuration) return
    selectPostOverviewMode(animae, tick)
    return
  }

  // Not yet time to switch? Just update current mode
  if (ticksSinceModeChange < config.minFocusDuration) {
    updateCurrentMode(animae)
    return
  }

  // Check if we should switch target
  const shouldSwitch = ticksSinceModeChange >= config.maxFocusDuration ||
                       (ticksSinceModeChange >= config.minFocusDuration && Math.random() < 0.005)

  if (!shouldSwitch) {
    updateCurrentMode(animae)
    return
  }

  // === TIME TO PICK A NEW TARGET ===

  // Priority 1: High priority events (births, deaths, rituals, etc.)
  const validEvents = interestPoints
    .filter(p => tick - p.createdAt < p.duration * 0.7)
    .sort((a, b) => b.priority - a.priority)

  if (validEvents.length > 0 && validEvents[0].priority >= 0.6) {
    const event = validEvents[0]
    target.x = event.x
    target.y = event.y
    target.zoom = config.standardZoom

    // Very high priority events get dramatic wide_to_close
    if (event.priority >= 0.85 && animae.length > 0) {
      const nearest = animae.reduce((best, a) => {
        const d = (a.x - event.x) ** 2 + (a.y - event.y) ** 2
        return d < best.d ? { a, d } : best
      }, { a: animae[0], d: Infinity })
      camera.mode = 'wide_to_close'
      camera.targetId = nearest.a.id
      target.zoom = config.overviewZoom
    } else {
      camera.mode = 'contemplative'
      camera.targetId = null
    }

    camera.lastModeChange = tick
    ticksSinceModeChange = 0
    return
  }

  // Priority 2: Pick an interesting anima to follow (exclude outliers)
  if (animae.length > 0) {
    // Filter out animae that are too far from the group
    const candidates = animae.filter(a => !isTargetTooFarFromPopulation(a, animae))
    const pool = candidates.length > 0 ? candidates : animae

    const scored = pool.map(a => ({
      ...a,
      score: (a.energy / 100) * 0.3 +
             (Math.min(a.age, 500) / 500) * 0.3 +
             (Math.min(a.generation, 20) / 20) * 0.2 +
             Math.random() * 0.2,
    })).sort((a, b) => b.score - a.score)

    const chosen = scored[0]
    target.x = chosen.x
    target.y = chosen.y

    // Weight toward individual tracking modes
    const rand = Math.random()
    if (rand < 0.30) {
      camera.mode = 'zoom_chase'
      camera.targetId = chosen.id
    } else if (rand < 0.55) {
      camera.mode = 'dramatic_follow'
      camera.targetId = chosen.id
    } else if (rand < 0.75) {
      camera.mode = 'follow'
      camera.targetId = chosen.id
    } else {
      camera.mode = 'cluster_follow'
      camera.targetId = null
      const dense = findDenseArea(animae)
      if (dense) { target.x = dense.x; target.y = dense.y }
    }

    target.zoom = config.standardZoom
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
    return
  }

  // Fallback: drift to population center
  const center = findPopulationCenter(animae)
  if (center) {
    target.x = center.x
    target.y = center.y
    target.zoom = config.standardZoom
    camera.mode = 'contemplative'
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
  }
}

// ============================================================================
// SMOOTH CAMERA MOVEMENT
// ============================================================================

/**
 * Momentum-based camera movement for natural, cinematic feel.
 * Camera accelerates toward target, cruises, then decelerates.
 */
function smoothStep(): void {
  const DAMPING = 0.85
  const ACCELERATION = 0.035
  const ZOOM_ACCEL = 0.03

  // Accelerate toward target
  velocityX += (target.x - camera.x) * ACCELERATION
  velocityY += (target.y - camera.y) * ACCELERATION
  velocityZoom += (target.zoom - camera.zoom) * ZOOM_ACCEL

  // Apply damping for natural deceleration
  velocityX *= DAMPING
  velocityY *= DAMPING
  velocityZoom *= DAMPING

  // Apply velocity
  camera.x += velocityX
  camera.y += velocityY
  camera.zoom += velocityZoom

  // Clamp to world bounds with padding
  const padding = 30
  camera.x = Math.max(config.worldBounds.minX - padding,
    Math.min(config.worldBounds.maxX + padding, camera.x))
  camera.y = Math.max(config.worldBounds.minY - padding,
    Math.min(config.worldBounds.maxY + padding, camera.y))
  camera.zoom = Math.max(0.5, Math.min(3.5, camera.zoom))
}

// ============================================================================
// MAIN TICK
// ============================================================================

/**
 * Main camera tick - call every frame
 */
export function tickCamera(
  animae: { id: string; x: number; y: number; energy: number; age: number; generation: number }[],
  tick: number
): CameraState {
  currentTick = tick
  ticksSinceOverview++
  ticksSinceModeChange++

  if (!isAutoPilot) {
    return { ...camera }
  }

  // Auto-update world bounds from animae positions every 30 ticks
  // Critical: keeps camera bounds tight around actual population, not the full world
  if ((tick % 30 === 0 || isFirstTick) && animae.length > 0) {
    const autoBounds = calculateBoundsFromAnimae(animae)
    if (autoBounds) {
      config.worldBounds = autoBounds
    }
  }

  // Initialize camera: immediately pick an anima to follow (no overview wait)
  if (isFirstTick && animae.length > 0) {
    const center = findPopulationCenter(animae)
    if (center) {
      // Snap camera to population center
      camera.x = center.x
      camera.y = center.y

      // Immediately pick the most interesting anima near center (not outliers)
      const candidates = animae.filter(a => !isTargetTooFarFromPopulation(a, animae))
      const pool = candidates.length > 0 ? candidates : animae
      const scored = pool.map(a => ({
        ...a,
        score: (a.energy / 100) * 0.3 +
               (Math.min(a.age, 500) / 500) * 0.3 +
               (Math.min(a.generation, 20) / 20) * 0.2 +
               Math.random() * 0.2,
      })).sort((a, b) => b.score - a.score)

      const chosen = scored[0]
      camera.mode = 'zoom_chase'
      camera.targetId = chosen.id
      target.x = chosen.x
      target.y = chosen.y
      target.zoom = config.standardZoom
      ticksSinceModeChange = 0
      isFirstTick = false
    }
  }

  // Decide on next target (may or may not change anything)
  chooseNextTarget(animae, tick)

  // Update zoom animation if active
  if (isDramaticMode) {
    updateZoomAnimation()
  }

  // UNIVERSAL DRIFT GUARD: After all mode logic, ensure target stays near population.
  // This applies to ALL modes (cluster_follow, contemplative, etc.) not just individual tracking.
  if (animae.length > 3) {
    let sumX = 0, sumY = 0
    for (const a of animae) { sumX += a.x; sumY += a.y }
    const avgX = sumX / animae.length
    const avgY = sumY / animae.length

    // Check if target is drifting too far from population
    const dx = target.x - avgX
    const dy = target.y - avgY
    const targetDist = Math.sqrt(dx * dx + dy * dy)
    const MAX_DRIFT = 25

    if (targetDist > MAX_DRIFT) {
      // Clamp target to MAX_DRIFT radius from population center
      const scale = MAX_DRIFT / targetDist
      target.x = avgX + dx * scale
      target.y = avgY + dy * scale
    }

    // Also check tracked anima: if it wandered too far, drop it
    if (camera.targetId) {
      const tracked = animae.find(a => a.id === camera.targetId)
      if (tracked) {
        const tdx = tracked.x - avgX
        const tdy = tracked.y - avgY
        if (Math.sqrt(tdx * tdx + tdy * tdy) > MAX_DRIFT) {
          camera.targetId = null
          ticksSinceModeChange = config.maxFocusDuration // Force mode switch
        }
      }
    }
  }

  // Smooth movement toward target
  smoothStep()

  // Update previous positions for predictive tracking
  for (const anima of animae) {
    if (Number.isFinite(anima.x) && Number.isFinite(anima.y)) {
      previousAnimaePositions.set(anima.id, { x: anima.x, y: anima.y })
    }
  }

  // Cleanup dead Animae from previousPositions every 100 ticks to prevent memory leak
  if (tick % 100 === 0) {
    const aliveIds = new Set(animae.map(a => a.id))
    const storedIds = Array.from(previousAnimaePositions.keys())
    for (const id of storedIds) {
      if (!aliveIds.has(id)) {
        previousAnimaePositions.delete(id)
      }
    }
  }

  return { ...camera }
}

// ============================================================================
// MANUAL CONTROL
// ============================================================================

export function setCamera(x: number, y: number, zoom?: number): void {
  camera.x = x
  camera.y = y
  target.x = x
  target.y = y
  if (zoom !== undefined) {
    camera.zoom = zoom
    target.zoom = zoom
  }
}

export function focusOnAnima(animaId: string, x: number, y: number): void {
  camera.targetId = animaId
  target.x = x
  target.y = y
  target.zoom = config.closeupZoom
  camera.mode = 'follow'
  camera.lastModeChange = currentTick
  ticksSinceModeChange = 0
}

export function forceOverview(): void {
  const center = {
    x: (config.worldBounds.minX + config.worldBounds.maxX) / 2,
    y: (config.worldBounds.minY + config.worldBounds.maxY) / 2,
  }
  target.x = center.x
  target.y = center.y
  target.zoom = config.overviewZoom
  camera.mode = 'overview'
  camera.lastModeChange = currentTick
  ticksSinceOverview = 0
  ticksSinceModeChange = 0
}

// ============================================================================
// GETTERS
// ============================================================================

export function getCameraState(): CameraState {
  return { ...camera }
}

export function getCameraMode(): CameraMode {
  return camera.mode
}

export function getInterestPoints(): InterestPoint[] {
  return [...interestPoints]
}

export function getCurrentDirective(): null {
  return null // Removed directive system
}

// ============================================================================
// RESET
// ============================================================================

export function resetCamera(initialPosition?: { x: number; y: number }): void {
  const startX = initialPosition?.x ?? 0
  const startY = initialPosition?.y ?? 0

  camera = {
    x: startX,
    y: startY,
    zoom: 1.5,
    mode: 'overview',
    targetId: null,
    lastModeChange: 0,
    spiralAngle: 0,
    spiralRadius: 30,
    patrolPoints: [],
    currentPatrolIndex: 0,
  }
  target = { x: startX, y: startY, zoom: 1.5 }
  interestPoints = []
  ticksSinceOverview = 0
  // Start high so camera picks a target immediately
  ticksSinceModeChange = 9999
  isAutoPilot = true
  velocityX = 0
  velocityY = 0
  velocityZoom = 0
  isFirstTick = true
  currentTick = 0
  previousAnimaePositions.clear()
}
