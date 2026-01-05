/**
 * VAEL - Fluid Zen Visual Style
 *
 * A hypnotic, meditative aesthetic inspired by:
 * - Lofi stream visuals (soft pastels, gentle animations)
 * - Particle life simulations (organic emergent patterns)
 * - Magic Fluids apps (flowing, blending colors)
 *
 * PRINCIPLES:
 * - Soft, not rigid
 * - Flowing, not jerky
 * - Subtle, not overwhelming
 * - Organic, not geometric
 */

// ============================================================================
// LOFI COLOR PALETTE
// ============================================================================

export const LOFI_PALETTE = {
  // Background gradients (dark, cozy)
  background: {
    deep: '#0a0a12',      // Almost black with blue tint
    mid: '#12121f',       // Dark purple-blue
    soft: '#1a1a2e',      // Soft navy
  },

  // Accent colors (muted, warm)
  accents: {
    rose: '#e8a4b8',      // Soft pink
    lavender: '#b8a4e8',  // Muted purple
    mint: '#a4e8d4',      // Soft teal
    peach: '#e8c4a4',     // Warm peach
    sky: '#a4c4e8',       // Soft blue
    honey: '#e8d8a4',     // Muted gold
  },

  // Glow colors (for particles)
  glow: {
    warm: 'rgba(232, 164, 184, 0.6)',   // Pink glow
    cool: 'rgba(164, 196, 232, 0.6)',    // Blue glow
    neutral: 'rgba(232, 216, 164, 0.5)', // Gold glow
  },

  // Trail colors (semi-transparent)
  trails: {
    primary: 'rgba(184, 164, 232, 0.15)',   // Purple trail
    secondary: 'rgba(164, 232, 212, 0.12)', // Teal trail
    tertiary: 'rgba(232, 196, 164, 0.1)',   // Peach trail
  }
}

// ============================================================================
// EASING FUNCTIONS (Organic Movement)
// ============================================================================

export const Easing = {
  // Smooth sine wave - very organic
  sine: (t: number): number => Math.sin(t * Math.PI * 2) * 0.5 + 0.5,

  // Breathe effect - slow in/out
  breathe: (t: number): number => (Math.sin(t * Math.PI * 2 - Math.PI / 2) + 1) / 2,

  // Gentle bounce
  softBounce: (t: number): number => {
    const n1 = 7.5625
    const d1 = 2.75
    if (t < 1 / d1) return n1 * t * t
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375
    return n1 * (t -= 2.625 / d1) * t + 0.984375
  },

  // Smooth step (no sudden changes)
  smoothstep: (t: number): number => t * t * (3 - 2 * t),

  // Even smoother
  smootherstep: (t: number): number => t * t * t * (t * (t * 6 - 15) + 10),

  // Elastic - gentle wobble
  gentleElastic: (t: number): number => {
    if (t === 0 || t === 1) return t
    return Math.pow(2, -10 * t) * Math.sin((t - 0.075) * (2 * Math.PI) / 0.3) + 1
  }
}

// ============================================================================
// PARTICLE STYLE CONFIG
// ============================================================================

export interface FluidParticleStyle {
  // Size
  baseRadius: number
  radiusVariation: number
  pulseAmplitude: number
  pulseSpeed: number

  // Colors
  coreColor: string
  glowColor: string
  trailColor: string

  // Glow
  glowRadius: number
  glowIntensity: number

  // Trail
  trailLength: number
  trailFade: number

  // Movement
  smoothingFactor: number  // 0-1, higher = smoother
  maxSpeed: number
}

export function getParticleStyle(
  hue: number,
  energy: number,
  generation: number,
  isSpecial: boolean = false
): FluidParticleStyle {
  // Convert hue to lofi palette color
  const lofiHue = mapToLofiHue(hue)
  const saturation = 45 + energy * 20  // Muted saturation (45-65%)
  const lightness = 65 + generation * 0.5  // Lighter with age

  const coreColor = `hsl(${lofiHue}, ${saturation}%, ${lightness}%)`
  const glowColor = `hsla(${lofiHue}, ${saturation}%, ${lightness}%, 0.4)`
  const trailColor = `hsla(${lofiHue}, ${saturation - 10}%, ${lightness - 10}%, 0.15)`

  return {
    baseRadius: 4 + energy * 3,
    radiusVariation: 0.5 + energy * 0.5,
    pulseAmplitude: 0.15 + (isSpecial ? 0.1 : 0),
    pulseSpeed: 0.002 + Math.random() * 0.001,

    coreColor,
    glowColor,
    trailColor,

    glowRadius: 12 + energy * 8,
    glowIntensity: 0.3 + energy * 0.3,

    trailLength: 8 + generation * 0.5,
    trailFade: 0.92,

    smoothingFactor: 0.15,  // Very smooth movement
    maxSpeed: 1.5 + energy * 1,
  }
}

