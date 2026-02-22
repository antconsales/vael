'use client'

/**
 * VAEL - World Canvas
 *
 * Visualizza il mondo VAEL usando Canvas 2D.
 * Le Animae sono rappresentate come punti luminosi colorati.
 * Usa interpolazione per movimenti fluidi.
 *
 * Le zone sono EMERGENTI: si formano dove le Animae si raggruppano
 * e creano pattern comportamentali.
 *
 * INTEGRATIONS:
 * - VisualSignature: Enhanced Anima rendering with glow, pulse, orbits
 * - EnvironmentEffects: Currents, energy fields, waves
 * - CosmicEvents: Eclipse, aurora, nebula, star shower
 */

import { useRef, useEffect, useCallback, useMemo, useState } from 'react'
import { AnimaSnapshot, AnimaMorphology, AnimaAppendage, AnimaBody, Island, WorldBounds, ResourceSnapshot, WeatherSnapshot } from '@/hooks/useVael'
import { LayerVisibility, getResourceCategory, RESOURCE_CATEGORIES } from './MapLegend'
import dynamic from 'next/dynamic'

// WebGL Canvas - lazy loaded, client-only
const WebGLCanvas = dynamic(() => import('./WebGLCanvas'), { ssr: false })

// Visual Systems
import {
  EnvironmentState,
  Current,
  EnergyField,
  Wave,
  createEnvironmentState,
  updateEnvironment,
  getCurrentRenderData,
} from '@/lib/visual/EnvironmentEffects'

import {
  CosmicEventManager,
  CosmicEvent,
  createCosmicEventManager,
  updateCosmicEvents,
  getEventRenderInstructions,
  RenderInstruction,
} from '@/lib/visual/CosmicEvents'

import {
  generateVisualSignature,
  calculatePulseValue,
  calculateOrbitPositions,
  hslToString,
  VisualSignature,
} from '@/lib/visual/VisualSignature'

// Pseudo-3D System
import {
  calculatePerspectiveScale,
  calculateFogFactor,
  DEFAULT_PSEUDO3D_CONFIG,
} from '@/lib/visual/Pseudo3D'

// Smart Camera AI
import {
  SmartCameraAI,
  createSmartCameraAI,
  calculateAnimaInterest,
} from '@/lib/kronos/SmartCameraAI'

// Camera Directors
import { CameraShot, CameraDirectorAI, createCameraDirectorAI } from '@/lib/kronos/CameraDirectorAI'
import {
  FunctionGemmaCameraDirector,
  createFunctionGemmaCameraDirector,
} from '@/lib/kronos/FunctionGemmaCameraDirector'
import type { CameraDirectorBackend } from '@/hooks/useSmartCamera'

// LLM Context Builder
import { buildLLMContext, LLMWorldContext, WorldMood } from '@/lib/kronos/LLMBridge'

// ============================================================================
// CONSTANTS
// ============================================================================

import { WORLD } from '@/lib/engine/constants'

const WORLD_WIDTH = WORLD.WIDTH
const WORLD_HEIGHT = WORLD.HEIGHT
const LERP_SPEED = 0.08 // Velocità interpolazione - più lento = più fluido

// Soglia per rilevare wrap-around (se la differenza è > metà mondo, è un wrap)
const WRAP_THRESHOLD_X = WORLD_WIDTH / 2
const WRAP_THRESHOLD_Y = WORLD_HEIGHT / 2

// Emergent zone detection
const DENSITY_GRID_SIZE = 8 // Dimensione celle griglia densità
const DENSITY_DECAY = 0.98 // Quanto velocemente decade la densità (più vicino a 1 = più lento)
const CLUSTER_THRESHOLD = 0.3 // Soglia per considerare un'area un cluster

// WebGL auto-switch threshold
// When Animae count exceeds this, switch to GPU-accelerated WebGL renderer
const WEBGL_THRESHOLD = 200

// Camera / Zoom constants - INFINITE UNIVERSE
// Lower MIN_ZOOM allows viewing more of the cosmos
const MIN_ZOOM = 0.15
const MAX_ZOOM = 8
const ZOOM_SPEED = 0.001
const PAN_SPEED = 1

// 3D Rotation constants
const MAX_TILT = 60      // Max rotation on X axis (pitch) in degrees
const MAX_ORBIT = 45     // Max rotation on Y axis (yaw) in degrees
const ROTATION_SPEED = 0.3  // Sensitivity of rotation
const CAMERA_DISTANCE = 150 // Virtual camera distance for perspective

// Ease-in-out cubic for smooth camera transitions
// t: progress 0-1, returns eased value 0-1
function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

// Camera rotation transition duration in ms
const ROTATION_TRANSITION_MS = 2400

// Shot type display labels
const SHOT_TYPE_LABELS: Record<string, { label: string; icon: string }> = {
  panoramic: { label: 'Panoramic', icon: '🌅' },
  aerial: { label: 'Aerial', icon: '🦅' },
  tracking: { label: 'Tracking', icon: '🎯' },
  group: { label: 'Group', icon: '👥' },
  close_up: { label: 'Close-Up', icon: '🔍' },
  wander: { label: 'Wander', icon: '🌀' },
  sweeping: { label: 'Sweeping', icon: '🎬' },
}

/** Info about the current camera shot, exposed for HUD overlay */
interface ShotHUDInfo {
  type: string
  reason: string
  duration: number
  startedAt: number // timestamp ms
}

// ============================================================================
// TRUE 3D PROJECTION
// ============================================================================

interface Point3D {
  x: number
  y: number
  z: number
}

interface ProjectedPoint {
  x: number
  y: number
  scale: number  // Scale factor based on distance
  visible: boolean  // Whether point is in front of camera
}

/**
 * Projects a 3D point to 2D screen coordinates based on camera rotation.
 * Uses proper perspective projection with tilt (X rotation) and orbit (Y rotation).
 */
function project3D(
  worldX: number,
  worldY: number,
  worldZ: number,
  tiltDeg: number,
  orbitDeg: number,
  centerX: number,
  centerY: number,
  screenScale: number = 1
): ProjectedPoint {
  // Convert degrees to radians
  const tiltRad = (tiltDeg * Math.PI) / 180
  const orbitRad = (orbitDeg * Math.PI) / 180

  // Translate point relative to center (world coordinates)
  let x = (worldX - centerX) * screenScale
  let y = (worldY - centerY) * screenScale
  let z = worldZ * screenScale * 0.5 // Scale Z for visual depth

  // Rotate around Y axis (orbit/yaw)
  const cosOrbit = Math.cos(orbitRad)
  const sinOrbit = Math.sin(orbitRad)
  const x1 = x * cosOrbit - z * sinOrbit
  const z1 = x * sinOrbit + z * cosOrbit

  // Rotate around X axis (tilt/pitch)
  const cosTilt = Math.cos(tiltRad)
  const sinTilt = Math.sin(tiltRad)
  const y1 = y * cosTilt - z1 * sinTilt
  const z2 = y * sinTilt + z1 * cosTilt

  // Perspective projection
  const perspectiveDistance = CAMERA_DISTANCE * screenScale
  const distance = perspectiveDistance + z2
  const visible = distance > 10

  if (!visible) {
    return { x: 0, y: 0, scale: 0, visible: false }
  }

  const scale = perspectiveDistance / distance
  const projectedX = centerX * screenScale + x1 * scale
  const projectedY = centerY * screenScale + y1 * scale

  return {
    x: projectedX,
    y: projectedY,
    scale: Math.max(0.2, Math.min(2.5, scale)), // Clamp scale
    visible: true,
  }
}

// ============================================================================
// INTERPOLATION STATE
// ============================================================================

interface InterpolatedAnima extends AnimaSnapshot {
  displayX: number
  displayY: number
  targetX: number
  targetY: number
  // Fluid physics state
  wigglePhase: number          // Fase ondulazione organica
  pulsePhase: number           // Fase pulsazione
  rotation: number             // Rotazione (direzione movimento)
  movementStyle: 'swim' | 'fly' | 'walk' | 'float' | 'root'
  velocityX: number            // Velocità per calcolo wiggle
  velocityY: number
}

// Emergent zone (cluster rilevato)
interface EmergentZone {
  x: number
  y: number
  radius: number
  intensity: number // 0-1, quanto è "forte" il cluster
  hue: number // Colore medio delle Animae nel cluster
  dominantState: string // Stato dominante delle Animae
}

// Cycle light levels
const CYCLE_BRIGHTNESS = {
  dawn: 0.7,
  day: 1.0,
  dusk: 0.6,
  night: 0.3,
}

// ============================================================================
// FLUID PHYSICS HELPERS
// ============================================================================

/** Determina stile di movimento basato sulle appendici */
function determineMovementStyle(body?: AnimaBody): InterpolatedAnima['movementStyle'] {
  if (!body?.appendages) return 'float'
  const types = body.appendages.map(a => a.type)

  // Radici = immobile
  if (types.includes('root')) {
    const rootApp = body.appendages.find(a => a.type === 'root')
    if (rootApp && rootApp.development > 0.5) return 'root'
  }
  // Ali = volo
  if (types.some(t => ['wing', 'membrane', 'jet'].includes(t))) return 'fly'
  // Pinne/cilia = nuoto
  if (types.some(t => ['fin', 'cilia', 'paddle', 'tentacle'].includes(t))) return 'swim'
  // Zampe = cammino
  if (types.some(t => ['leg', 'pseudopod'].includes(t))) return 'walk'

  return 'float'
}

/** Calcola wiggle organico basato su stile di movimento e velocità */
function calculateOrganicWiggle(
  style: InterpolatedAnima['movementStyle'],
  phase: number,
  speed: number,
  tick: number
): { x: number; y: number } {
  const speedFactor = Math.min(1, speed * 3) // Più veloce = più wiggle
  const WIGGLE_AMP = 0.4
  const t = phase + tick * 0.08

  switch (style) {
    case 'swim':
      // Movimento pesce: ondulazione sinusoidale laterale
      return {
        x: Math.sin(t * 2.5) * WIGGLE_AMP * speedFactor,
        y: Math.sin(t * 1.2) * WIGGLE_AMP * 0.4 * speedFactor,
      }
    case 'fly':
      // Movimento insetto: irregolare e rapido
      return {
        x: Math.sin(t * 4) * WIGGLE_AMP * 0.6 * speedFactor,
        y: Math.sin(t * 2.8) * WIGGLE_AMP * 0.9 * speedFactor,
      }
    case 'walk':
      // Movimento camminata: bobbing verticale
      return {
        x: Math.sin(t * 3) * WIGGLE_AMP * 0.15 * speedFactor,
        y: Math.abs(Math.sin(t * 5)) * WIGGLE_AMP * 0.5 * speedFactor,
      }
    case 'float':
      // Movimento fluttuante: lento e fluido
      return {
        x: Math.sin(t * 0.7) * WIGGLE_AMP * 0.4,
        y: Math.cos(t * 0.5) * WIGGLE_AMP * 0.4,
      }
    case 'root':
      // Movimento pianta: leggera oscillazione
      return {
        x: Math.sin(t * 0.3) * WIGGLE_AMP * 0.15,
        y: 0,
      }
  }
}

/** Calcola pulsazione organica */
function calculateOrganicPulse(phase: number, tick: number): number {
  const t = phase + tick * 0.03
  return 1 + Math.sin(t) * 0.12 // Scala tra 0.88 e 1.12
}

// ============================================================================
// COMPONENT
// ============================================================================

/** Anima context menu action type */
export type AnimaContextAction = 'focus' | 'details' | 'gift' | 'communicate'

interface WorldCanvasProps {
  animae: AnimaSnapshot[]
  islands?: Island[]
  bounds?: WorldBounds
  resources?: ResourceSnapshot[]
  weather?: WeatherSnapshot[]
  cycle: 'dawn' | 'day' | 'dusk' | 'night'
  selectedAnimaId: string | null
  onAnimaClick: (anima: AnimaSnapshot) => void
  /** Callback for context menu actions on an Anima */
  onAnimaContextAction?: (anima: AnimaSnapshot, action: AnimaContextAction) => void
  /** Visibilità dei layer - se undefined, mostra tutto */
  layerVisibility?: LayerVisibility
  /** Abilita camera AI automatica che segue eventi interessanti */
  smartCameraEnabled?: boolean
  /** Backend per il camera director: 'smart' (rule-based only), 'functiongemma' (offline AI), 'gemini' (cloud API) */
  cameraBackend?: CameraDirectorBackend
  /** Abilita effetti pseudo-3D (ombre, depth, fog) */
  pseudo3DEnabled?: boolean
  /** Tick corrente per SmartCamera */
  currentTick?: number
  /** Override zoom level from parent (for stream mode zoom out) */
  zoomOverride?: number
  /** Override camera position from parent (world coordinates) - disables internal SmartCamera pan */
  cameraPositionOverride?: { x: number; y: number }
  /** Callback per eventi cosmici (aurora, eclipse, etc.) */
  onCosmicEvent?: (eventType: string, duration: number) => void
  /** Callback for camera director status updates (FunctionGemma connection, latency, etc.) */
  onCameraStatus?: (status: CameraDirectorStatus) => void
  /** Callback when camera shot changes (for history trail) */
  onCameraShot?: (shot: CameraShot) => void
  /** Callback when user scrolls past MAX_ZOOM with selected Anima (triggers deep zoom) */
  onDeepZoomEnter?: (animaId: string) => void
}

/** Status info reported by the camera director */
export interface CameraDirectorStatus {
  /** Whether the AI engine is connected and ready */
  online: boolean
  /** Whether the model is loaded in the backend */
  modelLoaded: boolean
  /** Backend type: 'ollama' | 'smart' | 'gemini' */
  backend: string
  /** Average latency in ms (0 if no calls yet) */
  latencyMs: number
  /** Number of AI-driven calls vs rule-based fallback */
  aiCalls: number
  fallbackCalls: number
}

// Default bounds per compatibilità
const DEFAULT_BOUNDS: WorldBounds = {
  minX: 0,
  minY: 0,
  maxX: WORLD_WIDTH,
  maxY: WORLD_HEIGHT,
}

// Default layer visibility - mostra tutto
const DEFAULT_LAYER_VISIBILITY: LayerVisibility = {
  // Core layers
  animae: true,
  resourcesOrganic: true,
  resourcesInorganic: true,
  resourcesAlien: true,
  weather: true,
  // Advanced layers (PR #6) - off by default for performance
  cognition: false,
  culture: false,
  narrative: true,  // narrative highlights enabled by default
}

