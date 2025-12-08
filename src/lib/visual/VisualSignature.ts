/**
 * VAEL - Visual Signature System
 *
 * Ogni Anima ha una "firma visiva" unica derivata dalle sue caratteristiche.
 * Include pattern di glow, bioluminescenza, orbite, pulse.
 *
 * PRINCIPIO: La firma è DERIVATA, non casuale. Due Animae con caratteristiche
 * simili avranno firme simili ma distinguibili.
 */

import { Anima, Personality } from '../types'
import { EmergentRole } from '../engine/Roles'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Firma visiva completa di un'Anima.
 * Usata dal renderer per disegnare l'Anima.
 */
export interface VisualSignature {
  // Colore base (già presente come hue, qui espanso)
  baseColor: HSLColor
  accentColor: HSLColor

  // Pattern di glow (alone luminoso)
  glow: GlowPattern

  // Pattern di pulse (pulsazione)
  pulse: PulsePattern

  // Orbite (particelle che orbitano)
  orbits: OrbitPattern[]

  // Aura (campo esterno)
  aura: AuraPattern

  // Parametri per future sintesi audio
  voiceSignature: VoiceSignature
}

export interface HSLColor {
  h: number  // 0-360
  s: number  // 0-100
  l: number  // 0-100
  a: number  // 0-1 alpha
}

export interface GlowPattern {
  type: 'soft' | 'sharp' | 'pulsing' | 'flickering' | 'breathing'
  intensity: number      // 0-1
  radius: number         // Moltiplicatore del size
  color: HSLColor
  speed: number          // Velocità animazione (0.5-2)
}

export interface PulsePattern {
  type: 'heartbeat' | 'wave' | 'erratic' | 'steady' | 'dormant'
  frequency: number      // Pulse per secondo (0.5-3)
  amplitude: number      // 0-1, quanto varia il size
  easing: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'bounce'
}

export interface OrbitPattern {
  count: number          // Numero particelle (0-5)
  radius: number         // Raggio orbita (moltiplicatore size)
  speed: number          // Velocità rotazione
  size: number           // Dimensione particelle
  color: HSLColor
  direction: 1 | -1      // Senso rotazione
  offset: number         // Offset angolare iniziale
}

export interface AuraPattern {
  type: 'none' | 'subtle' | 'radiant' | 'ethereal' | 'electric' | 'misty'
  layers: number         // 1-3
  opacity: number        // 0-1
  spread: number         // Quanto si estende (moltiplicatore)
  animated: boolean
}

export interface VoiceSignature {
  baseFrequency: number  // Hz base (100-500)
  harmonics: number[]    // Armoniche relative
  timbre: 'pure' | 'warm' | 'bright' | 'hollow' | 'rich'
  modulation: number     // 0-1, variazione nel tempo
}

// ============================================================================
// SIGNATURE GENERATION
// ============================================================================

/**
 * Genera la firma visiva completa per un'Anima.
 * La firma è DETERMINISTICA basata sulle caratteristiche.
 */
export function generateVisualSignature(
  anima: Anima,
  role?: EmergentRole
): VisualSignature {
  const { hue, personality, generation, energy, age } = anima

  // Colori derivati
  const baseColor = generateBaseColor(hue, energy)
  const accentColor = generateAccentColor(hue, personality, role)

  // Pattern derivati dalla personalità
  const glow = generateGlowPattern(personality, energy, role)
  const pulse = generatePulsePattern(personality, anima.state, energy)
  const orbits = generateOrbitPatterns(personality, generation, role)
  const aura = generateAuraPattern(personality, age, role)

  // Voce
  const voiceSignature = generateVoiceSignature(personality, generation, hue)

  return {
    baseColor,
    accentColor,
    glow,
    pulse,
    orbits,
    aura,
    voiceSignature,
  }
}

// ============================================================================
// COLOR GENERATION
// ============================================================================

function generateBaseColor(hue: number, energy: number): HSLColor {
  // Saturazione e luminosità basate sull'energia
  const saturation = 60 + (energy / 100) * 30  // 60-90
  const lightness = 40 + (energy / 100) * 20   // 40-60

  return {
    h: hue,
    s: saturation,
    l: lightness,
    a: 1,
  }
}

function generateAccentColor(
  hue: number,
  personality: Personality,
  role?: EmergentRole
): HSLColor {
  // Accento complementare o analogo basato sulla personalità
  let accentHue: number

  if (personality.creativity > 0.7) {
    // Creativi: colore complementare
    accentHue = (hue + 180) % 360
  } else if (personality.sociality > 0.7) {
    // Sociali: colore analogo caldo
    accentHue = (hue + 30) % 360
  } else if (personality.curiosity > 0.7) {
    // Curiosi: colore triadico
    accentHue = (hue + 120) % 360
  } else {
    // Default: analogo
    accentHue = (hue + 45) % 360
  }

  // Modifica basata sul ruolo
  if (role) {
    const roleHueShift: Partial<Record<EmergentRole, number>> = {
      EXPLORER: 10,
      CONNECTOR: -10,
      HERMIT: 180,
      ELDER: 30,
    }
    accentHue = (accentHue + (roleHueShift[role] || 0)) % 360
  }

  return {
    h: accentHue,
    s: 70,
    l: 50,
    a: 0.8,
  }
}

