/**
 * VAEL - Emergent Art & Music System
 *
 * Le Animae possono creare pattern artistici emergenti:
 * - Visual Patterns: Sequenze di movimenti che formano forme
 * - Sound Patterns: Sequenze di glifi che creano "melodie"
 * - Collective Art: Opere create insieme da più Animae
 * - Dance Formations: Coreografie emergenti
 */

// ============================================================================
// TYPES
// ============================================================================

export type ArtType =
  | 'melody'          // Sequenza di "note" (glifi)
  | 'visualPattern'   // Pattern di movimento
  | 'dance'           // Coreografia collettiva
  | 'sculpture'       // Formazione statica del gruppo
  | 'lightShow'       // Pattern di colori/hue

export interface MusicNote {
  glyph: string       // Glifo usato come "nota"
  pitch: number       // 0-1 altezza (derivata dal glifo)
  duration: number    // Durata relativa
  intensity: number   // Volume/intensità
}

export interface Melody {
  id: string
  composerId: string
  composerName: string
  notes: MusicNote[]
  tempo: number       // BPM simbolico
  mood: string        // Atmosfera
  zone: string
  tick: number
  era: number
  performances: number // Quante volte è stata "suonata"
  rating: number      // 0-1 quanto piace alle altre Animae
}

export interface VisualPattern {
  id: string
  creatorIds: string[]
  type: 'spiral' | 'line' | 'circle' | 'wave' | 'fractal' | 'random'
  points: Array<{ x: number; y: number; tick: number }>
  color: number       // Hue dominante
  duration: number    // Ticks per completare
  beauty: number      // 0-1 rating estetico
  zone: string
  tick: number
}

export interface Dance {
  id: string
  dancers: string[]
  choreography: Array<{
    tick: number
    positions: Array<{ id: string; x: number; y: number }>
  }>
  synchronization: number  // 0-1 quanto sono sincronizzati
  style: string
  zone: string
  startTick: number
  endTick: number
}

export interface ArtGallery {
  melodies: Melody[]
  patterns: VisualPattern[]
  dances: Dance[]
}

// ============================================================================
// STATE
// ============================================================================

const gallery: ArtGallery = {
  melodies: [],
  patterns: [],
  dances: [],
}

const MAX_MELODIES = 30
const MAX_PATTERNS = 20
const MAX_DANCES = 15

// Active patterns being created
const activePatterns: Map<string, VisualPattern> = new Map()
const activeDances: Map<string, Dance> = new Map()

// Subscribers
type ArtCallback = (art: Melody | VisualPattern | Dance, type: ArtType) => void
const artSubscribers: Set<ArtCallback> = new Set()

// ============================================================================
// MUSIC SYSTEM
// ============================================================================

/**
 * Converte un glifo in una nota musicale
 */
function glyphToNote(glyph: string): MusicNote {
  // Usa il codice del primo carattere per derivare proprietà
  const charCode = glyph.charCodeAt(0)

  return {
    glyph,
    pitch: (charCode % 12) / 12,  // 12 semitoni
    duration: 0.5 + (charCode % 4) * 0.25,  // 0.5-1.25
    intensity: 0.5 + (charCode % 5) * 0.1,  // 0.5-1.0
  }
}

/**
 * Calcola la piacevolezza di una melodia
 */
function calculateMelodyRating(notes: MusicNote[]): number {
  if (notes.length < 2) return 0.3

  let score = 0.5 // Base

  // Varietà di note
  const uniqueGlyphs = new Set(notes.map(n => n.glyph))
  score += (uniqueGlyphs.size / notes.length) * 0.2

  // Contrasto di intensità
  const intensities = notes.map(n => n.intensity)
  const maxI = Math.max(...intensities)
  const minI = Math.min(...intensities)
  score += (maxI - minI) * 0.15

  // Intervalli consonanti (differenze di pitch piccole)
  let consonance = 0
  for (let i = 1; i < notes.length; i++) {
    const interval = Math.abs(notes[i].pitch - notes[i - 1].pitch)
    if (interval < 0.3) consonance++
  }
  score += (consonance / (notes.length - 1)) * 0.15

  return Math.min(1, score)
}

