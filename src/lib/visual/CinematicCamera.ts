/**
 * VAEL - Cinematic Camera System
 *
 * Automatic camera director that finds interesting things to look at.
 * Perfect for streaming - creates engaging, dynamic views without manual control.
 *
 * FEATURES:
 * - Auto-zoom out for overview every N seconds
 * - Follow interesting events (births, deaths, gatherings)
 * - Smooth transitions between points of interest
 * - Drama detection (finds exciting moments)
 * - Multiple camera modes (overview, follow, event, wander)
 *
 * ARCHITECTURE:
 * - Director: Decides what to focus on
 * - Camera: Handles smooth movement/zoom
 * - Interest Points: Things worth looking at
 * - Transition: Smooth movement between states
 */

// ============================================================================
// TYPES
// ============================================================================

export type CameraMode =
  | 'overview'      // Zoomed out showing whole world
  | 'follow'        // Following a specific Anima
  | 'event'         // Focused on an event location
  | 'gathering'     // Watching a group
  | 'wander'        // Slowly panning around
  | 'dramatic'      // Fast cuts between action
  | 'contemplative' // Slow, peaceful movement

export interface CameraState {
  x: number
  y: number
  zoom: number
  mode: CameraMode
  targetId: string | null      // ID of followed entity
  transitionProgress: number   // 0-1, how far through current transition
  lastModeChange: number       // Tick when mode last changed
  momentum: { x: number; y: number }
}

export interface InterestPoint {
  id: string
  x: number
  y: number
  type: InterestType
  priority: number           // 0-1, how interesting
  duration: number           // How long it remains interesting (ticks)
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
  | 'elder'           // Old/wise Anima
  | 'rare_mutation'
  | 'high_energy'

export interface CameraDirective {
  targetX: number
  targetY: number
  targetZoom: number
  mode: CameraMode
  duration: number     // Ticks to reach target
  easing: EasingFunction
  reason: string
}

export type EasingFunction =
  | 'linear'
  | 'easeInOut'
  | 'easeIn'
  | 'easeOut'
  | 'dramatic'    // Fast start, slow end
  | 'contemplative' // Slow throughout

export interface CameraConfig {
  // Timing
  overviewInterval: number       // Ticks between overview shots
  overviewDuration: number       // How long overview lasts
  minFocusDuration: number       // Min ticks on one subject
  maxFocusDuration: number       // Max ticks before switching

  // Movement
  transitionSpeed: number        // Base speed of camera movement
  zoomSpeed: number              // Speed of zoom changes
  smoothing: number              // 0-1, higher = smoother movement

  // Zoom levels
  overviewZoom: number
  standardZoom: number
  closeupZoom: number
  extremeCloseupZoom: number

  // Interest weights
  birthWeight: number
  deathWeight: number
  gatheringWeight: number
  ritualWeight: number

  // Bounds
  worldBounds: { minX: number; minY: number; maxX: number; maxY: number }
}

// ============================================================================
// DEFAULT CONFIG
// ============================================================================

const DEFAULT_CONFIG: CameraConfig = {
  overviewInterval: 1200,       // Every ~40 seconds (rare overview)
  overviewDuration: 120,        // ~4 seconds overview (shorter)
  minFocusDuration: 200,        // At least 7 seconds on one subject
  maxFocusDuration: 500,        // At most ~17 seconds before switching

  transitionSpeed: 0.02,        // Smooth transitions
  zoomSpeed: 0.015,             // Smooth zoom
  smoothing: 0.88,              // Good smoothing

  overviewZoom: 1.5,            // Nice overview showing clusters
  standardZoom: 2.5,            // Close enough to see individual Animae
  closeupZoom: 3.5,             // Good closeup for events
  extremeCloseupZoom: 5.0,      // For special events

  birthWeight: 0.9,
  deathWeight: 0.8,
  gatheringWeight: 0.7,
  ritualWeight: 1.0,

  worldBounds: { minX: -100, minY: -100, maxX: 100, maxY: 100 },
}

// ============================================================================
// STATE
// ============================================================================

let config: CameraConfig = { ...DEFAULT_CONFIG }
let camera: CameraState = {
  x: 40,  // Start at approximate world center
  y: 30,
  zoom: 0.6,
  mode: 'wander',  // Start in wander mode for immediate movement
  targetId: null,
  transitionProgress: 1,
  lastModeChange: 0,
  momentum: { x: 0, y: 0 },
}

let interestPoints: InterestPoint[] = []
let currentDirective: CameraDirective | null = null
let directiveStartState: CameraState | null = null
let ticksSinceOverview = 590  // Start high so first overview happens quickly
let isAutoPilot = true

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

/**
 * Register a point of interest for the camera
 */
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
  if (interestPoints.length > 50) {
    interestPoints = interestPoints
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 30)
  }

  return point
}

