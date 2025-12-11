/**
 * VAEL - Pseudo-3D Rendering System
 *
 * Sistema che simula profondità 3D in un mondo 2D.
 * Usa depth layers, parallax, scale perspective, fog e lighting
 * per creare l'illusione di un mondo tridimensionale.
 *
 * CONCETTI:
 * - depth: -1 (sotterraneo) → 0 (superficie) → 1 (aria/cielo)
 * - Ogni layer ha parallax diverso (sfondo si muove meno)
 * - Scale diminuisce con la distanza (lontano = piccolo)
 * - Fog/atmosfera aumenta con la distanza
 * - Ombre proiettate verso il basso
 */

import type { Vector2D, Anima, Resource, WeatherEvent } from '../types'

// ============================================================================
// CONFIGURATION
// ============================================================================

export interface Pseudo3DConfig {
  /** Numero di layer di profondità */
  depthLayers: number
  /** Range di profondità: [min, max] */
  depthRange: [number, number]
  /** Fattore di scala per depth (1 = nessun scaling) */
  perspectiveScale: number
  /** Intensità parallax (0 = nessun parallax, 1 = massimo) */
  parallaxIntensity: number
  /** Distanza massima per fog */
  fogDistance: number
  /** Colore fog (HSL) */
  fogColor: { h: number; s: number; l: number }
  /** Intensità ombre */
  shadowIntensity: number
  /** Offset ombre (direzione luce) */
  shadowOffset: Vector2D
  /** Distanza massima rendering */
  maxRenderDistance: number
  /** Abilita effetto bloom per oggetti vicini */
  nearBloom: boolean
  /** Intensità bloom */
  bloomIntensity: number
}

export const DEFAULT_PSEUDO3D_CONFIG: Pseudo3DConfig = {
  depthLayers: 5,
  depthRange: [-1, 1],
  perspectiveScale: 0.5,
  parallaxIntensity: 0.3,
  fogDistance: 100,
  fogColor: { h: 220, s: 30, l: 15 },
  shadowIntensity: 0.4,
  shadowOffset: { x: 2, y: 3 },
  maxRenderDistance: 200,
  nearBloom: true,
  bloomIntensity: 0.3,
}

// ============================================================================
// TYPES
// ============================================================================

/** Layer di rendering con depth sorting */
export interface RenderLayer {
  depth: number
  entities: RenderEntity[]
  parallaxFactor: number
  fogFactor: number
}

/** Entità renderizzabile con info 3D */
export interface RenderEntity {
  id: string
  type: 'anima' | 'resource' | 'weather' | 'effect' | 'shadow'
  position: Vector2D
  depth: number

  // Trasformazioni calcolate
  screenPosition: Vector2D
  scale: number
  opacity: number
  blur: number

  // Dati originali
  originalData: Anima | Resource | WeatherEvent | null

  // Shadow data (se type === 'shadow')
  shadowOf?: string
  shadowScale?: number
}

/** Camera state per il sistema 3D */
export interface Camera3D {
  position: Vector2D
  zoom: number
  /** Altezza camera (influenza prospettiva) */
  height: number
  /** Angolo di vista (0 = top-down, 1 = prospettiva massima) */
  perspectiveAngle: number
  /** Target di focus (per smooth follow) */
  target: Vector2D | null
  /** Rotazione 3D tilt (gradi) - inclinazione verticale */
  tilt?: number
  /** Rotazione 3D orbit (gradi) - rotazione orizzontale */
  orbit?: number
  /** Target tilt per transizioni smooth */
  targetTilt?: number
  /** Target orbit per transizioni smooth */
  targetOrbit?: number
}

/** Risultato del calcolo 3D per frame */
export interface Pseudo3DFrame {
  layers: RenderLayer[]
  camera: Camera3D
  config: Pseudo3DConfig
  stats: {
    totalEntities: number
    visibleEntities: number
    culledEntities: number
    layerCounts: number[]
  }
}

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Normalizza depth nel range 0-1 per calcoli
 */
export function normalizeDepth(
  depth: number,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): number {
  const [min, max] = config.depthRange
  return (depth - min) / (max - min)
}

/**
 * Calcola scala basata su depth (prospettiva).
 * Entità più lontane (depth basso) sono più piccole.
 */
