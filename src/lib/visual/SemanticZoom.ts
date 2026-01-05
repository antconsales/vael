/**
 * VAEL - Semantic Zoom System
 *
 * Camera AI-driven che trova automaticamente:
 * - Cluster di attività
 * - Eventi significativi (nascite, morti, conflitti)
 * - Pattern emergenti
 * - Anomalie interessanti
 *
 * Zoom levels:
 * - MACRO: Intero universo, pattern come Game of Life
 * - MESO: Regioni, migrazioni visibili, culture
 * - MICRO: Singole animae, espressioni, dettagli
 */

import type { Anima, Vector2D, World, WeatherEvent } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export type ZoomLevel = 'macro' | 'meso' | 'micro'

export interface CameraState {
  /** Centro della camera */
  center: Vector2D
  /** Livello di zoom (1 = intero mondo, 10 = singola anima) */
  zoom: number
  /** Livello semantico */
  level: ZoomLevel
  /** Target corrente (anima ID se micro) */
  targetId: string | null
  /** Velocità di transizione */
  transitionSpeed: number
  /** Interesse corrente (cosa stiamo guardando) */
  interest: CameraInterest
  /** Quanto tempo siamo stati su questo target */
  dwellTime: number
  /** Storia delle posizioni (per smooth follow) */
  positionHistory: Vector2D[]
}

export interface CameraInterest {
  type: 'overview' | 'cluster' | 'event' | 'pattern' | 'anima' | 'conflict' | 'birth' | 'weather'
  priority: number
  description: string
  position: Vector2D
  radius: number
  expiresAt: number
}

export interface DetectedPattern {
  type: 'formation' | 'migration' | 'synchronization' | 'glider' | 'oscillator' | 'chaos'
  center: Vector2D
  radius: number
  animaeIds: string[]
  intensity: number
  velocity?: Vector2D
  description: string
}

export interface CameraTarget {
  position: Vector2D
  zoom: number
  level: ZoomLevel
  targetId?: string
  interest?: CameraInterest
}

// ============================================================================
// CONSTANTS
// ============================================================================

const ZOOM_LEVELS = {
  macro: { min: 0.5, max: 1.5 },
  meso: { min: 1.5, max: 4 },
  micro: { min: 4, max: 10 },
}

const INTEREST_PRIORITIES = {
  birth: 10,
  conflict: 8,
  death: 7,
  pattern: 6,
  weather: 5,
  cluster: 4,
  anima: 3,
  overview: 1,
}

const MIN_DWELL_TIME = 100 // Minimo tempo su un target (ticks)
const MAX_DWELL_TIME = 500 // Massimo tempo su un target

// ============================================================================
// INITIALIZATION
// ============================================================================

export function createCameraState(world: World): CameraState {
  // Use dynamic bounds for infinite world support
  const bounds = world.bounds || { minX: 0, minY: 0, maxX: world.width, maxY: world.height }
  const centerX = (bounds.minX + bounds.maxX) / 2
  const centerY = (bounds.minY + bounds.maxY) / 2
  const worldWidth = bounds.maxX - bounds.minX
  const worldHeight = bounds.maxY - bounds.minY

  return {
    center: { x: centerX, y: centerY },
    zoom: 1,
    level: 'macro',
    targetId: null,
    transitionSpeed: 0.05,
    interest: {
      type: 'overview',
      priority: 1,
      description: 'Vista generale del mondo',
      position: { x: centerX, y: centerY },
      radius: Math.max(worldWidth, worldHeight),
      expiresAt: Infinity,
    },
    dwellTime: 0,
    positionHistory: [],
  }
}

// ============================================================================
// CAMERA INTELLIGENCE
// ============================================================================

/**
 * Aggiorna la camera in modo intelligente
 */
