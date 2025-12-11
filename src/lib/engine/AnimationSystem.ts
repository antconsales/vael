/**
 * VAEL - Animation System
 *
 * Genera espressioni e pose degli arti dalla rete NEAT.
 * Tutto emerge dalla rete neurale - niente è hardcoded!
 */

import type {
  Anima,
  AnimationState,
  ExpressionState,
  LimbPose,
  Appendage,
  EmergentState
} from '@/lib/types'
import { createDefaultAnimationState } from '@/lib/types'

/**
 * Aggiorna lo stato di animazione di un'Anima.
 * Lo stato è derivato interamente dagli output emergenti della rete NEAT.
 */
export function updateAnimationState(anima: Anima, tick: number): AnimationState {
  const emergent = anima.emergentState
  const body = anima.body
  const emotion = anima.emotion
  const state = anima.state

  // Crea o recupera stato animazione
  const animation = anima.animationState || createDefaultAnimationState()

  // Genera espressioni dalla rete emergente
  const expression = generateExpression(emergent, emotion, state, anima.energy)

  // Genera pose degli arti dalle appendici e stato emergente
  const limbPoses = generateLimbPoses(body.appendages, emergent, state, tick)

  // Calcola pulsazione del corpo (respirazione)
  const breathingPhase = (tick * 0.05 + anima.id.charCodeAt(0)) % (Math.PI * 2)
  const bodyPulse = 0.5 + Math.sin(breathingPhase) * 0.3

  // Rotazione emergente del corpo
  const bodyRotation = emergent
    ? emergent.internalState[2] * 0.3  // Terzo stato interno -> rotazione
    : 0

  // Scala emotiva (gonfiamento)
  const bodyScale = calculateBodyScale(emotion, anima.energy)

  // Shift colore emotivo
  const emotionalHueShift = calculateEmotionalHue(emotion, emergent)

  return {
    expression,
    limbPoses,
    bodyPulse,
    bodyRotation,
    bodyScale,
    emotionalHueShift,
    lastUpdateTick: tick,
  }
}

/**
 * Genera lo stato delle espressioni dalla rete emergente.
 */