export function calculatePerspectiveScale(
  depth: number,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): number {
  const normalizedDepth = normalizeDepth(depth, config)

  // Scale: 1 al centro (depth 0), diminuisce verso i bordi
  // Formula: baseScale + (1 - |depth|) * perspectiveScale
  const distanceFromCenter = Math.abs(normalizedDepth - 0.5) * 2
  const scaleFactor = 1 - distanceFromCenter * config.perspectiveScale

  return Math.max(0.3, scaleFactor)
}

/**
 * Calcola fattore parallax per un layer.
 * Layer lontani si muovono meno quando la camera si sposta.
 */
export function calculateParallaxFactor(
  depth: number,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): number {
  const normalizedDepth = normalizeDepth(depth, config)

  // Parallax: 0 per sfondo (depth min), 1 per primo piano (depth max)
  return normalizedDepth * config.parallaxIntensity + (1 - config.parallaxIntensity)
}

/**
 * Calcola fog/atmosfera basata su depth.
 * Entità lontane sono più nebbiose.
 */
export function calculateFogFactor(
  depth: number,
  cameraHeight: number = 0,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): number {
  const normalizedDepth = normalizeDepth(depth, config)

  // Fog aumenta per entità lontane dalla camera
  const distanceFromCamera = Math.abs(normalizedDepth - 0.5 - cameraHeight * 0.1)
  const fogFactor = distanceFromCamera * 2 * (config.fogDistance / 100)

  return Math.min(0.8, fogFactor) // Max 80% fog
}

/**
 * Calcola posizione schermo con parallax.
 */
export function calculateScreenPosition(
  worldPosition: Vector2D,
  depth: number,
  camera: Camera3D,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): Vector2D {
  const parallax = calculateParallaxFactor(depth, config)

  // Offset dalla camera con parallax
  const cameraOffsetX = (worldPosition.x - camera.position.x) * parallax
  const cameraOffsetY = (worldPosition.y - camera.position.y) * parallax

  // Aggiusta Y per prospettiva (entità alte si spostano verso l'alto)
  const normalizedDepth = normalizeDepth(depth, config)
  const perspectiveY = normalizedDepth * camera.perspectiveAngle * 10

  return {
    x: camera.position.x + cameraOffsetX * camera.zoom,
    y: camera.position.y + cameraOffsetY * camera.zoom - perspectiveY,
  }
}

/**
 * Calcola posizione e parametri shadow per un'entità.
 */
export function calculateShadow(
  entity: RenderEntity,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): RenderEntity | null {
  // Solo entità sopra la superficie hanno ombre
  if (entity.depth <= 0) return null

  const shadowDepth = -0.5 // Ombre sul layer sotterraneo
  const normalizedEntityDepth = normalizeDepth(entity.depth, config)

  // Shadow più grande e offset maggiore per entità più alte
  const heightFactor = normalizedEntityDepth

  return {
    id: `shadow_${entity.id}`,
    type: 'shadow',
    position: {
      x: entity.position.x + config.shadowOffset.x * heightFactor * 3,
      y: entity.position.y + config.shadowOffset.y * heightFactor * 3,
    },
    depth: shadowDepth,
    screenPosition: { x: 0, y: 0 }, // Calcolato dopo
    scale: entity.scale * (1 + heightFactor * 0.5),
    opacity: config.shadowIntensity * (1 - heightFactor * 0.3),
    blur: heightFactor * 5,
    originalData: null,
    shadowOf: entity.id,
    shadowScale: entity.scale,
  }
}

// ============================================================================
// LAYER MANAGEMENT
// ============================================================================

/**
 * Assegna un'entità al layer corretto basato su depth.
 */
export function getLayerIndex(
  depth: number,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): number {
  const normalizedDepth = normalizeDepth(depth, config)
  const layerIndex = Math.floor(normalizedDepth * config.depthLayers)
  return Math.max(0, Math.min(config.depthLayers - 1, layerIndex))
}

/**
 * Crea i layer di rendering vuoti.
 */
export function createEmptyLayers(
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): RenderLayer[] {
  const layers: RenderLayer[] = []

  for (let i = 0; i < config.depthLayers; i++) {
    const depth = config.depthRange[0] +
      (i / (config.depthLayers - 1)) * (config.depthRange[1] - config.depthRange[0])

    layers.push({
      depth,
      entities: [],
      parallaxFactor: calculateParallaxFactor(depth, config),
      fogFactor: calculateFogFactor(depth, 0, config),
    })
  }

  return layers
}