// Map any hue to our lofi palette (pastel range)
function mapToLofiHue(hue: number): number {
  // Shift toward our preferred hues: pink (340), purple (280), teal (170), blue (210)
  const preferredHues = [340, 280, 210, 170, 30]  // rose, lavender, sky, mint, peach

  // Find closest preferred hue
  let closest = preferredHues[0]
  let minDist = 360

  for (const ph of preferredHues) {
    const dist = Math.min(Math.abs(hue - ph), 360 - Math.abs(hue - ph))
    if (dist < minDist) {
      minDist = dist
      closest = ph
    }
  }

  // Blend toward closest (70% original, 30% preferred)
  const blend = 0.3
  let result = hue + (closest - hue) * blend
  if (result < 0) result += 360
  if (result >= 360) result -= 360

  return result
}

// ============================================================================
// BACKGROUND GRADIENT
// ============================================================================

export interface GradientConfig {
  colors: string[]
  angle: number
  animationSpeed: number
}

export function createAmbientGradient(time: number): GradientConfig {
  // Slowly shift between lofi background colors
  const t = (Math.sin(time * 0.0001) + 1) / 2  // Very slow oscillation

  const colors = [
    interpolateColor(LOFI_PALETTE.background.deep, LOFI_PALETTE.background.mid, t),
    interpolateColor(LOFI_PALETTE.background.mid, LOFI_PALETTE.background.soft, t),
    LOFI_PALETTE.background.deep,
  ]

  const angle = (time * 0.001) % 360  // Slowly rotating gradient

  return { colors, angle, animationSpeed: 0.01 }
}

function interpolateColor(c1: string, c2: string, t: number): string {
  // Simple hex interpolation
  const r1 = parseInt(c1.slice(1, 3), 16)
  const g1 = parseInt(c1.slice(3, 5), 16)
  const b1 = parseInt(c1.slice(5, 7), 16)

  const r2 = parseInt(c2.slice(1, 3), 16)
  const g2 = parseInt(c2.slice(3, 5), 16)
  const b2 = parseInt(c2.slice(5, 7), 16)

  const r = Math.round(r1 + (r2 - r1) * t)
  const g = Math.round(g1 + (g2 - g1) * t)
  const b = Math.round(b1 + (b2 - b1) * t)

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}

// ============================================================================
// AMBIENT EFFECTS (Subtle, not weather)
// ============================================================================

export interface AmbientParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  opacity: number
  color: string
}

export function createAmbientParticles(
  width: number,
  height: number,
  count: number = 30
): AmbientParticle[] {
  const particles: AmbientParticle[] = []
  const colors = Object.values(LOFI_PALETTE.accents)

  for (let i = 0; i < count; i++) {
    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.3,  // Very slow
      vy: (Math.random() - 0.5) * 0.3,
      size: 1 + Math.random() * 2,
      opacity: 0.1 + Math.random() * 0.2,  // Very subtle
      color: colors[Math.floor(Math.random() * colors.length)],
    })
  }

  return particles
}

export function updateAmbientParticle(
  p: AmbientParticle,
  width: number,
  height: number,
  time: number
): AmbientParticle {
  // Gentle floating motion with sine waves
  const newX = p.x + p.vx + Math.sin(time * 0.001 + p.y * 0.01) * 0.1
  const newY = p.y + p.vy + Math.cos(time * 0.001 + p.x * 0.01) * 0.1

  // Wrap around edges smoothly
  return {
    ...p,
    x: ((newX % width) + width) % width,
    y: ((newY % height) + height) % height,
    opacity: 0.1 + Math.sin(time * 0.002 + p.x) * 0.05 + 0.1,  // Gentle pulse
  }
}

// ============================================================================
// RENDER HELPERS
// ============================================================================

