/**
 * KRONOS - Smart Camera AI
 *
 * Sistema AI cinematografico che decide autonomamente cosa inquadrare.
 * Analizza eventi, comportamenti, interazioni e crea sequenze dinamiche.
 *
 * FEATURES:
 * - Auto-detect eventi interessanti
 * - Score-based subject selection
 * - Cinematographic shot composition
 * - Dynamic camera movements (dolly, pan, zoom)
 * - Story arc awareness (segue narrative)
 * - Multi-subject tracking
 * - Integrated with Pseudo-3D system
 */

import type { Vector2D, Anima, World, WorldEvent, AnimaId } from '../types'
import type { KronosEvent, CameraState, CameraMode } from './types'
import { Camera3D, createCamera3D, updateCamera3D, focusCameraOn, setCameraHeight } from '../visual/Pseudo3D'

// ============================================================================
// CONFIGURATION
// ============================================================================

export interface SmartCameraConfig {
  /** Quanto spesso riconsiderare il soggetto (ticks) */
  reconsiderInterval: number
  /** Durata minima di un shot (ticks) */
  minShotDuration: number
  /** Durata massima di un shot (ticks) */
  maxShotDuration: number
  /** Soglia interesse per cambiare soggetto */
  interestThreshold: number
  /** Peso eventi recenti */
  eventRecencyWeight: number
  /** Peso rarità comportamento */
  rarityWeight: number
  /** Peso importanza sociale */
  socialWeight: number
  /** Peso movimento */
  movementWeight: number
  /** Smoothness del movimento camera */
  smoothness: number
  /** Abilita mode cinematico (transizioni elaborate) */
  cinematicMode: boolean
}

export const DEFAULT_CAMERA_CONFIG: SmartCameraConfig = {
  reconsiderInterval: 80,  // Più tempo tra cambi per fluidità
  minShotDuration: 180,    // 3 secondi minimo per apprezzare la scena
  maxShotDuration: 480,    // 8 secondi massimo
  interestThreshold: 25,   // Soglia più bassa per varietà
  eventRecencyWeight: 2.0,
  rarityWeight: 1.5,
  socialWeight: 1.2,
  movementWeight: 0.8,
  smoothness: 3,           // Più smooth per transizioni cinematiche
  cinematicMode: true,
}

// ============================================================================
// TYPES
// ============================================================================

/** Tipo di shot cinematografico */
export type ShotType =
  | 'wide'           // Panoramica, molti soggetti
  | 'medium'         // Gruppo piccolo
  | 'close'          // Singolo soggetto
  | 'extreme_close'  // Dettaglio
  | 'tracking'       // Segue movimento
  | 'dolly'          // Avvicinamento/allontanamento
  | 'pan'            // Rotazione orizzontale
  | 'crane'          // Movimento verticale (altezza camera 3D)
  | 'world_overview' // Vista completa dell'universo (documentario)
  | 'neural_focus'   // Focus sulla rete neurale/connessioni
  | 'epic_zoom'      // Zoom drammatico in/out per eventi epici
  | 'depth_dive'     // Viaggio attraverso le profondità 3D
  | 'swarm_follow'   // Segue movimenti di gruppo

/** Soggetto potenziale per la camera */
export interface CameraSubject {
  id: string
  type: 'anima' | 'group' | 'zone' | 'event' | 'interaction' | 'world' | 'neural_web' | 'depth_layer'
  position: Vector2D
  /** Score di interesse (0-100) */
  interestScore: number
  /** Motivo dell'interesse */
  reason: string
  /** Entità coinvolte */
  involvedAnimae: AnimaId[]
  /** Durata suggerita per shot */
  suggestedDuration: number
  /** Tipo di shot suggerito */
  suggestedShot: ShotType
  /** Zoom suggerito */
  suggestedZoom: number
  /** Altezza camera 3D suggerita */
  suggestedHeight: number
  /** Rotazione 3D suggerita (tilt) in gradi */
  suggestedTilt?: number
  /** Rotazione 3D suggerita (orbit) in gradi */
  suggestedOrbit?: number
}

/** Decisione corrente della camera AI */
export interface CameraDecision {
  subject: CameraSubject | null
  shotType: ShotType
  startTick: number
  plannedDuration: number
  /** Transizione in corso */
  transitioning: boolean
  transitionProgress: number
  /** Shot precedente (per confronto) */
  previousSubject: CameraSubject | null
}

/** Sequenza cinematica (serie di shot pianificati) */
export interface CinematicSequence {
  id: string
  shots: {
    subject: CameraSubject
    duration: number
    transition: 'cut' | 'dissolve' | 'whip_pan' | 'dolly'
  }[]
  currentIndex: number
  reason: string
}

/** Statistiche della camera per analytics */
export interface CameraStats {
  totalShots: number
  averageShotDuration: number
  subjectsByType: Record<string, number>
  mostTrackedAnima: AnimaId | null
  cinematicSequencesTriggered: number
}

// ============================================================================
// INTEREST SCORING
// ============================================================================

/**
 * Calcola score di interesse per un'Anima.
 */