function getInterestPriority(type: InterestType, metadata?: Record<string, unknown>): number {
  const basePriority: Record<InterestType, number> = {
    birth: config.birthWeight,
    death: config.deathWeight,
    gathering: config.gatheringWeight,
    ritual: config.ritualWeight,
    communication: 0.5,
    conflict: 0.85,
    discovery: 0.75,
    migration: 0.4,
    elder: 0.6,
    rare_mutation: 0.95,
    high_energy: 0.5,
  }

  let priority = basePriority[type] || 0.5

  // Boost for special cases
  if (metadata) {
    if (metadata.isFirst) priority += 0.2
    if (metadata.participants && (metadata.participants as number) > 5) priority += 0.15
    if (metadata.generation && (metadata.generation as number) > 20) priority += 0.1
  }

  return Math.min(1, priority)
}

function getInterestDuration(type: InterestType): number {
  const durations: Record<InterestType, number> = {
    birth: 120,
    death: 90,
    gathering: 200,
    ritual: 300,
    communication: 60,
    conflict: 150,
    discovery: 100,
    migration: 180,
    elder: 150,
    rare_mutation: 200,
    high_energy: 80,
  }

  return durations[type] || 100
}

/**
 * Remove expired interest points
 */
function cleanupInterestPoints(tick: number): void {
  interestPoints = interestPoints.filter(p =>
    tick - p.createdAt < p.duration
  )
}

// ============================================================================
// DIRECTOR LOGIC
// ============================================================================

/**
 * Find the most interesting thing to look at
 */
function findBestTarget(
  animae: { id: string; x: number; y: number; energy: number; age: number; generation: number }[],
  tick: number
): CameraDirective | null {
  // Clean up old points
  cleanupInterestPoints(tick)

  // Check if it's time for overview
  if (ticksSinceOverview >= config.overviewInterval) {
    ticksSinceOverview = 0
    return createOverviewDirective(tick)
  }

  // If in overview, check if duration is done
  if (camera.mode === 'overview') {
    const overviewTime = tick - camera.lastModeChange
    if (overviewTime < config.overviewDuration) {
      return null  // Stay in overview
    }
  }

  // Find highest priority interest point
  if (interestPoints.length > 0) {
    const best = interestPoints
      .filter(p => tick - p.createdAt < p.duration * 0.8)  // Not too old
      .sort((a, b) => b.priority - a.priority)[0]

    if (best && best.priority > 0.5) {
      return createEventDirective(best, tick)
    }
  }

  // Find interesting Animae
  if (animae.length > 0) {
    // Sort by "interestingness"
    const interesting = animae
      .map(a => ({
        ...a,
        interest: calculateAnimaInterest(a),
      }))
      .sort((a, b) => b.interest - a.interest)

    // Should we switch target?
    const currentFocusTime = tick - camera.lastModeChange

    if (currentFocusTime >= config.maxFocusDuration ||
        (currentFocusTime >= config.minFocusDuration && Math.random() < 0.02)) {

      const target = interesting[0]
      if (target && target.interest > 0.3) {
        return createFollowDirective(target, tick)
      }
    }
  }

  // Default: wander mode
  if (camera.mode !== 'wander' && Math.random() < 0.01) {
    return createWanderDirective(tick)
  }

  return null
}