export default function WorldCanvas({
  animae,
  islands = [],
  bounds = DEFAULT_BOUNDS,
  resources = [],
  weather = [],
  cycle,
  selectedAnimaId,
  onAnimaClick,
  onAnimaContextAction,
  layerVisibility = DEFAULT_LAYER_VISIBILITY,
  smartCameraEnabled = false,
  cameraBackend = 'functiongemma',
  pseudo3DEnabled = true,
  currentTick = 0,
  zoomOverride,
  cameraPositionOverride,
  onCosmicEvent,
  onCameraStatus,
  onCameraShot,
  onDeepZoomEnter,
}: WorldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number | null>(null)
  const timeRef = useRef(0)
  const tickRef = useRef(0)
  const interpolatedAnimaeRef = useRef<Map<string, InterpolatedAnima>>(new Map())

  // Visual system refs
  const environmentRef = useRef<EnvironmentState>(createEnvironmentState(WORLD_WIDTH, WORLD_HEIGHT))
  const cosmicManagerRef = useRef<CosmicEventManager>(createCosmicEventManager())
  const visualSignaturesRef = useRef<Map<string, VisualSignature>>(new Map())
  const triggeredCosmicEventsRef = useRef<Set<string>>(new Set())  // Track events that already triggered sound

  // Smart Camera AI ref
  const smartCameraRef = useRef<SmartCameraAI | null>(null)

  // Camera Director ref (FunctionGemma offline, Gemini cloud, or smart-only)
  const cameraDirectorRef = useRef<FunctionGemmaCameraDirector | CameraDirectorAI | null>(null)
  const currentShotRef = useRef<CameraShot | null>(null)
  const activeCameraBackendRef = useRef<CameraDirectorBackend | null>(null)

  // WebGL renderer: auto-switch when population exceeds threshold
  const [useWebGL, setUseWebGL] = useState(false)
  const [webGLFailed, setWebGLFailed] = useState(false)
  const webGLCheckRef = useRef(0) // debounce threshold checks

  // Context menu state for Anima quick-actions
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    anima: AnimaSnapshot
  } | null>(null)
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Auto-switch to WebGL when Animae count exceeds threshold
  useEffect(() => {
    // Debounce: only check every 30 frames to avoid rapid toggling
    webGLCheckRef.current++
    if (webGLCheckRef.current % 30 !== 0) return

    const count = animae.length
    const shouldUseWebGL = count > WEBGL_THRESHOLD && !webGLFailed

    if (shouldUseWebGL !== useWebGL) {
      setUseWebGL(shouldUseWebGL)
      if (shouldUseWebGL) {
        console.log(`[WorldCanvas] Switching to WebGL renderer (${count} Animae > ${WEBGL_THRESHOLD} threshold)`)
      } else {
        console.log(`[WorldCanvas] Switching to Canvas 2D renderer (${count} Animae <= ${WEBGL_THRESHOLD} threshold)`)
      }
    }
  }, [animae.length, webGLFailed, useWebGL])

  // Initialize Smart Camera
  useEffect(() => {
    if (smartCameraEnabled && !smartCameraRef.current) {
      smartCameraRef.current = createSmartCameraAI(WORLD_WIDTH, WORLD_HEIGHT)
    }
  }, [smartCameraEnabled])

  // Initialize Camera Director based on selected backend
  useEffect(() => {
    if (!smartCameraEnabled) return
    // Re-create director when backend changes
    if (activeCameraBackendRef.current === cameraBackend && cameraDirectorRef.current) return

    if (cameraBackend === 'functiongemma') {
      cameraDirectorRef.current = createFunctionGemmaCameraDirector({
        fallbackMode: true,
        debug: process.env.NODE_ENV === 'development',
        engineConfig: {
          backend: 'ollama',
          ollamaUrl: process.env.NEXT_PUBLIC_FUNCTIONGEMMA_URL || 'http://localhost:11434',
          ollamaModel: process.env.NEXT_PUBLIC_FUNCTIONGEMMA_MODEL || 'functiongemma',
        },
      })
      console.log('[WorldCanvas] FunctionGemma Camera Director initialized (offline)')
    } else if (cameraBackend === 'gemini') {
      const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY
      if (apiKey) {
        cameraDirectorRef.current = createCameraDirectorAI({
          apiKey,
          fallbackMode: true,
        })
        console.log('[WorldCanvas] Gemini Camera Director initialized (cloud)')
      } else {
        // No API key — fall back to FunctionGemma
        cameraDirectorRef.current = createFunctionGemmaCameraDirector({ fallbackMode: true })
        console.warn('[WorldCanvas] Gemini API key missing, falling back to FunctionGemma')
      }
    } else {
      // 'smart' mode — rule-based only, no LLM director
      cameraDirectorRef.current = null
      console.log('[WorldCanvas] Smart Camera only (no LLM director)')
    }
    activeCameraBackendRef.current = cameraBackend
  }, [smartCameraEnabled, cameraBackend])

  // Report camera director status periodically
  useEffect(() => {
    if (!onCameraStatus) return

    const reportStatus = () => {
      const director = cameraDirectorRef.current
      if (!director || !('getStats' in director)) {
        onCameraStatus({
          online: false,
          modelLoaded: false,
          backend: cameraBackend === 'smart' ? 'smart' : cameraBackend,
          latencyMs: 0,
          aiCalls: 0,
          fallbackCalls: 0,
        })
        return
      }

      const stats = (director as FunctionGemmaCameraDirector).getStats()
      const engineStatus = stats.engineStatus

      onCameraStatus({
        online: engineStatus?.ready ?? false,
        modelLoaded: engineStatus?.modelLoaded ?? false,
        backend: engineStatus?.backend ?? cameraBackend,
        latencyMs: engineStatus?.lastCallMs ?? 0,
        aiCalls: stats.functionGemmaCalls,
        fallbackCalls: stats.fallbackCalls,
      })
    }

    // Initial report after a short delay (engine init is async)
    const initialTimeout = setTimeout(reportStatus, 2000)
    const interval = setInterval(reportStatus, 5000)

    return () => {
      clearTimeout(initialTimeout)
      clearInterval(interval)
    }
  }, [onCameraStatus, cameraBackend])

  // Camera state for infinite world navigation
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)

  // Apply zoom override from parent (for stream mode zoom out)
  useEffect(() => {
    if (zoomOverride !== undefined) {
      setZoom(zoomOverride)
    }
  }, [zoomOverride])

  // Store camera position override target for animation loop
  const cameraPositionTargetRef = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    cameraPositionTargetRef.current = cameraPositionOverride || null
  }, [cameraPositionOverride])

  // 3D Rotation state (degrees)
  const [tilt, setTilt] = useState(0)   // X-axis rotation (pitch - look up/down)
  const [orbit, setOrbit] = useState(0) // Y-axis rotation (yaw - look left/right)

  // Smooth rotation targets (for lerp)
  const [targetTilt, setTargetTilt] = useState(0)
  const [targetOrbit, setTargetOrbit] = useState(0)

  // Refs per accesso dal loop di animazione senza trigger re-render
  const targetTiltRef = useRef(0)
  const targetOrbitRef = useRef(0)

  // Eased rotation transition tracking
  const rotationTransitionRef = useRef({
    startTilt: 0,
    startOrbit: 0,
    endTilt: 0,
    endOrbit: 0,
    startTime: 0,
    duration: ROTATION_TRANSITION_MS,
  })

  // Camera ref for animation loop access
  const cameraRef = useRef({ zoom: 1, panX: 0, panY: 0, tilt: 0, orbit: 0 })

  // Shot HUD overlay state (updated when shot changes, not every frame)
  const [shotHUD, setShotHUD] = useState<ShotHUDInfo | null>(null)
  const [shotHUDVisible, setShotHUDVisible] = useState(false)
  const lastShotTypeRef = useRef<string | null>(null)
  const shotHUDTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Cinematic letterbox mode — triggered during dramatic shots
  const [letterboxActive, setLetterboxActive] = useState(false)
  const letterboxTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const DRAMATIC_SHOT_TYPES = useMemo(() => new Set(['sweeping', 'aerial', 'panoramic']), [])

  // Drag state for panning
  const isDraggingRef = useRef(false)
  const lastMousePosRef = useRef({ x: 0, y: 0 })

  // 3D Rotation state
  const isRotatingRef = useRef(false)  // True when user is rotating (shift+drag or right-click)
  const lastTouchDistRef = useRef(0)   // For pinch-to-zoom
  const lastTouchAngleRef = useRef(0)  // For two-finger rotation

  // Calcola dimensioni mondo dinamiche dai bounds
  const worldDimensions = useMemo(() => {
    const worldWidth = bounds.maxX - bounds.minX
    const worldHeight = bounds.maxY - bounds.minY
    return {
      width: Math.max(WORLD_WIDTH, worldWidth),
      height: Math.max(WORLD_HEIGHT, worldHeight),
      offsetX: bounds.minX,
      offsetY: bounds.minY,
    }
  }, [bounds])

  // Griglia densità per zone emergenti
  const gridCols = Math.ceil(WORLD_WIDTH / DENSITY_GRID_SIZE)
  const gridRows = Math.ceil(WORLD_HEIGHT / DENSITY_GRID_SIZE)
  const densityGridRef = useRef<number[][]>(
    Array(gridRows).fill(null).map(() => Array(gridCols).fill(0))
  )
  const hueGridRef = useRef<number[][]>(
    Array(gridRows).fill(null).map(() => Array(gridCols).fill(0))
  )
  const stateGridRef = useRef<Map<string, number>[][]>(
    Array(gridRows).fill(null).map(() => Array(gridCols).fill(null).map(() => new Map()))
  )

  // Aggiorna le posizioni target quando arrivano nuovi dati
  useEffect(() => {
    const currentMap = interpolatedAnimaeRef.current
    const newIds = new Set(animae.map(a => a.id))

    // Rimuovi Animae che non esistono più
    for (const id of currentMap.keys()) {
      if (!newIds.has(id)) {
        currentMap.delete(id)
      }
    }

    // Aggiorna o aggiungi Animae
    for (const anima of animae) {
      const existing = currentMap.get(anima.id)
      if (existing) {
        // Aggiorna target, mantieni display position per interpolazione
        existing.targetX = anima.position.x
        existing.targetY = anima.position.y
        // Aggiorna altri dati
        existing.energy = anima.energy
        existing.state = anima.state
        existing.emotion = anima.emotion
        existing.size = anima.size
        existing.hue = anima.hue
        existing.morphology = anima.morphology
        existing.body = anima.body
        // Use real altitude (position.z) for 3D projection; fallback to legacy depth
        existing.depth = anima.position?.z ?? anima.depth ?? 0
        // Aggiorna stile movimento quando il corpo evolve
        existing.movementStyle = determineMovementStyle(anima.body)
      } else {
        // Nuova Anima: inizia dalla posizione reale con stato fluido
        currentMap.set(anima.id, {
          ...anima,
          displayX: anima.position.x,
          displayY: anima.position.y,
          targetX: anima.position.x,
          targetY: anima.position.y,
          // Fluid physics state - inizializzato casualmente per variazione
          wigglePhase: Math.random() * Math.PI * 2,
          pulsePhase: Math.random() * Math.PI * 2,
          rotation: Math.random() * Math.PI * 2,
          movementStyle: determineMovementStyle(anima.body),
          velocityX: 0,
          velocityY: 0,
          depth: anima.position?.z ?? anima.depth ?? 0,
        })
      }
    }
  }, [animae])

  // Sync camera ref with state for animation loop access
  useEffect(() => {
    cameraRef.current = { zoom, panX, panY, tilt, orbit }
  }, [zoom, panX, panY, tilt, orbit])

  // Sync target rotation refs and start eased transition when target changes
  useEffect(() => {
    const rt = rotationTransitionRef.current
    // Capture current actual tilt/orbit as start point for new transition
    rt.startTilt = targetTiltRef.current !== targetTilt ? tilt : rt.startTilt
    rt.startOrbit = targetOrbitRef.current !== targetOrbit ? orbit : rt.startOrbit
    rt.endTilt = targetTilt
    rt.endOrbit = targetOrbit
    rt.startTime = performance.now()

    targetTiltRef.current = targetTilt
    targetOrbitRef.current = targetOrbit
  }, [targetTilt, targetOrbit])

  // Smooth rotation interpolation with ease-in-out cubic
  useEffect(() => {
    const interval = setInterval(() => {
      const rt = rotationTransitionRef.current
      const elapsed = performance.now() - rt.startTime
      const progress = Math.min(elapsed / rt.duration, 1)
      const eased = easeInOutCubic(progress)

      const newTilt = rt.startTilt + (rt.endTilt - rt.startTilt) * eased
      const newOrbit = rt.startOrbit + (rt.endOrbit - rt.startOrbit) * eased

      setTilt(newTilt)
      setOrbit(newOrbit)
    }, 16) // ~60fps

    return () => clearInterval(interval)
  }, []) // Empty deps - l'interval vive per sempre e legge dai refs

  // Smart Camera AI - LLM CAMERA DIRECTOR
  // Uses Gemini to make intelligent, story-driven camera decisions
  // Il FunctionGemmaCameraDirector ha già il suo throttling interno
  // NOTE: Skip pan updates when cameraPositionOverride is provided (external camera control)
  const skipInternalPan = !!cameraPositionOverride
  useEffect(() => {
    if (!smartCameraEnabled) return

    const animaeArray = Array.from(interpolatedAnimaeRef.current.values())
    const population = animaeArray.length
    const canvas = canvasRef.current
    if (!canvas) return

    // If external camera position override is present, use that instead of internal logic
    if (skipInternalPan && cameraPositionTargetRef.current) {
      const target = cameraPositionTargetRef.current
      const worldW = worldDimensions.width
      const worldH = worldDimensions.height

      // Convert world coordinates to screen pixel position
      // The target should appear at center of screen
      const scaleX = canvas.width / worldW
      const scaleY = canvas.height / worldH

      // Where the target would be drawn in screen pixels (before zoom/pan)
      const targetScreenX = (target.x - worldDimensions.offsetX) * scaleX
      const targetScreenY = (target.y - worldDimensions.offsetY) * scaleY

      // Canvas center
      const centerX = canvas.width / 2
      const centerY = canvas.height / 2

      // Canvas transform: translate(center) -> scale(zoom) -> translate(-center + pan)
      // A point at screenX ends up at: (screenX - center + panX) * zoom + center
      // For target to appear at center: (targetScreenX - center + panX) * zoom + center = center
      // Solving: panX = center - targetScreenX (panX NOT affected by zoom)
      const targetPanX = centerX - targetScreenX
      const targetPanY = centerY - targetScreenY

      // Debug log every 120 ticks (~2 seconds)
      if (currentTick % 120 === 0) {
        console.log('[WorldCanvas CameraOverride]', {
          targetWorld: { x: target.x.toFixed(1), y: target.y.toFixed(1) },
          targetScreen: { x: targetScreenX.toFixed(0), y: targetScreenY.toFixed(0) },
          targetPan: { x: targetPanX.toFixed(0), y: targetPanY.toFixed(0) },
          worldDim: { w: worldW.toFixed(0), h: worldH.toFixed(0), offX: worldDimensions.offsetX.toFixed(0), offY: worldDimensions.offsetY.toFixed(0) },
        })
      }

      // Smooth lerp for cinematic camera movement
      const lerpSpeed = 0.08  // Good balance of smooth and responsive
      setPanX(current => current + (targetPanX - current) * lerpSpeed)
      setPanY(current => current + (targetPanY - current) * lerpSpeed)

      // Keep subtle 3D effects active (slower oscillation for cinematic feel)
      const subtleTilt = 15 + Math.sin(currentTick * 0.0002) * 3
      const subtleOrbit = Math.sin(currentTick * 0.00015) * 5
      setTargetTilt(subtleTilt)
      setTargetOrbit(subtleOrbit)
      return
    }

    // No Animae? Slow zoom out to panoramic
    if (population === 0) {
      setZoom(current => current + (0.5 - current) * 0.008)
      if (!skipInternalPan) {
        setPanX(current => current * 0.995)
        setPanY(current => current * 0.995)
      }
      setTargetTilt(25)
      setTargetOrbit(Math.sin(currentTick * 0.0003) * 15)
      return
    }

    // Build LLM context for Camera Director
    const buildCameraContext = (): LLMWorldContext => {
      // Calculate average energy
      const avgEnergy = animaeArray.reduce((s, a) => s + a.energy, 0) / population

      // Calculate world mood based on Animae states
      const stateCount: Record<string, number> = {}
      animaeArray.forEach(a => {
        stateCount[a.state] = (stateCount[a.state] || 0) + 1
      })

      const dramaticStates = (stateCount['dying'] || 0) + (stateCount['transcending'] || 0) + (stateCount['fighting'] || 0)
      const peacefulStates = (stateCount['resting'] || 0) + (stateCount['dreaming'] || 0)
      const socialStates = (stateCount['bonding'] || 0) + (stateCount['socializing'] || 0) + (stateCount['teaching'] || 0)

      const tension = Math.min(1, dramaticStates / Math.max(1, population) * 3)
      const activity = Math.min(1, (population - peacefulStates) / Math.max(1, population))
      const harmony = Math.min(1, socialStates / Math.max(1, population) * 2 + avgEnergy / 100 * 0.5)

      let dominant: WorldMood['dominant'] = 'peaceful'
      if (tension > 0.5) dominant = 'tense'
      else if (activity > 0.6 && harmony > 0.4) dominant = 'thriving'
      else if (avgEnergy < 40) dominant = 'declining'
      else if (dramaticStates > 0) dominant = 'transforming'

      // Build protagonist profiles
      const protagonists = animaeArray
        .sort((a, b) => {
          // Score by interest
          const scoreA = (a.state === 'transcending' ? 100 : 0) + (a.state === 'dying' ? 80 : 0) +
            (a.energy < 20 ? 50 : 0) + (a.generation || 0) * 5
          const scoreB = (b.state === 'transcending' ? 100 : 0) + (b.state === 'dying' ? 80 : 0) +
            (b.energy < 20 ? 50 : 0) + (b.generation || 0) * 5
          return scoreB - scoreA
        })
        .slice(0, 5)
        .map(a => ({
          id: a.id,
          name: a.name,
          generation: a.generation || 1,
          age: a.age,
          energy: a.energy,
          role: 'UNKNOWN' as const,
          personality: { dominant: 'curious', secondary: 'calm' },
          state: a.state,
          emotion: a.emotion,
          bondCount: 0,
          memoryCount: 0,
          zone: getZoneFromPosition(a.position.x, a.position.y),
          isLegend: (a.age > 3000 || (a.generation || 0) >= 7),
          recentActivity: a.state,
        }))

      return {
        tick: currentTick,
        era: 1,
        eraName: 'Current Era',
        season: cycle,
        cycle: cycle,
        population,
        maxGeneration: Math.max(...animaeArray.map(a => a.generation || 1)),
        averageEnergy: avgEnergy,
        averageAge: animaeArray.reduce((s, a) => s + a.age, 0) / population,
        protagonists,
        recentEvents: [],
        currentMood: { tension, activity, harmony, mystery: 0.3, dominant },
        recentHistory: [],
      }
    }

    // Helper function to get zone from position
    function getZoneFromPosition(x: number, y: number): string {
      if (x >= 8 && x <= 28 && y >= 21 && y <= 39) return 'Nexus'
      if (x >= 44 && x <= 68 && y >= 18 && y <= 33) return 'Grove'
      if (x >= 20 && x <= 60 && y >= 39 && y <= 54) return 'Depths'
      if (x >= 24 && x <= 56 && y >= 3 && y <= 18) return 'Peaks'
      return 'Void'
    }

    // Update Camera Director (async, throttling gestito internamente dal FunctionGemmaCameraDirector)
    const updateCameraDirector = async () => {
      if (!cameraDirectorRef.current) return

      const context = buildCameraContext()
      const shot = await cameraDirectorRef.current.update(context, currentTick)

      if (shot) {
        currentShotRef.current = shot

        // Update HUD overlay when shot type changes
        if (shot.type !== lastShotTypeRef.current) {
          lastShotTypeRef.current = shot.type
          setShotHUD({
            type: shot.type,
            reason: shot.reason,
            duration: shot.duration,
            startedAt: Date.now(),
          })
          setShotHUDVisible(true)

          // Notify parent for camera history trail
          onCameraShot?.(shot)

          // Cinematic letterbox for dramatic shots
          if (DRAMATIC_SHOT_TYPES.has(shot.type)) {
            setLetterboxActive(true)
            if (letterboxTimeoutRef.current) clearTimeout(letterboxTimeoutRef.current)
            letterboxTimeoutRef.current = setTimeout(() => {
              setLetterboxActive(false)
            }, Math.min(shot.duration * 1000, 15000))
          } else {
            if (letterboxTimeoutRef.current) clearTimeout(letterboxTimeoutRef.current)
            letterboxTimeoutRef.current = setTimeout(() => {
              setLetterboxActive(false)
            }, 1000)
          }

          // Auto-hide after 4 seconds
          if (shotHUDTimeoutRef.current) clearTimeout(shotHUDTimeoutRef.current)
          shotHUDTimeoutRef.current = setTimeout(() => {
            setShotHUDVisible(false)
          }, 4000)
        }
      }
    }

    // Trigger camera update solo ogni ~60 ticks (~1 secondo) per risparmiare CPU
    // Il FunctionGemmaCameraDirector ha throttling interno per le chiamate al modello
    if (currentTick % 60 === 0) {
      updateCameraDirector()
    }

    // Get current shot and apply smooth transitions
    const shot = currentShotRef.current || cameraDirectorRef.current?.getCurrentShot()

    if (shot) {
      // Convert world coordinates to canvas pan
      const targetPanX = -(shot.target.x / WORLD_WIDTH - 0.5) * canvas.width * 0.3
      const targetPanY = -(shot.target.y / WORLD_HEIGHT - 0.5) * canvas.height * 0.3

      // VERY slow lerp for smooth, intentional camera movement
      const lerpSpeed = 0.008 // Much slower than before (was 0.025)

      // Only update pan if external override not present
      if (!skipInternalPan) {
        setPanX(current => current + (targetPanX - current) * lerpSpeed)
        setPanY(current => current + (targetPanY - current) * lerpSpeed)
      }
      setZoom(current => current + (shot.zoom - current) * lerpSpeed)

      // Apply 3D rotation from shot with slow oscillation
      const tiltOscillation = Math.sin(currentTick * 0.0003) * 3
      const orbitOscillation = Math.sin(currentTick * 0.0002) * 4

      setTargetTilt(shot.tilt + tiltOscillation)
      setTargetOrbit(shot.orbit + orbitOscillation)
    } else {
      // Heuristic fallback when no LLM director: follow interesting clusters
      const centerOfMass = animaeArray.reduce(
        (acc, a) => {
          acc.x += a.position.x
          acc.y += a.position.y
          return acc
        },
        { x: 0, y: 0 }
      )
      centerOfMass.x /= population
      centerOfMass.y /= population

      const scoreAnima = (a: (typeof animaeArray)[number]) => {
        let score = 0
        const stateScores: Record<string, number> = {
          transcending: 90,
          dying: 70,
          fighting: 60,
          creating: 45,
          bonding: 40,
          dreaming: 35,
          exploring: 20,
        }
        score += stateScores[a.state] || 10
        score += Math.max(0, 50 - a.energy) * 0.6
        score += (a.generation || 1) * 3
        score += (a.emotion === 'anxious' ? 15 : 0) + (a.emotion === 'euphoric' ? 10 : 0)
        return score
      }

      const mostInteresting = animaeArray.reduce(
        (best, current) => {
          const s = scoreAnima(current)
          if (!best || s > best.score) return { anima: current, score: s }
          return best
        },
        null as { anima: (typeof animaeArray)[number]; score: number } | null
      )

      const focus = mostInteresting?.anima?.position || centerOfMass
      const targetPanX = -(focus.x / WORLD_WIDTH - 0.5) * canvas.width * 0.45
      const targetPanY = -(focus.y / WORLD_HEIGHT - 0.5) * canvas.height * 0.45

      const lerpSpeed = 0.01
      const focusZoom = mostInteresting ? 0.6 : 0.45

      // Only update pan if external override not present
      if (!skipInternalPan) {
        setPanX(current => current + (targetPanX - current) * lerpSpeed)
        setPanY(current => current + (targetPanY - current) * lerpSpeed)
      }
      setZoom(current => current + (focusZoom - current) * lerpSpeed)

      // Keep subtle motion so the stream never feels static
      const fallbackTilt = 22 + Math.sin(currentTick * 0.00035) * 6
      const fallbackOrbit = Math.sin(currentTick * 0.00028) * 18
      setTargetTilt(fallbackTilt)
      setTargetOrbit(fallbackOrbit)
    }

  }, [smartCameraEnabled, animae, selectedAnimaId, currentTick, cycle, skipInternalPan, worldDimensions])

  // Trova l'anima sotto il cursore (considering camera transform)
  const findAnimaAt = useCallback((x: number, y: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect()
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    const canvasX = (x - rect.left) * scaleX
    const canvasY = (y - rect.top) * scaleY

    // Get current camera state
    const cam = cameraRef.current
    const centerX = canvas.width / 2
    const centerY = canvas.height / 2

    // Reverse the camera transform to get world coordinates
    const transformedX = (canvasX - centerX) / cam.zoom + centerX - cam.panX
    const transformedY = (canvasY - centerY) / cam.zoom + centerY - cam.panY

    // Converti in coordinate mondo
    const worldX = (transformedX / canvas.width) * WORLD_WIDTH
    const worldY = (transformedY / canvas.height) * WORLD_HEIGHT

    // Trova anima più vicina (entro raggio)
    const CLICK_RADIUS = 2
    let closest: AnimaSnapshot | null = null
    let closestDist = CLICK_RADIUS

    for (const anima of animae) {
      const dx = anima.position.x - worldX
      const dy = anima.position.y - worldY
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < closestDist) {
        closestDist = dist
        closest = anima
      }
    }

    return closest
  }, [animae])

  // Handle click
  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    // Dismiss context menu on any click
    if (contextMenu) {
      setContextMenu(null)
      return
    }
    // Don't trigger click if we were dragging
    if (isDraggingRef.current) return

    const canvas = canvasRef.current
    if (!canvas) return

    const anima = findAnimaAt(e.clientX, e.clientY, canvas)
    if (anima) {
      onAnimaClick(anima)
    }
  }, [findAnimaAt, onAnimaClick, contextMenu])

  // Handle wheel zoom - using native event listener for non-passive support
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault()
      const delta = -e.deltaY * ZOOM_SPEED
      setZoom(z => {
        const newZoom = z * (1 + delta)
        // Trigger deep zoom when scrolling past MAX_ZOOM with a selected Anima
        if (newZoom > MAX_ZOOM && selectedAnimaId && delta > 0 && onDeepZoomEnter) {
          onDeepZoomEnter(selectedAnimaId)
          return z // Keep current zoom
        }
        return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom))
      })
    }

    // Add with { passive: false } to allow preventDefault
    canvas.addEventListener('wheel', handleWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', handleWheel)
  }, [selectedAnimaId, onDeepZoomEnter])

  // Handle mouse down for panning and rotation
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    // Right-click or Shift+Left-click = rotation mode
    if (e.button === 2 || (e.button === 0 && e.shiftKey)) {
      isRotatingRef.current = true
      isDraggingRef.current = false
      lastMousePosRef.current = { x: e.clientX, y: e.clientY }
      e.preventDefault()
      return
    }

    // Only pan with left mouse button or middle button
    if (e.button !== 0 && e.button !== 1) return
    isRotatingRef.current = false
    isDraggingRef.current = false // Will be set to true on first move
    lastMousePosRef.current = { x: e.clientX, y: e.clientY }
  }, [])

  // Handle mouse move for panning and rotation
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.buttons === 0) return // No button pressed

    const dx = e.clientX - lastMousePosRef.current.x
    const dy = e.clientY - lastMousePosRef.current.y

    // Set dragging flag if moved significantly
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      isDraggingRef.current = true
    }

    lastMousePosRef.current = { x: e.clientX, y: e.clientY }

    // ROTATION MODE: right-click drag or shift+drag
    if (isRotatingRef.current) {
      // Horizontal movement = orbit (Y-axis rotation)
      // Vertical movement = tilt (X-axis rotation)
      setTargetOrbit(current => {
        const newOrbit = current + dx * ROTATION_SPEED
        return Math.max(-MAX_ORBIT, Math.min(MAX_ORBIT, newOrbit))
      })
      setTargetTilt(current => {
        const newTilt = current + dy * ROTATION_SPEED
        return Math.max(-MAX_TILT, Math.min(MAX_TILT, newTilt))
      })
      return
    }

    // PANNING MODE: normal drag
    setPanX(x => x + dx * PAN_SPEED)
    setPanY(y => y + dy * PAN_SPEED)
  }, [])

  // Handle mouse up
  const handleMouseUp = useCallback(() => {
    // Reset dragging and rotation state after a short delay to allow click handler to check it
    setTimeout(() => {
      isDraggingRef.current = false
      isRotatingRef.current = false
    }, 10)
  }, [])

  // Handle touch events for mobile
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    // Clear any pending long-press timer
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }

    if (e.touches.length === 1) {
      // Single finger = pan
      isDraggingRef.current = false
      isRotatingRef.current = false
      lastMousePosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }

      // Long-press detection for context menu (500ms)
      if (onAnimaContextAction) {
        const touchX = e.touches[0].clientX
        const touchY = e.touches[0].clientY
        longPressTimerRef.current = setTimeout(() => {
          const canvas = canvasRef.current
          if (!canvas || isDraggingRef.current) return
          const anima = findAnimaAt(touchX, touchY, canvas)
          if (anima) {
            setContextMenu({ x: touchX, y: touchY, anima })
          }
        }, 500)
      }
    } else if (e.touches.length === 2) {
      // Two fingers = rotation + zoom
      isRotatingRef.current = true
      const touch1 = e.touches[0]
      const touch2 = e.touches[1]
      // Calculate initial distance for pinch-to-zoom
      const dx = touch2.clientX - touch1.clientX
      const dy = touch2.clientY - touch1.clientY
      lastTouchDistRef.current = Math.sqrt(dx * dx + dy * dy)
      // Calculate initial angle for rotation
      lastTouchAngleRef.current = Math.atan2(dy, dx) * (180 / Math.PI)
      // Center point for tracking
      lastMousePosRef.current = {
        x: (touch1.clientX + touch2.clientX) / 2,
        y: (touch1.clientY + touch2.clientY) / 2,
      }
    }
  }, [])

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      // Single finger = pan
      const dx = e.touches[0].clientX - lastMousePosRef.current.x
      const dy = e.touches[0].clientY - lastMousePosRef.current.y

      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        isDraggingRef.current = true
        // Cancel long-press on drag
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current)
          longPressTimerRef.current = null
        }
      }

      lastMousePosRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }

      setPanX(x => x + dx * PAN_SPEED)
      setPanY(y => y + dy * PAN_SPEED)
    } else if (e.touches.length === 2) {
      // Two fingers = rotation + zoom
      const touch1 = e.touches[0]
      const touch2 = e.touches[1]

      // Calculate current distance for pinch-to-zoom
      const dx = touch2.clientX - touch1.clientX
      const dy = touch2.clientY - touch1.clientY
      const currentDist = Math.sqrt(dx * dx + dy * dy)

      // Calculate current angle for rotation
      const currentAngle = Math.atan2(dy, dx) * (180 / Math.PI)

      // PINCH TO ZOOM
      if (lastTouchDistRef.current > 0) {
        const zoomDelta = (currentDist - lastTouchDistRef.current) * 0.01
        setZoom(z => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z * (1 + zoomDelta))))
      }

      // TWO-FINGER ROTATION (orbit around Y-axis)
      const angleDelta = currentAngle - lastTouchAngleRef.current
      // Handle angle wrapping
      let normalizedAngle = angleDelta
      if (normalizedAngle > 180) normalizedAngle -= 360
      if (normalizedAngle < -180) normalizedAngle += 360

      setTargetOrbit(current => {
        const newOrbit = current + normalizedAngle * 0.5
        return Math.max(-MAX_ORBIT, Math.min(MAX_ORBIT, newOrbit))
      })

      // TWO-FINGER VERTICAL SWIPE (tilt on X-axis)
      const centerY = (touch1.clientY + touch2.clientY) / 2
      const dyCenter = centerY - lastMousePosRef.current.y
      setTargetTilt(current => {
        const newTilt = current + dyCenter * ROTATION_SPEED * 0.5
        return Math.max(-MAX_TILT, Math.min(MAX_TILT, newTilt))
      })

      // Update refs
      lastTouchDistRef.current = currentDist
      lastTouchAngleRef.current = currentAngle
      lastMousePosRef.current = {
        x: (touch1.clientX + touch2.clientX) / 2,
        y: (touch1.clientY + touch2.clientY) / 2,
      }
    }
  }, [])

  // Aggiorna griglia densità con le posizioni attuali delle Animae
  const updateDensityGrid = useCallback(() => {
    const densityGrid = densityGridRef.current
    const hueGrid = hueGridRef.current
    const stateGrid = stateGridRef.current

    // Decay di tutte le celle
    for (let row = 0; row < gridRows; row++) {
      for (let col = 0; col < gridCols; col++) {
        densityGrid[row][col] *= DENSITY_DECAY
        // Resetta state counts periodicamente
        if (densityGrid[row][col] < 0.01) {
          stateGrid[row][col].clear()
        }
      }
    }

    // Aggiungi contributo di ogni Anima
    for (const anima of interpolatedAnimaeRef.current.values()) {
      const col = Math.floor(anima.displayX / DENSITY_GRID_SIZE)
      const row = Math.floor(anima.displayY / DENSITY_GRID_SIZE)

      if (row >= 0 && row < gridRows && col >= 0 && col < gridCols) {
        densityGrid[row][col] = Math.min(densityGrid[row][col] + 0.1, 1)
        // Media mobile dell'hue
        hueGrid[row][col] = hueGrid[row][col] * 0.9 + anima.hue * 0.1
        // Traccia stati
        const currentCount = stateGrid[row][col].get(anima.state) || 0
        stateGrid[row][col].set(anima.state, currentCount + 1)
      }
    }
  }, [gridRows, gridCols])

  // Rileva cluster dalla griglia densità
  const detectClusters = useCallback((): EmergentZone[] => {
    const densityGrid = densityGridRef.current
    const hueGrid = hueGridRef.current
    const stateGrid = stateGridRef.current
    const clusters: EmergentZone[] = []

    for (let row = 0; row < gridRows; row++) {
      for (let col = 0; col < gridCols; col++) {
        const density = densityGrid[row][col]

        if (density > CLUSTER_THRESHOLD) {
          // Centro della cella in coordinate mondo
          const x = (col + 0.5) * DENSITY_GRID_SIZE
          const y = (row + 0.5) * DENSITY_GRID_SIZE

          // Trova stato dominante
          let dominantState = 'awake'
          let maxCount = 0
          for (const [state, count] of stateGrid[row][col]) {
            if (count > maxCount) {
              maxCount = count
              dominantState = state
            }
          }

          clusters.push({
            x,
            y,
            radius: DENSITY_GRID_SIZE * (0.5 + density * 1.5),
            intensity: density,
            hue: hueGrid[row][col],
            dominantState,
          })
        }
      }
    }

    return clusters
  }, [gridRows, gridCols])

  // Draw function
  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const width = canvas.width
    const height = canvas.height
    const time = timeRef.current
    const tick = tickRef.current

    // Interpola le posizioni verso il target con FISICA FLUIDA ORGANICA
    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      let dx = interpolated.targetX - interpolated.displayX
      let dy = interpolated.targetY - interpolated.displayY

      // Calcola velocità per wiggle (basata su spostamento)
      interpolated.velocityX = dx
      interpolated.velocityY = dy
      const speed = Math.sqrt(dx * dx + dy * dy)

      // Se la differenza è troppo grande, è un wrap-around: teletrasporta
      if (Math.abs(dx) > WRAP_THRESHOLD_X) {
        interpolated.displayX = interpolated.targetX
      } else {
        interpolated.displayX += dx * LERP_SPEED
      }

      if (Math.abs(dy) > WRAP_THRESHOLD_Y) {
        interpolated.displayY = interpolated.targetY
      } else {
        interpolated.displayY += dy * LERP_SPEED
      }

      // MOVIMENTO ORGANICO: Aggiungi wiggle basato su stile di movimento
      const wiggle = calculateOrganicWiggle(
        interpolated.movementStyle,
        interpolated.wigglePhase,
        speed,
        tick
      )
      interpolated.displayX += wiggle.x
      interpolated.displayY += wiggle.y

      // Aggiorna rotazione verso direzione movimento (smooth)
      if (speed > 0.1) {
        const targetRotation = Math.atan2(dy, dx)
        // Lerp angolare per rotazione smooth
        let angleDiff = targetRotation - interpolated.rotation
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2
        interpolated.rotation += angleDiff * 0.1
      }

      // Avanza fasi organiche
      interpolated.wigglePhase += 0.05
      interpolated.pulsePhase += 0.02
    }

    // Aggiorna densità e rileva cluster
    updateDensityGrid()
    const clusters = detectClusters()

    // Update visual systems
    const season = cycle === 'night' ? 'winter' : cycle === 'day' ? 'summer' : 'spring'
    environmentRef.current = updateEnvironment(environmentRef.current, tick, season)

    // Track events before update
    const prevEventIds = new Set(cosmicManagerRef.current.events.map(e => e.id))
    cosmicManagerRef.current = updateCosmicEvents(cosmicManagerRef.current, tick, WORLD_WIDTH, WORLD_HEIGHT)

    // Detect new cosmic events and trigger sounds
    if (onCosmicEvent) {
      for (const event of cosmicManagerRef.current.events) {
        if (!prevEventIds.has(event.id) && !triggeredCosmicEventsRef.current.has(event.id)) {
          // New event! Trigger sound
          triggeredCosmicEventsRef.current.add(event.id)
          // Convert tick duration to seconds (assuming ~60fps, 800 ticks = ~13 seconds)
          const durationSec = event.duration / 60
          onCosmicEvent(event.type, durationSec)
        }
      }
      // Clean up old event IDs
      const currentIds = new Set(cosmicManagerRef.current.events.map(e => e.id))
      triggeredCosmicEventsRef.current.forEach(id => {
        if (!currentIds.has(id)) triggeredCosmicEventsRef.current.delete(id)
      })
    }

    // Clear with dark background - reset state to ensure clean slate
    ctx.globalAlpha = 1
    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, width, height)

    // Get camera for parallax calculations
    const cam = cameraRef.current

    // ==========================================
    // 3D STARFIELD - Stars at different Z depths respond to camera rotation
    // ==========================================

    const screenCenterX = width / 2
    const screenCenterY = height / 2

    // Layer 1: Very distant stars (Z = -200, minimal parallax)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'
    for (let i = 0; i < 150; i++) {
      const hash = (i * 16807 + 12345) % 100000
      const baseX = (hash % 1000) / 1000 * width
      const baseY = Math.floor(hash / 1000) / 100 * height
      const starZ = -200 - (hash % 100) // Very far back

      // Project star with 3D rotation
      const projected = project3D(baseX, baseY, starZ, cam.tilt, cam.orbit, screenCenterX, screenCenterY, 1)
      if (!projected.visible) continue

      const starSize = (0.3 + (hash % 50) / 100) * projected.scale
      const twinkle = Math.sin(time * 0.05 + hash * 0.01) * 0.3 + 0.7
      ctx.globalAlpha = (0.15 + twinkle * 0.25) * Math.min(1, projected.scale)
      ctx.beginPath()
      ctx.arc(projected.x, projected.y, Math.max(0.2, starSize), 0, Math.PI * 2)
      ctx.fill()
    }

    // Layer 2: Medium distance stars (Z = -100, moderate parallax)
    ctx.fillStyle = 'rgba(200, 220, 255, 0.6)'
    for (let i = 0; i < 50; i++) {
      const hash = (i * 48271 + 7777) % 100000
      const baseX = (hash % 1000) / 1000 * width
      const baseY = Math.floor(hash / 1000) / 100 * height
      const starZ = -100 - (hash % 50) // Medium distance

      const projected = project3D(baseX, baseY, starZ, cam.tilt, cam.orbit, screenCenterX, screenCenterY, 1)
      if (!projected.visible) continue

      const starSize = (0.8 + (hash % 80) / 100) * projected.scale
      const twinkle = Math.sin(time * 0.08 + hash * 0.02) * 0.4 + 0.6
      ctx.globalAlpha = (0.2 + twinkle * 0.4) * Math.min(1, projected.scale)
      ctx.beginPath()
      ctx.arc(projected.x, projected.y, Math.max(0.3, starSize), 0, Math.PI * 2)
      ctx.fill()
    }

    // Layer 3: Closer stars (Z = -50, strong parallax)
    ctx.fillStyle = 'rgba(255, 240, 220, 0.5)'
    for (let i = 0; i < 40; i++) {
      const hash = (i * 69621 + 31337) % 100000
      const baseX = (hash % 1000) / 1000 * width
      const baseY = Math.floor(hash / 1000) / 100 * height
      const starZ = -50 - (hash % 30) // Closer

      const projected = project3D(baseX, baseY, starZ, cam.tilt, cam.orbit, screenCenterX, screenCenterY, 1)
      if (!projected.visible) continue

      const starSize = (0.5 + (hash % 70) / 100) * projected.scale
      const twinkle = Math.sin(time * 0.06 + hash * 0.015) * 0.3 + 0.7
      ctx.globalAlpha = (0.1 + twinkle * 0.3) * Math.min(1, projected.scale)
      ctx.beginPath()
      ctx.arc(projected.x, projected.y, Math.max(0.3, starSize), 0, Math.PI * 2)
      ctx.fill()
    }

    // Cosmic dust nebula (rendered with slight rotation offset)
    const nebulaOffsetX = Math.sin(cam.orbit * Math.PI / 180) * 50
    const nebulaOffsetY = Math.sin(cam.tilt * Math.PI / 180) * 30
    const nebulaGradient = ctx.createRadialGradient(
      width * 0.3 + nebulaOffsetX, height * 0.4 + nebulaOffsetY, 0,
      width * 0.3 + nebulaOffsetX, height * 0.4 + nebulaOffsetY, width * 0.5
    )
    nebulaGradient.addColorStop(0, 'rgba(100, 50, 150, 0.03)')
    nebulaGradient.addColorStop(0.5, 'rgba(50, 100, 150, 0.02)')
    nebulaGradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.globalAlpha = 0.5 + Math.sin(time * 0.01) * 0.2
    ctx.fillStyle = nebulaGradient
    ctx.fillRect(0, 0, width, height)

    ctx.globalAlpha = 1

    // ==========================================
    // CAMERA TRANSFORMATION (world space begins)
    // ==========================================
    ctx.save()
    ctx.translate(width / 2, height / 2)
    ctx.scale(cam.zoom, cam.zoom)
    ctx.translate(-width / 2 + cam.panX, -height / 2 + cam.panY)

    // Use dynamic world dimensions for progressive zoom
    const worldW = worldDimensions.width
    const worldH = worldDimensions.height
    const scaleX = width / worldW
    const scaleY = height / worldH

    // Draw islands first (background)
    if (islands.length > 0) {
      for (const island of islands) {
        drawIsland(ctx, island, width, height, worldW, worldH, worldDimensions.offsetX, worldDimensions.offsetY, time)
      }
    }

    // Grid size for reference (used by other systems)
    const cellWidth = width / worldW
    const cellHeight = height / worldH

    // ==========================================
    // ENVIRONMENT EFFECTS LAYER
    // ==========================================

    // Draw energy fields (background glow)
    for (const field of environmentRef.current.fields) {
      drawEnergyField(ctx, field, scaleX, scaleY, time)
    }

    // Draw frontier zones (corner glow for Game of Life expansion)
    drawFrontierZones(ctx, worldW, worldH, scaleX, scaleY, worldDimensions.offsetX, worldDimensions.offsetY, time)

    // Draw currents (flowing lines)
    for (const current of environmentRef.current.currents) {
      drawCurrent(ctx, current, scaleX, scaleY, time)
    }

    // Draw waves
    for (const wave of environmentRef.current.waves) {
      drawWave(ctx, wave, scaleX, scaleY)
    }

    // Draw EMERGENT zones (cluster di Animae)
    for (const cluster of clusters) {
      drawEmergentZone(ctx, cluster, width, height, time, worldDimensions)
    }

    // ==========================================
    // RESOURCES LAYER (Physical objects)
    // Filtra per categoria basandosi sulle proprietà fisiche
    // Viewport culling applied to skip off-screen resources
    // ==========================================
    const resCullMargin = 3
    const resVisMinX = worldDimensions.offsetX + (-cam.panX / scaleX / cam.zoom) - (width / 2 / scaleX / cam.zoom) - resCullMargin
    const resVisMaxX = worldDimensions.offsetX + (-cam.panX / scaleX / cam.zoom) + (width / 2 / scaleX / cam.zoom) + resCullMargin
    const resVisMinY = worldDimensions.offsetY + (-cam.panY / scaleY / cam.zoom) - (height / 2 / scaleY / cam.zoom) - resCullMargin
    const resVisMaxY = worldDimensions.offsetY + (-cam.panY / scaleY / cam.zoom) + (height / 2 / scaleY / cam.zoom) + resCullMargin

    for (const resource of resources) {
      // Viewport culling for resources
      if (resource.position.x < resVisMinX || resource.position.x > resVisMaxX ||
          resource.position.y < resVisMinY || resource.position.y > resVisMaxY) {
        continue
      }

      // Determina categoria dalla fisica della risorsa
      const category = getResourceCategory(resource.type)

      // Controlla visibilità per categoria
      const isVisible = (
        (category === 'organic' && layerVisibility.resourcesOrganic) ||
        (category === 'inorganic' && layerVisibility.resourcesInorganic) ||
        (category === 'alien' && layerVisibility.resourcesAlien)
      )

      if (isVisible) {
        drawResource(ctx, resource, scaleX, scaleY, time, worldDimensions.offsetX, worldDimensions.offsetY, category, cam.tilt, cam.orbit, width, height)
      }
    }

    // ==========================================
    // WEATHER EFFECTS LAYER (Atmospheric)
    // Ora con proiezione 3D per sincronizzarsi con il resto del mondo
    // ==========================================
    if (layerVisibility.weather) {
      for (const weatherEvent of weather) {
        drawWeatherEffect(ctx, weatherEvent, scaleX, scaleY, time, worldDimensions.offsetX, worldDimensions.offsetY, cam.tilt, cam.orbit, width, height)
      }
    }

    // NOTE: Cycle lighting moved to AFTER ctx.restore() to prevent dark rectangle

    // ==========================================
    // PSEUDO-3D SHADOWS LAYER - DISABLED
    // Shadows create visual noise without adding clarity
    // ==========================================
    // Shadows removed for cleaner visual design

    // ==========================================
    // CHUNK-BASED VIEWPORT CULLING
    // Only render Animae visible within the current camera viewport
    // Reduces draw calls significantly for large populations
    // ==========================================
    const cullMargin = 5 // Extra margin in world units to prevent pop-in
    const visibleMinX = worldDimensions.offsetX + (-cam.panX / scaleX / cam.zoom) - (width / 2 / scaleX / cam.zoom) - cullMargin
    const visibleMaxX = worldDimensions.offsetX + (-cam.panX / scaleX / cam.zoom) + (width / 2 / scaleX / cam.zoom) + cullMargin
    const visibleMinY = worldDimensions.offsetY + (-cam.panY / scaleY / cam.zoom) - (height / 2 / scaleY / cam.zoom) - cullMargin
    const visibleMaxY = worldDimensions.offsetY + (-cam.panY / scaleY / cam.zoom) + (height / 2 / scaleY / cam.zoom) + cullMargin

    // Draw Animae usando le posizioni interpolate e VisualSignature
    if (layerVisibility.animae) {
    for (const interpolated of interpolatedAnimaeRef.current.values()) {
      // Viewport culling: skip Animae outside visible area
      const wx = interpolated.displayX
      const wy = interpolated.displayY
      if (wx < visibleMinX || wx > visibleMaxX || wy < visibleMinY || wy > visibleMaxY) {
        continue
      }
      // Get or generate visual signature
      let signature = visualSignaturesRef.current.get(interpolated.id)
      if (!signature) {
        // Create a minimal Anima object for signature generation
        signature = generateVisualSignature({
          id: interpolated.id,
          name: interpolated.name,
          hue: interpolated.hue,
          personality: {
            curiosity: 0.5 + Math.random() * 0.5,
            sociality: 0.5 + Math.random() * 0.5,
            creativity: 0.5 + Math.random() * 0.5,
            courage: 0.5 + Math.random() * 0.5,
          },
          generation: interpolated.generation || 0,
          energy: interpolated.energy,
          age: interpolated.age || 0,
          state: interpolated.state,
          emotion: interpolated.emotion,
          position: interpolated.position,
          size: interpolated.size,
          relationships: [],
          memories: [],
          morphology: interpolated.morphology || null,
          bonds: [],
          body: null,
        } as any)
        visualSignaturesRef.current.set(interpolated.id, signature)
      }

      drawEnhancedAnima(ctx, interpolated, signature, width, height, time, selectedAnimaId === interpolated.id, cam.tilt, cam.orbit, worldDimensions)
    }
    } // end if layerVisibility.animae

    // ==========================================
    // COSMIC EVENTS LAYER (Overlay)
    // ==========================================
    for (const event of cosmicManagerRef.current.events) {
      drawCosmicEvent(ctx, event, width, height, time)
    }

    // Restore camera transformation
    ctx.restore()

    // ==========================================
    // CYCLE LIGHTING (Applied to WHOLE screen, after camera restore)
    // This prevents the dark rectangle issue
    // ==========================================
    const brightness = CYCLE_BRIGHTNESS[cycle]
    if (brightness < 1) {
      ctx.fillStyle = `rgba(0, 0, 20, ${1 - brightness})`
      ctx.fillRect(0, 0, width, height)
    }

    // ==========================================
    // WORLD EDGE BLUR (Softens any visible world boundaries)
    // Draws a large subtle radial gradient to blend world into cosmos
    // ==========================================
    const centerX = width / 2
    const centerY = height / 2
    const maxRadius = Math.sqrt(centerX * centerX + centerY * centerY)

    // Subtle radial gradient from transparent center to dark edges
    const worldBlur = ctx.createRadialGradient(centerX, centerY, maxRadius * 0.5, centerX, centerY, maxRadius)
    worldBlur.addColorStop(0, 'rgba(10, 10, 15, 0)')
    worldBlur.addColorStop(0.7, 'rgba(10, 10, 15, 0.1)')
    worldBlur.addColorStop(1, 'rgba(10, 10, 15, 0.3)')
    ctx.fillStyle = worldBlur
    ctx.fillRect(0, 0, width, height)

    // ==========================================
    // VIGNETTE OVERLAY (Hides any visible world boundaries)
    // Creates a smooth fade at edges for infinite universe feel
    // ==========================================
    const vignetteSize = Math.min(width, height) * 0.3

    // Top edge vignette
    const topVig = ctx.createLinearGradient(0, 0, 0, vignetteSize)
    topVig.addColorStop(0, 'rgba(10, 10, 15, 0.4)')
    topVig.addColorStop(1, 'rgba(10, 10, 15, 0)')
    ctx.fillStyle = topVig
    ctx.fillRect(0, 0, width, vignetteSize)

    // Bottom edge vignette
    const botVig = ctx.createLinearGradient(0, height - vignetteSize, 0, height)
    botVig.addColorStop(0, 'rgba(10, 10, 15, 0)')
    botVig.addColorStop(1, 'rgba(10, 10, 15, 0.4)')
    ctx.fillStyle = botVig
    ctx.fillRect(0, height - vignetteSize, width, vignetteSize)

    // Left edge vignette
    const leftVig = ctx.createLinearGradient(0, 0, vignetteSize, 0)
    leftVig.addColorStop(0, 'rgba(10, 10, 15, 0.3)')
    leftVig.addColorStop(1, 'rgba(10, 10, 15, 0)')
    ctx.fillStyle = leftVig
    ctx.fillRect(0, 0, vignetteSize, height)

    // Right edge vignette
    const rightVig = ctx.createLinearGradient(width - vignetteSize, 0, width, 0)
    rightVig.addColorStop(0, 'rgba(10, 10, 15, 0)')
    rightVig.addColorStop(1, 'rgba(10, 10, 15, 0.3)')
    ctx.fillStyle = rightVig
    ctx.fillRect(width - vignetteSize, 0, vignetteSize, height)

    // Update time and tick
    timeRef.current += 0.016 // ~60fps
    tickRef.current += 1
  }, [cycle, selectedAnimaId, updateDensityGrid, detectClusters, islands, worldDimensions, resources, weather, layerVisibility])

  // Animation loop
  useEffect(() => {
    const animate = () => {
      draw()
      animationRef.current = requestAnimationFrame(animate)
    }

    animate()

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [draw])

  // Resize handler - fills entire container for infinite world feel
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current
      if (!canvas) return

      const container = canvas.parentElement
      if (!container) return

      // Fill entire container - no fixed aspect ratio
      // The world will map to whatever size we have
      const containerWidth = container.clientWidth
      const containerHeight = container.clientHeight

      canvas.width = containerWidth * window.devicePixelRatio
      canvas.height = containerHeight * window.devicePixelRatio
      canvas.style.width = `${containerWidth}px`
      canvas.style.height = `${containerHeight}px`
    }

    handleResize()
    window.addEventListener('resize', handleResize)

    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Handle context menu — show Anima quick-actions if right-clicking on an Anima
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas || !onAnimaContextAction) return

    const anima = findAnimaAt(e.clientX, e.clientY, canvas)
    if (anima) {
      setContextMenu({ x: e.clientX, y: e.clientY, anima })
    } else {
      setContextMenu(null)
    }
  }, [findAnimaAt, onAnimaContextAction])

  // Keyboard shortcuts for 3D navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // R = Reset rotation to center
      if (e.key === 'r' || e.key === 'R') {
        setTargetTilt(0)
        setTargetOrbit(0)
      }
      // Arrow keys for rotation (when not in input field)
      if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        if (e.key === 'ArrowUp') {
          setTargetTilt(current => Math.max(-MAX_TILT, current - 5))
          e.preventDefault()
        } else if (e.key === 'ArrowDown') {
          setTargetTilt(current => Math.min(MAX_TILT, current + 5))
          e.preventDefault()
        } else if (e.key === 'ArrowLeft') {
          setTargetOrbit(current => Math.max(-MAX_ORBIT, current - 5))
          e.preventDefault()
        } else if (e.key === 'ArrowRight') {
          setTargetOrbit(current => Math.min(MAX_ORBIT, current + 5))
          e.preventDefault()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Canvas dimensions for WebGL
  const canvasDimensions = useMemo(() => {
    const el = canvasRef.current?.parentElement
    return {
      width: el?.clientWidth || 800,
      height: el?.clientHeight || 600,
    }
  }, [canvasRef.current?.parentElement?.clientWidth, canvasRef.current?.parentElement?.clientHeight])

  // Build accessible scene description
  const sceneDescription = `Mondo VAEL: ${animae.length} Animae, ciclo ${cycle}${shotHUD ? `, camera ${SHOT_TYPE_LABELS[shotHUD.type]?.label || shotHUD.type}` : ''}`

  return (
    <div className="relative w-full h-full">
      {/* Canvas 2D renderer (default, or when <200 Animae) */}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={sceneDescription}
        onClick={handleClick}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}
        onContextMenu={handleContextMenu}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        style={{
          imageRendering: 'pixelated',
          touchAction: 'none',
          display: useWebGL ? 'none' : 'block',
        }}
      />

      {/* Hidden live region for screen reader announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {shotHUD && shotHUDVisible && (
          <span>{SHOT_TYPE_LABELS[shotHUD.type]?.label || shotHUD.type}: {shotHUD.reason}</span>
        )}
      </div>

      {/* WebGL GPU-accelerated renderer (auto-enabled when >200 Animae) */}
      {useWebGL && (
        <WebGLCanvas
          animae={animae}
          bounds={bounds}
          cycle={cycle}
          width={canvasDimensions.width * (typeof window !== 'undefined' ? window.devicePixelRatio : 1)}
          height={canvasDimensions.height * (typeof window !== 'undefined' ? window.devicePixelRatio : 1)}
          onError={() => {
            console.warn('[WorldCanvas] WebGL failed, falling back to Canvas 2D permanently')
            setWebGLFailed(true)
            setUseWebGL(false)
          }}
        />
      )}

      {/* WebGL mode indicator */}
      {useWebGL && (
        <div className="absolute top-2 left-2 pointer-events-none">
          <div className="bg-black/50 backdrop-blur-sm rounded px-2 py-0.5 border border-cyan-500/30">
            <span className="text-[10px] text-cyan-400 font-mono">GPU</span>
          </div>
        </div>
      )}

      {/* Cinematic Letterbox Bars (21:9 aspect ratio) */}
      <div
        className="absolute inset-x-0 top-0 bg-black pointer-events-none transition-all duration-1000 ease-in-out"
        style={{ height: letterboxActive ? '12%' : 0, opacity: letterboxActive ? 1 : 0 }}
      />
      <div
        className="absolute inset-x-0 bottom-0 bg-black pointer-events-none transition-all duration-1000 ease-in-out"
        style={{ height: letterboxActive ? '12%' : 0, opacity: letterboxActive ? 1 : 0 }}
      />

      {/* Camera Shot Type HUD Overlay */}
      {shotHUD && (
        <div
          className={`absolute bottom-4 right-4 pointer-events-none transition-opacity duration-700 ${
            shotHUDVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div className="bg-black/60 backdrop-blur-sm rounded-lg px-3 py-2 border border-white/10 max-w-[240px]">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-base">
                {SHOT_TYPE_LABELS[shotHUD.type]?.icon || '📷'}
              </span>
              <span className="text-xs font-medium text-white/90 uppercase tracking-wider">
                {SHOT_TYPE_LABELS[shotHUD.type]?.label || shotHUD.type}
              </span>
            </div>
            <p className="text-[10px] text-white/50 leading-tight line-clamp-2">
              {shotHUD.reason}
            </p>
          </div>
        </div>
      )}

      {/* Anima Context Menu */}
      {contextMenu && onAnimaContextAction && (
        <AnimaContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          anima={contextMenu.anima}
          onAction={(action) => {
            onAnimaContextAction(contextMenu.anima, action)
            setContextMenu(null)
          }}
          onClose={() => setContextMenu(null)}
          containerRef={canvasRef}
        />
      )}
    </div>
  )
}

// ============================================================================
// ANIMA CONTEXT MENU
// ============================================================================

const CONTEXT_ACTIONS: { action: AnimaContextAction; icon: string; label: string }[] = [
  { action: 'focus', icon: '🎯', label: 'Focalizza Camera' },
  { action: 'details', icon: '👁️', label: 'Dettagli' },
  { action: 'gift', icon: '✨', label: 'Dona Energia' },
  { action: 'communicate', icon: '💬', label: 'Comunica' },
]

function AnimaContextMenu({
  x,
  y,
  anima,
  onAction,
  onClose,
  containerRef,
}: {
  x: number
  y: number
  anima: AnimaSnapshot
  onAction: (action: AnimaContextAction) => void
  onClose: () => void
  containerRef: React.RefObject<HTMLCanvasElement | null>
}) {
  const menuRef = useRef<HTMLDivElement>(null)

  // Position relative to the canvas container
  const container = containerRef.current?.parentElement
  const rect = container?.getBoundingClientRect()
  const relX = rect ? x - rect.left : x
  const relY = rect ? y - rect.top : y

  // Close on outside click / Escape
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [onClose])

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Azioni per ${anima.name}`}
      className="absolute z-50 min-w-[160px] animate-in fade-in zoom-in-95 duration-150"
      style={{
        left: Math.min(relX, (rect?.width || 800) - 180),
        top: Math.min(relY, (rect?.height || 600) - 200),
      }}
    >
      <div className="bg-black/90 backdrop-blur-md rounded-lg border border-white/15 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-3 py-2 border-b border-white/10 flex items-center gap-2">
          <div
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: `hsl(${anima.hue}, 70%, 50%)` }}
          />
          <span className="text-xs font-medium text-white truncate">{anima.name}</span>
        </div>
        {/* Actions */}
        {CONTEXT_ACTIONS.map(({ action, icon, label }) => (
          <button
            key={action}
            role="menuitem"
            onClick={() => onAction(action)}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-white/80 hover:bg-white/10 hover:text-white transition-colors"
          >
            <span className="text-sm">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ============================================================================
// DRAWING HELPERS
// ============================================================================

/**
 * Disegna una zona emergente - un alone organico che si forma
 * dove le Animae si raggruppano.
 */
function drawEmergentZone(
  ctx: CanvasRenderingContext2D,
  zone: EmergentZone,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
  worldDims?: { width: number; height: number; offsetX: number; offsetY: number }
) {
  const worldW = worldDims?.width ?? WORLD_WIDTH
  const worldH = worldDims?.height ?? WORLD_HEIGHT
  const offsetX = worldDims?.offsetX ?? 0
  const offsetY = worldDims?.offsetY ?? 0

  const scaleX = canvasWidth / worldW
  const scaleY = canvasHeight / worldH

  const x = (zone.x - offsetX) * scaleX
  const y = (zone.y - offsetY) * scaleY
  const radius = zone.radius * Math.min(scaleX, scaleY)

  // Colore basato sull'hue medio delle Animae + stato dominante
  let saturation = 40
  let lightness = 30

  // Modifica colore in base allo stato dominante
  switch (zone.dominantState) {
    case 'dreaming':
      saturation = 50
      lightness = 40
      break
    case 'creating':
      saturation = 60
      lightness = 45
      break
    case 'bonding':
      saturation = 55
      lightness = 38
      break
    case 'resting':
      saturation = 30
      lightness = 25
      break
  }

  // Pulsazione organica basata sul tempo
  const pulse = 1 + Math.sin(time * 0.5 + zone.x * 0.1) * 0.1
  // Raggio MOLTO più piccolo - solo un sottile alone
  const effectiveRadius = radius * pulse * 0.3

  // Gradiente radiale organico - MOLTO più trasparente
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, effectiveRadius)
  gradient.addColorStop(0, `hsla(${zone.hue}, ${saturation}%, ${lightness}%, ${zone.intensity * 0.08})`)
  gradient.addColorStop(0.5, `hsla(${zone.hue}, ${saturation}%, ${lightness}%, ${zone.intensity * 0.04})`)
  gradient.addColorStop(1, `hsla(${zone.hue}, ${saturation}%, ${lightness}%, 0)`)

  // Disegna forma organica (blob) invece di cerchio perfetto
  ctx.save()
  ctx.translate(x, y)

  ctx.beginPath()
  const points = 12
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2
    // Variazione organica
    const variation = 1 + Math.sin(angle * 3 + time * 0.3) * 0.15 + Math.cos(angle * 5 + time * 0.2) * 0.1
    const r = effectiveRadius * variation // Non moltiplicare per 2
    if (i === 0) {
      ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r)
    } else {
      ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
    }
  }
  ctx.closePath()

  ctx.fillStyle = gradient
  ctx.fill()

  ctx.restore()
}

function drawAnima(
  ctx: CanvasRenderingContext2D,
  anima: InterpolatedAnima,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
  isSelected: boolean
) {
  const scaleX = canvasWidth / WORLD_WIDTH
  const scaleY = canvasHeight / WORLD_HEIGHT

  // Usa posizioni interpolate per movimento fluido
  const x = anima.displayX * scaleX
  const y = anima.displayY * scaleY

  // Ottieni morfologia (con fallback per vecchie Animae)
  const morph = anima.morphology || {
    shapeType: 'circle',
    vertices: 0,
    irregularity: 0.1,
    pulseIntensity: 0.3,
    rotationOffset: 0,
    glowRadius: 1.0,
    coreOpacity: 0.9,
    colorShift: 0,
  }

  // Depth-based visual modifiers (2.5D system)
  // depth: -1 = underground (darker, smaller), 0 = surface, 1 = air (lighter, larger, more glow)
  const depth = anima.depth ?? 0
  const depthScale = depth === 1 ? 1.15 : depth === -1 ? 0.85 : 1.0
  const depthOpacity = depth === 1 ? 1.0 : depth === -1 ? 0.7 : 1.0
  const depthLightness = depth === 1 ? 10 : depth === -1 ? -15 : 0
  const depthGlow = depth === 1 ? 1.3 : depth === -1 ? 0.6 : 1.0

  // Base size (modified by depth) - ridotto per evitare sovrapposizioni
  const baseRadius = (2 + anima.size * 1.5) * Math.min(scaleX, scaleY) / 12 * depthScale

  // Pulse effect basato su stato E morfologia
  let pulse = 1
  const morphPulse = morph.pulseIntensity || 0.3
  if (anima.state === 'dreaming') {
    pulse = 1 - morphPulse + Math.sin(time * 2 + anima.displayX) * morphPulse
  } else if (anima.state === 'creating') {
    pulse = 1 + Math.sin(time * 4) * morphPulse
  } else if (anima.state === 'bonding') {
    pulse = 1 + morphPulse * 0.3
  }

  // IMPORTANTE: radius deve essere sempre > 0 per evitare errori canvas
  const radius = Math.max(1, baseRadius * pulse)

  // Colori basati su hue + colorShift dalla morfologia (+ depth modifier)
  const hue = (anima.hue + (morph.colorShift || 0) + 360) % 360
  const saturation = 70
  const lightness = Math.min(90, Math.max(20, 50 + (anima.energy / 100) * 20 + depthLightness))

  // Glow effect (dimensione basata su morph.glowRadius * depthGlow)
  // IMPORTANTE: glowSize deve essere sempre > 0 per createRadialGradient
  const glowSize = Math.max(1, radius * 1.5 * (morph.glowRadius || 1.0) * depthGlow)
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowSize)
  gradient.addColorStop(0, `hsla(${hue}, ${saturation}%, ${lightness}%, 0.8)`)
  gradient.addColorStop(0.4, `hsla(${hue}, ${saturation}%, ${lightness}%, 0.3)`)
  gradient.addColorStop(0.7, `hsla(${hue}, ${saturation}%, ${lightness}%, 0.1)`)
  gradient.addColorStop(1, `hsla(${hue}, ${saturation}%, ${lightness}%, 0)`)

  ctx.beginPath()
  ctx.arc(x, y, glowSize, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Rotazione basata su morfologia + tempo
  const rotation = (morph.rotationOffset || 0) + time * 0.2

  // Disegna il nucleo basato su shapeType
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)

  ctx.beginPath()
  drawShape(ctx, morph.shapeType, radius, morph.vertices || 4, morph.irregularity || 0, time, morph.shapePoints, morph.fluidity)
  ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, ${(morph.coreOpacity || 0.9) * depthOpacity})`
  ctx.fill()

  ctx.restore()

  // Selection ring
  if (isSelected) {
    ctx.beginPath()
    ctx.arc(x, y, radius * 2, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // Dreaming particles
  if (anima.state === 'dreaming') {
    for (let i = 0; i < 3; i++) {
      const angle = time * 0.5 + (i * Math.PI * 2) / 3
      const dist = radius * 2 + Math.sin(time * 2 + i) * radius
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist

      ctx.beginPath()
      ctx.arc(px, py, 2, 0, Math.PI * 2)
      ctx.fillStyle = `hsla(${hue + 60}, 70%, 70%, 0.5)`
      ctx.fill()
    }
  }

  // Low energy warning
  if (anima.energy < 20) {
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.5, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 100, 100, ${0.3 + Math.sin(time * 5) * 0.3})`
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