export function calculateAnimaInterest(
  anima: Anima,
  world: World,
  recentEvents: WorldEvent[],
  config: SmartCameraConfig = DEFAULT_CAMERA_CONFIG
): number {
  let score = 0

  // Base: stato attuale
  const stateScores: Record<string, number> = {
    awake: 5,
    resting: 2,
    dreaming: 15,
    creating: 25,
    bonding: 30,
    wandering: 3,
    dying: 50,
    fighting: 40,
    teaching: 35,
    learning: 20,
    nurturing: 25,
    socializing: 15,
    eating: 8,
  }
  score += stateScores[anima.state] || 5

  // Energia critica (drammatico)
  if (anima.energy < 20) {
    score += (20 - anima.energy) * 2  // Max +40
  }

  // Generazione alta (antenato importante)
  if (anima.generation >= 5) {
    score += anima.generation * 2  // Max ~+20
  }

  // Molti legami (hub sociale)
  score += anima.relationships.length * config.socialWeight * 3

  // Eventi recenti che coinvolgono questa Anima
  const animaEvents = recentEvents.filter(e => {
    const data = e.data as Record<string, unknown>
    const participants = data.participants as string[] | undefined
    return (
      data.animaId === anima.id ||
      data.targetId === anima.id ||
      participants?.includes(anima.id)
    )
  })
  score += animaEvents.length * 10 * config.eventRecencyWeight

  // Movimento (più interessante se si muove)
  const velocity = anima.physics?.velocity
  if (velocity) {
    const speed = Math.sqrt(velocity.x * velocity.x + velocity.y * velocity.y)
    score += speed * config.movementWeight * 10
  }

  // Rarità stato (stati rari = più interessante)
  const allStates = world.animae.map(a => a.state)
  const stateFrequency = allStates.filter(s => s === anima.state).length / allStates.length
  score += (1 - stateFrequency) * 20 * config.rarityWeight

  // Emozione forte
  const emotionScores: Record<string, number> = {
    peaceful: 3,
    curious: 10,
    joyful: 15,
    lonely: 20,
    anxious: 25,
    creative: 20,
    nostalgic: 15,
    angry: 30,
    affectionate: 25,
    hopeful: 10,
  }
  score += emotionScores[anima.emotion] || 5

  // Sta usando un tool? (raro e interessante)
  if (anima.inventory && anima.inventory.length > 0) {
    score += 15
  }

  // Emergent state attivo (segnali, emozioni emergenti)
  if (anima.emergentState) {
    const signalStrength = anima.emergentState.signals.reduce((a, b) => a + Math.abs(b), 0)
    score += signalStrength * 5
  }

  return Math.min(100, score)
}

/**
 * Trova gruppi interessanti (interazioni multiple).
 */
export function findInterestingGroups(
  world: World,
  recentEvents: WorldEvent[]
): CameraSubject[] {
  const groups: CameraSubject[] = []
  const processed = new Set<string>()

  for (const anima of world.animae) {
    if (processed.has(anima.id)) continue

    // Trova Animae vicine
    const nearby = world.animae.filter(other =>
      other.id !== anima.id &&
      !processed.has(other.id) &&
      Math.abs(other.position.x - anima.position.x) < 8 &&
      Math.abs(other.position.y - anima.position.y) < 8
    )

    if (nearby.length >= 2) {
      // Gruppo trovato!
      const group = [anima, ...nearby]
      const ids = group.map(a => a.id)
      ids.forEach(id => processed.add(id))

      // Calcola centro e interesse
      const center = {
        x: group.reduce((sum, a) => sum + a.position.x, 0) / group.length,
        y: group.reduce((sum, a) => sum + a.position.y, 0) / group.length,
      }

      // Score basato su stati/interazioni
      let score = 20 * group.length // Base per gruppo

      // Bonus se stanno interagendo
      const interacting = group.filter(a =>
        a.state === 'bonding' || a.state === 'socializing' || a.state === 'teaching'
      ).length
      score += interacting * 15

      // Bonus per eventi recenti nel gruppo
      const groupEvents = recentEvents.filter(e =>
        ids.includes(e.data.animaId as string) || ids.includes(e.data.targetId as string)
      ).length
      score += groupEvents * 10

      groups.push({
        id: `group_${ids.join('_').slice(0, 20)}`,
        type: 'group',
        position: center,
        interestScore: Math.min(100, score),
        reason: `Gruppo di ${group.length} Animae`,
        involvedAnimae: ids,
        suggestedDuration: 300 + group.length * 60,
        suggestedShot: group.length > 4 ? 'wide' : 'medium',
        suggestedZoom: Math.max(0.8, 1.5 - group.length * 0.1),
        suggestedHeight: 0.6,
      })
    }
  }

  return groups
}

/**
 * Trova eventi in corso che meritano attenzione.
 */