function generateExpression(
  emergent: EmergentState | undefined,
  emotion: string,
  state: string,
  energy: number
): ExpressionState {
  // Default neutro
  let eyeOpenness = 1
  let pupilDilation = 1
  let mouthCurve = 0
  let mouthOpen = 0
  let browPosition = 0
  let expressionIntensity = 0.5

  // Se abbiamo stato emergente, usalo per le espressioni
  if (emergent) {
    const [internal0, internal1, internal2] = emergent.internalState

    // Occhi: primo stato interno
    eyeOpenness = 0.5 + internal0 * 0.5 + 0.5  // 0.5 - 1.5

    // Pupille: secondo stato interno (interesse/paura)
    pupilDilation = 1 + internal1 * 0.5  // 0.5 - 1.5

    // Bocca: memoria influenza espressione
    const [mem0, mem1] = emergent.memory
    mouthCurve = mem0  // -1 a 1
    mouthOpen = Math.abs(mem1) * 0.5  // 0 - 0.5

    // Sopracciglia: combinazione di stati
    browPosition = (internal0 + internal2) * 0.5  // -1 a 1

    // Intensità: basata su segnali emessi
    expressionIntensity = emergent.signals.reduce((sum, s) => sum + Math.abs(s), 0) / 4
  }

  // Modifica in base all'emozione
  switch (emotion) {
    case 'joyful':
      mouthCurve = Math.max(mouthCurve, 0.5)
      eyeOpenness = Math.min(eyeOpenness + 0.3, 1.5)
      expressionIntensity = Math.max(expressionIntensity, 0.7)
      break
    case 'curious':
      eyeOpenness = Math.min(eyeOpenness + 0.5, 1.8)
      pupilDilation = Math.min(pupilDilation + 0.3, 2)
      browPosition = Math.max(browPosition, 0.3)
      break
    case 'anxious':
      eyeOpenness = Math.min(eyeOpenness + 0.3, 1.5)
      pupilDilation = Math.max(pupilDilation - 0.3, 0.5)  // Pupille contratte
      browPosition = Math.min(browPosition, -0.5)
      expressionIntensity = Math.max(expressionIntensity, 0.8)
      break
    case 'lonely':
      eyeOpenness = Math.max(eyeOpenness - 0.2, 0.5)
      mouthCurve = Math.min(mouthCurve, -0.3)
      expressionIntensity = Math.min(expressionIntensity, 0.4)
      break
    case 'angry':
      browPosition = -0.8
      mouthCurve = -0.5
      eyeOpenness = 0.8
      expressionIntensity = 1
      break
    case 'affectionate':
      eyeOpenness = 0.7  // Occhi socchiusi
      mouthCurve = 0.6
      pupilDilation = 1.3
      expressionIntensity = 0.6
      break
  }

  // Modifica in base allo stato
  switch (state) {
    case 'resting':
    case 'dreaming':
      eyeOpenness = Math.max(eyeOpenness - 0.5, 0.1)  // Occhi quasi chiusi
      expressionIntensity *= 0.3
      break
    case 'eating':
      mouthOpen = 0.8
      mouthCurve = 0.2
      break
    case 'fighting':
      eyeOpenness = 1.5
      browPosition = -0.9
      mouthOpen = 0.6
      expressionIntensity = 1
      break
    case 'dying':
      eyeOpenness = 0.3
      expressionIntensity = 0.1
      mouthCurve = -0.2
      break
  }

  // Energia bassa = espressione stanca
  if (energy < 20) {
    eyeOpenness *= 0.6
    expressionIntensity *= 0.5
    mouthCurve = Math.min(mouthCurve, -0.1)
  }

  return {
    eyeOpenness: Math.max(0, Math.min(2, eyeOpenness)),
    pupilDilation: Math.max(0.3, Math.min(2, pupilDilation)),
    mouthCurve: Math.max(-1, Math.min(1, mouthCurve)),
    mouthOpen: Math.max(0, Math.min(1, mouthOpen)),
    browPosition: Math.max(-1, Math.min(1, browPosition)),
    expressionIntensity: Math.max(0, Math.min(1, expressionIntensity)),
  }
}

/**
 * Genera le pose degli arti dalle appendici e stato emergente.
 */
