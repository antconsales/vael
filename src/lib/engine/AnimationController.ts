/**
 * VAEL - Animation Controller
 *
 * Sistema di controllo per:
 * - Movimento arti/appendici
 * - Espressioni "facciali"
 * - Pulsazione corporea
 * - Colore emotivo
 *
 * Le animazioni sono guidate da:
 * - Output della rete NEAT (se presente)
 * - Emozione corrente
 * - Stato dell'Anima
 * - Personalità
 */

import type {
  Anima,
  AnimationState,
  ExpressionState,
  LimbPose,
  Appendage,
  Emotion,
  AnimaState,
  NEATGenome,
} from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface AnimationConfig {
  /** Velocità generale delle animazioni (0.5-2) */
  speed: number
  /** Intensità delle espressioni (0-1) */
  expressionIntensity: number
  /** Smoothing per transizioni (0-1, 1=più smooth) */
  smoothing: number
}

export interface AnimationInput {
  /** Emozione corrente */
  emotion: Emotion
  /** Stato dell'Anima */
  state: AnimaState
  /** Energia (0-100) */
  energy: number
  /** Età in ticks */
  age: number
  /** Output NEAT se disponibile */
  neatOutputs?: number[]
  /** Personalità */
  personality: {
    curiosity: number
    sociality: number
    creativity: number
    courage: number
  }
  /** Se sta interagendo con qualcuno */
  isInteracting: boolean
  /** Distanza dal target più vicino */
  nearestTargetDistance?: number
}