export function findActiveEvents(
  world: World,
  recentEvents: WorldEvent[]
): CameraSubject[] {
  const subjects: CameraSubject[] = []

  // Eventi importanti negli ultimi 100 tick
  const importantEvents = recentEvents.filter(e =>
    e.type === 'birth' ||
    e.type === 'transcendence' ||
    e.type === 'bond_formed' ||
    e.type === 'glyph_created' ||
    e.type === 'era_change' ||
    e.type === 'mass_event'
  )

  for (const event of importantEvents) {
    // Trova posizione dell'evento
    let position: Vector2D | null = null
    let involvedAnimae: AnimaId[] = []

    if (event.data.animaId) {
      const anima = world.animae.find(a => a.id === event.data.animaId)
      if (anima) {
        position = anima.position
        involvedAnimae.push(anima.id)
      }
    }

    if (event.data.position) {
      position = event.data.position as Vector2D
    }

    if (!position) continue

    // Score basato su tipo evento
    const eventScores: Record<string, number> = {
      birth: 70,
      transcendence: 90,
      bond_formed: 50,
      glyph_created: 60,
      era_change: 100,
      mass_event: 85,
      user_gift: 40,
      user_spawn: 55,
    }

    const score = eventScores[event.type] || 30

    subjects.push({
      id: `event_${event.id}`,
      type: 'event',
      position,
      interestScore: score,
      reason: `Event: ${event.type}`,
      involvedAnimae,
      suggestedDuration: event.type === 'transcendence' ? 300 : 180,
      suggestedShot: score > 70 ? 'medium' : 'wide',  // More cinematic, less zoom
      suggestedZoom: score > 70 ? 1.2 : 0.9,  // Reduced from 2.0/1.5
      suggestedHeight: event.type === 'transcendence' ? 0.4 : 0.6,
    })
  }

  return subjects
}

/**
 * Calculate population spread (bounding box and metrics).
 * Used for auto-zoom: zoom out when spread, zoom in when clustered.
 */
export function calculatePopulationSpread(world: World): {
  center: Vector2D
  boundingBox: { minX: number; maxX: number; minY: number; maxY: number }
  spread: number // 0-1 normalized (0 = tight cluster, 1 = max spread)
  density: number // animae per unit area
} {
  const animae = world.animae
  if (animae.length === 0) {
    return {
      center: { x: world.width / 2, y: world.height / 2 },
      boundingBox: { minX: 0, maxX: world.width, minY: 0, maxY: world.height },
      spread: 0.5,
      density: 0,
    }
  }

  // Calculate center of mass
  const center = {
    x: animae.reduce((sum, a) => sum + a.position.x, 0) / animae.length,
    y: animae.reduce((sum, a) => sum + a.position.y, 0) / animae.length,
  }

  // Calculate bounding box
  const boundingBox = {
    minX: Math.min(...animae.map(a => a.position.x)),
    maxX: Math.max(...animae.map(a => a.position.x)),
    minY: Math.min(...animae.map(a => a.position.y)),
    maxY: Math.max(...animae.map(a => a.position.y)),
  }

  // Calculate spread (normalized 0-1)
  const boxWidth = boundingBox.maxX - boundingBox.minX
  const boxHeight = boundingBox.maxY - boundingBox.minY
  const maxPossibleSpread = Math.sqrt(world.width ** 2 + world.height ** 2)
  const currentSpread = Math.sqrt(boxWidth ** 2 + boxHeight ** 2)
  const spread = Math.min(1, currentSpread / maxPossibleSpread)

  // Calculate density
  const area = Math.max(1, boxWidth * boxHeight)
  const density = animae.length / area

  return { center, boundingBox, spread, density }
}

/**
 * Calculate optimal zoom level based on population spread.
 * Zoom out when Animae spread out, zoom in when they cluster.
 */
export function calculateAutoZoom(
  spread: number,
  animaeCount: number,
  minZoom: number = 0.3,
  maxZoom: number = 1.2
): number {
  // Base zoom inversely proportional to spread
  // spread 0 (tight cluster) -> high zoom
  // spread 1 (max spread) -> low zoom
  const spreadFactor = 1 - spread * 0.7 // 1.0 to 0.3

  // Population factor: more animae -> slightly zoom out
  const popFactor = Math.max(0.7, 1 - (animaeCount / 500) * 0.3)

  const targetZoom = maxZoom * spreadFactor * popFactor

  return Math.max(minZoom, Math.min(maxZoom, targetZoom))
}

// ============================================================================
// CLUSTER DETECTION & ATTENTION SCORING
// ============================================================================

/**
 * Cluster detected via grid binning.
 */
export interface AnimaCluster {
  id: string
  center: Vector2D
  animae: AnimaId[]
  attentionScore: number
  reason: string
  /** Recent events in this cluster */
  recentEventCount: number
  /** Average energy of cluster members */
  avgEnergy: number
  /** Has critical energy animae */
  hasCritical: boolean
  /** Has recent births/deaths */
  hasLifeEvent: boolean
}

/**
 * Detect clusters using grid binning.
 * Simple but effective for real-time use.
 */