function calculateAnimaInterest(anima: { energy: number; age: number; generation: number }): number {
  let interest = 0.3  // Base interest

  // High energy is interesting
  if (anima.energy > 80) interest += 0.2
  if (anima.energy < 20) interest += 0.15  // Danger!

  // Old Animae are wise
  if (anima.age > 500) interest += 0.2
  if (anima.generation > 15) interest += 0.15

  // Add some randomness to avoid always following the same one
  interest += Math.random() * 0.2

  return Math.min(1, interest)
}

// ============================================================================
// DIRECTIVE CREATION
// ============================================================================

function createOverviewDirective(tick: number): CameraDirective {
  const bounds = config.worldBounds
  const centerX = (bounds.minX + bounds.maxX) / 2
  const centerY = (bounds.minY + bounds.maxY) / 2

  return {
    targetX: centerX,
    targetY: centerY,
    targetZoom: config.overviewZoom,
    mode: 'overview',
    duration: 120,  // Longer, smoother transition (was 60)
    easing: 'contemplative',  // Slower easing
    reason: 'Periodic overview',
  }
}

function createEventDirective(point: InterestPoint, tick: number): CameraDirective {
  const zoom = point.type === 'ritual' || point.type === 'gathering'
    ? config.standardZoom
    : config.closeupZoom

  return {
    targetX: point.x,
    targetY: point.y,
    targetZoom: zoom,
    mode: 'event',
    duration: 90,  // Longer transition (was 45)
    easing: 'easeInOut',
    reason: `Event: ${point.type}`,
  }
}

function createFollowDirective(
  target: { id: string; x: number; y: number },
  tick: number
): CameraDirective {
  return {
    targetX: target.x,
    targetY: target.y,
    targetZoom: config.standardZoom,
    mode: 'follow',
    duration: 100,  // Longer, smoother follow (was 60)
    easing: 'contemplative',  // Slow, cinematic
    reason: `Following Anima`,
  }
}

function createWanderDirective(tick: number): CameraDirective {
  const bounds = config.worldBounds
  // Random point within world
  const targetX = bounds.minX + Math.random() * (bounds.maxX - bounds.minX)
  const targetY = bounds.minY + Math.random() * (bounds.maxY - bounds.minY)

  return {
    targetX,
    targetY,
    targetZoom: config.standardZoom * (0.85 + Math.random() * 0.3),  // Less zoom variation
    mode: 'wander',
    duration: 180,  // Much longer wander (was 120)
    easing: 'contemplative',
    reason: 'Wandering',
  }
}

// ============================================================================
// CAMERA MOVEMENT
// ============================================================================

/**
 * Apply easing function to progress
 */
function applyEasing(progress: number, easing: EasingFunction): number {
  switch (easing) {
    case 'linear':
      return progress

    case 'easeIn':
      return progress * progress

    case 'easeOut':
      return 1 - (1 - progress) * (1 - progress)

    case 'easeInOut':
      return progress < 0.5
        ? 2 * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 2) / 2

    case 'dramatic':
      // Fast start, slow end
      return 1 - Math.pow(1 - progress, 3)

    case 'contemplative':
      // Slow throughout, slight acceleration
      return progress * progress * (3 - 2 * progress)

    default:
      return progress
  }
}

/**
 * Update camera position based on current directive
 */