export function drawFluidParticle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  style: FluidParticleStyle,
  time: number
): void {
  // Calculate pulsing radius
  const pulse = Math.sin(time * style.pulseSpeed) * style.pulseAmplitude
  const radius = style.baseRadius * (1 + pulse)

  // Outer glow (multiple layers for soft effect)
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, style.glowRadius)
  gradient.addColorStop(0, style.glowColor)
  gradient.addColorStop(0.5, style.glowColor.replace('0.4', '0.1'))
  gradient.addColorStop(1, 'transparent')

  ctx.fillStyle = gradient
  ctx.beginPath()
  ctx.arc(x, y, style.glowRadius, 0, Math.PI * 2)
  ctx.fill()

  // Core
  ctx.fillStyle = style.coreColor
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()

  // Inner highlight (depth)
  const highlightGradient = ctx.createRadialGradient(
    x - radius * 0.3, y - radius * 0.3, 0,
    x, y, radius
  )
  highlightGradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)')
  highlightGradient.addColorStop(1, 'transparent')

  ctx.fillStyle = highlightGradient
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, Math.PI * 2)
  ctx.fill()
}

export function drawTrail(
  ctx: CanvasRenderingContext2D,
  positions: Array<{ x: number; y: number }>,
  color: string,
  baseWidth: number
): void {
  if (positions.length < 2) return

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  for (let i = 1; i < positions.length; i++) {
    const progress = i / positions.length
    const width = baseWidth * progress * 0.5
    const opacity = progress * 0.3

    ctx.strokeStyle = color.replace('0.15', opacity.toFixed(2))
    ctx.lineWidth = width

    ctx.beginPath()
    ctx.moveTo(positions[i - 1].x, positions[i - 1].y)
    ctx.lineTo(positions[i].x, positions[i].y)
    ctx.stroke()
  }
}

export function drawAmbientGradientBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config: GradientConfig
): void {
  const angleRad = (config.angle * Math.PI) / 180
  const x1 = width / 2 - Math.cos(angleRad) * width
  const y1 = height / 2 - Math.sin(angleRad) * height
  const x2 = width / 2 + Math.cos(angleRad) * width
  const y2 = height / 2 + Math.sin(angleRad) * height

  const gradient = ctx.createLinearGradient(x1, y1, x2, y2)

  config.colors.forEach((color, i) => {
    gradient.addColorStop(i / (config.colors.length - 1), color)
  })

  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
}

// ============================================================================
// AUDIO RECOMMENDATIONS
// ============================================================================

export const AUDIO_RECOMMENDATIONS = {
  style: 'Lofi / Ambient / Generative',

  characteristics: [
    'Low tempo (60-80 BPM)',
    'No sudden changes or drops',
    'Warm, analog textures',
    'Subtle vinyl crackle optional',
    'Nature sounds blend well (rain, waves)',
    'Minor keys with jazzy chords',
  ],

  sources: [
    'Lofi Girl YouTube/Spotify',
    'ChilledCow playlists',
    'Generative ambient (Brian Eno style)',
    'Nature soundscapes',
    'Space ambient',
  ],

  integration: `
    For 24/7 stream, consider:
    1. Royalty-free lofi playlist loop
    2. Generative audio that responds to simulation state
    3. Subtle sound effects for births/deaths (soft chimes)
    4. Volume ducking during "events"
  `,
}

// ============================================================================
// VISUAL MODE PRESETS
// ============================================================================

export const VISUAL_PRESETS = {
  // Default zen mode - hypnotic, calm, but VISUALLY RICH
  zen: {
    showUI: false,
    showStats: false,
    showNames: false,
    showConnections: true,  // Lines between nearby Animae
    ambientParticles: true,
    trailsEnabled: true,
    glowIntensity: 2.5,     // MUCH MORE GLOW - visible halos
    colorSaturation: 0.75,  // More vibrant colors
  },

  // Research mode - more info visible
  research: {
    showUI: true,
    showStats: true,
    showNames: true,
    showConnections: true,
    ambientParticles: false,
    trailsEnabled: true,
    glowIntensity: 0.7,
    colorSaturation: 0.7,
  },

  // Focus mode - follow single entity
  focus: {
    showUI: false,
    showStats: false,
    showNames: false,
    showConnections: false,
    ambientParticles: true,
    trailsEnabled: true,
    glowIntensity: 1.2,
    colorSaturation: 0.6,
  },
}

export type VisualPreset = keyof typeof VISUAL_PRESETS