export function detectClusters(
  world: World,
  recentEvents: WorldEvent[],
  gridSize: number = 15
): AnimaCluster[] {
  const clusters: AnimaCluster[] = []
  const grid: Map<string, typeof world.animae> = new Map()

  // Bin animae into grid cells
  for (const anima of world.animae) {
    const cellX = Math.floor(anima.position.x / gridSize)
    const cellY = Math.floor(anima.position.y / gridSize)
    const key = `${cellX},${cellY}`

    if (!grid.has(key)) {
      grid.set(key, [])
    }
    grid.get(key)!.push(anima)
  }

  // Create clusters from cells with 2+ animae
  for (const [key, animae] of grid.entries()) {
    if (animae.length < 2) continue

    const [cellX, cellY] = key.split(',').map(Number)
    const center = {
      x: animae.reduce((sum, a) => sum + a.position.x, 0) / animae.length,
      y: animae.reduce((sum, a) => sum + a.position.y, 0) / animae.length,
    }

    // Calculate attention metrics
    const avgEnergy = animae.reduce((sum, a) => sum + a.energy, 0) / animae.length
    const hasCritical = animae.some(a => a.energy < 20)
    const clusterAnimaIds = animae.map(a => a.id)

    // Count recent events in this cluster
    // WorldEvent stores subjects in data.animaId or data.subjects
    const getEventSubjects = (e: WorldEvent): string[] => {
      const data = e.data as Record<string, unknown>
      if (Array.isArray(data.subjects)) return data.subjects as string[]
      if (typeof data.animaId === 'string') return [data.animaId]
      if (typeof data.parentId === 'string') return [data.parentId]
      return []
    }

    const recentEventCount = recentEvents.filter(e =>
      getEventSubjects(e).some(id => clusterAnimaIds.includes(id))
    ).length

    // Check for life events (birth/transcendence)
    const hasLifeEvent = recentEvents.some(e =>
      (e.type === 'birth' || e.type === 'transcendence') &&
      getEventSubjects(e).some(id => clusterAnimaIds.includes(id))
    )

    // Calculate attention score
    let attentionScore = 0

    // Density bonus (more animae = more interesting)
    attentionScore += Math.min(40, animae.length * 8)

    // Recent events bonus
    attentionScore += Math.min(30, recentEventCount * 10)

    // Critical energy = drama
    if (hasCritical) attentionScore += 25

    // Life events = very important
    if (hasLifeEvent) attentionScore += 35

    // Low average energy = tension
    if (avgEnergy < 40) attentionScore += 15

    // Interesting states
    const interestingStates = ['creating', 'bonding', 'fighting', 'dying', 'teaching']
    const hasInteresting = animae.some(a => interestingStates.includes(a.state))
    if (hasInteresting) attentionScore += 20

    // Build reason string
    const reasons: string[] = []
    if (hasLifeEvent) reasons.push('life event')
    if (hasCritical) reasons.push('critical energy')
    if (hasInteresting) reasons.push('activity')
    if (animae.length >= 4) reasons.push('dense cluster')
    const reason = reasons.length > 0 ? reasons.join(', ') : 'population cluster'

    clusters.push({
      id: `cluster_${cellX}_${cellY}`,
      center,
      animae: clusterAnimaIds,
      attentionScore: Math.min(100, attentionScore),
      reason,
      recentEventCount,
      avgEnergy,
      hasCritical,
      hasLifeEvent,
    })
  }

  // Sort by attention score
  clusters.sort((a, b) => b.attentionScore - a.attentionScore)

  return clusters
}

/**
 * Find the most interesting cluster to focus on.
 */
export function findBestClusterSubject(
  world: World,
  recentEvents: WorldEvent[],
  minAttention: number = 40
): CameraSubject | null {
  const clusters = detectClusters(world, recentEvents)

  if (clusters.length === 0) return null

  const best = clusters[0]
  if (best.attentionScore < minAttention) return null

  // Determine shot type based on cluster size
  const shotType: ShotType = best.animae.length > 5 ? 'wide' :
                             best.animae.length > 3 ? 'medium' : 'close'

  // Zoom based on cluster size (more animae = zoom out more)
  const zoom = best.animae.length > 5 ? 0.8 :
               best.animae.length > 3 ? 1.0 : 1.3

  return {
    id: best.id,
    type: 'group',
    position: best.center,
    interestScore: best.attentionScore,
    reason: `Cluster: ${best.reason}`,
    involvedAnimae: best.animae,
    suggestedDuration: 300 + best.attentionScore * 2, // 3-5 seconds
    suggestedShot: shotType,
    suggestedZoom: zoom,
    suggestedHeight: 0.6,
  }
}

/**
 * Focus duration configuration.
 */
export interface TemporaryFocus {
  active: boolean
  subject: CameraSubject | null
  startTick: number
  duration: number // in ticks
  returnToMassCenter: boolean
}

/**
 * Create a temporary focus that auto-returns to mass center.
 * Duration is 5-15 seconds based on importance.
 */
export function createTemporaryFocus(
  subject: CameraSubject,
  currentTick: number,
  durationSeconds: number = 8
): TemporaryFocus {
  // Clamp duration to 5-15 seconds (assuming 60 ticks/second for frontend)
  const minDuration = 5 * 60 // 5 seconds
  const maxDuration = 15 * 60 // 15 seconds
  const duration = Math.max(minDuration, Math.min(maxDuration, durationSeconds * 60))

  return {
    active: true,
    subject,
    startTick: currentTick,
    duration,
    returnToMassCenter: true,
  }
}

