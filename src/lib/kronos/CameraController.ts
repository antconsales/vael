/**
 * KRONOS - Camera Controller
 *
 * Controls the virtual camera that observes the VAEL universe.
 * Smooth transitions, tracking, zooming, and cinematic movements.
 */

import { Vector2D, AnimaId, Anima, World } from '../types'
import { CameraState, CameraMode, KronosEvent } from './types'

// ============================================================================
// CONSTANTS
// ============================================================================

const CAMERA_DEFAULTS = {
  MIN_ZOOM: 0.3,        // Maximum zoom out (see more)
  MAX_ZOOM: 5.0,        // Maximum zoom in (close-up)
  DEFAULT_ZOOM: 1.0,    // Normal view
  SMOOTH_FACTOR: 0.08,  // How smooth the camera movement is (0-1)
  EVENT_ZOOM: 2.0,      // Zoom level for events
  TRACKING_ZOOM: 1.5,   // Zoom level when tracking
  DRAMATIC_ZOOM: 3.0,   // Close-up dramatic shots
  OVERVIEW_ZOOM: 0.5,   // Wide shot

  // Timing
  MODE_DURATION: {
    overview: 300,      // 5 seconds at 60fps
    tracking: 600,      // 10 seconds
    event: 240,         // 4 seconds
    exploration: 480,   // 8 seconds
    dramatic: 180,      // 3 seconds
    comparison: 360,    // 6 seconds
  },

  // Distances
  TRACK_PADDING: 30,    // Extra space around tracked subject
  PAN_SPEED: 0.5,       // Exploration pan speed
}

// ============================================================================
// CAMERA CONTROLLER CLASS
// ============================================================================

export class CameraController {
  private state: CameraState
  private worldWidth: number
  private worldHeight: number

  constructor(worldWidth: number, worldHeight: number) {
    this.worldWidth = worldWidth
    this.worldHeight = worldHeight

    this.state = {
      position: { x: worldWidth / 2, y: worldHeight / 2 },
      zoom: CAMERA_DEFAULTS.DEFAULT_ZOOM,
      targetPosition: { x: worldWidth / 2, y: worldHeight / 2 },
      targetZoom: CAMERA_DEFAULTS.DEFAULT_ZOOM,
      trackingAnimaId: null,
      mode: 'overview',
      modeTime: 0,
    }
  }

  /**
   * Get current camera state.
   */
  getState(): CameraState {
    return { ...this.state }
  }

  /**
   * Update camera position smoothly towards target.
   */
  update(world: World): void {
    // Smooth movement towards target
    this.state.position.x += (this.state.targetPosition.x - this.state.position.x) * CAMERA_DEFAULTS.SMOOTH_FACTOR
    this.state.position.y += (this.state.targetPosition.y - this.state.position.y) * CAMERA_DEFAULTS.SMOOTH_FACTOR
    this.state.zoom += (this.state.targetZoom - this.state.zoom) * CAMERA_DEFAULTS.SMOOTH_FACTOR

    // Clamp zoom
    this.state.zoom = Math.max(CAMERA_DEFAULTS.MIN_ZOOM, Math.min(CAMERA_DEFAULTS.MAX_ZOOM, this.state.zoom))

    // Update tracking if following an Anima
    if (this.state.trackingAnimaId) {
      const anima = world.animae.find(a => a.id === this.state.trackingAnimaId)
      if (anima) {
        this.state.targetPosition = { ...anima.position }
      } else {
        // Anima no longer exists, switch to overview
        this.switchMode('overview')
      }
    }

    // Increment mode time
    this.state.modeTime++

    // Handle exploration mode
    if (this.state.mode === 'exploration') {
      this.updateExploration()
    }

    // Clamp position to world bounds
    this.clampToWorld()
  }

  /**
   * Focus on a specific event.
   */
  focusOnEvent(event: KronosEvent): void {
    this.state.trackingAnimaId = null
    this.state.targetPosition = { ...event.location }

    // Determine zoom based on event type
    if (event.importance >= 80) {
      this.state.targetZoom = CAMERA_DEFAULTS.DRAMATIC_ZOOM
      this.switchMode('dramatic')
    } else {
      this.state.targetZoom = CAMERA_DEFAULTS.EVENT_ZOOM
      this.switchMode('event')
    }
  }