// ============================================================================
// ISLAND DRAWING
// ============================================================================

/**
 * Disegna un'isola e il suo ponte (se presente).
 * Le isole hanno un bordo luminoso e uno sfondo leggermente più chiaro.
 */
function drawIsland(
  ctx: CanvasRenderingContext2D,
  island: Island,
  canvasWidth: number,
  canvasHeight: number,
  worldWidth: number,
  worldHeight: number,
  offsetX: number,
  offsetY: number,
  time: number
) {
  const scaleX = canvasWidth / worldWidth
  const scaleY = canvasHeight / worldHeight

  // Posizione in coordinate canvas
  const x = (island.position.x - offsetX) * scaleX
  const y = (island.position.y - offsetY) * scaleY
  const w = island.width * scaleX
  const h = island.height * scaleY

  // Disegna il ponte prima dell'isola (sotto)
  if (island.bridge) {
    const bridgeFromX = (island.bridge.fromX - offsetX) * scaleX
    const bridgeFromY = (island.bridge.fromY - offsetY) * scaleY
    const bridgeToX = (island.bridge.toX - offsetX) * scaleX
    const bridgeToY = (island.bridge.toY - offsetY) * scaleY
    const bridgeWidth = island.bridge.width * Math.min(scaleX, scaleY)

    // Gradiente per il ponte
    const bridgeGradient = ctx.createLinearGradient(bridgeFromX, bridgeFromY, bridgeToX, bridgeToY)
    bridgeGradient.addColorStop(0, 'rgba(40, 40, 60, 0.8)')
    bridgeGradient.addColorStop(0.5, 'rgba(50, 50, 80, 0.9)')
    bridgeGradient.addColorStop(1, 'rgba(40, 40, 60, 0.8)')

    ctx.beginPath()
    ctx.moveTo(bridgeFromX, bridgeFromY - bridgeWidth / 2)
    ctx.lineTo(bridgeToX, bridgeToY - bridgeWidth / 2)
    ctx.lineTo(bridgeToX, bridgeToY + bridgeWidth / 2)
    ctx.lineTo(bridgeFromX, bridgeFromY + bridgeWidth / 2)
    ctx.closePath()
    ctx.fillStyle = bridgeGradient
    ctx.fill()

    // Bordo luminoso del ponte
    ctx.strokeStyle = `rgba(100, 150, 255, ${0.3 + Math.sin(time * 0.5) * 0.1})`
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Sfondo dell'isola (leggermente più chiaro del background)
  const isMainIsland = island.id === 'main'

  // Per l'isola principale: nessun background visibile (mondo infinito)
  // Per isole secondarie: gradiente radiale sottile
  if (!isMainIsland) {
    const bgAlpha = 0.08
    const centerX = x + w / 2
    const centerY = y + h / 2
    const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, Math.max(w, h) / 2)
    gradient.addColorStop(0, `rgba(30, 30, 50, ${bgAlpha})`)
    gradient.addColorStop(0.7, `rgba(25, 25, 40, ${bgAlpha * 0.5})`)
    gradient.addColorStop(1, `rgba(20, 20, 30, 0)`) // Sfuma a trasparente

    ctx.fillStyle = gradient
    ctx.fillRect(x, y, w, h)
  }
  // L'isola principale non ha background - il cosmos è il background

  // Bordo luminoso dell'isola - SOLO per isole secondarie
  // L'isola principale non ha bordo per dare l'impressione di mondo infinito
  if (!isMainIsland) {
    const borderHue = 180 + (parseInt(island.id.slice(-2), 16) % 60)
    const pulse = 1 + Math.sin(time * 0.3 + parseInt(island.id.slice(-2), 16)) * 0.1

    ctx.strokeStyle = `hsla(${borderHue}, 60%, 50%, ${0.15 * pulse})`
    ctx.lineWidth = 1
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2)
  }

  // Nome dell'isola (solo per isole non principali)
  if (!isMainIsland) {
    ctx.font = `${Math.max(10, 12 * Math.min(scaleX, scaleY))}px monospace`
    ctx.fillStyle = `rgba(150, 180, 255, ${0.5 + Math.sin(time * 0.5) * 0.1})`
    ctx.textAlign = 'center'
    ctx.fillText(island.name, x + w / 2, y + 15 * scaleY)
  }
}