/**
 * Check if temporary focus should end.
 */
export function shouldEndTemporaryFocus(
  focus: TemporaryFocus,
  currentTick: number
): boolean {
  if (!focus.active) return true
  return currentTick - focus.startTick >= focus.duration
}

/**
 * Crea soggetto per vista panoramica dell'universo.
 * Perfetto per transizioni e momenti di calma.
 * Now with auto-zoom based on population spread!
 */
export function findWorldOverviewSubject(
  world: World
): CameraSubject | null {
  if (world.animae.length < 3) return null

  // Calculate spread and auto-zoom
  const { center, spread } = calculatePopulationSpread(world)
  const autoZoom = calculateAutoZoom(spread, world.animae.length, 0.3, 0.6)

  // Variety of panoramic shots - more dramatic 3D angles
  // REDUCED 3D angles for more stable/natural camera movement
  const overviewTypes: Array<{
    tilt: number
    orbit: number
    reason: string
  }> = [
    { tilt: 10, orbit: 0, reason: 'Bird\'s eye view' },
    { tilt: 5, orbit: 15, reason: 'Sweeping panorama' },
    { tilt: 8, orbit: -10, reason: 'Gentle overview' },
    { tilt: 12, orbit: 20, reason: 'Soft aerial' },
    { tilt: 3, orbit: -15, reason: 'Wide landscape' },
    { tilt: 15, orbit: 10, reason: 'Elevated view' },
    { tilt: 6, orbit: -20, reason: 'Side panorama' },
    { tilt: 0, orbit: 0, reason: 'Flat overview' },
  ]

  const selected = overviewTypes[Math.floor(Math.random() * overviewTypes.length)]

  // Add spread info to reason for debugging
  const spreadInfo = spread > 0.6 ? ' (dispersed)' : spread < 0.3 ? ' (clustered)' : ''

  return {
    id: `world_overview_${Date.now()}`,
    type: 'world',
    position: center,
    interestScore: 65 + Math.random() * 25,
    reason: selected.reason + spreadInfo,
    involvedAnimae: world.animae.map(a => a.id),
    suggestedDuration: 500 + Math.random() * 300,
    suggestedShot: 'world_overview',
    suggestedZoom: autoZoom, // Now uses auto-zoom based on spread!
    suggestedHeight: 0.85,
    suggestedTilt: selected.tilt,
    suggestedOrbit: selected.orbit,
  }
}

/**
 * Crea soggetto per osservare la rete neurale/connessioni tra Animae.
 * Focalizza su cluster con molte relazioni.
 */
export function findNeuralWebSubject(
  world: World,
  recentEvents: WorldEvent[]
): CameraSubject | null {
  // Trova l'Anima con più connessioni (hub della rete)
  let bestHub: { anima: typeof world.animae[0]; connections: number } | null = null

  for (const anima of world.animae) {
    const connections = anima.relationships.length
    if (!bestHub || connections > bestHub.connections) {
      bestHub = { anima, connections }
    }
  }

  if (!bestHub || bestHub.connections < 2) return null

  // Trova tutte le Animae connesse
  const connectedIds = bestHub.anima.relationships.map(r => r.targetId)
  const connectedAnimae = world.animae.filter(a =>
    connectedIds.includes(a.id)
  )

  // Centro del cluster
  const all = [bestHub.anima, ...connectedAnimae]
  const center = {
    x: all.reduce((sum, a) => sum + a.position.x, 0) / all.length,
    y: all.reduce((sum, a) => sum + a.position.y, 0) / all.length,
  }

  // Score basato su connessioni e attività recente
  const activityBonus = recentEvents.filter(e =>
    connectedIds.includes(e.data.animaId as string) ||
    connectedIds.includes(e.data.targetId as string)
  ).length * 5

  return {
    id: `neural_web_${bestHub.anima.id}`,
    type: 'neural_web',
    position: center,
    interestScore: 50 + bestHub.connections * 8 + activityBonus,
    reason: `Social network of ${bestHub.anima.name} (${bestHub.connections} connections)`,
    involvedAnimae: [bestHub.anima.id, ...connectedIds],
    suggestedDuration: 350 + bestHub.connections * 30,
    suggestedShot: 'neural_focus',
    suggestedZoom: Math.max(0.6, 1.2 - connectedAnimae.length * 0.1),
    suggestedHeight: 0.6,
    suggestedTilt: 8,   // REDUCED from 20
    suggestedOrbit: 5,  // REDUCED from 15
  }
}

/**
 * Crea soggetto per esplorare le profondità 3D.
 * Viaggio cinematico attraverso i layer di profondità.
 */