export function updateCamera(
  state: CameraState,
  world: World,
  recentEvents: Array<{ type: string; position: Vector2D; animaId?: string; tick: number }>,
  currentTick: number
): CameraState {
  // Incrementa dwell time
  const dwellTime = state.dwellTime + 1

  // Cerca nuovi interessi
  const interests = findInterests(world, recentEvents, currentTick)

  // Decidi se cambiare target
  let newTarget: CameraTarget | null = null
  let newInterest = state.interest

  // Se l'interesse corrente è scaduto o abbiamo stazionato troppo
  const interestExpired = currentTick > state.interest.expiresAt
  const dwelledTooLong = dwellTime > MAX_DWELL_TIME
  const foundBetterInterest = interests.some(i => i.priority > state.interest.priority + 2)

  if (interestExpired || dwelledTooLong || foundBetterInterest) {
    // Seleziona il miglior interesse
    const sortedInterests = interests.sort((a, b) => b.priority - a.priority)

    if (sortedInterests.length > 0 && dwellTime > MIN_DWELL_TIME) {
      newInterest = sortedInterests[0]
      newTarget = interestToTarget(newInterest, world)
    }
  }

  // Se nessun interesse particolare, torna a overview occasionalmente
  if (!newTarget && interests.length === 0 && dwellTime > MAX_DWELL_TIME / 2) {
    // Use dynamic bounds for infinite world
    const bounds = world.bounds || { minX: 0, minY: 0, maxX: world.width, maxY: world.height }
    const centerX = (bounds.minX + bounds.maxX) / 2
    const centerY = (bounds.minY + bounds.maxY) / 2
    const worldWidth = bounds.maxX - bounds.minX
    const worldHeight = bounds.maxY - bounds.minY

    newInterest = {
      type: 'overview',
      priority: 1,
      description: 'Panoramica del mondo',
      position: { x: centerX, y: centerY },
      radius: Math.max(worldWidth, worldHeight),
      expiresAt: currentTick + 200,
    }
    newTarget = {
      position: newInterest.position,
      zoom: 1,
      level: 'macro',
    }
  }

  // Applica transizione smooth se abbiamo un nuovo target
  if (newTarget) {
    return transitionTo(state, newTarget, newInterest, currentTick)
  }

  // Aggiorna posizione per seguire target se micro
  if (state.level === 'micro' && state.targetId) {
    const targetAnima = world.animae.find(a => a.id === state.targetId)
    if (targetAnima) {
      return {
        ...state,
        center: smoothFollow(state.center, targetAnima.position, state.transitionSpeed * 2),
        dwellTime,
        positionHistory: updatePositionHistory(state.positionHistory, state.center),
      }
    }
  }

  return {
    ...state,
    dwellTime,
    positionHistory: updatePositionHistory(state.positionHistory, state.center),
  }
}

/**
 * Trova interessi nel mondo corrente
 */
function findInterests(
  world: World,
  recentEvents: Array<{ type: string; position: Vector2D; animaId?: string; tick: number }>,
  currentTick: number
): CameraInterest[] {
  const interests: CameraInterest[] = []

  // Eventi recenti (ultimi 50 ticks)
  const recentThreshold = currentTick - 50
  for (const event of recentEvents) {
    if (event.tick < recentThreshold) continue

    let priority = 0
    let type: CameraInterest['type'] = 'event'
    let description = ''

    switch (event.type) {
      case 'birth':
        priority = INTEREST_PRIORITIES.birth
        type = 'birth'
        description = 'Nuova nascita!'
        break
      case 'death':
      case 'transcendence':
        priority = INTEREST_PRIORITIES.death
        type = 'event'
        description = 'Trascendenza'
        break
      case 'conflict':
      case 'fight':
        priority = INTEREST_PRIORITIES.conflict
        type = 'conflict'
        description = 'Conflitto in corso'
        break
      case 'bond_formed':
        priority = 5
        type = 'event'
        description = 'Nuovo legame formato'
        break
    }

    if (priority > 0) {
      interests.push({
        type,
        priority,
        description,
        position: event.position,
        radius: 10,
        expiresAt: currentTick + 100,
      })
    }
  }

  // Cluster di animae
  const clusters = findClusters(world.animae)
  for (const cluster of clusters) {
    interests.push({
      type: 'cluster',
      priority: INTEREST_PRIORITIES.cluster + cluster.size / 10,
      description: `Gruppo di ${cluster.size} animae`,
      position: cluster.center,
      radius: cluster.radius,
      expiresAt: currentTick + 150,
    })
  }

  // Eventi meteorologici interessanti
  if (world.weather && Array.isArray(world.weather)) {
    for (const weather of world.weather) {
      if (weather.type !== 'clear' && weather.type !== 'wind') {
        interests.push({
          type: 'weather',
          priority: INTEREST_PRIORITIES.weather + weather.intensity * 3,
          description: `Evento: ${weather.type}`,
          position: weather.position,
          radius: weather.radius,
          expiresAt: currentTick + weather.duration,
        })
      }
    }
  }

  // Pattern emergenti
  const patterns = detectPatterns(world.animae, currentTick)
  for (const pattern of patterns) {
    interests.push({
      type: 'pattern',
      priority: INTEREST_PRIORITIES.pattern + pattern.intensity * 2,
      description: pattern.description,
      position: pattern.center,
      radius: pattern.radius,
      expiresAt: currentTick + 200,
    })
  }

  // Animae interessanti (alta energia, vecchie, molti legami)
  const interestingAnimae = world.animae
    .map(a => ({
      anima: a,
      score: calculateAnimaInterest(a),
    }))
    .filter(x => x.score > 0.7)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)

  for (const { anima, score } of interestingAnimae) {
    interests.push({
      type: 'anima',
      priority: INTEREST_PRIORITIES.anima + score,
      description: `${anima.name} (Gen ${anima.generation})`,
      position: anima.position,
      radius: 5,
      expiresAt: currentTick + 100,
    })
  }

  return interests
}