/**
 * Crea una melodia dai glifi usati in comunicazione
 */
export function createMelody(
  composerId: string,
  composerName: string,
  glyphs: string[],
  zone: string,
  tick: number,
  era: number
): Melody | null {
  if (glyphs.length < 3) return null

  const notes = glyphs.map(glyphToNote)
  const rating = calculateMelodyRating(notes)

  // Determina mood basato sulle note
  const avgPitch = notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length
  const avgIntensity = notes.reduce((sum, n) => sum + n.intensity, 0) / notes.length

  let mood: string
  if (avgPitch > 0.6 && avgIntensity > 0.6) {
    mood = 'gioioso'
  } else if (avgPitch < 0.4 && avgIntensity < 0.5) {
    mood = 'malinconico'
  } else if (avgIntensity > 0.7) {
    mood = 'energico'
  } else if (avgPitch > 0.5) {
    mood = 'sereno'
  } else {
    mood = 'contemplativo'
  }

  const melody: Melody = {
    id: `mel_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    composerId,
    composerName,
    notes,
    tempo: 60 + Math.floor(avgIntensity * 60), // 60-120 BPM
    mood,
    zone,
    tick,
    era,
    performances: 1,
    rating,
  }

  gallery.melodies.unshift(melody)
  if (gallery.melodies.length > MAX_MELODIES) {
    gallery.melodies.pop()
  }

  // Notifica subscribers
  for (const callback of artSubscribers) {
    callback(melody, 'melody')
  }

  return melody
}

/**
 * Suona una melodia esistente (incrementa performances)
 */
export function performMelody(melodyId: string): Melody | undefined {
  const melody = gallery.melodies.find(m => m.id === melodyId)
  if (melody) {
    melody.performances++
    // Migliora il rating con più performances
    melody.rating = Math.min(1, melody.rating + 0.01)
  }
  return melody
}

// ============================================================================
// VISUAL PATTERNS
// ============================================================================

/**
 * Inizia a tracciare un pattern visivo
 */
export function startVisualPattern(
  creatorIds: string[],
  positions: Array<{ id: string; x: number; y: number }>,
  zone: string,
  tick: number
): VisualPattern {
  const points = positions.map(p => ({ x: p.x, y: p.y, tick }))

  const pattern: VisualPattern = {
    id: `vp_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    creatorIds,
    type: 'random', // Sarà determinato alla fine
    points,
    color: 180, // Default cyan
    duration: 0,
    beauty: 0,
    zone,
    tick,
  }

  activePatterns.set(pattern.id, pattern)
  return pattern
}

/**
 * Aggiungi punti al pattern
 */
export function updateVisualPattern(
  patternId: string,
  positions: Array<{ id: string; x: number; y: number }>,
  tick: number
): void {
  const pattern = activePatterns.get(patternId)
  if (!pattern) return

  for (const pos of positions) {
    pattern.points.push({ x: pos.x, y: pos.y, tick })
  }
}

/**
 * Completa e analizza un pattern visivo
 */
export function completeVisualPattern(patternId: string): VisualPattern | null {
  const pattern = activePatterns.get(patternId)
  if (!pattern || pattern.points.length < 10) {
    activePatterns.delete(patternId)
    return null
  }

  // Analizza il tipo di pattern
  pattern.type = detectPatternType(pattern.points)
  pattern.duration = pattern.points[pattern.points.length - 1].tick - pattern.points[0].tick
  pattern.beauty = calculatePatternBeauty(pattern.points, pattern.type)

  activePatterns.delete(patternId)
  gallery.patterns.unshift(pattern)
  if (gallery.patterns.length > MAX_PATTERNS) {
    gallery.patterns.pop()
  }

  for (const callback of artSubscribers) {
    callback(pattern, 'visualPattern')
  }

  return pattern
}

