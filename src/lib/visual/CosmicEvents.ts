/**
 * VAEL - Cosmic Events System
 *
 * Eventi visivi rari e spettacolari che accadono nel mondo.
 * Puramente estetici, non influenzano la simulazione.
 *
 * Eventi:
 * - Eclipse: Oscuramento graduale
 * - Aurora: Luci danzanti nel cielo
 * - Nebula: Nubi colorate che appaiono/svaniscono
 * - StarShower: Pioggia di particelle luminose
 * - Convergence: Allineamento energetico
 * - Void Bloom: Fioritura dal nulla
 */

import { Vector2D } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export type CosmicEventType =
  | 'eclipse'
  | 'aurora'
  | 'nebula'
  | 'star_shower'
  | 'convergence'
  | 'void_bloom'

export interface CosmicEvent {
  id: string
  type: CosmicEventType
  startTick: number
  duration: number           // In tick
  progress: number           // 0-1
  intensity: number          // 0-1
  position?: Vector2D        // Per eventi localizzati
  data: CosmicEventData
  active: boolean
}

export type CosmicEventData =
  | EclipseData
  | AuroraData
  | NebulaData
  | StarShowerData
  | ConvergenceData
  | VoidBloomData

export interface EclipseData {
  type: 'eclipse'
  coverage: number           // 0-1, quanto è coperto
  color: string              // Colore dell'oscuramento
  ringColor: string          // Colore dell'anello di luce
}

export interface AuroraData {
  type: 'aurora'
  colors: string[]           // Colori dell'aurora
  waves: AuroraWave[]
  height: number             // Altezza nel canvas (0-1)
}

export interface AuroraWave {
  amplitude: number
  frequency: number
  phase: number
  speed: number
  color: string
}

export interface NebulaData {
  type: 'nebula'
  clouds: NebulaCloud[]
  rotation: number
  expansion: number
}

export interface NebulaCloud {
  center: Vector2D
  radius: number
  color: string
  opacity: number
  turbulence: number
}

export interface StarShowerData {
  type: 'star_shower'
  particles: StarParticle[]
  direction: Vector2D
  density: number
  color: string
}

export interface StarParticle {
  position: Vector2D
  velocity: Vector2D
  size: number
  brightness: number
  trail: number
}

export interface ConvergenceData {
  type: 'convergence'
  center: Vector2D
  lines: ConvergenceLine[]
  pulsePhase: number
}

export interface ConvergenceLine {
  angle: number
  length: number
  color: string
  width: number
}

export interface VoidBloomData {
  type: 'void_bloom'
  center: Vector2D
  petals: BloomPetal[]
  rotation: number
  scale: number
}

export interface BloomPetal {
  angle: number
  length: number
  width: number
  color: string
}

// ============================================================================
// COSMIC EVENT MANAGER
// ============================================================================

export interface CosmicEventManager {
  events: CosmicEvent[]
  lastEventTick: number
  eventCooldown: number
}

export function createCosmicEventManager(): CosmicEventManager {
  return {
    events: [],
    lastEventTick: 0,
    eventCooldown: 2000,  // Minimo 2000 tick tra eventi
  }
}

/**
 * Aggiorna gli eventi cosmici.
 * Può creare nuovi eventi in base a probabilità.
 */
export function updateCosmicEvents(
  manager: CosmicEventManager,
  tick: number,
  worldWidth: number,
  worldHeight: number
): CosmicEventManager {
  // Aggiorna eventi esistenti
  const events = manager.events
    .map(e => updateSingleEvent(e, tick))
    .filter(e => e.active)

  // Possibilità di nuovo evento
  let lastEventTick = manager.lastEventTick
  if (tick - lastEventTick > manager.eventCooldown) {
    const newEvent = tryGenerateEvent(tick, worldWidth, worldHeight)
    if (newEvent) {
      events.push(newEvent)
      lastEventTick = tick
    }
  }

  return {
    ...manager,
    events,
    lastEventTick,
  }
}

