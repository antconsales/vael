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
// TYPES
// ============================================================================

export type CameraMode =
  | 'overview'           // Zoomed out showing whole world
  | 'follow'             // Following a specific Anima
  | 'contemplative'      // Slow drift through populated areas
  | 'dramatic_follow'    // Dynamic follow with zoom variation
  | 'population_sweep'   // Sweeping pan across dense populations
  | 'zoom_reveal'        // Dramatic zoom out to show universe

export interface CameraState {
  x: number
  y: number
  zoom: number
  mode: CameraMode
  targetId: string | null
  transitionProgress: number
  lastModeChange: number
  momentum: { x: number; y: number }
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
  overviewInterval: 900,         // ~30 seconds between overviews (più frequente!)
  overviewDuration: 300,         // ~10 seconds for overview (più breve)
  minFocusDuration: 150,         // 5 seconds min (più dinamico)
  maxFocusDuration: 450,         // 15 seconds max (più varietà)

  smoothingFactor: 0.15,         // MUCH faster - camera actually reaches target!

  overviewZoom: 1.5,             // Ultra wide view - mostra tutto l'universo
  standardZoom: 3.0,             // Standard - see individual Animae clearly
  closeupZoom: 4.5,              // Dramatic close - dettagli intensi

  worldBounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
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
 */
function findPopulationCenter(animae: AnimaData[]): { x: number; y: number } | null {
  if (animae.length === 0) return null

  // Find clusters by averaging positions
  let sumX = 0, sumY = 0
  for (const a of animae) {
    sumX += a.x
    sumY += a.y
  }

  return {
    x: sumX / animae.length,
    y: sumY / animae.length,
  }
}

/**
 * Find the densest area with animae
 */
function findDenseArea(animae: AnimaData[]): { x: number; y: number; density: number } | null {
  if (animae.length < 2) return null

  // DEBUG: Log first few animae to verify data
  if (currentTick % 100 === 0) {
    console.log('[findDenseArea] Input Animae sample:', {
      count: animae.length,
      first3: animae.slice(0, 3).map(a => ({ x: a.x.toFixed(1), y: a.y.toFixed(1) }))
    })
  }

  // Grid-based density detection - balance between precision and finding real clusters
  const gridSize = 25  // Large enough to find actual population clusters, not random pairs of 2
  const densityMap = new Map<string, { x: number; y: number; count: number; sumX: number; sumY: number }>()

  for (const a of animae) {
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

  if (!bestCell || maxDensity < 5) return null  // Require at least 5 Animae to consider it a real cluster

  const result = {
    x: bestCell.sumX / bestCell.count,
    y: bestCell.sumY / bestCell.count,
    density: maxDensity,
  }

  console.log('[findDenseArea] Result:', {
    position: { x: result.x.toFixed(1), y: result.y.toFixed(1) },
    density: result.density,
    gridCell: { gridX: bestCell.x, gridY: bestCell.y },
    totalAnimae: animae.length,
  })

  return result
}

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
      console.log('[CinematicCamera] Starting ZOOM_REVEAL dramatic sequence')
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
    // Overview done, switch to contemplative or dramatic follow
    isDramaticMode = false
    const rand = Math.random()
    if (rand < 0.3 && animae.length > 0) {
      camera.mode = 'dramatic_follow'
      console.log('[CinematicCamera] Switching to DRAMATIC_FOLLOW')
    } else if (rand < 0.5) {
      camera.mode = 'population_sweep'
      console.log('[CinematicCamera] Switching to POPULATION_SWEEP')
    } else {
      camera.mode = 'contemplative'
    }
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
  }

  // Check if we should switch target (only after minimum focus time)
  if (ticksSinceModeChange < config.minFocusDuration) {
    // DRAMATIC_FOLLOW: segue con zoom progressivo
    if (camera.mode === 'dramatic_follow' && camera.targetId) {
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
        console.log('[chooseNextTarget] SWEEP to denseArea:', { x: target.x.toFixed(1), y: target.y.toFixed(1), density: denseArea.density })
      } else {
        // Se non trova aree dense, passa a contemplative
        camera.mode = 'contemplative'
      }
    }
    else if (camera.mode === 'contemplative') {
      // In contemplative mode, drift toward DENSEST area (not geometric center)
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y
        console.log('[chooseNextTarget] Using denseArea:', { x: target.x.toFixed(1), y: target.y.toFixed(1), density: denseArea.density })
      } else {
        // Fallback to population center if no dense area
        const center = findPopulationCenter(animae)
        if (center) {
          target.x = center.x
          target.y = center.y
          console.log('[chooseNextTarget] Using populationCenter:', { x: target.x.toFixed(1), y: target.y.toFixed(1) })
        }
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
    if (camera.mode === 'dramatic_follow' && camera.targetId) {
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
      // Always drift toward DENSEST area (not geometric center)
      const denseArea = findDenseArea(animae)
      if (denseArea && denseArea.density >= 2) {
        target.x = denseArea.x
        target.y = denseArea.y
        console.log('[chooseNextTarget] Updating to denseArea:', { x: target.x.toFixed(1), y: target.y.toFixed(1), density: denseArea.density })
      } else {
        // Fallback to population center if no dense area
        const center = findPopulationCenter(animae)
        if (center) {
          target.x = center.x
          target.y = center.y
          console.log('[chooseNextTarget] Updating to populationCenter:', { x: target.x.toFixed(1), y: target.y.toFixed(1) })
        }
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

    // Scegli modalità casualmente per varietà
    const rand = Math.random()
    if (rand < 0.4) {
      camera.mode = 'dramatic_follow'
      target.zoom = config.standardZoom
      console.log('[CinematicCamera] Starting DRAMATIC_FOLLOW on anima', chosen.id)
    } else {
      camera.mode = 'follow'
      target.zoom = config.standardZoom
    }

    camera.targetId = chosen.id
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

  const beforeX = camera.x
  const beforeY = camera.y

  // Single smooth interpolation toward target
  camera.x += (target.x - camera.x) * factor
  camera.y += (target.y - camera.y) * factor
  camera.zoom += (target.zoom - camera.zoom) * factor * 0.5 // Zoom changes even slower

  console.log('[smoothStep]', {
    target: { x: target.x.toFixed(1), y: target.y.toFixed(1) },
    before: { x: beforeX.toFixed(1), y: beforeY.toFixed(1) },
    after: { x: camera.x.toFixed(1), y: camera.y.toFixed(1) },
    delta: { x: (camera.x - beforeX).toFixed(2), y: (camera.y - beforeY).toFixed(2) },
  })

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

  // Initialize camera position on first frame with Animae data
  if (isFirstTick && animae.length > 0) {
    const center = findPopulationCenter(animae)
    if (center) {
      camera.x = center.x
      camera.y = center.y
      target.x = center.x
      target.y = center.y
      isFirstTick = false
      console.log('[tickCamera] INITIALIZED camera to Animae center:', {
        x: center.x.toFixed(1),
        y: center.y.toFixed(1),
        animaeCount: animae.length
      })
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
  }
  target = { x: startX, y: startY, zoom: 3.0 }
  interestPoints = []
  ticksSinceOverview = 0
  ticksSinceModeChange = 0  // Start at 0 so camera updates target immediately in contemplative mode
  isAutoPilot = true
}