// ============================================================================
// MAIN PROCESSOR
// ============================================================================

/**
 * Processa tutte le entità e le organizza in layer 3D.
 */
export function processEntitiesTo3D(
  animae: Anima[],
  resources: Resource[],
  weather: WeatherEvent[],
  camera: Camera3D,
  config: Pseudo3DConfig = DEFAULT_PSEUDO3D_CONFIG
): Pseudo3DFrame {
  const layers = createEmptyLayers(config)
  const allShadows: RenderEntity[] = []

  let totalEntities = 0
  let visibleEntities = 0
  let culledEntities = 0

  // Process Animae
  for (const anima of animae) {
    totalEntities++

    const depth = anima.physics?.depth ?? 0
    const entity = createRenderEntity(anima, 'anima', depth, camera, config)

    if (isEntityVisible(entity, camera, config)) {
      visibleEntities++
      const layerIdx = getLayerIndex(depth, config)
      layers[layerIdx].entities.push(entity)

      // Generate shadow
      const shadow = calculateShadow(entity, config)
      if (shadow) {
        allShadows.push(shadow)
      }
    } else {
      culledEntities++
    }
  }

  // Process Resources
  for (const resource of resources) {
    totalEntities++

    const depth = resource.depth ?? 0
    const entity = createRenderEntity(resource, 'resource', depth, camera, config)

    if (isEntityVisible(entity, camera, config)) {
      visibleEntities++
      const layerIdx = getLayerIndex(depth, config)
      layers[layerIdx].entities.push(entity)
    } else {
      culledEntities++
    }
  }

  // Process Weather
  for (const event of weather) {
    totalEntities++

    // Weather è sempre in aria (depth positivo)
    const depth = 0.8
    const entity = createRenderEntity(event, 'weather', depth, camera, config)

    if (isEntityVisible(entity, camera, config)) {
      visibleEntities++
      const layerIdx = getLayerIndex(depth, config)
      layers[layerIdx].entities.push(entity)
    } else {
      culledEntities++
    }
  }

  // Add shadows to appropriate layer
  const shadowLayerIdx = getLayerIndex(-0.5, config)
  for (const shadow of allShadows) {
    shadow.screenPosition = calculateScreenPosition(
      shadow.position,
      shadow.depth,
      camera,
      config
    )
    layers[shadowLayerIdx].entities.push(shadow)
    visibleEntities++
  }

  // Sort entities within each layer by Y (back to front)
  for (const layer of layers) {
    layer.entities.sort((a, b) => a.screenPosition.y - b.screenPosition.y)
  }

  return {
    layers,
    camera,
    config,
    stats: {
      totalEntities,
      visibleEntities,
      culledEntities,
      layerCounts: layers.map(l => l.entities.length),
    },
  }
}

/**
 * Crea un RenderEntity da un oggetto del mondo.
 */
function createRenderEntity(
  source: Anima | Resource | WeatherEvent,
  type: RenderEntity['type'],
  depth: number,
  camera: Camera3D,
  config: Pseudo3DConfig
): RenderEntity {
  const position = 'position' in source ? source.position : { x: 0, y: 0 }
  const scale = calculatePerspectiveScale(depth, config)
  const fog = calculateFogFactor(depth, camera.height, config)
  const screenPos = calculateScreenPosition(position, depth, camera, config)

  // Bloom per oggetti vicini
  let blur = 0
  if (config.nearBloom && depth > 0.5) {
    blur = (depth - 0.5) * 2 * config.bloomIntensity
  }

  return {
    id: 'id' in source ? source.id : `${type}_${Math.random()}`,
    type,
    position,
    depth,
    screenPosition: screenPos,
    scale,
    opacity: 1 - fog,
    blur,
    originalData: source,
  }
}

/**
 * Verifica se un'entità è visibile nel viewport.
 */
function isEntityVisible(
  entity: RenderEntity,
  camera: Camera3D,
  config: Pseudo3DConfig
): boolean {
  const dx = entity.screenPosition.x - camera.position.x
  const dy = entity.screenPosition.y - camera.position.y
  const distance = Math.sqrt(dx * dx + dy * dy)

  return distance < config.maxRenderDistance / camera.zoom
}

// ============================================================================
// CAMERA UTILITIES
// ============================================================================

/**
 * Crea una camera di default.
 */