/**
 * Trova cluster di animae
 */
function findClusters(animae: Anima[]): Array<{ center: Vector2D; radius: number; size: number }> {
  if (animae.length < 3) return []

  const clusters: Array<{ center: Vector2D; radius: number; size: number; members: string[] }> = []
  const visited = new Set<string>()
  const CLUSTER_RADIUS = 10

  for (const anima of animae) {
    if (visited.has(anima.id)) continue

    // Trova vicini
    const neighbors = animae.filter(a => {
      if (a.id === anima.id || visited.has(a.id)) return false
      const dx = a.position.x - anima.position.x
      const dy = a.position.y - anima.position.y
      return Math.sqrt(dx * dx + dy * dy) < CLUSTER_RADIUS
    })

    if (neighbors.length >= 2) {
      const members = [anima, ...neighbors]
      const centerX = members.reduce((sum, a) => sum + a.position.x, 0) / members.length
      const centerY = members.reduce((sum, a) => sum + a.position.y, 0) / members.length

      // Calcola raggio
      let maxDist = 0
      for (const m of members) {
        const dx = m.position.x - centerX
        const dy = m.position.y - centerY
        maxDist = Math.max(maxDist, Math.sqrt(dx * dx + dy * dy))
      }

      clusters.push({
        center: { x: centerX, y: centerY },
        radius: maxDist + 3,
        size: members.length,
        members: members.map(m => m.id),
      })

      for (const m of members) {
        visited.add(m.id)
      }
    }
  }

  return clusters
}

/**
 * Calcola quanto è interessante un'anima
 */
function calculateAnimaInterest(anima: Anima): number {
  let score = 0

  // Età (più vecchia = più interessante)
  score += Math.min(0.3, (anima.age || 0) / 1000)

  // Generazione alta
  score += Math.min(0.2, (anima.generation || 0) / 20)

  // Molti legami
  score += Math.min(0.2, (anima.relationships?.length || 0) / 10)

  // Energia alta o molto bassa (drama!)
  if ((anima.energy || 0) > 80) score += 0.1
  if ((anima.energy || 100) < 20) score += 0.15

  // Stato interessante
  if (anima.state === 'creating') score += 0.1
  if (anima.state === 'fighting') score += 0.15
  if (anima.state === 'dying') score += 0.2

  // Figli
  score += Math.min(0.1, (anima.offspringCount || 0) / 5)

  return score
}

/**
 * Converte un interesse in target camera
 */
function interestToTarget(interest: CameraInterest, world: World): CameraTarget {
  let level: ZoomLevel = 'meso'
  let zoom = 2

  switch (interest.type) {
    case 'overview':
      level = 'macro'
      zoom = 1
      break
    case 'cluster':
    case 'pattern':
    case 'weather':
      level = 'meso'
      zoom = 2 + (1 / (interest.radius / 10))
      break
    case 'anima':
    case 'birth':
    case 'conflict':
      level = 'micro'
      zoom = 6
      break
    case 'event':
      level = 'meso'
      zoom = 4
      break
  }

  // Clamp zoom to level
  const levelBounds = ZOOM_LEVELS[level]
  zoom = Math.max(levelBounds.min, Math.min(levelBounds.max, zoom))

  return {
    position: interest.position,
    zoom,
    level,
    interest,
  }
}

/**
 * Transizione smooth verso un nuovo target
 */
function transitionTo(
  state: CameraState,
  target: CameraTarget,
  interest: CameraInterest,
  currentTick: number
): CameraState {
  return {
    ...state,
    center: smoothFollow(state.center, target.position, state.transitionSpeed),
    zoom: smoothLerp(state.zoom, target.zoom, state.transitionSpeed),
    level: target.level,
    targetId: target.targetId || null,
    interest,
    dwellTime: 0,
    positionHistory: updatePositionHistory(state.positionHistory, state.center),
  }
}