// ============================================================================
// GLOW GENERATION
// ============================================================================

function generateGlowPattern(
  personality: Personality,
  energy: number,
  role?: EmergentRole
): GlowPattern {
  // Tipo basato sulla personalità dominante
  let type: GlowPattern['type'] = 'soft'

  if (personality.creativity > 0.7) {
    type = 'pulsing'
  } else if (personality.courage > 0.7) {
    type = 'sharp'
  } else if (personality.curiosity > 0.7) {
    type = 'flickering'
  } else if (personality.sociality > 0.7) {
    type = 'breathing'
  }

  // Override per ruoli specifici
  if (role === 'ELDER') type = 'breathing'
  if (role === 'HERMIT') type = 'soft'
  if (role === 'SENTINEL') type = 'sharp'

  // Intensità basata sull'energia
  const intensity = 0.3 + (energy / 100) * 0.5

  // Raggio basato su socialità
  const radius = 1.5 + personality.sociality * 0.5

  // Velocità basata su curiosità
  const speed = 0.7 + personality.curiosity * 0.6

  return {
    type,
    intensity,
    radius,
    color: { h: 0, s: 0, l: 100, a: intensity * 0.5 },  // Bianco con alpha
    speed,
  }
}

// ============================================================================
// PULSE GENERATION
// ============================================================================

function generatePulsePattern(
  personality: Personality,
  state: string,
  energy: number
): PulsePattern {
  // Tipo basato sullo stato e personalità
  let type: PulsePattern['type'] = 'steady'
  let frequency = 1.0
  let easing: PulsePattern['easing'] = 'ease-in-out'

  if (state === 'resting' || state === 'dreaming') {
    type = 'dormant'
    frequency = 0.3
    easing = 'ease-in-out'
  } else if (state === 'bonding' || state === 'creating') {
    type = 'heartbeat'
    frequency = 1.5
    easing = 'bounce'
  } else if (personality.creativity > 0.6) {
    type = 'wave'
    frequency = 0.8
    easing = 'ease-out'
  } else if (personality.courage < 0.3) {
    type = 'erratic'
    frequency = 2.0
    easing = 'linear'
  }

  // Ampiezza basata sull'energia (meno energia = pulse più debole)
  const amplitude = 0.05 + (energy / 100) * 0.15

  return {
    type,
    frequency,
    amplitude,
    easing,
  }
}

// ============================================================================
// ORBIT GENERATION
// ============================================================================

function generateOrbitPatterns(
  personality: Personality,
  generation: number,
  role?: EmergentRole
): OrbitPattern[] {
  const orbits: OrbitPattern[] = []

  // Numero di orbite basato sulla generazione e creatività
  const orbitCount = Math.min(3, Math.floor(generation / 2) + (personality.creativity > 0.6 ? 1 : 0))

  if (orbitCount === 0) return orbits

  for (let i = 0; i < orbitCount; i++) {
    const orbit: OrbitPattern = {
      count: 2 + Math.floor(personality.sociality * 3),  // 2-5 particelle
      radius: 1.5 + i * 0.5 + personality.curiosity * 0.3,
      speed: 0.5 + (1 - personality.courage) * 0.5,  // Meno coraggio = più veloce (nervoso)
      size: 0.1 + personality.creativity * 0.05,
      color: {
        h: (i * 120) % 360,  // Colori diversi per ogni orbita
        s: 80,
        l: 70,
        a: 0.6,
      },
      direction: i % 2 === 0 ? 1 : -1,
      offset: i * (Math.PI / orbitCount),
    }

    // Modifica per ruoli
    if (role === 'CONNECTOR') {
      orbit.count += 2
      orbit.speed *= 0.8
    } else if (role === 'HERMIT') {
      orbit.count = Math.max(1, orbit.count - 1)
      orbit.color.a = 0.3
    } else if (role === 'ELDER') {
      orbit.color.h = 45  // Dorato
      orbit.color.s = 90
    }

    orbits.push(orbit)
  }

  return orbits
}

// ============================================================================
// AURA GENERATION
// ============================================================================

function generateAuraPattern(
  personality: Personality,
  age: number,
  role?: EmergentRole
): AuraPattern {
  // Tipo basato su personalità e età
  let type: AuraPattern['type'] = 'none'

  if (age > 3000) {
    type = 'ethereal'
  } else if (personality.creativity > 0.7) {
    type = 'radiant'
  } else if (personality.courage > 0.7) {
    type = 'electric'
  } else if (personality.sociality > 0.6) {
    type = 'subtle'
  } else if (age > 1000) {
    type = 'misty'
  }

  // Override per ruoli
  if (role === 'ELDER') type = 'ethereal'
  if (role === 'SENTINEL') type = 'electric'
  if (role === 'HERMIT') type = 'misty'

  // Layers basati sull'età
  const layers = type === 'none' ? 0 : Math.min(3, 1 + Math.floor(age / 2000))

  // Opacity basata sulla personalità
  const opacity = type === 'none' ? 0 : 0.1 + personality.creativity * 0.2

  return {
    type,
    layers,
    opacity,
    spread: 1.2 + personality.sociality * 0.3,
    animated: personality.curiosity > 0.5,
  }
}