// ============================================================================
// SHAPE DRAWING FUNCTIONS
// ============================================================================

// ShapePoint for emergent shapes
interface ShapePoint {
  angle: number
  radius: number
  curvature: number
}

// Draw emergent shape from shape points using Bezier curves
function drawEmergentShape(
  ctx: CanvasRenderingContext2D,
  shapePoints: ShapePoint[],
  radius: number,
  fluidity: number,
  time: number
) {
  if (!shapePoints || shapePoints.length < 3) {
    // Fallback to circle
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    return
  }

  // Calculate actual points with wave animation
  const points = shapePoints.map((p, i) => {
    const waveOffset = Math.sin(time * 2 + i * 0.5) * fluidity * 0.15
    const r = (p.radius + waveOffset) * radius
    return {
      x: Math.cos(p.angle) * r,
      y: Math.sin(p.angle) * r,
      curve: p.curvature
    }
  })

  // Draw using quadratic Bezier curves for smooth organic shape
  ctx.moveTo(points[0].x, points[0].y)
  for (let i = 0; i < points.length; i++) {
    const curr = points[i]
    const next = points[(i + 1) % points.length]
    const midX = (curr.x + next.x) / 2
    const midY = (curr.y + next.y) / 2
    const cpX = midX + curr.curve * (next.y - curr.y) * 0.3
    const cpY = midY - curr.curve * (next.x - curr.x) * 0.3
    ctx.quadraticCurveTo(cpX, cpY, midX, midY)
  }
  ctx.closePath()
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  shapeType: string,
  radius: number,
  vertices: number,
  irregularity: number,
  time: number,
  shapePoints?: ShapePoint[],
  fluidity?: number
) {
  switch (shapeType) {
    case 'emergent':
      if (shapePoints && shapePoints.length >= 3) {
        drawEmergentShape(ctx, shapePoints, radius, fluidity || 0.5, time)
      } else {
        ctx.arc(0, 0, radius, 0, Math.PI * 2)
      }
      break

    case 'circle':
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
      break

    case 'blob':
      drawBlob(ctx, radius, vertices || 8, irregularity, time)
      break

    case 'polygon':
      drawPolygon(ctx, radius, vertices || 5)
      break

    case 'star':
      drawStar(ctx, radius, vertices || 5, irregularity)
      break

    case 'flower':
      drawFlower(ctx, radius, vertices || 6, irregularity, time)
      break

    case 'crystal':
      drawCrystal(ctx, radius, vertices || 4)
      break

    default:
      ctx.arc(0, 0, radius, 0, Math.PI * 2)
  }
}