/**
 * Segue una posizione in modo smooth
 */
function smoothFollow(current: Vector2D, target: Vector2D, speed: number): Vector2D {
  return {
    x: current.x + (target.x - current.x) * speed,
    y: current.y + (target.y - current.y) * speed,
  }
}

/**
 * Lerp smooth per numeri
 */
function smoothLerp(current: number, target: number, speed: number): number {
  return current + (target - target) * speed
}

/**
 * Aggiorna la storia delle posizioni
 */
function updatePositionHistory(history: Vector2D[], current: Vector2D): Vector2D[] {
  const updated = [...history, current]
  if (updated.length > 20) {
    return updated.slice(-20)
  }
  return updated
}

// ============================================================================
// PATTERN DETECTION
// ============================================================================

/**
 * Rileva pattern emergenti nel movimento/comportamento delle animae
 */
export function detectPatterns(animae: Anima[], currentTick: number): DetectedPattern[] {
  const patterns: DetectedPattern[] = []

  if (animae.length < 5) return patterns

  // 1. FORMAZIONI - Animae disposte in forme geometriche
  const formations = detectFormations(animae)
  patterns.push(...formations)

  // 2. MIGRAZIONI - Gruppi che si muovono nella stessa direzione
  const migrations = detectMigrations(animae)
  patterns.push(...migrations)

  // 3. SINCRONIZZAZIONE - Animae nello stesso stato/emozione
  const syncs = detectSynchronization(animae)
  patterns.push(...syncs)

  // 4. OSCILLATORI - Gruppi che alternano comportamenti
  // (richiede tracking nel tempo, semplificato qui)

  return patterns
}

/**
 * Rileva formazioni geometriche
 */
function detectFormations(animae: Anima[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = []

  // Cerca linee
  for (let i = 0; i < animae.length; i++) {
    for (let j = i + 1; j < animae.length; j++) {
      const a1 = animae[i]
      const a2 = animae[j]

      // Vettore direzione
      const dx = a2.position.x - a1.position.x
      const dy = a2.position.y - a1.position.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < 5 || dist > 30) continue

      // Cerca altri sulla stessa linea
      const lineMembers = [a1, a2]

      for (const a3 of animae) {
        if (a3.id === a1.id || a3.id === a2.id) continue

        // Distanza dalla linea
        const t = ((a3.position.x - a1.position.x) * dx + (a3.position.y - a1.position.y) * dy) / (dist * dist)
        if (t < 0 || t > 1) continue

        const projX = a1.position.x + t * dx
        const projY = a1.position.y + t * dy
        const distToLine = Math.sqrt(
          Math.pow(a3.position.x - projX, 2) +
          Math.pow(a3.position.y - projY, 2)
        )

        if (distToLine < 2) {
          lineMembers.push(a3)
        }
      }

      if (lineMembers.length >= 4) {
        const centerX = lineMembers.reduce((s, a) => s + a.position.x, 0) / lineMembers.length
        const centerY = lineMembers.reduce((s, a) => s + a.position.y, 0) / lineMembers.length

        patterns.push({
          type: 'formation',
          center: { x: centerX, y: centerY },
          radius: dist / 2,
          animaeIds: lineMembers.map(a => a.id),
          intensity: lineMembers.length / 10,
          description: `Linea di ${lineMembers.length} animae`,
        })
      }
    }
  }

  // Cerca cerchi (animae equidistanti da un centro)
  // Semplificato: cerca gruppi radiali
  const centerCandidates = animae.slice(0, 10).map(a => a.position)

  for (const center of centerCandidates) {
    const distances = animae.map(a => ({
      anima: a,
      dist: Math.sqrt(
        Math.pow(a.position.x - center.x, 2) +
        Math.pow(a.position.y - center.y, 2)
      ),
    }))

    // Raggruppa per distanza simile
    const rings = new Map<number, Anima[]>()
    for (const { anima, dist } of distances) {
      const ringKey = Math.round(dist / 3) * 3
      if (!rings.has(ringKey)) rings.set(ringKey, [])
      rings.get(ringKey)!.push(anima)
    }

    for (const [radius, members] of rings) {
      if (members.length >= 4 && radius > 5) {
        patterns.push({
          type: 'formation',
          center,
          radius,
          animaeIds: members.map(a => a.id),
          intensity: members.length / 8,
          description: `Cerchio di ${members.length} animae (r=${radius.toFixed(0)})`,
        })
      }
    }
  }

  return patterns.slice(0, 3) // Limita a 3 formazioni
}