function updateSingleEvent(event: CosmicEvent, tick: number): CosmicEvent {
  const elapsed = tick - event.startTick
  const progress = Math.min(1, elapsed / event.duration)

  // Calcola intensità con fade in/out
  let intensity: number
  if (progress < 0.1) {
    intensity = progress / 0.1  // Fade in
  } else if (progress > 0.9) {
    intensity = (1 - progress) / 0.1  // Fade out
  } else {
    intensity = 1
  }

  // Aggiorna dati specifici per tipo
  const data = updateEventData(event.data, progress, tick)

  return {
    ...event,
    progress,
    intensity,
    data,
    active: progress < 1,
  }
}

function updateEventData(
  data: CosmicEventData,
  progress: number,
  tick: number
): CosmicEventData {
  switch (data.type) {
    case 'eclipse':
      return {
        ...data,
        coverage: Math.sin(progress * Math.PI),  // Aumenta poi diminuisce
      }

    case 'aurora':
      return {
        ...data,
        waves: data.waves.map(w => ({
          ...w,
          phase: w.phase + w.speed * 0.01,
        })),
      }

    case 'nebula':
      return {
        ...data,
        rotation: data.rotation + 0.001,
        expansion: 1 + Math.sin(progress * Math.PI) * 0.2,
      }

    case 'star_shower':
      return {
        ...data,
        particles: updateStarParticles(data.particles, data.direction),
      }

    case 'convergence':
      return {
        ...data,
        pulsePhase: (tick * 0.05) % (Math.PI * 2),
      }

    case 'void_bloom':
      return {
        ...data,
        rotation: data.rotation + 0.005,
        scale: Math.sin(progress * Math.PI),
      }

    default:
      return data
  }
}

function updateStarParticles(
  particles: StarParticle[],
  direction: Vector2D
): StarParticle[] {
  return particles.map(p => ({
    ...p,
    position: {
      x: p.position.x + p.velocity.x,
      y: p.position.y + p.velocity.y,
    },
    brightness: Math.max(0, p.brightness - 0.005),
  })).filter(p => p.brightness > 0)
}

// ============================================================================
// EVENT GENERATION
// ============================================================================

function tryGenerateEvent(
  tick: number,
  worldWidth: number,
  worldHeight: number
): CosmicEvent | null {
  // Probabilità base di evento: 0.5% per tick (dopo cooldown)
  if (Math.random() > 0.005) return null

  // Scegli tipo evento (con pesi)
  const weights: Record<CosmicEventType, number> = {
    aurora: 0.25,
    nebula: 0.20,
    star_shower: 0.25,
    eclipse: 0.10,
    convergence: 0.12,
    void_bloom: 0.08,
  }

  const rand = Math.random()
  let cumulative = 0
  let selectedType: CosmicEventType = 'aurora'

  for (const [type, weight] of Object.entries(weights)) {
    cumulative += weight
    if (rand < cumulative) {
      selectedType = type as CosmicEventType
      break
    }
  }

  return generateEvent(selectedType, tick, worldWidth, worldHeight)
}