export function findDepthLayerSubject(
  world: World
): CameraSubject | null {
  // Raggruppa Animae per fascia di profondità
  const layers: Record<string, typeof world.animae> = {
    sky: [],      // depth > 50
    surface: [],  // depth -20 to 50
    depths: [],   // depth < -20
  }

  for (const anima of world.animae) {
    const depth = anima.position.z ?? 0
    if (depth > 50) layers.sky.push(anima)
    else if (depth < -20) layers.depths.push(anima)
    else layers.surface.push(anima)
  }

  // Scegli il layer più interessante (quello con più varietà)
  const layerScores = {
    sky: layers.sky.length * 1.2,  // Bonus per volo
    surface: layers.surface.length * 1.0,
    depths: layers.depths.length * 1.3,  // Bonus per esplorazione profonda
  }

  const bestLayer = Object.entries(layerScores)
    .sort(([, a], [, b]) => b - a)[0]

  const animaeInLayer = layers[bestLayer[0] as keyof typeof layers]
  if (animaeInLayer.length < 2) return null

  const center = {
    x: animaeInLayer.reduce((sum, a) => sum + a.position.x, 0) / animaeInLayer.length,
    y: animaeInLayer.reduce((sum, a) => sum + a.position.y, 0) / animaeInLayer.length,
  }

  // REDUCED angles for more natural camera
  const layerConfig = {
    sky: { tilt: 12, orbit: 5, reason: 'Creatures of the sky' },
    surface: { tilt: 0, orbit: 0, reason: 'Life on the surface' },
    depths: { tilt: -8, orbit: -5, reason: 'Creatures of the deep' },
  }

  const config = layerConfig[bestLayer[0] as keyof typeof layerConfig]

  return {
    id: `depth_layer_${bestLayer[0]}`,
    type: 'depth_layer',
    position: center,
    interestScore: 45 + animaeInLayer.length * 5,
    reason: config.reason,
    involvedAnimae: animaeInLayer.map(a => a.id),
    suggestedDuration: 300 + animaeInLayer.length * 20,
    suggestedShot: 'depth_dive',
    suggestedZoom: 0.8,
    suggestedHeight: bestLayer[0] === 'sky' ? 0.3 : (bestLayer[0] === 'depths' ? 0.9 : 0.5),
    suggestedTilt: config.tilt,
    suggestedOrbit: config.orbit,
  }
}

// ============================================================================
// SMART CAMERA AI CLASS
// ============================================================================

export class SmartCameraAI {
  private config: SmartCameraConfig
  private camera3D: Camera3D
  private decision: CameraDecision
  private currentSequence: CinematicSequence | null = null
  private stats: CameraStats
  private lastReconsiderTick: number = 0
  private recentSubjects: CameraSubject[] = []

  constructor(
    worldWidth: number,
    worldHeight: number,
    config: SmartCameraConfig = DEFAULT_CAMERA_CONFIG
  ) {
    this.config = config
    this.camera3D = createCamera3D(
      { x: worldWidth / 2, y: worldHeight / 2 },
      1.0
    )
    this.decision = {
      subject: null,
      shotType: 'wide',
      startTick: 0,
      plannedDuration: 300,
      transitioning: false,
      transitionProgress: 0,
      previousSubject: null,
    }
    this.stats = {
      totalShots: 0,
      averageShotDuration: 0,
      subjectsByType: {},
      mostTrackedAnima: null,
      cinematicSequencesTriggered: 0,
    }
  }

  /**
   * Update camera ogni tick.
   * Ritorna lo stato camera3D aggiornato.
   */
  update(
    world: World,
    recentEvents: WorldEvent[],
    tick: number,
    deltaTime: number
  ): Camera3D {
    // Smooth camera movement
    this.camera3D = updateCamera3D(this.camera3D, deltaTime, this.config.smoothness)

    // Check if we should reconsider subject
    const shotDuration = tick - this.decision.startTick
    const shouldReconsider =
      tick - this.lastReconsiderTick >= this.config.reconsiderInterval ||
      shotDuration >= this.decision.plannedDuration ||
      this.hasHighPriorityEvent(recentEvents)

    if (shouldReconsider) {
      this.reconsiderSubject(world, recentEvents, tick)
      this.lastReconsiderTick = tick
    }

    // Update current tracking
    if (this.decision.subject) {
      this.updateTracking(world, tick)
    }

    // Update transition
    if (this.decision.transitioning) {
      this.decision.transitionProgress += deltaTime * 2
      if (this.decision.transitionProgress >= 1) {
        this.decision.transitioning = false
        this.decision.transitionProgress = 0
      }
    }

    // Handle cinematic sequence
    if (this.currentSequence) {
      this.updateCinematicSequence(tick)
    }

    return this.camera3D
  }

  /**
   * Force focus on specific event (from Director).
   */
  forceFocus(event: KronosEvent): void {
    const subject: CameraSubject = {
      id: `forced_${event.id}`,
      type: 'event',
      position: event.location,
      interestScore: 100,
      reason: `Directed: ${event.type}`,
      involvedAnimae: event.subjects || [],
      suggestedDuration: 300,
      suggestedShot: event.importance >= 80 ? 'medium' : 'wide',  // More cinematic
      suggestedZoom: event.importance >= 80 ? 1.3 : 1.0,  // Reduced from 3.0/2.0
      suggestedHeight: event.importance >= 80 ? 0.4 : 0.5,
    }

    this.transitionToSubject(subject, 0)
  }

