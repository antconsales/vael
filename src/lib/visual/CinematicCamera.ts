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
  transitionProgress: number
  lastModeChange: number
  momentum: { x: number; y: number }
  // New fields for dynamic streaming modes
  spiralAngle: number           // Current angle in spiral sweep
  spiralRadius: number          // Current radius in spiral sweep
  patrolPoints: Array<{ x: number; y: number }>  // Points to patrol between
  currentPatrolIndex: number    // Current patrol target index
  predictedTargetPos: { x: number; y: number } | null  // Predicted position for smooth following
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
  // STREAMING OPTIMIZED: Ritmo più dinamico per mantenere attenzione
  overviewInterval: 600,         // ~20 seconds between overviews (più frequente per varietà!)
  overviewDuration: 180,         // ~6 seconds for overview (rapido, poi action)
  minFocusDuration: 120,         // 4 seconds min (molto dinamico!)
  maxFocusDuration: 360,         // 12 seconds max (più switch, più intrattenimento)

  smoothingFactor: 0.18,         // Fast & fluid - camera reach target quickly for dynamic feel

  overviewZoom: 1.2,             // Wide view - mostra tutto l'universo drammaticamente
  standardZoom: 2.5,             // Standard - slightly wider to see more context
  closeupZoom: 4.0,              // Closeup - still dramatic but not too tight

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
  zoom: 3.0,  // Start at standard zoom (see Animae clearly)
  mode: 'contemplative',
  targetId: null,
  transitionProgress: 1,
  lastModeChange: 0,
  momentum: { x: 0, y: 0 },
  spiralAngle: 0,
  spiralRadius: 30,
  patrolPoints: [],
  currentPatrolIndex: 0,
  predictedTargetPos: null,
}

// Target state - camera smoothly moves toward this
let target = {
  x: 0,
  y: 0,
  zoom: 3.0,
}

let interestPoints: InterestPoint[] = []
let ticksSinceOverview = 0
let ticksSinceModeChange = 0  // Start at 0 - will find target in contemplative mode immediately
let isAutoPilot = true
let currentTick = 0
let isFirstTick = true  // Flag to initialize camera position on first frame

// Dynamic zoom animation state
let zoomAnimationProgress = 0
let zoomAnimationDuration = 0
let zoomAnimationStartZoom = 3.0
let zoomAnimationTargetZoom = 3.0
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
 * Find center of population density
 * Filters out invalid positions (NaN, undefined, Infinity)
 */