function drawBlob(
  ctx: CanvasRenderingContext2D,
  radius: number,
  points: number,
  irregularity: number,
  time: number
) {
  ctx.moveTo(radius, 0)
  for (let i = 0; i <= points; i++) {
    const angle = (i / points) * Math.PI * 2
    // Variazione organica basata su tempo e posizione
    const variation = 1 + Math.sin(angle * 3 + time) * irregularity * 0.3
    const r = radius * variation
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
  }
  ctx.closePath()
}

function drawPolygon(ctx: CanvasRenderingContext2D, radius: number, sides: number) {
  const angleStep = (Math.PI * 2) / sides
  ctx.moveTo(radius, 0)
  for (let i = 1; i <= sides; i++) {
    const angle = i * angleStep
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  ctx.closePath()
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  radius: number,
  points: number,
  irregularity: number
) {
  const innerRadius = radius * (0.4 + irregularity * 0.2)
  const angleStep = Math.PI / points

  ctx.moveTo(radius, 0)
  for (let i = 1; i <= points * 2; i++) {
    const angle = i * angleStep
    const r = i % 2 === 0 ? radius : innerRadius
    ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
  }
  ctx.closePath()
}

function drawFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petals: number,
  irregularity: number,
  time: number
) {
  // Petali con curve di Bezier
  for (let i = 0; i < petals; i++) {
    const angle = (i / petals) * Math.PI * 2
    const nextAngle = ((i + 1) / petals) * Math.PI * 2
    const midAngle = (angle + nextAngle) / 2

    // Variazione per rendering organico
    const petalSize = radius * (0.9 + Math.sin(time + i) * irregularity * 0.2)

    const startX = Math.cos(angle) * radius * 0.3
    const startY = Math.sin(angle) * radius * 0.3
    const endX = Math.cos(nextAngle) * radius * 0.3
    const endY = Math.sin(nextAngle) * radius * 0.3
    const ctrlX = Math.cos(midAngle) * petalSize
    const ctrlY = Math.sin(midAngle) * petalSize

    if (i === 0) ctx.moveTo(startX, startY)
    ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY)
  }
  ctx.closePath()
}

function drawCrystal(ctx: CanvasRenderingContext2D, radius: number, facets: number) {
  // Cristallo con facce asimmetriche
  const angles = []
  for (let i = 0; i < facets; i++) {
    angles.push((i / facets) * Math.PI * 2 + (i % 2 === 0 ? 0.1 : -0.1))
  }

  ctx.moveTo(Math.cos(angles[0]) * radius, Math.sin(angles[0]) * radius)
  for (let i = 1; i < facets; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.7
    ctx.lineTo(Math.cos(angles[i]) * r, Math.sin(angles[i]) * r)
  }
  ctx.closePath()
}

// ============================================================================
// ENVIRONMENT EFFECTS DRAWING
// ============================================================================

/**
 * Disegna un campo energetico come un gradiente radiale.
 */
function drawEnergyField(
  ctx: CanvasRenderingContext2D,
  field: EnergyField,
  scaleX: number,
  scaleY: number,
  time: number
) {
  const x = field.center.x * scaleX
  const y = field.center.y * scaleY
  const radius = field.radius * Math.min(scaleX, scaleY)

  // Pulsazione
  const pulse = 1 + Math.sin(time * field.pulseSpeed) * 0.1
  const effectiveRadius = radius * pulse

  // Gradiente radiale
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, effectiveRadius)

  // Colore basato sul tipo di campo
  let innerColor = field.color
  let outerColor = field.color.replace(/[\d.]+\)$/, '0)')

  gradient.addColorStop(0, innerColor)
  gradient.addColorStop(0.5, field.color.replace(/[\d.]+\)$/, `${field.intensity * 0.5})`))
  gradient.addColorStop(1, outerColor)

  ctx.beginPath()
  ctx.arc(x, y, effectiveRadius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Bordo sottile
  if (field.intensity > 0.4) {
    ctx.strokeStyle = field.color.replace(/[\d.]+\)$/, `${field.intensity * 0.3})`)
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

/**
 * Disegna una corrente come linee fluenti.
 */
function drawCurrent(
  ctx: CanvasRenderingContext2D,
  current: Current,
  scaleX: number,
  scaleY: number,
  time: number
) {
  if (current.opacity < 0.01) return

  const center = current.center || current.origin

  switch (current.type) {
    case 'stream':
    case 'drift':
      drawStreamCurrent(ctx, current, scaleX, scaleY, time)
      break
    case 'vortex':
      drawVortexCurrent(ctx, current, scaleX, scaleY, time)
      break
    case 'pulse':
      drawPulseCurrent(ctx, current, scaleX, scaleY, time)
      break
  }
}

function drawStreamCurrent(
  ctx: CanvasRenderingContext2D,
  current: Current,
  scaleX: number,
  scaleY: number,
  time: number
) {
  const numLines = 5
  ctx.strokeStyle = current.color.replace(/[\d.]+\)$/, `${current.opacity})`)
  ctx.lineWidth = 1

  for (let i = 0; i < numLines; i++) {
    const offset = (time * current.speed + i * 0.2) % 1
    const perpX = -current.direction.y
    const perpY = current.direction.x
    const spread = (i - numLines / 2) * (current.radius / numLines) * 2

    const startX = (current.origin.x + perpX * spread) * scaleX
    const startY = (current.origin.y + perpY * spread) * scaleY
    const endX = startX + current.direction.x * current.radius * scaleX * offset
    const endY = startY + current.direction.y * current.radius * scaleY * offset

    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.lineTo(endX, endY)
    ctx.stroke()
  }
}

function drawVortexCurrent(
  ctx: CanvasRenderingContext2D,
  current: Current,
  scaleX: number,
  scaleY: number,
  time: number
) {
  if (!current.center) return

  const cx = current.center.x * scaleX
  const cy = current.center.y * scaleY
  const radius = current.radius * Math.min(scaleX, scaleY)

  ctx.strokeStyle = current.color.replace(/[\d.]+\)$/, `${current.opacity})`)
  ctx.lineWidth = 1.5

  // Spirale
  ctx.beginPath()
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 4 + time * current.speed
    const r = (i / 60) * radius
    const x = cx + Math.cos(angle) * r
    const y = cy + Math.sin(angle) * r

    if (i === 0) {
      ctx.moveTo(x, y)
    } else {
      ctx.lineTo(x, y)
    }
  }
  ctx.stroke()
}

function drawPulseCurrent(
  ctx: CanvasRenderingContext2D,
  current: Current,
  scaleX: number,
  scaleY: number,
  time: number
) {
  const x = current.origin.x * scaleX
  const y = current.origin.y * scaleY
  const maxRadius = current.radius * Math.min(scaleX, scaleY)

  // Cerchi concentrici che si espandono
  for (let i = 0; i < 3; i++) {
    const phase = ((time * current.speed + i / 3) % 1)
    const radius = phase * maxRadius
    const alpha = (1 - phase) * current.opacity

    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.strokeStyle = current.color.replace(/[\d.]+\)$/, `${alpha})`)
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

/**
 * Disegna un'onda che si espande.
 */
function drawWave(
  ctx: CanvasRenderingContext2D,
  wave: Wave,
  scaleX: number,
  scaleY: number
) {
  const x = wave.origin.x * scaleX
  const y = wave.origin.y * scaleY
  const radius = wave.radius * Math.min(scaleX, scaleY)

  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.strokeStyle = wave.color.replace(/[\d.]+\)$/, `${wave.opacity})`)
  ctx.lineWidth = wave.thickness
  ctx.stroke()
}

/**
 * Frontier zones - disabled to prevent visible world boundaries.
 * The world now blends seamlessly into the cosmic background.
 */
function drawFrontierZones(
  ctx: CanvasRenderingContext2D,
  worldW: number,
  worldH: number,
  scaleX: number,
  scaleY: number,
  offsetX: number,
  offsetY: number,
  time: number
) {
  // Intentionally empty - no frontier zones to avoid visible boundaries
  // All edge blending is now done via vignette overlays AFTER ctx.restore()
}

// ============================================================================
// COSMIC EVENTS DRAWING
// ============================================================================

/**
 * Disegna un evento cosmico.
 */
function drawCosmicEvent(
  ctx: CanvasRenderingContext2D,
  event: CosmicEvent,
  width: number,
  height: number,
  time: number
) {
  const instructions = getEventRenderInstructions(event, width, height, time)

  for (const instruction of instructions) {
    executeRenderInstruction(ctx, instruction)
  }
}