  /**
   * Start a cinematic sequence for major events.
   */
  startCinematicSequence(reason: string, subjects: CameraSubject[]): void {
    if (subjects.length === 0) return

    this.currentSequence = {
      id: `seq_${Date.now()}`,
      shots: subjects.map((s, i) => ({
        subject: s,
        duration: s.suggestedDuration,
        transition: i === 0 ? 'cut' : (i % 2 === 0 ? 'dissolve' : 'whip_pan'),
      })),
      currentIndex: 0,
      reason,
    }

    this.stats.cinematicSequencesTriggered++

    // Start first shot
    const firstShot = this.currentSequence.shots[0]
    this.transitionToSubject(firstShot.subject, 0)
  }

  /**
   * Get current camera state.
   */
  getCamera3D(): Camera3D {
    return this.camera3D
  }

  /**
   * Get current decision info.
   */
  getDecision(): CameraDecision {
    return { ...this.decision }
  }

  /**
   * Get stats.
   */
  getStats(): CameraStats {
    return { ...this.stats }
  }

  /**
   * Manually set camera position (for user override).
   */
  setManualPosition(position: Vector2D, zoom: number): void {
    this.camera3D = focusCameraOn(this.camera3D, position, zoom)
    this.decision.subject = null
  }

  // ---------------------------------------------------------------------------
  // PRIVATE METHODS
  // ---------------------------------------------------------------------------

  private reconsiderSubject(
    world: World,
    recentEvents: WorldEvent[],
    tick: number
  ): void {
    // Collect all potential subjects
    const subjects: CameraSubject[] = []

    // Individual Animae - con zoom più moderato per varietà visiva
    for (const anima of world.animae) {
      const interest = calculateAnimaInterest(anima, world, recentEvents, this.config)
      if (interest >= this.config.interestThreshold) {
        // Zoom più variegato: non sempre super close-up
        // interest 70+ = close (1.4), 50-70 = medium (1.0), <50 = wide (0.7)
        const suggestedZoom = interest > 70 ? 1.4 :
                              interest > 50 ? 1.0 : 0.7
        const suggestedShot: ShotType = interest > 70 ? 'close' :
                              interest > 50 ? 'medium' : 'wide'

        subjects.push({
          id: anima.id,
          type: 'anima',
          position: anima.position,
          interestScore: interest,
          reason: `${anima.name} (${anima.state})`,
          involvedAnimae: [anima.id],
          suggestedDuration: 200 + interest * 2,  // Durata moderata
          suggestedShot,
          suggestedZoom,
          suggestedHeight: 0.5,
        })
      }
    }

    // Groups
    const groups = findInterestingGroups(world, recentEvents)
    subjects.push(...groups)

    // Events
    const eventSubjects = findActiveEvents(world, recentEvents)
    subjects.push(...eventSubjects)

    // === CINEMATIC SHOTS - AUMENTATO PER PIÙ VARIETÀ E ZOOM OUT ===

    // World Overview (documentario) - MOLTO più frequente per intrattenimento
    // Zoom out panoramico è fondamentale per stream/video
    const lastOverview = this.recentSubjects.find(s => s.type === 'world')
    const ticksSinceOverview = lastOverview ?
      (this.recentSubjects.indexOf(lastOverview) || 0) : 10
    // INCREASED: Base probability 0.35 (was 0.15), max 0.7 (was 0.5)
    const overviewProbability = Math.min(0.7, 0.35 + ticksSinceOverview * 0.08)
    if (Math.random() < overviewProbability) {
      const worldOverview = findWorldOverviewSubject(world)
      if (worldOverview) {
        // BOOSTED score to compete with events
        worldOverview.interestScore = Math.max(75, worldOverview.interestScore + 20)
        subjects.push(worldOverview)
      }
    }

    // Neural Web (rete sociale) - osserva i cluster di connessioni
    const lastNeural = this.recentSubjects.find(s => s.type === 'neural_web')
    const neuralProbability = lastNeural ? 0.12 : 0.25
    if (Math.random() < neuralProbability) {
      const neuralWeb = findNeuralWebSubject(world, recentEvents)
      if (neuralWeb) subjects.push(neuralWeb)
    }

    // Cluster Focus - attention-based cluster detection
    // High priority for clusters with activity, life events, or drama
    const clusterSubject = findBestClusterSubject(world, recentEvents, 50)
    if (clusterSubject && clusterSubject.interestScore >= 60) {
      // Boost score for very active clusters
      if (clusterSubject.interestScore >= 80) {
        clusterSubject.interestScore = Math.min(100, clusterSubject.interestScore + 15)
      }
      subjects.push(clusterSubject)
    }

    // Depth Layer (esplorazione 3D) - viaggio nelle profondità
    const lastDepth = this.recentSubjects.find(s => s.type === 'depth_layer')
    const depthProbability = lastDepth ? 0.10 : 0.20
    if (Math.random() < depthProbability) {
      const depthLayer = findDepthLayerSubject(world)
      if (depthLayer) subjects.push(depthLayer)
    }

    // === ZOOM OUT FORZATO: Se ultimi 2 shot erano tutti close, forza overview ===
    // Threshold lowered to 0.8 since we reduced zoom levels
    const recentZooms = this.recentSubjects.slice(-2).map(s => s.suggestedZoom || 1.0)
    const allCloseUps = recentZooms.length >= 2 && recentZooms.every(z => z > 0.8)
    if (allCloseUps) {
      const forcedOverview = findWorldOverviewSubject(world)
      if (forcedOverview) {
        forcedOverview.interestScore = 95 // Alta priorità - wins over most subjects
        subjects.push(forcedOverview)
        console.log('[SmartCameraAI] Forcing panoramic view after close-ups')
      }
    }

    // Sort by interest
    subjects.sort((a, b) => b.interestScore - a.interestScore)

    // Avoid showing same subject too often (variety)
    const recentIds = this.recentSubjects.slice(-5).map(s => s.id)
    const nonRepeat = subjects.filter(s => !recentIds.includes(s.id))

    // Select best subject
    const best = nonRepeat.length > 0 ? nonRepeat[0] : subjects[0]

    if (best) {
      // Check if significantly more interesting than current
      const currentScore = this.decision.subject?.interestScore ?? 0
      const improvement = best.interestScore - currentScore

      if (!this.decision.subject || improvement > 20 || this.shotExpired(tick)) {
        this.transitionToSubject(best, tick)
      }
    }
  }