export function createCamera3D(
  position: Vector2D = { x: 40, y: 30 },
  zoom: number = 1
): Camera3D {
  return {
    position,
    zoom,
    height: 0.5,
    perspectiveAngle: 0.3,
    target: null,
  }
}

/**
 * Aggiorna la camera con smooth follow.
 * Include interpolazione per position, tilt e orbit.
 */
export function updateCamera3D(
  camera: Camera3D,
  deltaTime: number,
  smoothness: number = 5
): Camera3D {
  const factor = 1 - Math.exp(-smoothness * deltaTime)

  let newPosition = camera.position
  if (camera.target) {
    newPosition = {
      x: camera.position.x + (camera.target.x - camera.position.x) * factor,
      y: camera.position.y + (camera.target.y - camera.position.y) * factor,
    }
  }

  // Interpola tilt e orbit verso i target
  let newTilt = camera.tilt ?? 0
  let newOrbit = camera.orbit ?? 0

  if (camera.targetTilt !== undefined) {
    newTilt = newTilt + (camera.targetTilt - newTilt) * factor * 0.5 // Più lento per rotazione
  }
  if (camera.targetOrbit !== undefined) {
    newOrbit = newOrbit + (camera.targetOrbit - newOrbit) * factor * 0.5
  }

  return {
    ...camera,
    position: newPosition,
    tilt: newTilt,
    orbit: newOrbit,
  }
}

/**
 * Focus camera su un'entità specifica.
 */
export function focusCameraOn(
  camera: Camera3D,
  target: Vector2D,
  zoom?: number
): Camera3D {
  return {
    ...camera,
    target,
    zoom: zoom ?? camera.zoom,
  }
}

/**
 * Cambia altezza camera (per effetti cinematici).
 */
export function setCameraHeight(
  camera: Camera3D,
  height: number
): Camera3D {
  return {
    ...camera,
    height: Math.max(0, Math.min(1, height)),
  }
}

// ============================================================================
// SHADER INTEGRATION HELPERS
// ============================================================================

/**
 * Prepara dati per instanced rendering con depth.
 * Estende il formato esistente con info 3D.
 */
export interface AnimaRenderData3D {
  x: number
  y: number
  z: number  // NEW: depth
  size: number
  hue: number
  energy: number
  pulse: number
  state: number
  scale: number      // NEW: perspective scale
  opacity: number    // NEW: fog/visibility
  shadowX: number    // NEW: shadow offset x
  shadowY: number    // NEW: shadow offset y
}

/**
 * Converte RenderEntity in dati per shader.
 */
export function entityToShaderData(
  entity: RenderEntity
): AnimaRenderData3D | null {
  if (!entity.originalData || entity.type !== 'anima') return null

  const anima = entity.originalData as Anima

  return {
    x: entity.screenPosition.x,
    y: entity.screenPosition.y,
    z: entity.depth,
    size: anima.size * entity.scale,
    hue: anima.hue,
    energy: anima.energy / 100,
    pulse: Math.sin(anima.age * 0.1),
    state: 0, // Default state
    scale: entity.scale,
    opacity: entity.opacity,
    shadowX: entity.position.x + 2 * entity.depth,
    shadowY: entity.position.y + 3 * entity.depth,
  }
}

/**
 * Prepara tutti i dati per rendering batch.
 */
export function prepareRenderBatch(
  frame: Pseudo3DFrame
): {
  animae: AnimaRenderData3D[]
  shadows: { x: number; y: number; scale: number; opacity: number }[]
} {
  const animae: AnimaRenderData3D[] = []
  const shadows: { x: number; y: number; scale: number; opacity: number }[] = []

  // Processa layer dal più lontano al più vicino
  for (const layer of frame.layers) {
    for (const entity of layer.entities) {
      if (entity.type === 'shadow') {
        shadows.push({
          x: entity.screenPosition.x,
          y: entity.screenPosition.y,
          scale: entity.shadowScale ?? entity.scale,
          opacity: entity.opacity,
        })
      } else if (entity.type === 'anima') {
        const data = entityToShaderData(entity)
        if (data) animae.push(data)
      }
    }
  }

  return { animae, shadows }
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  normalizeDepth as normalizeDepth3D,
  calculatePerspectiveScale as getPerspectiveScale,
  calculateParallaxFactor as getParallaxFactor,
}