  /**
   * Start tracking an Anima.
   */
  trackAnima(animaId: AnimaId, anima: Anima): void {
    this.state.trackingAnimaId = animaId
    this.state.targetPosition = { ...anima.position }
    this.state.targetZoom = CAMERA_DEFAULTS.TRACKING_ZOOM
    this.switchMode('tracking')
  }

  /**
   * Stop tracking and switch to overview.
   */
  stopTracking(): void {
    this.state.trackingAnimaId = null
    this.switchMode('overview')
  }

  /**
   * Switch to overview mode (see entire world).
   */
  showOverview(): void {
    this.state.trackingAnimaId = null
    this.state.targetPosition = { x: this.worldWidth / 2, y: this.worldHeight / 2 }
    this.state.targetZoom = CAMERA_DEFAULTS.OVERVIEW_ZOOM
    this.switchMode('overview')
  }

  /**
   * Start exploration mode (slow pan around world).
   */
  startExploration(): void {
    this.state.trackingAnimaId = null
    this.state.targetZoom = CAMERA_DEFAULTS.DEFAULT_ZOOM
    this.switchMode('exploration')
  }

  /**
   * Dramatic close-up on specific position.
   */
  dramaticShot(position: Vector2D): void {
    this.state.trackingAnimaId = null
    this.state.targetPosition = { ...position }
    this.state.targetZoom = CAMERA_DEFAULTS.DRAMATIC_ZOOM
    this.switchMode('dramatic')
  }

  /**
   * Check if camera should switch modes based on timing.
   */
  shouldSwitchMode(): boolean {
    const maxDuration = CAMERA_DEFAULTS.MODE_DURATION[this.state.mode]
    return this.state.modeTime >= maxDuration
  }

  /**
   * Get current mode duration progress (0-1).
   */
  getModeProgress(): number {
    const maxDuration = CAMERA_DEFAULTS.MODE_DURATION[this.state.mode]
    return Math.min(1, this.state.modeTime / maxDuration)
  }

  /**
   * Manually set zoom level.
   */
  setZoom(zoom: number): void {
    this.state.targetZoom = Math.max(CAMERA_DEFAULTS.MIN_ZOOM, Math.min(CAMERA_DEFAULTS.MAX_ZOOM, zoom))
  }

  /**
   * Get viewport bounds based on current zoom.
   */
  getViewportBounds(viewportWidth: number, viewportHeight: number): {
    left: number
    right: number
    top: number
    bottom: number
    width: number
    height: number
  } {
    const width = viewportWidth / this.state.zoom
    const height = viewportHeight / this.state.zoom

    return {
      left: this.state.position.x - width / 2,
      right: this.state.position.x + width / 2,
      top: this.state.position.y - height / 2,
      bottom: this.state.position.y + height / 2,
      width,
      height,
    }
  }

  /**
   * Check if a position is visible in current viewport.
   */
  isVisible(position: Vector2D, viewportWidth: number, viewportHeight: number): boolean {
    const bounds = this.getViewportBounds(viewportWidth, viewportHeight)
    return (
      position.x >= bounds.left &&
      position.x <= bounds.right &&
      position.y >= bounds.top &&
      position.y <= bounds.bottom
    )
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private switchMode(mode: CameraMode): void {
    this.state.mode = mode
    this.state.modeTime = 0
  }

  private updateExploration(): void {
    // Slow pan in a pattern
    const time = this.state.modeTime * 0.01
    const radius = Math.min(this.worldWidth, this.worldHeight) * 0.3

    this.state.targetPosition = {
      x: this.worldWidth / 2 + Math.sin(time) * radius,
      y: this.worldHeight / 2 + Math.cos(time * 0.7) * radius * 0.5,
    }
  }

  private clampToWorld(): void {
    const padding = 50
    this.state.position.x = Math.max(padding, Math.min(this.worldWidth - padding, this.state.position.x))
    this.state.position.y = Math.max(padding, Math.min(this.worldHeight - padding, this.state.position.y))
    this.state.targetPosition.x = Math.max(padding, Math.min(this.worldWidth - padding, this.state.targetPosition.x))
    this.state.targetPosition.y = Math.max(padding, Math.min(this.worldHeight - padding, this.state.targetPosition.y))
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createCameraController(worldWidth: number, worldHeight: number): CameraController {
  return new CameraController(worldWidth, worldHeight)
}