  private transitionToSubject(subject: CameraSubject, tick: number): void {
    // Update stats
    if (this.decision.subject) {
      const duration = tick - this.decision.startTick
      this.stats.totalShots++
      this.stats.averageShotDuration =
        (this.stats.averageShotDuration * (this.stats.totalShots - 1) + duration) / this.stats.totalShots

      this.stats.subjectsByType[this.decision.subject.type] =
        (this.stats.subjectsByType[this.decision.subject.type] || 0) + 1
    }

    // Save previous
    this.decision.previousSubject = this.decision.subject

    // Set new subject
    this.decision.subject = subject
    this.decision.shotType = subject.suggestedShot
    this.decision.startTick = tick
    this.decision.plannedDuration = Math.min(
      this.config.maxShotDuration,
      Math.max(this.config.minShotDuration, subject.suggestedDuration)
    )
    this.decision.transitioning = this.config.cinematicMode
    this.decision.transitionProgress = 0

    // Track for variety
    this.recentSubjects.push(subject)
    if (this.recentSubjects.length > 10) {
      this.recentSubjects.shift()
    }

    // Update camera
    this.camera3D = focusCameraOn(this.camera3D, subject.position, subject.suggestedZoom)
    this.camera3D = setCameraHeight(this.camera3D, subject.suggestedHeight)

    // Apply 3D rotation if suggested
    if (subject.suggestedTilt !== undefined) {
      this.camera3D.targetTilt = subject.suggestedTilt
    }
    if (subject.suggestedOrbit !== undefined) {
      this.camera3D.targetOrbit = subject.suggestedOrbit
    }
  }

  private updateTracking(world: World, tick: number): void {
    if (!this.decision.subject) return

    // If tracking an anima, follow it
    if (this.decision.subject.type === 'anima') {
      const anima = world.animae.find(a => a.id === this.decision.subject!.id)
      if (anima) {
        this.decision.subject.position = anima.position
        this.camera3D = focusCameraOn(this.camera3D, anima.position)
      }
    }

    // If tracking a group, update center
    if (this.decision.subject.type === 'group') {
      const group = world.animae.filter(a =>
        this.decision.subject!.involvedAnimae.includes(a.id)
      )
      if (group.length > 0) {
        const center = {
          x: group.reduce((sum, a) => sum + a.position.x, 0) / group.length,
          y: group.reduce((sum, a) => sum + a.position.y, 0) / group.length,
        }
        this.decision.subject.position = center
        this.camera3D = focusCameraOn(this.camera3D, center)
      }
    }
  }

  private updateCinematicSequence(tick: number): void {
    if (!this.currentSequence) return

    const currentShot = this.currentSequence.shots[this.currentSequence.currentIndex]
    const shotStart = this.decision.startTick
    const elapsed = tick - shotStart

    if (elapsed >= currentShot.duration) {
      // Next shot
      this.currentSequence.currentIndex++

      if (this.currentSequence.currentIndex >= this.currentSequence.shots.length) {
        // Sequence complete
        this.currentSequence = null
        return
      }

      const nextShot = this.currentSequence.shots[this.currentSequence.currentIndex]
      this.transitionToSubject(nextShot.subject, tick)
    }
  }

  private shotExpired(tick: number): boolean {
    return tick - this.decision.startTick >= this.decision.plannedDuration
  }

  private hasHighPriorityEvent(events: WorldEvent[]): boolean {
    return events.some(e =>
      e.type === 'transcendence' ||
      e.type === 'era_change' ||
      e.type === 'mass_event'
    )
  }
}

// ============================================================================
// FACTORY
// ============================================================================

export function createSmartCameraAI(
  worldWidth: number,
  worldHeight: number,
  config?: Partial<SmartCameraConfig>
): SmartCameraAI {
  return new SmartCameraAI(worldWidth, worldHeight, { ...DEFAULT_CAMERA_CONFIG, ...config })
}