// ============================================================================
// VOICE GENERATION
// ============================================================================

function generateVoiceSignature(
  personality: Personality,
  generation: number,
  hue: number
): VoiceSignature {
  // Frequenza base derivata dal hue (mappatura circolare)
  // Hue 0 (rosso) = 150Hz, Hue 180 (cyan) = 350Hz
  const baseFrequency = 150 + (hue / 360) * 200 + generation * 10

  // Armoniche basate sulla personalità
  const harmonics: number[] = [1]  // Fondamentale

  if (personality.sociality > 0.5) {
    harmonics.push(2, 3)  // Armoniche basse, suono caldo
  }
  if (personality.creativity > 0.5) {
    harmonics.push(4, 5, 6)  // Armoniche alte, suono brillante
  }
  if (personality.courage > 0.5) {
    harmonics.push(7, 9)  // Armoniche dispari, suono più aggressivo
  }

  // Timbro
  let timbre: VoiceSignature['timbre'] = 'pure'
  if (personality.sociality > 0.7) timbre = 'warm'
  else if (personality.creativity > 0.7) timbre = 'bright'
  else if (personality.courage < 0.3) timbre = 'hollow'
  else if (generation > 5) timbre = 'rich'

  // Modulazione basata su curiosità
  const modulation = personality.curiosity * 0.5

  return {
    baseFrequency,
    harmonics,
    timbre,
    modulation,
  }
}

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

/**
 * Converte HSLColor in stringa CSS.
 */
export function hslToString(color: HSLColor): string {
  return `hsla(${color.h}, ${color.s}%, ${color.l}%, ${color.a})`
}

/**
 * Interpola tra due HSLColor.
 */
export function lerpColor(a: HSLColor, b: HSLColor, t: number): HSLColor {
  // Gestione speciale per hue (circolare)
  let hDiff = b.h - a.h
  if (hDiff > 180) hDiff -= 360
  if (hDiff < -180) hDiff += 360

  return {
    h: (a.h + hDiff * t + 360) % 360,
    s: a.s + (b.s - a.s) * t,
    l: a.l + (b.l - a.l) * t,
    a: a.a + (b.a - a.a) * t,
  }
}

/**
 * Calcola il valore di pulse per un dato tempo.
 */
export function calculatePulseValue(
  pattern: PulsePattern,
  time: number  // In secondi
): number {
  const cycle = time * pattern.frequency
  const phase = cycle % 1

  let value: number

  switch (pattern.type) {
    case 'heartbeat':
      // Doppio battito
      if (phase < 0.15) value = Math.sin(phase / 0.15 * Math.PI)
      else if (phase < 0.3) value = Math.sin((phase - 0.15) / 0.15 * Math.PI) * 0.6
      else value = 0
      break

    case 'wave':
      value = Math.sin(phase * Math.PI * 2) * 0.5 + 0.5
      break

    case 'erratic':
      value = Math.sin(phase * Math.PI * 4) * Math.sin(phase * Math.PI * 7) * 0.5 + 0.5
      break

    case 'dormant':
      value = Math.sin(phase * Math.PI * 2) * 0.3 + 0.7
      break

    case 'steady':
    default:
      value = Math.sin(phase * Math.PI * 2) * 0.5 + 0.5
  }

  // Applica easing
  value = applyEasing(value, pattern.easing)

  return value * pattern.amplitude
}

function applyEasing(t: number, easing: PulsePattern['easing']): number {
  switch (easing) {
    case 'ease-in':
      return t * t
    case 'ease-out':
      return 1 - (1 - t) * (1 - t)
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    case 'bounce':
      if (t < 0.5) return 4 * t * t * t
      return 1 - Math.pow(-2 * t + 2, 3) / 2
    case 'linear':
    default:
      return t
  }
}

/**
 * Calcola le posizioni delle particelle orbitanti.
 */
export function calculateOrbitPositions(
  pattern: OrbitPattern,
  time: number,  // In secondi
  centerX: number,
  centerY: number,
  baseSize: number
): Array<{ x: number; y: number; size: number; color: HSLColor }> {
  const positions: Array<{ x: number; y: number; size: number; color: HSLColor }> = []
  const radius = pattern.radius * baseSize

  for (let i = 0; i < pattern.count; i++) {
    const angle = pattern.offset +
      (i / pattern.count) * Math.PI * 2 +
      time * pattern.speed * pattern.direction

    positions.push({
      x: centerX + Math.cos(angle) * radius,
      y: centerY + Math.sin(angle) * radius,
      size: pattern.size * baseSize,
      color: pattern.color,
    })
  }

  return positions
}