function updateCameraPosition(
  animae: { id: string; x: number; y: number }[],
  tick: number
): void {
  if (!currentDirective || !directiveStartState) {
    // No directive - apply momentum
    camera.x += camera.momentum.x
    camera.y += camera.momentum.y
    camera.momentum.x *= 0.95
    camera.momentum.y *= 0.95
    return
  }

  // Progress through transition
  camera.transitionProgress = Math.min(1,
    camera.transitionProgress + (1 / currentDirective.duration)
  )

  const easedProgress = applyEasing(camera.transitionProgress, currentDirective.easing)

  // If following, update target position
  let targetX = currentDirective.targetX
  let targetY = currentDirective.targetY

  if (camera.mode === 'follow' && camera.targetId) {
    const target = animae.find(a => a.id === camera.targetId)
    if (target) {
      targetX = target.x
      targetY = target.y
    }
  }

  // Interpolate position
  camera.x = lerp(directiveStartState.x, targetX, easedProgress)
  camera.y = lerp(directiveStartState.y, targetY, easedProgress)
  camera.zoom = lerp(directiveStartState.zoom, currentDirective.targetZoom, easedProgress)

  // Apply smoothing
  camera.x = lerp(camera.x, targetX, 1 - config.smoothing)
  camera.y = lerp(camera.y, targetY, 1 - config.smoothing)

  // Transition complete
  if (camera.transitionProgress >= 1) {
    if (camera.mode !== currentDirective.mode) {
      camera.mode = currentDirective.mode
      camera.lastModeChange = tick
    }
    currentDirective = null
    directiveStartState = null
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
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
  ticksSinceOverview++

  if (!isAutoPilot) {
    // Manual control - just return current state
    return { ...camera }
  }

  // Check for new directive
  if (!currentDirective) {
    const directive = findBestTarget(animae, tick)

    if (directive) {
      currentDirective = directive
      directiveStartState = { ...camera }
      camera.transitionProgress = 0

      // If following, set target ID
      if (directive.mode === 'follow') {
        const closest = animae
          .map(a => ({
            id: a.id,
            dist: Math.hypot(a.x - directive.targetX, a.y - directive.targetY),
          }))
          .sort((a, b) => a.dist - b.dist)[0]

        camera.targetId = closest?.id || null
      } else {
        camera.targetId = null
      }
    }
  }

  // Update camera position
  updateCameraPosition(animae, tick)

  // Clamp to world bounds (with padding)
  const padding = 20
  camera.x = Math.max(config.worldBounds.minX - padding,
    Math.min(config.worldBounds.maxX + padding, camera.x))
  camera.y = Math.max(config.worldBounds.minY - padding,
    Math.min(config.worldBounds.maxY + padding, camera.y))

  return { ...camera }
}

// ============================================================================
// MANUAL CONTROL
// ============================================================================

/**
 * Manually set camera position (disables autopilot temporarily)
 */
export function setCamera(x: number, y: number, zoom?: number): void {
  camera.x = x
  camera.y = y
  if (zoom !== undefined) camera.zoom = zoom
  currentDirective = null
  directiveStartState = null
}

/**
 * Focus on a specific Anima
 */
export function focusOnAnima(animaId: string, x: number, y: number): void {
  camera.targetId = animaId
  currentDirective = {
    targetX: x,
    targetY: y,
    targetZoom: config.closeupZoom,
    mode: 'follow',
    duration: 30,
    easing: 'easeOut',
    reason: 'Manual focus',
  }
  directiveStartState = { ...camera }
  camera.transitionProgress = 0
}

/**
 * Force overview mode
 */
export function forceOverview(): void {
  const directive = createOverviewDirective(0)
  currentDirective = directive
  directiveStartState = { ...camera }
  camera.transitionProgress = 0
  ticksSinceOverview = 0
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

export function getCurrentDirective(): CameraDirective | null {
  return currentDirective ? { ...currentDirective } : null
}

// ============================================================================
// RESET
// ============================================================================

export function resetCamera(): void {
  camera = {
    x: 0,
    y: 0,
    zoom: 1,
    mode: 'overview',
    targetId: null,
    transitionProgress: 1,
    lastModeChange: 0,
    momentum: { x: 0, y: 0 },
  }
  interestPoints = []
  currentDirective = null
  directiveStartState = null
  ticksSinceOverview = 0
  isAutoPilot = true
}