function executeRenderInstruction(
  ctx: CanvasRenderingContext2D,
  instruction: RenderInstruction
) {
  const { type, data } = instruction

  switch (type) {
    case 'rect':
      ctx.fillStyle = data.color as string
      ctx.fillRect(
        data.x as number,
        data.y as number,
        data.width as number,
        data.height as number
      )
      break

    case 'circle':
      ctx.beginPath()
      ctx.arc(
        data.x as number,
        data.y as number,
        data.radius as number,
        0,
        Math.PI * 2
      )
      if (data.stroke) {
        ctx.strokeStyle = data.color as string
        ctx.lineWidth = (data.strokeWidth as number) || 1
        ctx.stroke()
      } else {
        ctx.fillStyle = data.color as string
        ctx.fill()
      }
      break

    case 'line':
      ctx.beginPath()
      ctx.moveTo(data.x1 as number, data.y1 as number)
      ctx.lineTo(data.x2 as number, data.y2 as number)
      ctx.strokeStyle = data.color as string
      ctx.lineWidth = (data.width as number) || 1
      ctx.stroke()
      break

    case 'arc':
      ctx.beginPath()
      ctx.arc(
        data.x as number,
        data.y as number,
        data.radius as number,
        data.startAngle as number,
        data.endAngle as number
      )
      ctx.strokeStyle = data.color as string
      ctx.lineWidth = (data.width as number) || 1
      ctx.stroke()
      break

    case 'gradient':
      if (data.type === 'radial') {
        const gradient = ctx.createRadialGradient(
          data.x as number,
          data.y as number,
          0,
          data.x as number,
          data.y as number,
          data.radius as number
        )
        gradient.addColorStop(0, data.color as string)
        gradient.addColorStop(1, (data.color as string).replace(/[\d.]+\)$/, '0)'))

        ctx.beginPath()
        ctx.arc(data.x as number, data.y as number, data.radius as number, 0, Math.PI * 2)
        ctx.fillStyle = gradient
        ctx.fill()
      }
      break

    case 'path':
      const points = data.points as Array<{ x: number; y: number }>
      if (points && points.length > 0) {
        ctx.beginPath()
        ctx.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y)
        }
        if (data.closePath) {
          // Fill to bottom for aurora effect
          if (data.bottomY !== undefined) {
            ctx.lineTo(points[points.length - 1].x, data.bottomY as number)
            ctx.lineTo(points[0].x, data.bottomY as number)
          }
          ctx.closePath()
        }
        if (data.fill) {
          // FIX: Use vertical gradient for aurora to avoid hard edges
          if (data.useGradient && points.length > 0) {
            const minY = Math.min(...points.map(p => p.y))
            const maxY = data.bottomY as number ?? 0
            const gradient = ctx.createLinearGradient(0, minY, 0, maxY)
            const baseColor = data.color as string
            gradient.addColorStop(0, baseColor)
            gradient.addColorStop(0.3, baseColor.replace(/[\d.]+\)$/, '0.15)'))
            gradient.addColorStop(1, baseColor.replace(/[\d.]+\)$/, '0)'))
            ctx.fillStyle = gradient
          } else {
            ctx.fillStyle = data.color as string
          }
          ctx.fill()
        } else {
          ctx.strokeStyle = data.color as string
          ctx.lineWidth = (data.lineWidth as number) || 1
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.stroke()
        }
      }
      break
  }
}

// ============================================================================
// ENHANCED ANIMA DRAWING (with VisualSignature)
// ============================================================================

/**
 * Disegna un'Anima con effetti visivi avanzati basati sulla sua VisualSignature.
 */
function drawEnhancedAnima(
  ctx: CanvasRenderingContext2D,
  anima: InterpolatedAnima,
  signature: VisualSignature,
  canvasWidth: number,
  canvasHeight: number,
  time: number,
  isSelected: boolean,
  tilt: number = 0,
  orbit: number = 0,
  worldDims?: { width: number; height: number; offsetX: number; offsetY: number }
) {
  // Use dynamic world dimensions if provided, fallback to constants
  const worldW = worldDims?.width ?? WORLD_WIDTH
  const worldH = worldDims?.height ?? WORLD_HEIGHT
  const offsetX = worldDims?.offsetX ?? 0
  const offsetY = worldDims?.offsetY ?? 0

  const scaleX = canvasWidth / worldW
  const scaleY = canvasHeight / worldH

  // Get base position - apply offset for worlds with negative coordinates
  const baseX = (anima.displayX - offsetX) * scaleX
  const baseY = (anima.displayY - offsetY) * scaleY

  // Apply 3D projection based on Anima's depth
  // Depth now ranges from -100 (deep underground) to +100 (high in sky)
  // Each Anima has unique depth based on biome, appendages, and random variation
  const animalDepth = anima.depth ?? 0

  const projected = project3D(
    baseX, baseY, animalDepth,
    tilt, orbit,
    canvasWidth / 2, canvasHeight / 2,
    1
  )

  // Skip if not visible (behind camera)
  if (!projected.visible) return

  const x = projected.x
  const y = projected.y
  const depthScale = projected.scale // Use projection scale for size

  const morph = anima.morphology || {
    shapeType: 'circle',
    vertices: 0,
    irregularity: 0.1,
    pulseIntensity: 0.3,
    rotationOffset: 0,
    glowRadius: 1.0,
    coreOpacity: 0.9,
    colorShift: 0,
  }

  // Animae devono essere BEN VISIBILI - sono il centro del mondo!
  // Apply 3D depth scaling to size
  const baseRadius = (4 + anima.size * 2.5) * Math.min(scaleX, scaleY) / 6 * depthScale

  // Calculate pulse from VisualSignature
  const pulseValue = calculatePulseValue(signature.pulse, time)
  const pulse = 1 + pulseValue

  const radius = Math.max(1, baseRadius * pulse)

  // Colors from signature
  const baseColor = signature.baseColor
  const accentColor = signature.accentColor

  // ========================================
  // SHADOW LAYER (3D depth indicator)
  // ========================================
  // L'ombra mostra quanto in alto/basso è l'Anima
  // SHADOWS DISABLED - they create visual noise without adding clarity
  // Cleaner design: animae are colorful glowing entities, no ground shadows needed

  // ========================================
  // AURA LAYER (if present)
  // ========================================
  if (signature.aura.type !== 'none' && signature.aura.opacity > 0) {
    drawAura(ctx, x, y, radius, signature.aura, time)
  }

  // ========================================
  // GLOW LAYER
  // ========================================
  const glowSize = Math.max(1, radius * 1.5 * signature.glow.radius)
  const glowIntensity = signature.glow.intensity

  // Animate glow based on type
  let glowPulse = 1
  switch (signature.glow.type) {
    case 'pulsing':
      glowPulse = 0.8 + Math.sin(time * signature.glow.speed * 2) * 0.2
      break
    case 'flickering':
      glowPulse = 0.7 + Math.random() * 0.3
      break
    case 'breathing':
      glowPulse = 0.9 + Math.sin(time * signature.glow.speed) * 0.1
      break
  }

  const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowSize * glowPulse)
  gradient.addColorStop(0, hslToString({ ...baseColor, a: glowIntensity * 0.8 }))
  gradient.addColorStop(0.4, hslToString({ ...baseColor, a: glowIntensity * 0.3 }))
  gradient.addColorStop(0.7, hslToString({ ...baseColor, a: glowIntensity * 0.1 }))
  gradient.addColorStop(1, hslToString({ ...baseColor, a: 0 }))

  ctx.beginPath()
  ctx.arc(x, y, glowSize * glowPulse, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // ========================================
  // ORBIT PARTICLES
  // ========================================
  for (const orbit of signature.orbits) {
    const particles = calculateOrbitPositions(orbit, time, x, y, radius)
    for (const particle of particles) {
      ctx.beginPath()
      ctx.arc(particle.x, particle.y, Math.max(1, particle.size), 0, Math.PI * 2)
      ctx.fillStyle = hslToString(particle.color)
      ctx.fill()
    }
  }

  // ========================================
  // CORE SHAPE
  // ========================================
  const rotation = (morph.rotationOffset || 0) + time * 0.2

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rotation)

  ctx.beginPath()
  drawShape(ctx, morph.shapeType, radius, morph.vertices || 4, morph.irregularity || 0, time, morph.shapePoints, morph.fluidity)
  ctx.fillStyle = hslToString({ ...baseColor, a: morph.coreOpacity || 0.9 })
  ctx.fill()

  ctx.restore()

  // ========================================
  // APPENDAGES LAYER - ORA CON ANIMAZIONE FLUIDA!
  // ========================================
  if (anima.body && anima.body.appendages && anima.body.appendages.length > 0) {
    drawAppendages(
      ctx, x, y, radius,
      anima.body.appendages,
      anima.hue, time,
      anima.velocityX || 0,
      anima.velocityY || 0,
      anima.rotation || 0,
      anima.movementStyle || 'float'
    )
  }

  // ========================================
  // STATE-BASED EFFECTS
  // ========================================

  // Dreaming particles
  if (anima.state === 'dreaming') {
    for (let i = 0; i < 3; i++) {
      const angle = time * 0.5 + (i * Math.PI * 2) / 3
      const dist = radius * 2 + Math.sin(time * 2 + i) * radius
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist

      ctx.beginPath()
      ctx.arc(px, py, 2, 0, Math.PI * 2)
      ctx.fillStyle = hslToString({ ...accentColor, a: 0.5 })
      ctx.fill()
    }
  }

  // Creating sparkles
  if (anima.state === 'creating') {
    for (let i = 0; i < 5; i++) {
      const angle = time * 2 + (i * Math.PI * 2) / 5
      const dist = radius * 1.5 + Math.sin(time * 3 + i) * radius * 0.5
      const px = x + Math.cos(angle) * dist
      const py = y + Math.sin(angle) * dist
      const sparkleSize = 1 + Math.sin(time * 5 + i) * 0.5

      ctx.beginPath()
      ctx.arc(px, py, sparkleSize, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255, 255, 200, ${0.6 + Math.sin(time * 5 + i) * 0.4})`
      ctx.fill()
    }
  }

  // Bonding connection glow
  if (anima.state === 'bonding') {
    ctx.beginPath()
    ctx.arc(x, y, radius * 2, 0, Math.PI * 2)
    ctx.strokeStyle = hslToString({ ...accentColor, a: 0.3 + Math.sin(time * 2) * 0.2 })
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // Selection ring
  if (isSelected) {
    ctx.beginPath()
    ctx.arc(x, y, radius * 2.5, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
    ctx.lineWidth = 2
    ctx.stroke()

    // Pulsing outer ring
    ctx.beginPath()
    ctx.arc(x, y, radius * 3 + Math.sin(time * 3) * 2, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)'
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Low energy warning
  if (anima.energy < 20) {
    ctx.beginPath()
    ctx.arc(x, y, radius * 1.5, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(255, 100, 100, ${0.3 + Math.sin(time * 5) * 0.3})`
    ctx.lineWidth = 1
    ctx.stroke()
  }
}

/**
 * Disegna l'aura di un'Anima.
 */
function drawAura(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  aura: VisualSignature['aura'],
  time: number
) {
  const spread = radius * aura.spread * 3

  for (let layer = 0; layer < aura.layers; layer++) {
    const layerSpread = spread * (1 + layer * 0.3)
    const layerOpacity = aura.opacity * (1 - layer * 0.3)

    // Animate if enabled
    let wobble = 0
    if (aura.animated) {
      wobble = Math.sin(time * 0.5 + layer) * 2
    }

    const gradient = ctx.createRadialGradient(
      x + wobble,
      y + wobble,
      radius,
      x,
      y,
      layerSpread
    )

    switch (aura.type) {
      case 'radiant':
        gradient.addColorStop(0, `rgba(255, 220, 150, ${layerOpacity})`)
        gradient.addColorStop(1, `rgba(255, 180, 100, 0)`)
        break
      case 'ethereal':
        gradient.addColorStop(0, `rgba(200, 200, 255, ${layerOpacity})`)
        gradient.addColorStop(0.5, `rgba(150, 180, 255, ${layerOpacity * 0.5})`)
        gradient.addColorStop(1, `rgba(100, 150, 255, 0)`)
        break
      case 'electric':
        gradient.addColorStop(0, `rgba(100, 200, 255, ${layerOpacity})`)
        gradient.addColorStop(1, `rgba(50, 150, 255, 0)`)
        break
      case 'misty':
        gradient.addColorStop(0, `rgba(180, 180, 200, ${layerOpacity * 0.5})`)
        gradient.addColorStop(1, `rgba(150, 150, 180, 0)`)
        break
      case 'subtle':
      default:
        gradient.addColorStop(0, `rgba(255, 255, 255, ${layerOpacity * 0.3})`)
        gradient.addColorStop(1, `rgba(200, 200, 200, 0)`)
    }

    ctx.beginPath()
    ctx.arc(x, y, layerSpread, 0, Math.PI * 2)
    ctx.fillStyle = gradient
    ctx.fill()
  }
}

// ============================================================================
// APPENDAGE DRAWING
// ============================================================================

/**
 * Disegna tutti gli appendages di un'Anima.
 * Ogni tipo di appendage ha una rappresentazione visiva unica.
 * ORA CON ANIMAZIONE FLUIDA basata su velocità e movimento!
 */
function drawAppendages(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  baseRadius: number,
  appendages: AnimaAppendage[],
  baseHue: number,
  time: number,
  velocityX: number = 0,
  velocityY: number = 0,
  rotation: number = 0,
  movementStyle: string = 'float'
) {
  // Calcola velocità per animazioni
  const speed = Math.sqrt(velocityX * velocityX + velocityY * velocityY)
  const speedFactor = Math.min(1, speed * 5) // Normalizza velocità

  for (const app of appendages) {
    const hue = (baseHue + app.hueShift + 360) % 360
    const dist = baseRadius * (1.2 + app.size * 0.3)
    const appSize = baseRadius * app.size * app.development * 0.5

    // ANIMAZIONE ORGANICA basata su tipo appendice
    let animOffset = 0
    let scaleAnim = 1

    // Movimento oscillatorio basato su tipo
    switch (app.type) {
      case 'wing':
        // Ali battono più veloce quando si muove
        animOffset = Math.sin(time * (0.3 + speedFactor * 0.5)) * 0.4 * speedFactor
        scaleAnim = 1 + Math.abs(Math.sin(time * 0.4)) * 0.2 * speedFactor
        break
      case 'fin':
        // Pinne ondulano lateralmente
        animOffset = Math.sin(time * 0.25 + app.position) * 0.3 * (0.3 + speedFactor)
        break
      case 'cilia':
        // Cilia vibrano rapidamente
        animOffset = Math.sin(time * 0.6 + app.position * 3) * 0.15
        break
      case 'leg':
        // Zampe si muovono alternandosi
        animOffset = Math.sin(time * 0.35 * (1 + speedFactor) + app.position * 2) * 0.25 * speedFactor
        break
      case 'tendril':
        // Tentacoli ondulano fluidamente
        animOffset = Math.sin(time * 0.15 + app.position) * 0.35
        break
      case 'pseudopod':
        // Pseudopodi pulsano
        scaleAnim = 1 + Math.sin(time * 0.2) * 0.3
        break
      case 'membrane':
        // Membrane pulsano con il movimento
        scaleAnim = 1 + Math.sin(time * 0.25) * 0.15 * (0.5 + speedFactor)
        break
      case 'antenna':
        // Antenne oscillano cercando
        animOffset = Math.sin(time * 0.12) * 0.2
        break
      case 'whisker':
        // Baffi vibrano leggermente
        animOffset = Math.sin(time * 0.4 + app.position * 5) * 0.1
        break
      case 'biolume':
        // Bioluminescenza pulsa
        scaleAnim = 1 + Math.sin(time * 0.18) * 0.25
        break
      default:
        // Leggera oscillazione per tutto il resto
        animOffset = Math.sin(time * 0.1 + app.position) * 0.05
    }

    // Drag effect: appendici si piegano nella direzione opposta al movimento
    const dragAngle = speed > 0.05 ? Math.atan2(-velocityY, -velocityX) * 0.15 * speedFactor : 0

    // Calcola posizioni per appendages simmetrici
    const positions = [app.position]
    if (app.symmetric && app.count > 1) {
      positions.push(app.position + Math.PI) // Lato opposto
    }

    for (let i = 0; i < positions.length; i++) {
      const pos = positions[i]
      // Aggiungi animazione alla posizione + drag
      const animatedPos = pos + animOffset + (i === 1 ? -animOffset : 0) + dragAngle

      const ax = x + Math.cos(animatedPos) * dist
      const ay = y + Math.sin(animatedPos) * dist

      // Passa fattore scala per appendici che pulsano
      drawSingleAppendage(
        ctx, ax, ay,
        appSize * scaleAnim,
        app.type, hue, app.development,
        time, animatedPos, speedFactor
      )
    }
  }
}

/**
 * Disegna un singolo appendage basato sul tipo.
 * speedFactor: 0-1, quanto veloce si sta muovendo l'Anima
 */
function drawSingleAppendage(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  type: string,
  hue: number,
  development: number,
  time: number,
  angle: number,
  speedFactor: number = 0
) {
  const alpha = 0.6 + development * 0.4

  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle + Math.PI / 2) // Punta verso l'esterno

  switch (type) {
    // --- SENSORI ---
    case 'eye':
      drawEye(ctx, size, hue, development, time)
      break
    case 'antenna':
      drawAntenna(ctx, size, hue, development, time)
      break
    case 'ear':
      drawEar(ctx, size, hue, development)
      break
    case 'nose':
      drawNose(ctx, size, hue, development)
      break
    case 'whisker':
      drawWhisker(ctx, size, hue, development, time)
      break

    // --- LOCOMOZIONE ---
    case 'fin':
      drawFin(ctx, size, hue, development, time)
      break
    case 'leg':
      drawLeg(ctx, size, hue, development)
      break
    case 'wing':
      drawWing(ctx, size, hue, development, time)
      break
    case 'cilia':
      drawCilia(ctx, size, hue, development, time)
      break
    case 'membrane':
      drawMembrane(ctx, size, hue, development, time)
      break
    case 'pseudopod':
      drawPseudopod(ctx, size, hue, development, time)
      break

    // --- MANIPOLAZIONE ---
    case 'tendril':
      drawTendril(ctx, size, hue, development, time)
      break
    case 'claw':
      drawClaw(ctx, size, hue, development)
      break

    // --- COMUNICAZIONE ---
    case 'biolume':
      drawBioluminescence(ctx, size, hue, development, time)
      break

    // --- SENSI ALIENI ---
    case 'gravisen':
    case 'magnesen':
    case 'aurasen':
    case 'quantum':
      drawAlienSense(ctx, size, hue, development, time, type)
      break

    // --- DEFAULT (cerchio generico) ---
    default:
      ctx.beginPath()
      ctx.arc(0, 0, Math.max(1, size), 0, Math.PI * 2)
      ctx.fillStyle = `hsla(${hue}, 70%, 60%, ${alpha})`
      ctx.fill()
  }

  ctx.restore()
}

// --- FUNZIONI DI DISEGNO SPECIFICHE ---