function generateLimbPoses(
  appendages: Appendage[],
  emergent: EmergentState | undefined,
  state: string,
  tick: number
): LimbPose[] {
  return appendages.map((appendage, index) => {
    // Fase unica per ogni arto (basata su posizione e index)
    const phase = (tick * 0.1 + appendage.position * 2 + index * 0.5) % (Math.PI * 2)

    let angleOffset = 0
    let extension = 1
    let velocity = 0
    let bend = 0

    // Movimento base dipende dal tipo di appendice
    switch (appendage.category) {
      case 'locomotion':
        // Movimento ciclico per camminare/nuotare
        angleOffset = Math.sin(phase) * 0.5
        extension = 1 + Math.sin(phase * 2) * 0.2
        velocity = Math.cos(phase) * 0.3
        bend = Math.sin(phase + Math.PI / 4) * 0.4
        break

      case 'sensory':
        // Movimento lento, esplorativo
        angleOffset = Math.sin(phase * 0.5) * 0.2
        extension = 1 + Math.sin(phase * 0.3) * 0.1
        velocity = 0.05
        break

      case 'manipulation':
        // Movimento più controllato
        angleOffset = Math.sin(phase * 0.7) * 0.3
        extension = 1 + Math.sin(phase) * 0.3
        bend = Math.sin(phase * 0.5) * 0.5
        break

      case 'communication':
        // Movimento ritmico (segnalazione)
        angleOffset = Math.sin(phase * 2) * 0.4
        extension = 1 + Math.sin(phase * 3) * 0.2
        velocity = Math.cos(phase * 2) * 0.5
        break

      case 'defense':
        // Movimento lento, pronto
        angleOffset = Math.sin(phase * 0.3) * 0.15
        extension = 1.1
        break

      case 'feeding':
        // Movimento ritmico se sta mangiando
        if (state === 'eating') {
          angleOffset = Math.sin(phase * 3) * 0.6
          extension = 1 + Math.sin(phase * 3) * 0.4
        }
        break
    }

    // Modifica in base allo stato dell'Anima
    switch (state) {
      case 'resting':
      case 'dreaming':
        // Arti rilassati
        angleOffset *= 0.2
        extension = 0.8
        velocity *= 0.1
        break

      case 'fighting':
        // Arti tesi e veloci
        angleOffset *= 1.5
        extension = 1.3
        velocity *= 2
        break

      case 'wandering':
        // Movimento normale accentuato
        angleOffset *= 1.2
        velocity *= 1.3
        break

      case 'dying':
        // Arti che cedono
        angleOffset = Math.PI * 0.1 * (1 - Math.random() * 0.2)
        extension = 0.5
        velocity = 0
        break
    }

    // Se abbiamo stato emergente, modula ulteriormente
    if (emergent) {
      const signalInfluence = emergent.signals[index % 4]
      angleOffset += signalInfluence * 0.2
      extension += emergent.internalState[0] * 0.1
      velocity += emergent.internalState[1] * 0.1
    }

    // Sviluppo dell'appendice influenza ampiezza movimento
    const devMultiplier = 0.5 + appendage.development * 0.5

    return {
      angleOffset: angleOffset * devMultiplier,
      extension: Math.max(0.3, Math.min(2, extension)),
      velocity: velocity * devMultiplier,
      bend: Math.max(-1, Math.min(1, bend * devMultiplier)),
    }
  })
}

/**
 * Calcola la scala del corpo basata sull'emozione.
 */
function calculateBodyScale(emotion: string, energy: number): number {
  let scale = 1

  switch (emotion) {
    case 'joyful':
      scale = 1.1  // Leggermente più grande quando felice
      break
    case 'anxious':
    case 'angry':
      scale = 1.15  // Gonfiato quando agitato
      break
    case 'lonely':
      scale = 0.95  // Leggermente più piccolo
      break
    case 'peaceful':
      scale = 1.02  // Rilassato
      break
  }

  // Energia bassa = più piccolo
  if (energy < 30) {
    scale *= 0.9
  }

  return scale
}

/**
 * Calcola lo shift di colore emotivo.
 */
function calculateEmotionalHue(emotion: string, emergent: EmergentState | undefined): number {
  let shift = 0

  // Shift basato su emozione
  switch (emotion) {
    case 'joyful':
      shift = 10  // Verso giallo/caldo
      break
    case 'anxious':
      shift = -20  // Verso blu/freddo
      break
    case 'angry':
      shift = 30  // Verso rosso
      break
    case 'peaceful':
      shift = 5  // Leggermente più caldo
      break
    case 'lonely':
      shift = -10  // Verso blu
      break
    case 'creative':
      shift = 40  // Verso viola
      break
  }

  // Se abbiamo stato emergente, aggiungi variazione
  if (emergent) {
    const internalInfluence = emergent.internalState[0] * 15
    shift += internalInfluence
  }

  return shift
}

/**
 * Ottiene un colore per un'espressione specifica.
 */
export function getExpressionColor(expression: ExpressionState): string {
  // Intensità dell'espressione influenza la saturazione
  const saturation = 50 + expression.expressionIntensity * 30

  // Curvatura bocca influenza il tono
  const hue = 200 + expression.mouthCurve * 60  // Blu -> Rosso

  // Apertura occhi influenza la luminosità
  const lightness = 40 + expression.eyeOpenness * 20

  return `hsl(${hue}, ${saturation}%, ${lightness}%)`
}