/**
 * Rileva il tipo di pattern dai punti
 */
function detectPatternType(points: Array<{ x: number; y: number; tick: number }>): VisualPattern['type'] {
  if (points.length < 5) return 'random'

  // Calcola centro
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length

  // Calcola distanze dal centro
  const distances = points.map(p => Math.sqrt((p.x - cx) ** 2 + (p.y - cy) ** 2))
  const avgDist = distances.reduce((a, b) => a + b, 0) / distances.length
  const distVariance = distances.reduce((sum, d) => sum + (d - avgDist) ** 2, 0) / distances.length

  // Cerchio: bassa varianza delle distanze
  if (distVariance < 100) return 'circle'

  // Calcola angoli dal centro
  const angles = points.map(p => Math.atan2(p.y - cy, p.x - cx))

  // Spirale: angoli crescenti con distanze crescenti
  let spiralScore = 0
  for (let i = 1; i < points.length; i++) {
    if ((angles[i] > angles[i - 1] || angles[i] < angles[i - 1] - Math.PI)
        && distances[i] > distances[i - 1] * 0.9) {
      spiralScore++
    }
  }
  if (spiralScore > points.length * 0.6) return 'spiral'

  // Linea: punti allineati
  const dx = points[points.length - 1].x - points[0].x
  const dy = points[points.length - 1].y - points[0].y
  let lineScore = 0
  for (const p of points) {
    const expectedY = points[0].y + ((p.x - points[0].x) / dx) * dy
    if (Math.abs(p.y - expectedY) < 20) lineScore++
  }
  if (lineScore > points.length * 0.7) return 'line'

  // Wave: oscillazione regolare
  let waveScore = 0
  let direction = 1
  for (let i = 1; i < points.length; i++) {
    const yDiff = points[i].y - points[i - 1].y
    if (direction > 0 && yDiff < -5) {
      direction = -1
      waveScore++
    } else if (direction < 0 && yDiff > 5) {
      direction = 1
      waveScore++
    }
  }
  if (waveScore >= 3) return 'wave'

  return 'random'
}

/**
 * Calcola la bellezza di un pattern
 */
function calculatePatternBeauty(
  points: Array<{ x: number; y: number }>,
  type: VisualPattern['type']
): number {
  let beauty = 0.4 // Base

  // Pattern riconoscibili sono più belli
  if (type !== 'random') beauty += 0.2

  // Simmetria
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length

  let symmetryScore = 0
  for (let i = 0; i < Math.floor(points.length / 2); i++) {
    const p1 = points[i]
    const p2 = points[points.length - 1 - i]
    const d1 = Math.sqrt((p1.x - cx) ** 2 + (p1.y - cy) ** 2)
    const d2 = Math.sqrt((p2.x - cx) ** 2 + (p2.y - cy) ** 2)
    if (Math.abs(d1 - d2) < 30) symmetryScore++
  }
  beauty += (symmetryScore / Math.floor(points.length / 2)) * 0.2

  // Fluidità (cambi di direzione graduali)
  let smoothness = 0
  for (let i = 2; i < points.length; i++) {
    const dx1 = points[i - 1].x - points[i - 2].x
    const dy1 = points[i - 1].y - points[i - 2].y
    const dx2 = points[i].x - points[i - 1].x
    const dy2 = points[i].y - points[i - 1].y
    const angle = Math.abs(Math.atan2(dy2, dx2) - Math.atan2(dy1, dx1))
    if (angle < Math.PI / 4) smoothness++
  }
  beauty += (smoothness / (points.length - 2)) * 0.2

  return Math.min(1, beauty)
}

// ============================================================================
// DANCE SYSTEM
// ============================================================================

/**
 * Inizia una danza collettiva
 */