function generateEvent(
  type: CosmicEventType,
  tick: number,
  worldWidth: number,
  worldHeight: number
): CosmicEvent {
  const baseEvent = {
    id: `cosmic-${tick}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    startTick: tick,
    progress: 0,
    intensity: 0,
    active: true,
  }

  switch (type) {
    case 'eclipse':
      return {
        ...baseEvent,
        duration: 500,
        data: generateEclipseData(),
      }

    case 'aurora':
      return {
        ...baseEvent,
        duration: 800,
        data: generateAuroraData(),
      }

    case 'nebula':
      return {
        ...baseEvent,
        duration: 1000,
        position: {
          x: Math.random() * worldWidth,
          y: Math.random() * worldHeight,
        },
        data: generateNebulaData(worldWidth, worldHeight),
      }

    case 'star_shower':
      return {
        ...baseEvent,
        duration: 400,
        data: generateStarShowerData(worldWidth, worldHeight),
      }

    case 'convergence':
      return {
        ...baseEvent,
        duration: 600,
        position: {
          x: worldWidth / 2,
          y: worldHeight / 2,
        },
        data: generateConvergenceData(worldWidth, worldHeight),
      }

    case 'void_bloom':
      return {
        ...baseEvent,
        duration: 700,
        position: {
          x: Math.random() * worldWidth,
          y: Math.random() * worldHeight,
        },
        data: generateVoidBloomData(worldWidth, worldHeight),
      }

    default:
      return {
        ...baseEvent,
        duration: 500,
        data: generateAuroraData(),
      }
  }
}

// ============================================================================
// DATA GENERATORS
// ============================================================================

function generateEclipseData(): EclipseData {
  const hue = Math.random() * 60 + 200  // Blu/viola
  return {
    type: 'eclipse',
    coverage: 0,
    color: `hsla(${hue}, 30%, 5%, 0.8)`,
    ringColor: `hsla(${(hue + 30) % 360}, 80%, 70%, 0.5)`,
  }
}

function generateAuroraData(): AuroraData {
  // Colori più morbidi e eterei
  const colors = [
    `hsla(${140 + Math.random() * 30}, 50%, 60%, 0.25)`,  // Verde morbido
    `hsla(${170 + Math.random() * 30}, 45%, 55%, 0.20)`,  // Cyan tenue
    `hsla(${260 + Math.random() * 40}, 40%, 55%, 0.18)`,  // Viola delicato
  ]

  // Meno onde, più morbide
  const waves: AuroraWave[] = []
  for (let i = 0; i < 3; i++) {
    waves.push({
      amplitude: 0.02 + Math.random() * 0.04,  // Amplitude ridotta
      frequency: 0.8 + Math.random() * 1.2,    // Frequenza più bassa = onde più larghe
      phase: Math.random() * Math.PI * 2,
      speed: 0.2 + Math.random() * 0.4,        // Movimento più lento
      color: colors[i % colors.length],
    })
  }

  return {
    type: 'aurora',
    colors,
    waves,
    height: 0.08 + Math.random() * 0.08,  // Più in alto nel cielo (8-16% dall'alto)
  }
}

function generateNebulaData(width: number, height: number): NebulaData {
  const clouds: NebulaCloud[] = []
  const numClouds = 3 + Math.floor(Math.random() * 4)
  const baseHue = Math.random() * 360

  for (let i = 0; i < numClouds; i++) {
    clouds.push({
      center: {
        x: Math.random() * width,
        y: Math.random() * height,
      },
      radius: 15 + Math.random() * 25,
      color: `hsla(${(baseHue + i * 30) % 360}, 60%, 50%, 0.15)`,
      opacity: 0.1 + Math.random() * 0.15,
      turbulence: 0.5 + Math.random() * 0.5,
    })
  }

  return {
    type: 'nebula',
    clouds,
    rotation: 0,
    expansion: 1,
  }
}

function generateStarShowerData(width: number, height: number): StarShowerData {
  const angle = Math.random() * Math.PI * 2
  const direction: Vector2D = {
    x: Math.cos(angle) * 2,
    y: Math.sin(angle) * 2,
  }

  const particles: StarParticle[] = []
  for (let i = 0; i < 50; i++) {
    particles.push({
      position: {
        x: Math.random() * width,
        y: Math.random() * height,
      },
      velocity: {
        x: direction.x * (0.8 + Math.random() * 0.4),
        y: direction.y * (0.8 + Math.random() * 0.4),
      },
      size: 1 + Math.random() * 2,
      brightness: 0.5 + Math.random() * 0.5,
      trail: 3 + Math.random() * 5,
    })
  }

  return {
    type: 'star_shower',
    particles,
    direction,
    density: 0.7 + Math.random() * 0.3,
    color: `hsla(${40 + Math.random() * 20}, 90%, 70%, 0.8)`,  // Dorato
  }
}

function generateConvergenceData(width: number, height: number): ConvergenceData {
  const lines: ConvergenceLine[] = []
  const numLines = 6 + Math.floor(Math.random() * 6)
  const baseHue = Math.random() * 360

  for (let i = 0; i < numLines; i++) {
    lines.push({
      angle: (i / numLines) * Math.PI * 2,
      length: Math.min(width, height) * (0.3 + Math.random() * 0.2),
      color: `hsla(${(baseHue + i * 20) % 360}, 70%, 60%, 0.6)`,
      width: 1 + Math.random() * 2,
    })
  }

  return {
    type: 'convergence',
    center: { x: width / 2, y: height / 2 },
    lines,
    pulsePhase: 0,
  }
}

function generateVoidBloomData(width: number, height: number): VoidBloomData {
  const petals: BloomPetal[] = []
  const numPetals = 5 + Math.floor(Math.random() * 4)
  const baseHue = 270 + Math.random() * 60  // Viola/magenta

  for (let i = 0; i < numPetals; i++) {
    petals.push({
      angle: (i / numPetals) * Math.PI * 2,
      length: 10 + Math.random() * 15,
      width: 3 + Math.random() * 4,
      color: `hsla(${(baseHue + i * 15) % 360}, 70%, 50%, 0.5)`,
    })
  }

  return {
    type: 'void_bloom',
    center: {
      x: Math.random() * width,
      y: Math.random() * height,
    },
    petals,
    rotation: 0,
    scale: 0,
  }
}

// ============================================================================
// RENDERING HELPERS
// ============================================================================

/**
 * Genera istruzioni di rendering per un evento.
 */
export function getEventRenderInstructions(
  event: CosmicEvent,
  canvasWidth: number,
  canvasHeight: number,
  time: number
): RenderInstruction[] {
  const instructions: RenderInstruction[] = []

  switch (event.data.type) {
    case 'eclipse':
      instructions.push(...getEclipseInstructions(event, canvasWidth, canvasHeight))
      break
    case 'aurora':
      instructions.push(...getAuroraInstructions(event, canvasWidth, canvasHeight, time))
      break
    case 'nebula':
      instructions.push(...getNebulaInstructions(event, canvasWidth, canvasHeight))
      break
    case 'star_shower':
      instructions.push(...getStarShowerInstructions(event, canvasWidth, canvasHeight))
      break
    case 'convergence':
      instructions.push(...getConvergenceInstructions(event, canvasWidth, canvasHeight))
      break
    case 'void_bloom':
      instructions.push(...getVoidBloomInstructions(event, canvasWidth, canvasHeight))
      break
  }

  return instructions
}

export interface RenderInstruction {
  type: 'rect' | 'circle' | 'line' | 'arc' | 'gradient' | 'path'
  data: Record<string, unknown>
}

function getEclipseInstructions(
  event: CosmicEvent,
  width: number,
  height: number
): RenderInstruction[] {
  const data = event.data as EclipseData
  const opacity = event.intensity * data.coverage

  return [
    {
      type: 'rect',
      data: {
        x: 0, y: 0, width, height,
        color: data.color.replace('0.8', String(opacity * 0.8)),
      },
    },
    {
      type: 'circle',
      data: {
        x: width / 2,
        y: height * 0.2,
        radius: 30 * event.intensity,
        color: data.ringColor,
        stroke: true,
        strokeWidth: 3,
      },
    },
  ]
}

function getAuroraInstructions(
  event: CosmicEvent,
  width: number,
  height: number,
  time: number
): RenderInstruction[] {
  const data = event.data as AuroraData
  const instructions: RenderInstruction[] = []

  // IMPROVED AURORA: Draw as flowing lines instead of filled rectangles
  // This creates a more ethereal, natural look

  for (const wave of data.waves) {
    // Multiple flowing lines at different heights for depth
    for (let layer = 0; layer < 3; layer++) {
      const points: Vector2D[] = []
      const layerOffset = layer * 0.03

      // Full width aurora, no hard margins
      for (let i = 0; i <= width; i += 8) {
        const x = i

        // Smooth edge fade using sine curve
        const edgeProgress = i / width
        const edgeFade = Math.sin(edgeProgress * Math.PI) // 0 -> 1 -> 0 smooth

        // Multiple overlapping waves for organic movement
        const wave1 = Math.sin(x * wave.frequency * 0.012 + wave.phase + time * wave.speed + layer)
        const wave2 = Math.sin(x * wave.frequency * 0.006 + wave.phase * 1.7 + time * wave.speed * 0.6) * 0.4
        const wave3 = Math.sin(x * wave.frequency * 0.02 + time * wave.speed * 1.3) * 0.2
        const combinedWave = (wave1 + wave2 + wave3) / 1.6

        // Aurora at top of screen, flowing downward
        const baseY = height * (data.height + layerOffset)
        const waveY = combinedWave * height * wave.amplitude * event.intensity * edgeFade * 0.5

        points.push({ x, y: Math.max(0, baseY + waveY) })
      }

      // Very low opacity for ethereal effect
      const baseOpacity = parseFloat(wave.color.match(/[\d.]+\)$/)?.[0] || '0.2')
      const finalOpacity = baseOpacity * event.intensity * 0.25 * (1 - layer * 0.2)

      // Draw as stroke lines, not filled shapes - much cleaner
      instructions.push({
        type: 'path',
        data: {
          points,
          color: wave.color.replace(/[\d.]+\)$/, `${finalOpacity})`),
          fill: false,  // STROKE, not fill - no rectangular shapes
          closePath: false,
          lineWidth: 3 - layer * 0.5,
        },
      })
    }
  }

  return instructions
}

function getNebulaInstructions(
  event: CosmicEvent,
  width: number,
  height: number
): RenderInstruction[] {
  const data = event.data as NebulaData
  const instructions: RenderInstruction[] = []

  for (const cloud of data.clouds) {
    instructions.push({
      type: 'gradient',
      data: {
        type: 'radial',
        x: cloud.center.x,
        y: cloud.center.y,
        radius: cloud.radius * data.expansion,
        color: cloud.color.replace('0.15', String(cloud.opacity * event.intensity)),
      },
    })
  }

  return instructions
}

function getStarShowerInstructions(
  event: CosmicEvent,
  width: number,
  height: number
): RenderInstruction[] {
  const data = event.data as StarShowerData
  const instructions: RenderInstruction[] = []

  for (const particle of data.particles) {
    // Stella
    instructions.push({
      type: 'circle',
      data: {
        x: particle.position.x,
        y: particle.position.y,
        radius: particle.size * event.intensity,
        color: data.color.replace('0.8', String(particle.brightness * event.intensity)),
      },
    })

    // Scia
    instructions.push({
      type: 'line',
      data: {
        x1: particle.position.x,
        y1: particle.position.y,
        x2: particle.position.x - particle.velocity.x * particle.trail,
        y2: particle.position.y - particle.velocity.y * particle.trail,
        color: data.color.replace('0.8', String(particle.brightness * 0.3 * event.intensity)),
        width: particle.size * 0.5,
      },
    })
  }

  return instructions
}

function getConvergenceInstructions(
  event: CosmicEvent,
  width: number,
  height: number
): RenderInstruction[] {
  const data = event.data as ConvergenceData
  const instructions: RenderInstruction[] = []

  const pulse = Math.sin(data.pulsePhase) * 0.3 + 0.7

  for (const line of data.lines) {
    const length = line.length * pulse * event.intensity
    instructions.push({
      type: 'line',
      data: {
        x1: data.center.x,
        y1: data.center.y,
        x2: data.center.x + Math.cos(line.angle) * length,
        y2: data.center.y + Math.sin(line.angle) * length,
        color: line.color.replace('0.6', String(0.6 * event.intensity)),
        width: line.width,
      },
    })
  }

  // Centro luminoso
  instructions.push({
    type: 'circle',
    data: {
      x: data.center.x,
      y: data.center.y,
      radius: 5 * pulse * event.intensity,
      color: `rgba(255, 255, 255, ${0.8 * event.intensity})`,
    },
  })

  return instructions
}

function getVoidBloomInstructions(
  event: CosmicEvent,
  width: number,
  height: number
): RenderInstruction[] {
  const data = event.data as VoidBloomData
  const instructions: RenderInstruction[] = []

  for (const petal of data.petals) {
    const angle = petal.angle + data.rotation
    const length = petal.length * data.scale * event.intensity

    instructions.push({
      type: 'arc',
      data: {
        x: data.center.x,
        y: data.center.y,
        radius: length,
        startAngle: angle - 0.2,
        endAngle: angle + 0.2,
        color: petal.color.replace('0.5', String(0.5 * event.intensity)),
        width: petal.width * data.scale,
      },
    })
  }

  return instructions
}

// ============================================================================
// TRIGGER EVENTS MANUALLY (for special occasions)
// ============================================================================

/**
 * Forza la creazione di un evento specifico.
 * Utile per celebrare momenti speciali (es. prima nascita, milestone).
 */
export function triggerCosmicEvent(
  manager: CosmicEventManager,
  type: CosmicEventType,
  tick: number,
  worldWidth: number,
  worldHeight: number
): CosmicEventManager {
  const event = generateEvent(type, tick, worldWidth, worldHeight)

  return {
    ...manager,
    events: [...manager.events, event],
    lastEventTick: tick,
  }
}