/**
 * Rileva migrazioni (movimento collettivo)
 */
function detectMigrations(animae: Anima[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = []

  // Raggruppa per direzione di velocità (se disponibile)
  const movingAnimae = animae.filter(a => {
    const vel = a.physics?.velocity
    return vel && (Math.abs(vel.x) > 0.1 || Math.abs(vel.y) > 0.1)
  })

  if (movingAnimae.length < 3) return patterns

  // Raggruppa per angolo di movimento
  const directionGroups = new Map<number, Anima[]>()

  for (const anima of movingAnimae) {
    const vel = anima.physics!.velocity
    const angle = Math.atan2(vel.y, vel.x)
    const angleKey = Math.round(angle / (Math.PI / 4)) // 8 direzioni

    if (!directionGroups.has(angleKey)) directionGroups.set(angleKey, [])
    directionGroups.get(angleKey)!.push(anima)
  }

  for (const [angleKey, members] of directionGroups) {
    if (members.length >= 3) {
      const centerX = members.reduce((s, a) => s + a.position.x, 0) / members.length
      const centerY = members.reduce((s, a) => s + a.position.y, 0) / members.length
      const avgVelX = members.reduce((s, a) => s + a.physics!.velocity.x, 0) / members.length
      const avgVelY = members.reduce((s, a) => s + a.physics!.velocity.y, 0) / members.length

      patterns.push({
        type: 'migration',
        center: { x: centerX, y: centerY },
        radius: 15,
        animaeIds: members.map(a => a.id),
        intensity: members.length / movingAnimae.length,
        velocity: { x: avgVelX, y: avgVelY },
        description: `Migrazione di ${members.length} animae`,
      })
    }
  }

  return patterns
}

/**
 * Rileva sincronizzazione (stesso stato/emozione)
 */
function detectSynchronization(animae: Anima[]): DetectedPattern[] {
  const patterns: DetectedPattern[] = []

  // Raggruppa per emozione
  const emotionGroups = new Map<string, Anima[]>()
  for (const anima of animae) {
    if (!emotionGroups.has(anima.emotion)) {
      emotionGroups.set(anima.emotion, [])
    }
    emotionGroups.get(anima.emotion)!.push(anima)
  }

  for (const [emotion, members] of emotionGroups) {
    // Solo se almeno 30% della popolazione
    if (members.length >= animae.length * 0.3 && members.length >= 5) {
      const centerX = members.reduce((s, a) => s + a.position.x, 0) / members.length
      const centerY = members.reduce((s, a) => s + a.position.y, 0) / members.length

      patterns.push({
        type: 'synchronization',
        center: { x: centerX, y: centerY },
        radius: 30,
        animaeIds: members.map(a => a.id),
        intensity: members.length / animae.length,
        description: `Sincronizzazione ${emotion} (${members.length} animae)`,
      })
    }
  }

  // Raggruppa per stato
  const stateGroups = new Map<string, Anima[]>()
  for (const anima of animae) {
    if (!stateGroups.has(anima.state)) {
      stateGroups.set(anima.state, [])
    }
    stateGroups.get(anima.state)!.push(anima)
  }

  for (const [state, members] of stateGroups) {
    if (state !== 'awake' && members.length >= 4) {
      const centerX = members.reduce((s, a) => s + a.position.x, 0) / members.length
      const centerY = members.reduce((s, a) => s + a.position.y, 0) / members.length

      patterns.push({
        type: 'synchronization',
        center: { x: centerX, y: centerY },
        radius: 25,
        animaeIds: members.map(a => a.id),
        intensity: members.length / animae.length,
        description: `Sincronizzazione ${state} (${members.length})`,
      })
    }
  }

  return patterns.slice(0, 2)
}

// ============================================================================
// EXPORTS
// ============================================================================

export function getCameraViewBounds(state: CameraState, worldWidth: number, worldHeight: number): {
  x: number
  y: number
  width: number
  height: number
} {
  const viewWidth = worldWidth / state.zoom
  const viewHeight = worldHeight / state.zoom

  return {
    x: state.center.x - viewWidth / 2,
    y: state.center.y - viewHeight / 2,
    width: viewWidth,
    height: viewHeight,
  }
}