function findPopulationCenter(animae: AnimaData[]): { x: number; y: number } | null {
  if (animae.length === 0) return null

  // Filter only valid positions
  const validAnimae = animae.filter(a =>
    Number.isFinite(a.x) && Number.isFinite(a.y)
  )

  if (validAnimae.length === 0) return null

  // Find clusters by averaging positions
  let sumX = 0, sumY = 0
  for (const a of validAnimae) {
    sumX += a.x
    sumY += a.y
  }

  const result = {
    x: sumX / validAnimae.length,
    y: sumY / validAnimae.length,
  }

  // Final safety check
  if (!Number.isFinite(result.x) || !Number.isFinite(result.y)) {
    return null
  }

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
function predictAnimaPosition(anima: AnimaData, animae: AnimaData[], previousPositions: Map<string, { x: number; y: number }>): { x: number; y: number } {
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
 * Pick next target - prioritizes populated areas and interesting events
 * STREAMING OPTIMIZED: Più dinamico e vario
 */
function chooseNextTarget(animae: AnimaData[], tick: number): void {
  cleanupInterestPoints(tick)

  // Check for overview time - PIÙ FREQUENTE per streaming
  if (ticksSinceOverview >= config.overviewInterval) {
    ticksSinceOverview = 0
    ticksSinceModeChange = 0

    const center = findPopulationCenter(animae)
    target.x = center?.x ?? (config.worldBounds.minX + config.worldBounds.maxX) / 2
    target.y = center?.y ?? (config.worldBounds.minY + config.worldBounds.maxY) / 2

    // Decidi casualmente tra overview normale e zoom_reveal drammatico
    if (Math.random() < 0.4) {
      camera.mode = 'zoom_reveal'
      startZoomAnimation(camera.zoom, config.overviewZoom, 180) // 6 secondi di zoom out
      isDramaticMode = true
    } else {
      camera.mode = 'overview'
      target.zoom = config.overviewZoom
    }

    camera.lastModeChange = tick
    return
  }

  // In overview mode, wait for duration to complete
  if (camera.mode === 'overview' || camera.mode === 'zoom_reveal') {
    if (ticksSinceModeChange < config.overviewDuration) {
      return // Stay in overview
    }
    // Overview done, switch to DYNAMIC STREAMING MODES for maximum entertainment
    isDramaticMode = false
    const rand = Math.random()

    // STREAMING OPTIMIZED: More varied, cinematic mode selection
    if (rand < 0.15 && animae.length > 0) {
      // Zoom chase - dramatic close-up follow with progressive zoom
      camera.mode = 'zoom_chase'
    } else if (rand < 0.30 && animae.length > 0) {
      camera.mode = 'dramatic_follow'
    } else if (rand < 0.45) {
      // Spiral sweep - hypnotic circular motion around population
      camera.mode = 'spiral_sweep'
      camera.spiralAngle = 0
      camera.spiralRadius = 30
    } else if (rand < 0.60) {
      camera.mode = 'population_sweep'
    } else if (rand < 0.75) {
      // Cluster follow - track densest population cluster dynamically
      camera.mode = 'cluster_follow'
    } else if (rand < 0.85) {
      // Patrol mode - visit multiple interesting locations
      const clusters = findInterestingClusters(animae, 3)
      if (clusters.length >= 2) {
        camera.mode = 'patrol'
        camera.patrolPoints = clusters.map(c => ({ x: c.x, y: c.y }))
        camera.currentPatrolIndex = 0
      } else {
        camera.mode = 'contemplative'
      }
    } else {
      camera.mode = 'contemplative'
    }
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
  }

  // Check if we should switch target (only after minimum focus time)
  if (ticksSinceModeChange < config.minFocusDuration) {
    // === NEW STREAMING MODES ===

    // ZOOM_CHASE: Follow with dramatic zoom progression + prediction
    if (camera.mode === 'zoom_chase' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        // Predictive tracking for smoother follow
        const predicted = predictAnimaPosition(followed, animae, previousAnimaePositions)
        target.x = predicted.x
        target.y = predicted.y

        // Dramatic zoom: wide → ultra close
        const progress = ticksSinceModeChange / config.minFocusDuration
        const easedProgress = progress < 0.5 ? 2*progress*progress : 1 - Math.pow(-2*progress+2, 2)/2
        target.zoom = config.standardZoom + (config.closeupZoom - config.standardZoom) * easedProgress
      } else {
        ticksSinceModeChange = config.minFocusDuration
      }
    }
    // SPIRAL_SWEEP: Hypnotic circular camera movement around population center
    else if (camera.mode === 'spiral_sweep') {
      const center = findPopulationCenter(animae)
      if (center) {
        // Increment spiral angle for smooth rotation
        camera.spiralAngle += 0.02 // ~1 full rotation per 314 ticks (~10 seconds)

        // Pulsing radius for dynamic movement
        const radiusPulse = Math.sin(ticksSinceModeChange * 0.05) * 10
        const currentRadius = camera.spiralRadius + radiusPulse

        target.x = center.x + Math.cos(camera.spiralAngle) * currentRadius
        target.y = center.y + Math.sin(camera.spiralAngle) * currentRadius
        target.zoom = config.standardZoom * 0.8 // Slightly wider for orbital view
      }
    }
    // CLUSTER_FOLLOW: Dynamically frame densest cluster with auto-zoom
    else if (camera.mode === 'cluster_follow') {
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y

        // Auto-zoom based on cluster density: more animae = zoom out to fit all
        // density 2-5 = closeup, density 10+ = standard, density 20+ = wide
        const densityZoomFactor = Math.max(0.6, Math.min(1.2, 1 / Math.log10(denseArea.density + 1)))
        target.zoom = config.standardZoom * densityZoomFactor
      } else {
        // No cluster found, switch mode early
        ticksSinceModeChange = config.minFocusDuration
      }
    }
    // PATROL: Visit multiple interesting locations in sequence
    else if (camera.mode === 'patrol' && camera.patrolPoints.length > 0) {
      const currentPoint = camera.patrolPoints[camera.currentPatrolIndex]
      target.x = currentPoint.x
      target.y = currentPoint.y
      target.zoom = config.standardZoom

      // Check if close enough to current patrol point, then move to next
      const distance = Math.sqrt((camera.x - currentPoint.x)**2 + (camera.y - currentPoint.y)**2)
      if (distance < 5 && ticksSinceModeChange > 60) { // Reached point and waited 2 seconds
        camera.currentPatrolIndex = (camera.currentPatrolIndex + 1) % camera.patrolPoints.length
      }
    }
    // DRAMATIC_FOLLOW: segue con zoom progressivo (existing)
    else if (camera.mode === 'dramatic_follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
        // Zoom progressivo: inizia standard, va a closeup
        const progress = ticksSinceModeChange / config.minFocusDuration
        target.zoom = config.standardZoom + (config.closeupZoom - config.standardZoom) * progress
      } else {
        ticksSinceModeChange = config.minFocusDuration
      }
    }
    // If following, update target position smoothly
    else if (camera.mode === 'follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
      } else {
        // Target anima died/disappeared - find new one immediately
        ticksSinceModeChange = config.minFocusDuration
      }
    }
    // POPULATION_SWEEP: panoramica lenta su aree dense
    else if (camera.mode === 'population_sweep') {
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        // Pan lentamente verso l'area densa
        target.x = denseArea.x
        target.y = denseArea.y
        target.zoom = config.standardZoom
      } else {
        // Se non trova aree dense, passa a contemplative
        camera.mode = 'contemplative'
      }
    }
    else if (camera.mode === 'contemplative') {
      // SEMPRE usa population center in contemplative mode - segue TUTTE le anime
      const center = findPopulationCenter(animae)
      if (center) {
        target.x = center.x
        target.y = center.y
      }
    }
    return // Stay on current target
  }

  // Time to maybe pick a new target
  // STREAMING: switch più frequente per mantenere interesse
  const shouldSwitch = ticksSinceModeChange >= config.maxFocusDuration ||
                       (ticksSinceModeChange >= config.minFocusDuration && Math.random() < 0.005)

  if (!shouldSwitch) {
    // Keep following current target if applicable
    // === NEW MODES CONTINUATION ===
    if (camera.mode === 'zoom_chase' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        const predicted = predictAnimaPosition(followed, animae, previousAnimaePositions)
        target.x = predicted.x
        target.y = predicted.y
        // Hold at max zoom after progression completes
        target.zoom = config.closeupZoom
      } else {
        ticksSinceModeChange = config.maxFocusDuration
      }
    }
    else if (camera.mode === 'spiral_sweep') {
      const center = findPopulationCenter(animae)
      if (center) {
        camera.spiralAngle += 0.02
        const radiusPulse = Math.sin(ticksSinceModeChange * 0.05) * 10
        const currentRadius = camera.spiralRadius + radiusPulse
        target.x = center.x + Math.cos(camera.spiralAngle) * currentRadius
        target.y = center.y + Math.sin(camera.spiralAngle) * currentRadius
        target.zoom = config.standardZoom * 0.8
      }
    }
    else if (camera.mode === 'cluster_follow') {
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y
        const densityZoomFactor = Math.max(0.6, Math.min(1.2, 1 / Math.log10(denseArea.density + 1)))
        target.zoom = config.standardZoom * densityZoomFactor
      }
    }
    else if (camera.mode === 'patrol' && camera.patrolPoints.length > 0) {
      const currentPoint = camera.patrolPoints[camera.currentPatrolIndex]
      target.x = currentPoint.x
      target.y = currentPoint.y
      const distance = Math.sqrt((camera.x - currentPoint.x)**2 + (camera.y - currentPoint.y)**2)
      if (distance < 5 && ticksSinceModeChange > 60) {
        camera.currentPatrolIndex = (camera.currentPatrolIndex + 1) % camera.patrolPoints.length
      }
    }
    // === EXISTING MODES ===
    else if (camera.mode === 'dramatic_follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
        // Continue zoom progression
        const progress = ticksSinceModeChange / config.minFocusDuration
        target.zoom = config.standardZoom + (config.closeupZoom - config.standardZoom) * progress
      } else {
        ticksSinceModeChange = config.maxFocusDuration
      }
    }
    else if (camera.mode === 'follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
      } else {
        // Target died - force switch
        ticksSinceModeChange = config.maxFocusDuration
      }
    }
    else if (camera.mode === 'population_sweep') {
      // Continue sweeping
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y
      }
    }
    else if (camera.mode === 'contemplative') {
      // SEMPRE usa population center - segue TUTTE le anime, non solo un piccolo cluster
      const center = findPopulationCenter(animae)
      if (center) {
        target.x = center.x
        target.y = center.y
      }
    }
    return
  }

  // Look for high priority events
  const validEvents = interestPoints
    .filter(p => tick - p.createdAt < p.duration * 0.7)
    .sort((a, b) => b.priority - a.priority)

  if (validEvents.length > 0 && validEvents[0].priority > 0.7) {
    const event = validEvents[0]
    target.x = event.x
    target.y = event.y
    target.zoom = config.standardZoom
    camera.mode = 'contemplative'
    camera.targetId = null
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
    return
  }

  // Find dense population area
  const denseArea = findDenseArea(animae)
  if (denseArea && denseArea.density >= 2) {  // Accept any cluster of 2+ Animae
    target.x = denseArea.x
    target.y = denseArea.y
    target.zoom = config.standardZoom
    camera.mode = 'contemplative'
    camera.targetId = null
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
    return
  }

  // Pick an interesting anima to follow - STREAMING: più varietà nelle modalità
  if (animae.length > 0) {
    // Score animae by interest
    const scored = animae.map(a => ({
      ...a,
      score: (a.energy / 100) * 0.3 +
             (Math.min(a.age, 500) / 500) * 0.3 +
             (Math.min(a.generation, 20) / 20) * 0.2 +
             Math.random() * 0.2,
    })).sort((a, b) => b.score - a.score)

    const chosen = scored[0]
    target.x = chosen.x
    target.y = chosen.y

    // STREAMING OPTIMIZED: Scegli modalità casualmente con più varietà cinematica
    const rand = Math.random()
    if (rand < 0.25) {
      // Zoom chase con tracking predittivo
      camera.mode = 'zoom_chase'
      camera.targetId = chosen.id
      target.zoom = config.standardZoom
    } else if (rand < 0.50) {
      camera.mode = 'dramatic_follow'
      camera.targetId = chosen.id
      target.zoom = config.standardZoom
    } else if (rand < 0.70) {
      // Cluster follow invece di singola anima
      camera.mode = 'cluster_follow'
      camera.targetId = null
      const denseArea = findDenseArea(animae)
      if (denseArea) {
        target.x = denseArea.x
        target.y = denseArea.y
      }
    } else {
      camera.mode = 'follow'
      camera.targetId = chosen.id
      target.zoom = config.standardZoom
    }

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
 * Simple exponential smoothing - no double interpolation!
 */
function smoothStep(): void {
  const factor = config.smoothingFactor

  // Single smooth interpolation toward target
  camera.x += (target.x - camera.x) * factor
  camera.y += (target.y - camera.y) * factor
  camera.zoom += (target.zoom - camera.zoom) * factor * 0.5 // Zoom changes even slower

  // Clamp to world bounds with padding
  const padding = 30
  camera.x = Math.max(config.worldBounds.minX - padding,
    Math.min(config.worldBounds.maxX + padding, camera.x))
  camera.y = Math.max(config.worldBounds.minY - padding,
    Math.min(config.worldBounds.maxY + padding, camera.y))

  // Clamp zoom
  camera.zoom = Math.max(0.5, Math.min(4, camera.zoom))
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

  // Auto-update world bounds from animae positions every 200 ticks
  // This ensures camera tracks the actual populated area, not hardcoded bounds
  if (tick % 200 === 0 && animae.length > 0) {
    const autoBounds = calculateBoundsFromAnimae(animae)
    if (autoBounds) {
      config.worldBounds = autoBounds
    }
  }

  // Initialize camera position on first frame with Animae data
  if (isFirstTick && animae.length > 0) {
    // Prefer DENSE CLUSTER over geometric center (better for scattered populations)
    const denseArea = findDenseArea(animae)
    const center = denseArea && denseArea.density >= 3 ? { x: denseArea.x, y: denseArea.y } : findPopulationCenter(animae)

    if (center) {
      camera.x = center.x
      camera.y = center.y
      target.x = center.x
      target.y = center.y
      isFirstTick = false
    }
  }

  // SAFETY CHECK: If camera is too far from population, smoothly pull back
  // Check every 50 ticks for more responsive correction
  if (animae.length > 0 && tick % 50 === 0) {
    // Use dense cluster instead of geometric center for better targeting
    const denseArea = findDenseArea(animae)
    const center = denseArea && denseArea.density >= 2 ? { x: denseArea.x, y: denseArea.y } : findPopulationCenter(animae)

    if (center) {
      const distance = Math.sqrt((camera.x - center.x)**2 + (camera.y - center.y)**2)

      // Scale max distance with world size - smaller worlds = tighter leash
      const worldDiagonal = Math.sqrt(
        (config.worldBounds.maxX - config.worldBounds.minX)**2 +
        (config.worldBounds.maxY - config.worldBounds.minY)**2
      )
      const maxAllowedDistance = Math.max(30, worldDiagonal * 0.4)

      if (distance > maxAllowedDistance) {
        // SMOOTH pull-back instead of hard snap
        // The further away, the stronger the pull (but still gradual)
        const pullStrength = Math.min(0.3, (distance - maxAllowedDistance) / 100 * 0.1 + 0.05)

        // Gradually move camera and target toward center
        camera.x += (center.x - camera.x) * pullStrength
        camera.y += (center.y - camera.y) * pullStrength
        target.x = center.x
        target.y = center.y

        if (process.env.NODE_ENV === 'development' && tick % 200 === 0) {
          console.log('[tickCamera] Smooth pull-back active:', {
            distance: distance.toFixed(1),
            maxAllowed: maxAllowedDistance.toFixed(1),
            pullStrength: pullStrength.toFixed(3)
          })
        }
      }
    }
  }

  // Decide on next target (may or may not change anything)
  chooseNextTarget(animae, tick)

  // Update zoom animation if active
  if (isDramaticMode) {
    updateZoomAnimation()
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
    zoom: 3.0,  // Start at standard zoom (see Animae clearly)
    mode: 'contemplative',
    targetId: null,
    transitionProgress: 1,
    lastModeChange: 0,
    momentum: { x: 0, y: 0 },
    spiralAngle: 0,
    spiralRadius: 30,
    patrolPoints: [],
    currentPatrolIndex: 0,
    predictedTargetPos: null,
  }
  target = { x: startX, y: startY, zoom: 3.0 }
  interestPoints = []
  ticksSinceOverview = 0
  ticksSinceModeChange = 0  // Start at 0 so camera updates target immediately in contemplative mode
  isAutoPilot = true
  previousAnimaePositions.clear()
}