function drawEye(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const eyeSize = Math.max(2, size * 1.5)

  // Sclera (bianco dell'occhio)
  ctx.beginPath()
  ctx.arc(0, 0, eyeSize, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(255, 255, 255, ${0.8 + development * 0.2})`
  ctx.fill()

  // Iride colorata
  const irisSize = eyeSize * 0.7
  ctx.beginPath()
  ctx.arc(0, 0, irisSize, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 80%, 50%, 1)`
  ctx.fill()

  // Pupilla (si dilata con il tempo)
  const pupilPulse = 0.3 + Math.sin(time * 2) * 0.1
  const pupilSize = irisSize * pupilPulse
  ctx.beginPath()
  ctx.arc(0, 0, pupilSize, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.9)'
  ctx.fill()

  // Riflesso di luce
  ctx.beginPath()
  ctx.arc(-eyeSize * 0.3, -eyeSize * 0.3, eyeSize * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.fill()
}

function drawAntenna(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const length = size * 3 * development
  const sway = Math.sin(time * 3) * 0.2

  ctx.beginPath()
  ctx.moveTo(0, 0)

  // Curva ondulante
  ctx.quadraticCurveTo(
    length * 0.3 + sway * 10,
    -length * 0.5,
    sway * 15,
    -length
  )

  ctx.strokeStyle = `hsla(${hue}, 60%, 50%, 0.8)`
  ctx.lineWidth = Math.max(1, size * 0.3)
  ctx.lineCap = 'round'
  ctx.stroke()

  // Punta sensibile
  ctx.beginPath()
  ctx.arc(sway * 15, -length, size * 0.4, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue + 30}, 80%, 70%, 0.9)`
  ctx.fill()
}

function drawEar(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number
) {
  const earSize = size * 1.5

  // Forma a ventaglio/orecchio
  ctx.beginPath()
  ctx.ellipse(0, -earSize * 0.3, earSize * 0.6, earSize, 0, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 40%, 60%, ${0.5 + development * 0.3})`
  ctx.fill()
  ctx.strokeStyle = `hsla(${hue}, 50%, 40%, 0.5)`
  ctx.lineWidth = 1
  ctx.stroke()
}

function drawNose(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number
) {
  // Due narici
  const nostrilDist = size * 0.4
  const nostrilSize = size * 0.3

  ctx.beginPath()
  ctx.arc(-nostrilDist, 0, nostrilSize, 0, Math.PI * 2)
  ctx.arc(nostrilDist, 0, nostrilSize, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 30%, 40%, ${0.6 + development * 0.3})`
  ctx.fill()
}

function drawWhisker(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const whiskerCount = 3
  const whiskerLength = size * 4 * development

  for (let i = 0; i < whiskerCount; i++) {
    const spreadAngle = (i - 1) * 0.3
    const sway = Math.sin(time * 2 + i) * 0.1

    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(
      Math.cos(spreadAngle + sway) * whiskerLength,
      -Math.sin(spreadAngle + sway) * whiskerLength
    )
    ctx.strokeStyle = `hsla(${hue}, 20%, 70%, ${0.4 + development * 0.4})`
    ctx.lineWidth = 0.5
    ctx.stroke()
  }
}

function drawFin(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const finWidth = size * 2
  const finHeight = size * 1.5
  const wave = Math.sin(time * 4) * 0.2

  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(-finWidth * 0.5 + wave * 10, -finHeight, -finWidth, 0)
  ctx.quadraticCurveTo(-finWidth * 0.5 + wave * 10, finHeight, 0, 0)
  ctx.closePath()

  ctx.fillStyle = `hsla(${hue}, 60%, 55%, ${0.4 + development * 0.4})`
  ctx.fill()
  ctx.strokeStyle = `hsla(${hue}, 70%, 40%, 0.6)`
  ctx.lineWidth = 1
  ctx.stroke()
}

function drawLeg(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number
) {
  const legLength = size * 2.5 * development

  // Gamba segmentata
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, -legLength * 0.5)
  ctx.lineTo(size * 0.3, -legLength)
  ctx.strokeStyle = `hsla(${hue}, 40%, 45%, 0.8)`
  ctx.lineWidth = Math.max(1, size * 0.4)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()

  // Piede/artiglio
  ctx.beginPath()
  ctx.arc(size * 0.3, -legLength, size * 0.25, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 50%, 35%, 0.9)`
  ctx.fill()
}

function drawWing(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const wingSpan = size * 3
  const flap = Math.sin(time * 6) * 0.3 * development

  ctx.save()
  ctx.rotate(flap)

  // Ala con venature
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(-wingSpan * 0.3, -wingSpan * 0.8, -wingSpan, -wingSpan * 0.3)
  ctx.quadraticCurveTo(-wingSpan * 0.7, 0, 0, 0)
  ctx.closePath()

  // Gradiente trasparente per l'ala
  const gradient = ctx.createLinearGradient(0, 0, -wingSpan, 0)
  gradient.addColorStop(0, `hsla(${hue}, 50%, 60%, ${0.5 + development * 0.3})`)
  gradient.addColorStop(1, `hsla(${hue + 20}, 60%, 70%, 0.2)`)

  ctx.fillStyle = gradient
  ctx.fill()
  ctx.strokeStyle = `hsla(${hue}, 60%, 40%, 0.4)`
  ctx.lineWidth = 0.5
  ctx.stroke()

  ctx.restore()
}

function drawCilia(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const ciliaCount = 5
  const ciliaLength = size * 1.5

  for (let i = 0; i < ciliaCount; i++) {
    const offset = (i - ciliaCount / 2) * (size * 0.4)
    const wave = Math.sin(time * 8 + i * 0.5) * size * 0.3

    ctx.beginPath()
    ctx.moveTo(offset, 0)
    ctx.lineTo(offset + wave, -ciliaLength)
    ctx.strokeStyle = `hsla(${hue}, 50%, 65%, ${0.3 + development * 0.4})`
    ctx.lineWidth = 0.5
    ctx.stroke()
  }
}

function drawMembrane(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const membraneSize = size * 2
  const pulse = 1 + Math.sin(time * 2) * 0.1

  ctx.beginPath()
  ctx.ellipse(0, -membraneSize * 0.3, membraneSize * pulse, membraneSize * 0.6, 0, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 40%, 60%, ${0.2 + development * 0.2})`
  ctx.fill()
  ctx.strokeStyle = `hsla(${hue}, 50%, 50%, 0.4)`
  ctx.lineWidth = 1
  ctx.stroke()
}

function drawPseudopod(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const length = size * 2.5 * development
  const wobble1 = Math.sin(time * 2) * size * 0.5
  const wobble2 = Math.cos(time * 2.5) * size * 0.3

  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(
    wobble1, -length * 0.3,
    wobble2, -length * 0.6,
    wobble1 * 0.5, -length
  )
  ctx.lineTo(wobble1 * 0.5 - size * 0.3, -length + size * 0.2)
  ctx.bezierCurveTo(
    wobble2 - size * 0.3, -length * 0.6,
    wobble1 - size * 0.3, -length * 0.3,
    0, 0
  )
  ctx.closePath()

  ctx.fillStyle = `hsla(${hue}, 50%, 55%, ${0.4 + development * 0.3})`
  ctx.fill()
}

function drawTendril(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const length = size * 4 * development
  const segments = 8

  ctx.beginPath()
  ctx.moveTo(0, 0)

  for (let i = 1; i <= segments; i++) {
    const t = i / segments
    const wave = Math.sin(time * 3 + t * Math.PI * 2) * size * 0.5 * t
    ctx.lineTo(wave, -length * t)
  }

  ctx.strokeStyle = `hsla(${hue}, 60%, 50%, ${0.6 + development * 0.3})`
  ctx.lineWidth = Math.max(1, size * 0.3 * (1 - 0.5))
  ctx.lineCap = 'round'
  ctx.stroke()

  // Punta del tentacolo
  const tipY = -length
  const tipWave = Math.sin(time * 3 + Math.PI * 2) * size * 0.5
  ctx.beginPath()
  ctx.arc(tipWave, tipY, size * 0.25, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue + 20}, 70%, 60%, 0.8)`
  ctx.fill()
}

function drawClaw(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number
) {
  const clawLength = size * 1.5

  // Due artigli
  for (let i = -1; i <= 1; i += 2) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(i * size * 0.3, -clawLength * 0.5, i * size * 0.5, -clawLength)
    ctx.strokeStyle = `hsla(${hue}, 30%, 35%, ${0.7 + development * 0.3})`
    ctx.lineWidth = Math.max(1, size * 0.3)
    ctx.lineCap = 'round'
    ctx.stroke()
  }
}

function drawBioluminescence(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number
) {
  const glowSize = size * 2
  const pulse = 0.5 + Math.sin(time * 4) * 0.5

  // Glow esterno
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, glowSize)
  gradient.addColorStop(0, `hsla(${hue}, 100%, 70%, ${pulse * development})`)
  gradient.addColorStop(0.5, `hsla(${hue}, 90%, 60%, ${pulse * 0.5 * development})`)
  gradient.addColorStop(1, `hsla(${hue}, 80%, 50%, 0)`)

  ctx.beginPath()
  ctx.arc(0, 0, glowSize, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Core luminoso
  ctx.beginPath()
  ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${hue}, 100%, 80%, ${0.8 + pulse * 0.2})`
  ctx.fill()
}

function drawAlienSense(
  ctx: CanvasRenderingContext2D,
  size: number,
  hue: number,
  development: number,
  time: number,
  type: string
) {
  const effectSize = size * 2

  // Effetto alieno: cerchi concentrici pulsanti
  for (let i = 0; i < 3; i++) {
    const phase = (time * 2 + i * 0.3) % 1
    const radius = effectSize * phase
    const alpha = (1 - phase) * development * 0.5

    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    ctx.strokeStyle = `hsla(${hue + i * 30}, 80%, 60%, ${alpha})`
    ctx.lineWidth = 1
    ctx.stroke()
  }

  // Simbolo centrale basato sul tipo
  ctx.beginPath()
  if (type === 'quantum') {
    // Simbolo quantistico (cerchi sovrapposti)
    ctx.arc(-size * 0.2, 0, size * 0.3, 0, Math.PI * 2)
    ctx.arc(size * 0.2, 0, size * 0.3, 0, Math.PI * 2)
  } else {
    ctx.arc(0, 0, size * 0.4, 0, Math.PI * 2)
  }
  ctx.fillStyle = `hsla(${hue}, 90%, 70%, ${0.6 + Math.sin(time * 3) * 0.3})`
  ctx.fill()
}

// ============================================================================
// RESOURCE DRAWING
// ============================================================================

/**
 * Disegna una risorsa fisica nel mondo.
 * Ogni tipo di materiale ha una rappresentazione visiva unica.
 *
 * DISTINZIONE VISIVA PER CATEGORIA (basata su proprietà fisiche):
 * - ORGANIC: Bordo verde, forma morbida, pulsazione lenta (rigenera)
 * - INORGANIC: Bordo blu, forma angolare, statico (massa alta, no regen)
 * - ALIEN: Bordo viola/magenta, glow intenso, effetti esotici (emette forza)
 *
 * Le Animae invece hanno:
 * - Glow radiale prominente (non le risorse)
 * - Nessun bordo spesso
 * - Forme organiche che pulsano
 */
function drawResource(
  ctx: CanvasRenderingContext2D,
  resource: ResourceSnapshot,
  scaleX: number,
  scaleY: number,
  time: number,
  offsetX: number,
  offsetY: number,
  category: 'organic' | 'inorganic' | 'alien' = 'organic',
  tilt: number = 0,
  orbit: number = 0,
  canvasWidth: number = 0,
  canvasHeight: number = 0
) {
  // Calcola posizione base
  const baseX = (resource.position.x - offsetX) * scaleX
  const baseY = (resource.position.y - offsetY) * scaleY

  // Resources stay on the SAME visual plane as Animae for consistency
  // Only slight depth variation to avoid z-fighting, but all on surface level
  // This fixes the "different plane" issue where inorganic looked disconnected
  let resourceDepth = resource.depth ?? 0
  if (category === 'organic') resourceDepth = (resourceDepth || 0) * 2 // Very slight
  else if (category === 'inorganic') resourceDepth = (resourceDepth || 0) * 2 // Same as organic
  else if (category === 'alien') resourceDepth = (resourceDepth || 0) * 5 // Slight variation for alien

  // Applica proiezione 3D se abbiamo le dimensioni del canvas
  let x = baseX
  let y = baseY
  let depthScale = 1

  if (canvasWidth > 0 && canvasHeight > 0 && (Math.abs(tilt) > 0.1 || Math.abs(orbit) > 0.1)) {
    const projected = project3D(
      baseX, baseY, resourceDepth,
      tilt, orbit,
      canvasWidth / 2, canvasHeight / 2,
      1
    )

    if (!projected.visible) return // Risorsa dietro la camera

    x = projected.x
    y = projected.y
    depthScale = projected.scale
  }

  const visual = resource.visual

  // Base size - SMALL and subtle, resources are background indicators not protagonists
  const quantityRatio = resource.quantity / resource.maxQuantity
  const baseSize = 2 + quantityRatio * 2 // 2-4 base units (SMALL)
  const scale = Math.min(scaleX, scaleY)
  // Small resources - approximately 4-8 pixels, subtle indicators
  const size = Math.max(4, baseSize * visual.scale * scale * 0.05 * depthScale)

  // Pulse basato sulla CATEGORIA (emergente dalla fisica)
  // Organic: pulsazione lenta perché rigenera
  // Inorganic: quasi statico (massa alta, stabile)
  // Alien: pulsazione veloce e irregolare (forze esotiche)
  let pulse = 1
  if (category === 'organic') {
    pulse = 1 + Math.sin(time * 0.8) * 0.08 // Lento, naturale
  } else if (category === 'alien' && visual.glowing) {
    pulse = 1 + Math.sin(time * visual.pulseRate * 2) * 0.12 * visual.glowIntensity // Veloce, alieno
  } else if (visual.glowing && visual.pulseRate > 0) {
    pulse = 1 + Math.sin(time * visual.pulseRate) * 0.03 // Minimo per inorganico
  }

  // Opacity - risorse MOLTO trasparenti, sono indicatori non protagonisti
  const baseOpacity = 0.4 // Very transparent - background elements
  const depthOpacity = baseOpacity * (resource.depth === 0 ? 1 : (resource.depth > 0 ? 0.7 : 0.5))

  // COLORI DISTINTIVI PER CATEGORIA (overlay sul colore base dalla fisica)
  const categoryColors = {
    organic: { borderHue: 100, borderSat: 60, markerColor: 'rgba(100, 200, 100, 0.4)' },
    inorganic: { borderHue: 210, borderSat: 50, markerColor: 'rgba(100, 150, 220, 0.4)' },
    alien: { borderHue: 280, borderSat: 70, markerColor: 'rgba(200, 100, 255, 0.5)' },
  }
  const catColor = categoryColors[category]

  ctx.save()
  ctx.translate(x, y)

  // NO SHADOWS - cleaner look, resources are subtle indicators
  // Shadows were creating visual noise and confusion

  // FORMA PRINCIPALE con colori dalla fisica + influenza categoria
  ctx.beginPath()
  drawResourceShape(ctx, visual.shape, size * pulse, time, resource.type)

  // Gradiente interno - usa il colore dalla fisica
  const gradient = ctx.createRadialGradient(
    -size * 0.2, -size * 0.2, 0,
    0, 0, size * 1.2
  )
  const matSaturation = Math.max(20, visual.saturation - 30)
  gradient.addColorStop(0, `hsla(${visual.hue}, ${matSaturation}%, ${visual.lightness + 15}%, ${0.95 * depthOpacity})`)
  gradient.addColorStop(0.6, `hsla(${visual.hue}, ${matSaturation}%, ${visual.lightness}%, ${0.9 * depthOpacity})`)
  gradient.addColorStop(1, `hsla(${visual.hue}, ${matSaturation}%, ${visual.lightness - 10}%, ${0.85 * depthOpacity})`)

  ctx.fillStyle = gradient
  ctx.fill()

  // Reset shadow per bordo
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0

  // BORDO COLORATO PER CATEGORIA (distintivo!)
  ctx.beginPath()
  drawResourceShape(ctx, visual.shape, size * pulse, time, resource.type)
  // Usa il colore della categoria per il bordo
  ctx.strokeStyle = `hsla(${catColor.borderHue}, ${catColor.borderSat}%, 45%, ${0.9 * depthOpacity})`
  ctx.lineWidth = category === 'alien' ? 2.5 : 2
  ctx.stroke()

  // PATTERN INTERNO per texture
  drawResourcePattern(ctx, visual.shape, size * pulse, visual.hue, matSaturation, visual.lightness, depthOpacity, resource.type)

  // HIGHLIGHT per effetto lucido
  ctx.beginPath()
  ctx.arc(-size * 0.25, -size * 0.25, size * 0.3, 0, Math.PI * 2)
  ctx.fillStyle = `hsla(${visual.hue}, ${matSaturation - 10}%, ${Math.min(90, visual.lightness + 30)}%, ${0.3 * depthOpacity})`
  ctx.fill()

  // INDICATORE CATEGORIA - piccolo marker colorato
  ctx.beginPath()
  ctx.arc(size * 0.6, -size * 0.6, size * 0.2, 0, Math.PI * 2)
  ctx.fillStyle = catColor.markerColor
  ctx.fill()

  // GLOW ESTERNO - più intenso per ALIEN
  if (visual.glowing && visual.glowIntensity > 0.3) {
    ctx.beginPath()
    ctx.arc(0, 0, size * 1.4, 0, Math.PI * 2)
    const glowIntensity = category === 'alien' ? visual.glowIntensity * 1.5 : visual.glowIntensity
    const glowGradient = ctx.createRadialGradient(0, 0, size * 0.8, 0, 0, size * 1.5)
    glowGradient.addColorStop(0, `hsla(${visual.hue}, ${visual.saturation}%, ${visual.lightness + 10}%, ${0.15 * glowIntensity * depthOpacity})`)
    glowGradient.addColorStop(1, `hsla(${visual.hue}, ${visual.saturation}%, ${visual.lightness}%, 0)`)
    ctx.fillStyle = glowGradient
    ctx.fill()
  }

  ctx.restore()
}

/**
 * Disegna pattern interno per texture delle risorse
 */
function drawResourcePattern(
  ctx: CanvasRenderingContext2D,
  shape: string,
  size: number,
  hue: number,
  saturation: number,
  lightness: number,
  opacity: number,
  resourceType: string
) {
  ctx.save()
  ctx.globalAlpha = 0.3 * opacity

  switch (resourceType) {
    case 'mineral':
    case 'rock':
      // Pattern a linee per minerali/rocce
      ctx.strokeStyle = `hsl(${hue}, ${saturation - 10}%, ${lightness - 20}%)`
      ctx.lineWidth = 0.5
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath()
        ctx.moveTo(i * size * 0.2, -size * 0.6)
        ctx.lineTo(i * size * 0.2 + size * 0.1, size * 0.6)
        ctx.stroke()
      }
      break

    case 'crystalEnergy':
      // Pattern a stella per cristalli
      ctx.strokeStyle = `hsl(${hue}, ${saturation + 20}%, ${lightness + 20}%)`
      ctx.lineWidth = 1
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.lineTo(Math.cos(angle) * size * 0.5, Math.sin(angle) * size * 0.5)
        ctx.stroke()
      }
      break

    case 'organic':
      // Pattern a punti per organico
      ctx.fillStyle = `hsl(${hue}, ${saturation}%, ${lightness - 15}%)`
      for (let i = 0; i < 5; i++) {
        const px = (Math.random() - 0.5) * size
        const py = (Math.random() - 0.5) * size
        ctx.beginPath()
        ctx.arc(px, py, size * 0.08, 0, Math.PI * 2)
        ctx.fill()
      }
      break

    case 'voidMatter':
      // Pattern a cerchi concentrici per void
      ctx.strokeStyle = `hsl(${hue}, ${saturation}%, ${lightness + 10}%)`
      ctx.lineWidth = 0.5
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath()
        ctx.arc(0, 0, size * 0.25 * i, 0, Math.PI * 2)
        ctx.stroke()
      }
      break

    case 'quantumFlux':
      // Pattern caotico per quantum
      ctx.strokeStyle = `hsl(${(hue + 180) % 360}, ${saturation}%, ${lightness}%)`
      ctx.lineWidth = 0.5
      ctx.beginPath()
      ctx.moveTo(-size * 0.3, -size * 0.3)
      ctx.bezierCurveTo(size * 0.3, -size * 0.1, -size * 0.1, size * 0.3, size * 0.2, size * 0.2)
      ctx.stroke()
      break
  }

  ctx.restore()
}

/**
 * Disegna la forma specifica di una risorsa.
 */
function drawResourceShape(
  ctx: CanvasRenderingContext2D,
  shape: string,
  size: number,
  time: number,
  resourceType: string
) {
  // SIMPLIFIED SHAPES - clean, minimal, not distracting
  // Resources are background indicators, not the main show
  switch (shape) {
    case 'blob':
    case 'drop':
      // Simple soft circle for organic resources
      ctx.arc(0, 0, size, 0, Math.PI * 2)
      break

    case 'crystal':
      // Simple diamond for crystals
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.7, 0)
      ctx.lineTo(0, size)
      ctx.lineTo(-size * 0.7, 0)
      ctx.closePath()
      break

    case 'rock':
      // Simple hexagon for rocks - clean, not irregular
      const sides = 6
      for (let i = 0; i < sides; i++) {
        const angle = (i / sides) * Math.PI * 2 - Math.PI / 2
        if (i === 0) {
          ctx.moveTo(Math.cos(angle) * size, Math.sin(angle) * size)
        } else {
          ctx.lineTo(Math.cos(angle) * size, Math.sin(angle) * size)
        }
      }
      ctx.closePath()
      break

    case 'swirl':
    case 'void':
      // Simple circle with slight glow effect
      ctx.arc(0, 0, size, 0, Math.PI * 2)
      break

    case 'star':
      // Simple 4-point star - clean and recognizable
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.3, -size * 0.3)
      ctx.lineTo(size, 0)
      ctx.lineTo(size * 0.3, size * 0.3)
      ctx.lineTo(0, size)
      ctx.lineTo(-size * 0.3, size * 0.3)
      ctx.lineTo(-size, 0)
      ctx.lineTo(-size * 0.3, -size * 0.3)
      ctx.closePath()
      break

    case 'hourglass':
      // Simple triangle pair
      ctx.moveTo(0, -size)
      ctx.lineTo(size * 0.6, 0)
      ctx.lineTo(0, size)
      ctx.lineTo(-size * 0.6, 0)
      ctx.closePath()
      break

    default:
      // Simple circle - clean default
      ctx.arc(0, 0, size, 0, Math.PI * 2)
  }
}

// ============================================================================
// WEATHER EFFECT DRAWING
// ============================================================================

/**
 * Disegna un effetto meteorologico.
 * Ogni tipo di meteo ha effetti visivi distinti.
 * Ora con supporto proiezione 3D per sincronizzarsi con il resto del mondo.
 */
function drawWeatherEffect(
  ctx: CanvasRenderingContext2D,
  weather: WeatherSnapshot,
  scaleX: number,
  scaleY: number,
  time: number,
  offsetX: number,
  offsetY: number,
  tilt: number = 0,
  orbit: number = 0,
  canvasWidth: number = 0,
  canvasHeight: number = 0
) {
  const baseX = (weather.position.x - offsetX) * scaleX
  const baseY = (weather.position.y - offsetY) * scaleY

  // Gli eventi meteo hanno profondità diverse in base al tipo:
  // - Rain/CrystalShower: cadono dall'alto (Z = 50-80)
  // - Wind/VoidBreeze: nell'aria (Z = 30-50)
  // - DreamFog: basso al suolo (Z = 5-15)
  // - GravityStorm/TimeRipple/QuantumFlicker: fluttuano a varie altezze (Z = 20-60)
  let weatherDepth = 40 // Default medio-alto
  switch (weather.type) {
    case 'rain':
    case 'crystalShower':
      weatherDepth = 60 + Math.sin(time * 0.5) * 20 // 40-80, effetto caduta
      break
    case 'wind':
    case 'voidBreeze':
      weatherDepth = 35 + Math.sin(time * 0.3) * 15 // 20-50
      break
    case 'dreamFog':
      weatherDepth = 10 + Math.sin(time * 0.2) * 5 // 5-15, nebbia bassa
      break
    case 'gravityStorm':
      weatherDepth = 45 + Math.sin(time * 0.7) * 15 // 30-60
      break
    case 'timeRipple':
      weatherDepth = 30 + Math.sin(time * 0.4) * 20 // 10-50
      break
    case 'quantumFlicker':
      weatherDepth = 40 + Math.sin(time * 1.2) * 30 // 10-70, molto variabile
      break
  }

  // Applica proiezione 3D
  let x = baseX
  let y = baseY
  let depthScale = 1

  if (canvasWidth > 0 && canvasHeight > 0 && (Math.abs(tilt) > 0.1 || Math.abs(orbit) > 0.1)) {
    const projected = project3D(
      baseX, baseY, weatherDepth,
      tilt, orbit,
      canvasWidth / 2, canvasHeight / 2,
      1
    )

    if (!projected.visible) return // Evento dietro la camera

    x = projected.x
    y = projected.y
    depthScale = projected.scale
  }

  // Scala il raggio in base alla proiezione 3D
  const radius = weather.radius * Math.min(scaleX, scaleY) * depthScale
  const intensity = weather.intensity

  switch (weather.type) {
    case 'clear':
      // Nessun effetto visivo
      break

    case 'wind':
      drawWindEffect(ctx, x, y, radius, intensity, time)
      break

    case 'rain':
      drawRainEffect(ctx, x, y, radius, intensity, time)
      break

    case 'gravityStorm':
      drawGravityStormEffect(ctx, x, y, radius, intensity, time)
      break

    case 'timeRipple':
      drawTimeRippleEffect(ctx, x, y, radius, intensity, time)
      break

    case 'voidBreeze':
      drawVoidBreezeEffect(ctx, x, y, radius, intensity, time)
      break

    case 'crystalShower':
      drawCrystalShowerEffect(ctx, x, y, radius, intensity, time)
      break

    case 'dreamFog':
      drawDreamFogEffect(ctx, x, y, radius, intensity, time)
      break

    case 'quantumFlicker':
      drawQuantumFlickerEffect(ctx, x, y, radius, intensity, time)
      break
  }
}

function drawWindEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Enhanced wind effect - more visible with multiple layers
  const effectRadius = radius * 1.5 // Larger area
  const numLines = 12 // More lines

  // Background glow for wind area
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, effectRadius)
  gradient.addColorStop(0, `rgba(200, 220, 255, ${intensity * 0.15})`)
  gradient.addColorStop(0.5, `rgba(180, 200, 255, ${intensity * 0.08})`)
  gradient.addColorStop(1, 'rgba(150, 180, 255, 0)')
  ctx.beginPath()
  ctx.arc(x, y, effectRadius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Wind lines - more visible
  ctx.strokeStyle = `rgba(200, 220, 255, ${0.4 + intensity * 0.5})`
  ctx.lineWidth = 2

  for (let i = 0; i < numLines; i++) {
    const offset = (time * 2 + i * 0.5) % 2 - 1
    const lineY = y + (i - numLines / 2) * (effectRadius / numLines) * 2

    ctx.beginPath()
    ctx.moveTo(x - effectRadius, lineY + Math.sin(time + i) * 8)
    ctx.quadraticCurveTo(
      x,
      lineY + Math.sin(time * 2 + i) * 15 * offset,
      x + effectRadius,
      lineY + Math.sin(time + i + 1) * 8
    )
    ctx.stroke()
  }

  // Add floating particles
  ctx.fillStyle = `rgba(220, 240, 255, ${0.5 + intensity * 0.4})`
  for (let i = 0; i < 8; i++) {
    const px = x + Math.sin(time * 1.5 + i * 0.8) * effectRadius * 0.8
    const py = y + Math.cos(time * 0.8 + i * 1.2) * effectRadius * 0.5
    ctx.beginPath()
    ctx.arc(px, py, 2 + Math.sin(time * 3 + i) * 1, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawRainEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Enhanced rain effect - more visible
  const effectRadius = radius * 1.5

  // Misty background glow
  const mistGradient = ctx.createRadialGradient(x, y, 0, x, y, effectRadius)
  mistGradient.addColorStop(0, `rgba(100, 150, 255, ${0.2 + intensity * 0.15})`)
  mistGradient.addColorStop(0.5, `rgba(80, 130, 230, ${0.1 + intensity * 0.1})`)
  mistGradient.addColorStop(1, 'rgba(60, 110, 200, 0)')
  ctx.beginPath()
  ctx.arc(x, y, effectRadius, 0, Math.PI * 2)
  ctx.fillStyle = mistGradient
  ctx.fill()

  // Rain drops - more and more visible
  const numDrops = Math.floor(40 * intensity)
  ctx.lineWidth = 2

  for (let i = 0; i < numDrops; i++) {
    const dropX = x + (Math.sin(i * 1.7) * 2 - 1) * effectRadius
    const dropY = y + ((time * 4 + i * 0.25) % 2 - 1) * effectRadius
    const dropLength = 6 + Math.random() * 8
    const dropAlpha = 0.5 + intensity * 0.4

    ctx.strokeStyle = `rgba(150, 190, 255, ${dropAlpha})`
    ctx.beginPath()
    ctx.moveTo(dropX, dropY)
    ctx.lineTo(dropX - 1, dropY + dropLength)
    ctx.stroke()
  }

  // Splash effects at bottom
  for (let i = 0; i < 5; i++) {
    const splashX = x + (Math.sin(i * 2.1 + time) * 2 - 1) * effectRadius * 0.7
    const splashY = y + effectRadius * 0.4
    const splashSize = 3 + Math.sin(time * 5 + i * 1.5) * 2

    ctx.beginPath()
    ctx.arc(splashX, splashY, splashSize, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(150, 200, 255, ${0.3 + intensity * 0.3})`
    ctx.fill()
  }
}

function drawGravityStormEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Enhanced gravity storm - dramatic red vortex
  const effectRadius = radius * 1.8
  const numLines = 16
  const gravityAngle = time * 2

  // Intense background glow
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, effectRadius)
  gradient.addColorStop(0, `rgba(255, 80, 30, ${0.35 + intensity * 0.25})`)
  gradient.addColorStop(0.4, `rgba(255, 50, 0, ${0.2 + intensity * 0.15})`)
  gradient.addColorStop(0.7, `rgba(200, 30, 0, ${0.1 + intensity * 0.1})`)
  gradient.addColorStop(1, 'rgba(150, 0, 0, 0)')
  ctx.beginPath()
  ctx.arc(x, y, effectRadius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Unstable gravity center
  const centerX = x + Math.cos(gravityAngle) * effectRadius * 0.2
  const centerY = y + Math.sin(gravityAngle * 1.3) * effectRadius * 0.2

  // Converging distortion lines
  ctx.lineWidth = 3
  for (let i = 0; i < numLines; i++) {
    const angle = (i / numLines) * Math.PI * 2 + time * 0.5
    const startX = x + Math.cos(angle) * effectRadius
    const startY = y + Math.sin(angle) * effectRadius
    const lineAlpha = 0.4 + intensity * 0.5

    ctx.strokeStyle = `rgba(255, 120, 80, ${lineAlpha})`
    ctx.beginPath()
    ctx.moveTo(startX, startY)
    ctx.lineTo(centerX, centerY)
    ctx.stroke()
  }

  // Central vortex
  ctx.beginPath()
  ctx.arc(centerX, centerY, 8 + Math.sin(time * 4) * 3, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(255, 200, 100, ${0.6 + intensity * 0.3})`
  ctx.fill()

  // Debris particles
  for (let i = 0; i < 10; i++) {
    const angle = time * 2 + (i / 10) * Math.PI * 2
    const dist = effectRadius * 0.3 + Math.sin(time * 3 + i) * effectRadius * 0.4
    const px = x + Math.cos(angle) * dist
    const py = y + Math.sin(angle) * dist

    ctx.beginPath()
    ctx.arc(px, py, 3, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(255, 150, 80, ${0.5 + intensity * 0.3})`
    ctx.fill()
  }
}

function drawTimeRippleEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Cerchi concentrici che si espandono lentamente
  const numRings = 5

  for (let i = 0; i < numRings; i++) {
    const phase = ((time * 0.3 + i / numRings) % 1)
    const ringRadius = radius * phase
    const alpha = (1 - phase) * intensity * 0.7

    ctx.beginPath()
    ctx.arc(x, y, ringRadius, 0, Math.PI * 2)
    ctx.strokeStyle = `rgba(200, 180, 255, ${alpha})`
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // Gradiente viola-blu per distorsione temporale
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `rgba(150, 100, 255, ${intensity * 0.35})`)
  gradient.addColorStop(1, 'rgba(100, 50, 200, 0)')

  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()
}

function drawVoidBreezeEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Particelle che salgono verso l'alto (anti-gravità)
  const numParticles = Math.floor(15 * intensity)

  for (let i = 0; i < numParticles; i++) {
    const px = x + (Math.sin(i * 2.3) * 2 - 1) * radius * 0.8
    const pyBase = y + ((1 - (time * 0.5 + i * 0.1) % 1) * 2 - 1) * radius
    const size = 2 + Math.random() * 2

    ctx.beginPath()
    ctx.arc(px, pyBase, size, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(50, 0, 100, ${intensity * 0.6})`
    ctx.fill()
  }

  // Gradiente scuro del vuoto
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
  gradient.addColorStop(0, `rgba(20, 0, 50, ${intensity * 0.5})`)
  gradient.addColorStop(0.7, `rgba(30, 0, 60, ${intensity * 0.25})`)
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()
}

function drawCrystalShowerEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Enhanced crystal shower - magical sparkling effect
  const effectRadius = radius * 1.5
  const numCrystals = Math.floor(25 * intensity)

  // Brilliant cyan glow background
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, effectRadius)
  gradient.addColorStop(0, `rgba(100, 255, 255, ${0.3 + intensity * 0.25})`)
  gradient.addColorStop(0.4, `rgba(80, 220, 255, ${0.15 + intensity * 0.15})`)
  gradient.addColorStop(1, 'rgba(50, 180, 255, 0)')
  ctx.beginPath()
  ctx.arc(x, y, effectRadius, 0, Math.PI * 2)
  ctx.fillStyle = gradient
  ctx.fill()

  // Falling crystals
  for (let i = 0; i < numCrystals; i++) {
    const cx = x + (Math.sin(i * 1.9 + time * 0.2) * 2 - 1) * effectRadius * 0.9
    const cyPhase = (time * 0.6 + i * 0.12) % 1
    const cy = y + (cyPhase * 2 - 1) * effectRadius
    const size = 5 + Math.sin(time * 3 + i) * 2
    const alpha = 0.4 + (1 - cyPhase) * intensity * 0.5

    // Crystal shape with glow
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(time * 2 + i)

    // Glow around crystal
    const crystalGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2)
    crystalGlow.addColorStop(0, `hsla(${180 + i * 15}, 90%, 80%, ${alpha * 0.5})`)
    crystalGlow.addColorStop(1, `hsla(${180 + i * 15}, 80%, 70%, 0)`)
    ctx.beginPath()
    ctx.arc(0, 0, size * 2, 0, Math.PI * 2)
    ctx.fillStyle = crystalGlow
    ctx.fill()

    // Crystal diamond shape
    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.6, 0)
    ctx.lineTo(0, size)
    ctx.lineTo(-size * 0.6, 0)
    ctx.closePath()
    ctx.fillStyle = `hsla(${180 + i * 15}, 90%, 75%, ${alpha})`
    ctx.fill()

    ctx.restore()
  }

  // Sparkle trail
  for (let i = 0; i < 8; i++) {
    const sparkX = x + Math.sin(time * 2 + i * 0.8) * effectRadius * 0.6
    const sparkY = y + Math.cos(time * 1.5 + i * 1.1) * effectRadius * 0.6
    const sparkSize = 2 + Math.sin(time * 8 + i * 2) * 1

    ctx.beginPath()
    ctx.arc(sparkX, sparkY, sparkSize, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(200, 255, 255, ${0.6 + Math.sin(time * 6 + i) * 0.3})`
    ctx.fill()
  }
}

function drawDreamFogEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Enhanced dream fog - mystical purple mist
  const effectRadius = radius * 1.4
  const numLayers = 4

  // Main fog area with visible gradient
  const mainGradient = ctx.createRadialGradient(x, y, 0, x, y, effectRadius)
  mainGradient.addColorStop(0, `hsla(280, 60%, 60%, ${0.25 + intensity * 0.2})`)
  mainGradient.addColorStop(0.5, `hsla(270, 50%, 50%, ${0.15 + intensity * 0.15})`)
  mainGradient.addColorStop(1, `hsla(260, 40%, 40%, 0)`)
  ctx.beginPath()
  ctx.arc(x, y, effectRadius, 0, Math.PI * 2)
  ctx.fillStyle = mainGradient
  ctx.fill()

  // Layered undulating fog clouds
  for (let layer = 0; layer < numLayers; layer++) {
    const layerRadius = effectRadius * (0.5 + layer * 0.2)
    const hue = 280 + layer * 20 + Math.sin(time * 0.5 + layer) * 15
    const wobbleX = Math.sin(time * 0.4 + layer * 0.8) * 15
    const wobbleY = Math.cos(time * 0.3 + layer * 0.6) * 15

    const gradient = ctx.createRadialGradient(
      x + wobbleX, y + wobbleY, 0,
      x + wobbleX, y + wobbleY, layerRadius
    )
    gradient.addColorStop(0, `hsla(${hue}, 55%, 65%, ${0.2 + intensity * 0.15})`)
    gradient.addColorStop(0.6, `hsla(${hue}, 50%, 55%, ${0.1 + intensity * 0.1})`)
    gradient.addColorStop(1, `hsla(${hue}, 45%, 50%, 0)`)

    ctx.beginPath()
    ctx.arc(x + wobbleX, y + wobbleY, layerRadius, 0, Math.PI * 2)
    ctx.fillStyle = gradient
    ctx.fill()
  }

  // Dreamy floating particles
  for (let i = 0; i < 6; i++) {
    const px = x + Math.sin(time * 0.3 + i * 1.2) * effectRadius * 0.6
    const py = y + Math.cos(time * 0.25 + i * 0.9) * effectRadius * 0.6
    const particleSize = 3 + Math.sin(time * 2 + i) * 1.5

    ctx.beginPath()
    ctx.arc(px, py, particleSize, 0, Math.PI * 2)
    ctx.fillStyle = `hsla(290, 60%, 75%, ${0.4 + Math.sin(time * 3 + i) * 0.2})`
    ctx.fill()
  }
}

function drawQuantumFlickerEffect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  intensity: number,
  time: number
) {
  // Effetto di sfarfallio quantistico - particelle che appaiono e scompaiono
  const numFlickers = Math.floor(20 * intensity)

  for (let i = 0; i < numFlickers; i++) {
    // Posizione pseudo-casuale ma deterministica
    const seed = i * 137.5 + Math.floor(time * 5) * 0.1
    const flickerX = x + (Math.sin(seed) * radius)
    const flickerY = y + (Math.cos(seed * 1.3) * radius)

    // Flicker on/off
    const isVisible = Math.sin(time * 10 + i * 0.7) > 0
    if (!isVisible) continue

    const size = 1 + Math.random() * 2
    const hue = (time * 50 + i * 30) % 360

    ctx.beginPath()
    ctx.arc(flickerX, flickerY, size, 0, Math.PI * 2)
    ctx.fillStyle = `hsla(${hue}, 100%, 70%, ${intensity * 0.8})`
    ctx.fill()
  }

  // Bordo instabile
  ctx.beginPath()
  for (let i = 0; i <= 36; i++) {
    const angle = (i / 36) * Math.PI * 2
    const jitter = 1 + (Math.sin(time * 5 + i) * 0.1 + Math.random() * 0.05) * intensity
    const r = radius * jitter
    if (i === 0) {
      ctx.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
    } else {
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
    }
  }
  ctx.closePath()
  ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.55})`
  ctx.lineWidth = 1
  ctx.stroke()
}
