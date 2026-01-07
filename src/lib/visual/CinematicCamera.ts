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
  | 'overview'      // Zoomed out showing whole world
  | 'follow'        // Following a specific Anima
  | 'contemplative' // Slow drift through populated areas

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
  overviewInterval: 1800,        // ~60 seconds between overviews
  overviewDuration: 450,         // ~15 seconds for overview (longer panoramic)
  minFocusDuration: 300,         // At least 10 seconds on one subject
  maxFocusDuration: 600,         // Up to 20 seconds before switching

  smoothingFactor: 0.012,        // Even smoother interpolation

  overviewZoom: 0.5,             // Very wide - see entire world patterns
  standardZoom: 0.85,            // Panoramic - see clusters and movements
  closeupZoom: 1.2,              // Closer but still contextual

  worldBounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
}

// ============================================================================
// STATE
// ============================================================================

let config: CameraConfig = { ...DEFAULT_CONFIG }

let camera: CameraState = {
  x: 0,
  y: 0,
  zoom: 0.7,  // Start panoramic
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
  zoom: 0.7,
}

let interestPoints: InterestPoint[] = []
let ticksSinceOverview = 0
let ticksSinceModeChange = 9999  // Start high so camera finds target immediately
let isAutoPilot = true
let currentTick = 0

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
  if (animae.length < 3) return null

  // Simple grid-based density detection
  const gridSize = 20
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

  for (const cell of densityMap.values()) {
    if (cell.count > maxDensity) {
      maxDensity = cell.count
      bestCell = cell
    }
  }

  if (!bestCell || maxDensity < 3) return null

  return {
    x: bestCell.sumX / bestCell.count,
    y: bestCell.sumY / bestCell.count,
    density: maxDensity,
  }
}

/**
 * Pick next target - prioritizes populated areas and interesting events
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
    target.zoom = config.overviewZoom
    camera.mode = 'overview'
    camera.lastModeChange = tick
    return
  }

  // In overview mode, wait for duration to complete
  if (camera.mode === 'overview') {
    if (ticksSinceModeChange < config.overviewDuration) {
      return // Stay in overview
    }
    // Overview done, switch to contemplative
    camera.mode = 'contemplative'
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
  }

  // Check if we should switch target (only after minimum focus time)
  if (ticksSinceModeChange < config.minFocusDuration) {
    // If following, update target position smoothly
    if (camera.mode === 'follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
      } else {
        // Target anima died/disappeared - find new one immediately
        ticksSinceModeChange = config.minFocusDuration
      }
    } else if (camera.mode === 'contemplative') {
      // In contemplative mode, always drift toward population center
      const center = findPopulationCenter(animae)
      if (center) {
        target.x = center.x
        target.y = center.y
      }
    }
    return // Stay on current target
  }

  // Time to maybe pick a new target
  // Only switch with low probability after min duration, or force switch after max duration
  const shouldSwitch = ticksSinceModeChange >= config.maxFocusDuration ||
                       (ticksSinceModeChange >= config.minFocusDuration && Math.random() < 0.002)

  if (!shouldSwitch) {
    // Keep following current target if applicable
    if (camera.mode === 'follow' && camera.targetId) {
      const followed = animae.find(a => a.id === camera.targetId)
      if (followed) {
        target.x = followed.x
        target.y = followed.y
      } else {
        // Target died - force switch
        ticksSinceModeChange = config.maxFocusDuration
      }
    } else if (camera.mode === 'contemplative') {
      // Always drift toward population center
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
  if (denseArea && denseArea.density >= 4) {
    target.x = denseArea.x
    target.y = denseArea.y
    target.zoom = config.standardZoom
    camera.mode = 'contemplative'
    camera.targetId = null
    camera.lastModeChange = tick
    ticksSinceModeChange = 0
    return
  }

  // Pick an interesting anima to follow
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
    target.zoom = config.standardZoom
    camera.mode = 'follow'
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

  // Decide on next target (may or may not change anything)
  chooseNextTarget(animae, tick)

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

export function resetCamera(): void {
  camera = {
    x: 0,
    y: 0,
    zoom: 0.7,  // Start panoramic
    mode: 'contemplative',
    targetId: null,
    transitionProgress: 1,
    lastModeChange: 0,
    momentum: { x: 0, y: 0 },
  }
  target = { x: 0, y: 0, zoom: 0.7 }
  interestPoints = []
  ticksSinceOverview = 0
  ticksSinceModeChange = 9999  // Start high so camera finds target immediately
  isAutoPilot = true
}