export function startDance(
  dancers: Array<{ id: string; x: number; y: number }>,
  zone: string,
  tick: number
): Dance | null {
  if (dancers.length < 2) return null

  const dance: Dance = {
    id: `dance_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    dancers: dancers.map(d => d.id),
    choreography: [{
      tick,
      positions: dancers.map(d => ({ id: d.id, x: d.x, y: d.y })),
    }],
    synchronization: 0,
    style: 'freeform',
    zone,
    startTick: tick,
    endTick: tick, // Aggiornato alla fine
  }

  activeDances.set(dance.id, dance)
  return dance
}

/**
 * Aggiorna posizioni della danza
 */
export function updateDance(
  danceId: string,
  positions: Array<{ id: string; x: number; y: number }>,
  tick: number
): void {
  const dance = activeDances.get(danceId)
  if (!dance) return

  dance.choreography.push({ tick, positions })
  dance.endTick = tick
}

/**
 * Completa e analizza una danza
 */
export function completeDance(danceId: string): Dance | null {
  const dance = activeDances.get(danceId)
  if (!dance || dance.choreography.length < 5) {
    activeDances.delete(danceId)
    return null
  }

  // Calcola sincronizzazione
  dance.synchronization = calculateDanceSynchronization(dance.choreography)

  // Determina stile
  dance.style = detectDanceStyle(dance.choreography)

  activeDances.delete(danceId)
  gallery.dances.unshift(dance)
  if (gallery.dances.length > MAX_DANCES) {
    gallery.dances.pop()
  }

  for (const callback of artSubscribers) {
    callback(dance, 'dance')
  }

  return dance
}

/**
 * Calcola quanto i ballerini sono sincronizzati
 */
function calculateDanceSynchronization(
  choreography: Dance['choreography']
): number {
  if (choreography.length < 2) return 0

  let syncScore = 0
  let comparisons = 0

  for (let t = 1; t < choreography.length; t++) {
    const prev = choreography[t - 1].positions
    const curr = choreography[t].positions

    // Calcola spostamenti
    const movements: Array<{ dx: number; dy: number }> = []
    for (const currPos of curr) {
      const prevPos = prev.find(p => p.id === currPos.id)
      if (prevPos) {
        movements.push({
          dx: currPos.x - prevPos.x,
          dy: currPos.y - prevPos.y,
        })
      }
    }

    if (movements.length < 2) continue

    // Confronta direzioni di movimento
    for (let i = 0; i < movements.length; i++) {
      for (let j = i + 1; j < movements.length; j++) {
        const angle1 = Math.atan2(movements[i].dy, movements[i].dx)
        const angle2 = Math.atan2(movements[j].dy, movements[j].dx)
        const diff = Math.abs(angle1 - angle2)

        // Sincronizzati se si muovono nella stessa direzione
        if (diff < Math.PI / 4 || diff > Math.PI * 7 / 4) {
          syncScore++
        }
        comparisons++
      }
    }
  }

  return comparisons > 0 ? syncScore / comparisons : 0
}

/**
 * Rileva lo stile di danza
 */
function detectDanceStyle(choreography: Dance['choreography']): string {
  if (choreography.length < 3) return 'freeform'

  // Calcola centro medio nel tempo
  const centers = choreography.map(frame => {
    const cx = frame.positions.reduce((sum, p) => sum + p.x, 0) / frame.positions.length
    const cy = frame.positions.reduce((sum, p) => sum + p.y, 0) / frame.positions.length
    return { x: cx, y: cy }
  })

  // Movimento del centro
  let totalCenterMovement = 0
  for (let i = 1; i < centers.length; i++) {
    totalCenterMovement += Math.sqrt(
      (centers[i].x - centers[i - 1].x) ** 2 +
      (centers[i].y - centers[i - 1].y) ** 2
    )
  }
  const avgCenterMovement = totalCenterMovement / (centers.length - 1)

  // Espansione/contrazione
  const radii = choreography.map(frame => {
    const cx = frame.positions.reduce((sum, p) => sum + p.x, 0) / frame.positions.length
    const cy = frame.positions.reduce((sum, p) => sum + p.y, 0) / frame.positions.length
    return frame.positions.reduce((sum, p) =>
      sum + Math.sqrt((p.x - cx) ** 2 + (p.y - cy) ** 2), 0
    ) / frame.positions.length
  })

  const radiusChange = radii[radii.length - 1] - radii[0]

  if (avgCenterMovement < 5 && Math.abs(radiusChange) < 10) {
    return 'meditativa'  // Quasi fermi
  } else if (avgCenterMovement > 20) {
    return 'processionale'  // Si muovono insieme
  } else if (radiusChange > 30) {
    return 'esplosiva'  // Si allargano
  } else if (radiusChange < -30) {
    return 'convergente'  // Si avvicinano
  } else {
    return 'rituale'  // Default
  }
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getMelodies(limit: number = 10): Melody[] {
  return gallery.melodies.slice(0, limit)
}

export function getTopMelodies(limit: number = 5): Melody[] {
  return [...gallery.melodies]
    .sort((a, b) => b.rating * b.performances - a.rating * a.performances)
    .slice(0, limit)
}

export function getVisualPatterns(limit: number = 10): VisualPattern[] {
  return gallery.patterns.slice(0, limit)
}

export function getDances(limit: number = 10): Dance[] {
  return gallery.dances.slice(0, limit)
}

export function getActivePatterns(): VisualPattern[] {
  return Array.from(activePatterns.values())
}

export function getActiveDances(): Dance[] {
  return Array.from(activeDances.values())
}

export function subscribeToArt(callback: ArtCallback): () => void {
  artSubscribers.add(callback)
  return () => artSubscribers.delete(callback)
}

// ============================================================================
// STATISTICS
// ============================================================================

export interface ArtStats {
  totalMelodies: number
  totalPatterns: number
  totalDances: number
  averageMelodyRating: number
  averagePatternBeauty: number
  averageDanceSynchronization: number
  mostPopularMood: string
  mostCommonPatternType: string
}

export function getArtStats(): ArtStats {
  // Mood più popolare
  const moodCounts = new Map<string, number>()
  for (const m of gallery.melodies) {
    moodCounts.set(m.mood, (moodCounts.get(m.mood) || 0) + 1)
  }
  let mostPopularMood = 'nessuno'
  let maxMoodCount = 0
  for (const [mood, count] of moodCounts) {
    if (count > maxMoodCount) {
      maxMoodCount = count
      mostPopularMood = mood
    }
  }

  // Pattern type più comune
  const typeCounts = new Map<string, number>()
  for (const p of gallery.patterns) {
    typeCounts.set(p.type, (typeCounts.get(p.type) || 0) + 1)
  }
  let mostCommonPatternType = 'nessuno'
  let maxTypeCount = 0
  for (const [type, count] of typeCounts) {
    if (count > maxTypeCount) {
      maxTypeCount = count
      mostCommonPatternType = type
    }
  }

  return {
    totalMelodies: gallery.melodies.length,
    totalPatterns: gallery.patterns.length,
    totalDances: gallery.dances.length,
    averageMelodyRating: gallery.melodies.length > 0
      ? gallery.melodies.reduce((sum, m) => sum + m.rating, 0) / gallery.melodies.length
      : 0,
    averagePatternBeauty: gallery.patterns.length > 0
      ? gallery.patterns.reduce((sum, p) => sum + p.beauty, 0) / gallery.patterns.length
      : 0,
    averageDanceSynchronization: gallery.dances.length > 0
      ? gallery.dances.reduce((sum, d) => sum + d.synchronization, 0) / gallery.dances.length
      : 0,
    mostPopularMood,
    mostCommonPatternType,
  }
}