export interface LimbAnimationParams {
  /** Velocità di oscillazione base */
  oscillationSpeed: number
  /** Ampiezza dell'oscillazione */
  oscillationAmplitude: number
  /** Offset di fase (per sfasare arti diversi) */
  phaseOffset: number
  /** Velocità corrente (per walk cycle) */
  movementSpeed: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: AnimationConfig = {
  speed: 1.0,
  expressionIntensity: 1.0,
  smoothing: 0.85,
}

/** Mappatura emozione → espressione base */
const EMOTION_EXPRESSIONS: Record<Emotion, Partial<ExpressionState>> = {
  peaceful: {
    eyeOpenness: 0.8,
    pupilDilation: 1.0,
    mouthCurve: 0.2,
    mouthOpen: 0,
    browPosition: 0,
    expressionIntensity: 0.4,
  },
  curious: {
    eyeOpenness: 1.2,
    pupilDilation: 1.3,
    mouthCurve: 0.1,
    mouthOpen: 0.2,
    browPosition: 0.3,
    expressionIntensity: 0.7,
  },
  joyful: {
    eyeOpenness: 0.9,
    pupilDilation: 1.1,
    mouthCurve: 0.8,
    mouthOpen: 0.3,
    browPosition: 0.2,
    expressionIntensity: 0.9,
  },
  lonely: {
    eyeOpenness: 0.6,
    pupilDilation: 0.9,
    mouthCurve: -0.3,
    mouthOpen: 0,
    browPosition: -0.2,
    expressionIntensity: 0.5,
  },
  anxious: {
    eyeOpenness: 1.3,
    pupilDilation: 1.5,
    mouthCurve: -0.2,
    mouthOpen: 0.1,
    browPosition: -0.4,
    expressionIntensity: 0.8,
  },
  creative: {
    eyeOpenness: 1.1,
    pupilDilation: 1.2,
    mouthCurve: 0.4,
    mouthOpen: 0.1,
    browPosition: 0.5,
    expressionIntensity: 0.7,
  },
  nostalgic: {
    eyeOpenness: 0.7,
    pupilDilation: 1.0,
    mouthCurve: 0.1,
    mouthOpen: 0,
    browPosition: -0.1,
    expressionIntensity: 0.5,
  },
  angry: {
    eyeOpenness: 1.0,
    pupilDilation: 0.7,
    mouthCurve: -0.5,
    mouthOpen: 0.2,
    browPosition: -0.6,
    expressionIntensity: 0.9,
  },
  affectionate: {
    eyeOpenness: 0.85,
    pupilDilation: 1.4,
    mouthCurve: 0.6,
    mouthOpen: 0.1,
    browPosition: 0.1,
    expressionIntensity: 0.8,
  },
  hopeful: {
    eyeOpenness: 1.0,
    pupilDilation: 1.2,
    mouthCurve: 0.5,
    mouthOpen: 0.15,
    browPosition: 0.3,
    expressionIntensity: 0.75,
  },
}

/** Mappatura stato → comportamento arti */
const STATE_LIMB_BEHAVIOR: Record<AnimaState, LimbAnimationParams> = {
  awake: { oscillationSpeed: 1.0, oscillationAmplitude: 0.1, phaseOffset: 0, movementSpeed: 0 },
  resting: { oscillationSpeed: 0.3, oscillationAmplitude: 0.05, phaseOffset: 0, movementSpeed: 0 },
  dreaming: { oscillationSpeed: 0.5, oscillationAmplitude: 0.15, phaseOffset: 0.5, movementSpeed: 0 },
  creating: { oscillationSpeed: 1.5, oscillationAmplitude: 0.2, phaseOffset: 0, movementSpeed: 0 },
  bonding: { oscillationSpeed: 0.8, oscillationAmplitude: 0.12, phaseOffset: 0.3, movementSpeed: 0 },
  wandering: { oscillationSpeed: 1.2, oscillationAmplitude: 0.15, phaseOffset: 0.2, movementSpeed: 1.0 },
  dying: { oscillationSpeed: 0.2, oscillationAmplitude: 0.02, phaseOffset: 0, movementSpeed: 0 },
  fighting: { oscillationSpeed: 2.0, oscillationAmplitude: 0.3, phaseOffset: 0.1, movementSpeed: 0.5 },
  teaching: { oscillationSpeed: 0.7, oscillationAmplitude: 0.15, phaseOffset: 0, movementSpeed: 0 },
  learning: { oscillationSpeed: 0.9, oscillationAmplitude: 0.1, phaseOffset: 0, movementSpeed: 0 },
  nurturing: { oscillationSpeed: 0.6, oscillationAmplitude: 0.08, phaseOffset: 0.4, movementSpeed: 0 },
  socializing: { oscillationSpeed: 1.0, oscillationAmplitude: 0.12, phaseOffset: 0.25, movementSpeed: 0 },
  eating: { oscillationSpeed: 0.8, oscillationAmplitude: 0.1, phaseOffset: 0, movementSpeed: 0 },
}

// ============================================================================
// MAIN FUNCTIONS
// ============================================================================

/**
 * Aggiorna lo stato di animazione di un'Anima
 */
export function updateAnimationState(
  currentState: AnimationState,
  input: AnimationInput,
  appendages: Appendage[],
  tick: number,
  config: AnimationConfig = DEFAULT_CONFIG
): AnimationState {
  // Calcola nuova espressione
  const targetExpression = calculateTargetExpression(input, config)
  const newExpression = smoothExpression(
    currentState.expression,
    targetExpression,
    config.smoothing
  )

  // Calcola pose arti
  const newLimbPoses = calculateLimbPoses(
    currentState.limbPoses,
    appendages,
    input,
    tick,
    config
  )

  // Calcola pulsazione corpo
  const newBodyPulse = calculateBodyPulse(input, tick, config)

  // Calcola rotazione corpo
  const newBodyRotation = calculateBodyRotation(input, currentState.bodyRotation, config)

  // Calcola scala corpo
  const newBodyScale = calculateBodyScale(input, config)

  // Calcola shift colore emotivo
  const newHueShift = calculateEmotionalHueShift(input)

  return {
    expression: newExpression,
    limbPoses: newLimbPoses,
    bodyPulse: newBodyPulse,
    bodyRotation: newBodyRotation,
    bodyScale: newBodyScale,
    emotionalHueShift: newHueShift,
    lastUpdateTick: tick,
  }
}

/**
 * Crea stato di animazione per una nuova Anima
 */
export function createAnimationState(appendages: Appendage[]): AnimationState {
  return {
    expression: {
      eyeOpenness: 1,
      pupilDilation: 1,
      mouthCurve: 0,
      mouthOpen: 0,
      browPosition: 0,
      expressionIntensity: 0.5,
    },
    limbPoses: appendages.map(() => ({
      angleOffset: 0,
      extension: 1,
      velocity: 0,
      bend: 0,
    })),
    bodyPulse: 0.5,
    bodyRotation: 0,
    bodyScale: 1,
    emotionalHueShift: 0,
    lastUpdateTick: 0,
  }
}

// ============================================================================
// EXPRESSION CALCULATION
// ============================================================================

/**
 * Calcola espressione target basata su input
 */
function calculateTargetExpression(
  input: AnimationInput,
  config: AnimationConfig
): ExpressionState {
  // Base dall'emozione
  const baseExpression = EMOTION_EXPRESSIONS[input.emotion] || EMOTION_EXPRESSIONS.peaceful

  // Modifica per stato
  let eyeOpenMod = 0
  let pupilMod = 0
  let mouthMod = 0

  if (input.state === 'resting' || input.state === 'dreaming') {
    eyeOpenMod = -0.5
  }
  if (input.state === 'eating') {
    mouthMod = 0.5
  }
  if (input.isInteracting) {
    pupilMod = 0.2
    eyeOpenMod = 0.1
  }

  // Modifica per energia
  const energyFactor = input.energy / 100
  if (energyFactor < 0.3) {
    eyeOpenMod -= 0.3
    pupilMod -= 0.2
  }

  // Modifica per età (vecchi = espressioni più lente/sottili)
  const ageFactor = Math.min(1, input.age / 10000)
  const ageModifier = 1 - ageFactor * 0.3

  // Modifica per NEAT outputs (se disponibili)
  let neatMod = {
    eyeOpenness: 0,
    pupilDilation: 0,
    mouthCurve: 0,
    mouthOpen: 0,
    browPosition: 0,
  }

  if (input.neatOutputs && input.neatOutputs.length >= 5) {
    // Usa gli ultimi 5 output NEAT per modulare espressioni
    neatMod = {
      eyeOpenness: (input.neatOutputs[0] - 0.5) * 0.3,
      pupilDilation: (input.neatOutputs[1] - 0.5) * 0.4,
      mouthCurve: (input.neatOutputs[2] - 0.5) * 0.5,
      mouthOpen: input.neatOutputs[3] * 0.3,
      browPosition: (input.neatOutputs[4] - 0.5) * 0.4,
    }
  }

  return {
    eyeOpenness: clamp(
      (baseExpression.eyeOpenness || 1) + eyeOpenMod + neatMod.eyeOpenness,
      0,
      1.5
    ) * ageModifier,
    pupilDilation: clamp(
      (baseExpression.pupilDilation || 1) + pupilMod + neatMod.pupilDilation,
      0.5,
      2
    ),
    mouthCurve: clamp(
      (baseExpression.mouthCurve || 0) + mouthMod + neatMod.mouthCurve,
      -1,
      1
    ) * config.expressionIntensity,
    mouthOpen: clamp(
      (baseExpression.mouthOpen || 0) + neatMod.mouthOpen,
      0,
      1
    ),
    browPosition: clamp(
      (baseExpression.browPosition || 0) + neatMod.browPosition,
      -1,
      1
    ) * config.expressionIntensity,
    expressionIntensity: (baseExpression.expressionIntensity || 0.5) * config.expressionIntensity,
  }
}

/**
 * Smoothing tra due espressioni
 */
function smoothExpression(
  current: ExpressionState,
  target: ExpressionState,
  smoothing: number
): ExpressionState {
  const s = smoothing
  const t = 1 - s

  return {
    eyeOpenness: current.eyeOpenness * s + target.eyeOpenness * t,
    pupilDilation: current.pupilDilation * s + target.pupilDilation * t,
    mouthCurve: current.mouthCurve * s + target.mouthCurve * t,
    mouthOpen: current.mouthOpen * s + target.mouthOpen * t,
    browPosition: current.browPosition * s + target.browPosition * t,
    expressionIntensity: current.expressionIntensity * s + target.expressionIntensity * t,
  }
}

// ============================================================================
// LIMB ANIMATION
// ============================================================================

/**
 * Calcola pose per tutti gli arti
 */
function calculateLimbPoses(
  currentPoses: LimbPose[],
  appendages: Appendage[],
  input: AnimationInput,
  tick: number,
  config: AnimationConfig
): LimbPose[] {
  const behavior = STATE_LIMB_BEHAVIOR[input.state] || STATE_LIMB_BEHAVIOR.awake

  return appendages.map((appendage, index) => {
    const currentPose = currentPoses[index] || { angleOffset: 0, extension: 1, velocity: 0, bend: 0 }
    return calculateSingleLimbPose(
      currentPose,
      appendage,
      index,
      behavior,
      input,
      tick,
      config
    )
  })
}

/**
 * Calcola posa per singolo arto
 */
function calculateSingleLimbPose(
  current: LimbPose,
  appendage: Appendage,
  index: number,
  behavior: LimbAnimationParams,
  input: AnimationInput,
  tick: number,
  config: AnimationConfig
): LimbPose {
  const timeScale = tick * 0.1 * config.speed * behavior.oscillationSpeed

  // Offset di fase basato su indice e tipo
  const phaseOffset = behavior.phaseOffset + index * 0.5

  // Movimento oscillatorio base
  let angleOffset = Math.sin(timeScale + phaseOffset) * behavior.oscillationAmplitude

  // Modifica per tipo di appendice
  switch (appendage.category) {
    case 'locomotion':
      // Walk cycle se in movimento
      if (behavior.movementSpeed > 0) {
        angleOffset = Math.sin(timeScale * 2 + index * Math.PI) * 0.5 * behavior.movementSpeed
      }
      break

    case 'sensory':
      // Sensori puntano verso interesse
      if (input.nearestTargetDistance && input.nearestTargetDistance < 10) {
        angleOffset += 0.3 * (1 - input.nearestTargetDistance / 10)
      }
      break

    case 'communication':
      // Più attivi durante socializzazione
      if (input.isInteracting) {
        angleOffset *= 1.5
      }
      break

    case 'manipulation':
      // Più estesi durante creazione
      if (input.state === 'creating') {
        angleOffset *= 0.5 // Più stabili durante creazione
      }
      break
  }

  // Extension varia con energia
  const baseExtension = 0.8 + (input.energy / 100) * 0.4
  const extensionOsc = Math.cos(timeScale * 0.5 + phaseOffset) * 0.1
  const extension = clamp(baseExtension + extensionOsc, 0.3, 1.5)

  // Bend per movimenti più organici
  const bend = Math.sin(timeScale * 0.7 + phaseOffset + 1) * 0.3

  // Smoothing
  const smoothing = config.smoothing

  return {
    angleOffset: current.angleOffset * smoothing + angleOffset * (1 - smoothing),
    extension: current.extension * smoothing + extension * (1 - smoothing),
    velocity: angleOffset - current.angleOffset, // Per blur movimento
    bend: current.bend * smoothing + bend * (1 - smoothing),
  }
}

// ============================================================================
// BODY ANIMATION
// ============================================================================

/**
 * Calcola pulsazione corpo (respiro)
 */
function calculateBodyPulse(
  input: AnimationInput,
  tick: number,
  config: AnimationConfig
): number {
  // Frequenza respiro basata su stato
  let breathRate = 1.0
  if (input.state === 'resting' || input.state === 'dreaming') {
    breathRate = 0.5
  } else if (input.state === 'fighting' || input.emotion === 'anxious') {
    breathRate = 2.0
  }

  // Ampiezza basata su energia
  const amplitude = 0.1 + (input.energy / 100) * 0.2

  // Oscillazione sinusoidale
  const phase = tick * 0.05 * config.speed * breathRate
  return 0.5 + Math.sin(phase) * amplitude
}

/**
 * Calcola rotazione corpo
 */
function calculateBodyRotation(
  input: AnimationInput,
  currentRotation: number,
  config: AnimationConfig
): number {
  let targetRotation = 0

  // Rotazione verso interesse
  if (input.isInteracting) {
    targetRotation = 0.1 // Leggera inclinazione
  }

  // Rotazione casuale durante esplorazione
  if (input.state === 'wandering') {
    targetRotation = Math.sin(Date.now() * 0.001) * 0.2
  }

  // Smoothing
  return currentRotation * config.smoothing + targetRotation * (1 - config.smoothing)
}

/**
 * Calcola scala corpo (gonfiamento emotivo)
 */
function calculateBodyScale(
  input: AnimationInput,
  config: AnimationConfig
): number {
  let scale = 1.0

  // Scala per emozione
  switch (input.emotion) {
    case 'angry':
      scale = 1.15 // "Gonfiarsi" di rabbia
      break
    case 'anxious':
      scale = 0.9 // Contrarsi per paura
      break
    case 'joyful':
      scale = 1.1 // Espandersi di gioia
      break
    case 'lonely':
      scale = 0.95 // Ritirarsi
      break
  }

  // Scala per energia
  const energyScale = 0.9 + (input.energy / 100) * 0.2
  scale *= energyScale

  // Scala per età (vecchi leggermente più grandi)
  const ageScale = 1 + Math.min(input.age / 50000, 0.2)
  scale *= ageScale

  return scale * config.expressionIntensity * 0.5 + 0.5 // Attenuato
}

/**
 * Calcola shift colore emotivo
 */
function calculateEmotionalHueShift(input: AnimationInput): number {
  // Shift hue basato su emozione
  const hueShifts: Record<Emotion, number> = {
    peaceful: 0,
    curious: 10,      // Leggero shift verso giallo
    joyful: 20,       // Più giallo/dorato
    lonely: -20,      // Più blu
    anxious: -40,     // Molto blu
    creative: 30,     // Verso arancione
    nostalgic: -10,   // Leggero blu
    angry: 60,        // Verso rosso
    affectionate: 40, // Rosa/magenta
    hopeful: 15,      // Giallo chiaro
  }

  return hueShifts[input.emotion] || 0
}

// ============================================================================
// NEAT INTEGRATION
// ============================================================================

/**
 * Estrae output di animazione da genoma NEAT
 */
export function extractAnimationFromNEAT(
  genome: NEATGenome,
  inputs: number[]
): number[] {
  // Gli output NEAT per animazione sono gli ultimi 5 valori dell'output layer
  // Assumiamo che la rete NEAT abbia outputs aggiuntivi per animazione

  // Se non abbiamo abbastanza nodi output, ritorna valori neutri
  const outputNodes = genome.nodes.filter(n => n.type === 'output')
  if (outputNodes.length < 5) {
    return [0.5, 0.5, 0.5, 0.5, 0.5]
  }

  // In una implementazione completa, eseguiremmo forward pass
  // Per ora ritorniamo valori simulati basati sui pesi
  return [0.5, 0.5, 0.5, 0.5, 0.5]
}

// ============================================================================
// UTILITY
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/**
 * Interpola tra due pose
 */
export function interpolatePoses(
  from: LimbPose,
  to: LimbPose,
  t: number
): LimbPose {
  return {
    angleOffset: from.angleOffset + (to.angleOffset - from.angleOffset) * t,
    extension: from.extension + (to.extension - from.extension) * t,
    velocity: from.velocity + (to.velocity - from.velocity) * t,
    bend: from.bend + (to.bend - from.bend) * t,
  }
}

/**
 * Genera posa casuale per varietà
 */
export function generateRandomPose(seed: number): LimbPose {
  const random = seededRandom(seed)
  return {
    angleOffset: (random() - 0.5) * 0.5,
    extension: 0.8 + random() * 0.4,
    velocity: 0,
    bend: (random() - 0.5) * 0.6,
  }
}

function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
}

/**
 * Ottieni descrizione testuale dello stato animazione
 */
export function getAnimationDescription(state: AnimationState): string {
  const parts: string[] = []

  // Espressione
  if (state.expression.mouthCurve > 0.5) {
    parts.push('sorride ampiamente')
  } else if (state.expression.mouthCurve < -0.3) {
    parts.push('ha un\'espressione triste')
  }

  if (state.expression.eyeOpenness > 1.1) {
    parts.push('occhi spalancati')
  } else if (state.expression.eyeOpenness < 0.5) {
    parts.push('occhi socchiusi')
  }

  if (state.expression.pupilDilation > 1.3) {
    parts.push('pupille dilatate per interesse')
  }

  // Corpo
  if (state.bodyScale > 1.1) {
    parts.push('corpo espanso')
  } else if (state.bodyScale < 0.95) {
    parts.push('corpo contratto')
  }

  if (parts.length === 0) {
    return 'Espressione neutra e rilassata'
  }

  return parts.join(', ')
}
