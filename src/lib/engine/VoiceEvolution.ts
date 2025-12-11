/**
 * VAEL - Voice Evolution System
 *
 * Sistema di evoluzione vocale dove la voce di ogni Anima:
 * - Deriva dalla struttura della rete neurale
 * - Evolve con appendici (bocca grande = voce grave)
 * - Cambia con l'età
 * - Si modula con le emozioni
 * - Sviluppa dialetti regionali
 * - I figli ereditano timbro con mutazioni
 */

import type {
  Voice,
  Anima,
  Appendage,
  Emotion,
  NEATGenome,
  SoundType,
  Vector2D,
} from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface VoiceEvolutionConfig {
  /** Mutazione base per ereditarietà */
  baseMutation: number
  /** Influenza dell'età sulla voce */
  ageInfluence: number
  /** Influenza delle appendici */
  appendageInfluence: number
  /** Range frequenza base (Hz) */
  frequencyRange: { min: number; max: number }
}

export interface VoiceModulation {
  /** Shift frequenza (moltiplicatore) */
  frequencyShift: number
  /** Modifica armoniche */
  harmonicShift: number
  /** Tremolo aggiunto */
  tremolo: number
  /** Ruvidezza aggiunta */
  roughnessAdd: number
  /** Velocità parlato */
  speedMod: number
}

export interface RegionalDialect {
  /** ID della regione */
  regionId: string
  /** Centro della regione */
  center: Vector2D
  /** Raggio di influenza */
  radius: number
  /** Caratteristiche vocali distintive */
  characteristics: {
    /** Shift frequenza media */
    frequencyBias: number
    /** Rapporto armoniche preferito */
    harmonicPreference: number
    /** Velocità tipica */
    typicalSpeed: number
    /** Ruvidezza tipica */
    typicalRoughness: number
  }
  /** Animae che hanno definito questo dialetto */
  founders: string[]
  /** Tick di formazione */
  formedAtTick: number
}

export interface VoiceEmission {
  /** Frequenza effettiva */
  frequency: number
  /** Durata in ms */
  duration: number
  /** Armoniche con ampiezze */
  harmonics: [number, number][]
  /** Envelope ADSR */
  envelope: {
    attack: number
    decay: number
    sustain: number
    release: number
  }
  /** Modulazioni applicate */
  modulations: VoiceModulation
  /** Tipo di suono */
  soundType: SoundType
  /** Posizione emissione */
  position: Vector2D
}

// ============================================================================
// CONSTANTS
// ============================================================================

const DEFAULT_CONFIG: VoiceEvolutionConfig = {
  baseMutation: 0.1,
  ageInfluence: 0.3,
  appendageInfluence: 0.4,
  frequencyRange: { min: 80, max: 800 },
}

/** Modulazioni emotive */
const EMOTION_VOICE_MODULATION: Record<Emotion, VoiceModulation> = {
  peaceful: {
    frequencyShift: 1.0,
    harmonicShift: 0,
    tremolo: 0.02,
    roughnessAdd: 0,
    speedMod: 0.9,
  },
  curious: {
    frequencyShift: 1.1,
    harmonicShift: 0.1,
    tremolo: 0.05,
    roughnessAdd: 0,
    speedMod: 1.1,
  },
  joyful: {
    frequencyShift: 1.2,
    harmonicShift: 0.2,
    tremolo: 0.08,
    roughnessAdd: 0,
    speedMod: 1.2,
  },
  lonely: {
    frequencyShift: 0.9,
    harmonicShift: -0.1,
    tremolo: 0.03,
    roughnessAdd: 0.1,
    speedMod: 0.7,
  },
  anxious: {
    frequencyShift: 1.3,
    harmonicShift: 0.15,
    tremolo: 0.15,
    roughnessAdd: 0.2,
    speedMod: 1.4,
  },
  creative: {
    frequencyShift: 1.05,
    harmonicShift: 0.25,
    tremolo: 0.06,
    roughnessAdd: 0,
    speedMod: 1.0,
  },
  nostalgic: {
    frequencyShift: 0.95,
    harmonicShift: 0,
    tremolo: 0.04,
    roughnessAdd: 0.05,
    speedMod: 0.8,
  },
  angry: {
    frequencyShift: 0.85,
    harmonicShift: -0.2,
    tremolo: 0.1,
    roughnessAdd: 0.4,
    speedMod: 1.3,
  },
  affectionate: {
    frequencyShift: 1.05,
    harmonicShift: 0.15,
    tremolo: 0.05,
    roughnessAdd: 0,
    speedMod: 0.85,
  },
  hopeful: {
    frequencyShift: 1.15,
    harmonicShift: 0.1,
    tremolo: 0.04,
    roughnessAdd: 0,
    speedMod: 1.0,
  },
}

// ============================================================================
// VOICE CREATION
// ============================================================================

/**
 * Crea voce per una nuova Anima (primordiale)
 */
export function createPrimordialVoice(
  personality: { curiosity: number; sociality: number; creativity: number; courage: number },
  hue: number,
  config: VoiceEvolutionConfig = DEFAULT_CONFIG
): Voice {
  // Frequenza base da personalità
  const personalityInfluence =
    personality.curiosity * 0.3 +
    personality.sociality * 0.2 +
    personality.courage * 0.25 +
    personality.creativity * 0.25

  const baseFrequency =
    config.frequencyRange.min +
    personalityInfluence * (config.frequencyRange.max - config.frequencyRange.min) * 0.5 +
    (hue / 360) * (config.frequencyRange.max - config.frequencyRange.min) * 0.3

  // Armoniche da creatività
  const harmonicCount = 3 + Math.floor(personality.creativity * 4)
  const harmonics: [number, number][] = []
  for (let i = 1; i <= harmonicCount; i++) {
    const ratio = i + 1
    const amplitude = 1 / (i * 1.5) * (0.5 + personality.creativity * 0.5)
    harmonics.push([ratio, amplitude])
  }

  return {
    baseFrequency,
    harmonics,
    frequencyModulation: personality.curiosity * 0.5,
    amplitudeModulation: personality.sociality * 0.3,
    attackSpeed: 0.3 + personality.courage * 0.5,
    decaySpeed: 0.4 + personality.creativity * 0.3,
    roughness: 0.1 + (1 - personality.sociality) * 0.2,
    warmth: 0.5 + personality.sociality * 0.3,
  }
}

/**
 * Crea voce per un figlio (ereditata con mutazioni)
 */
export function inheritVoice(
  parent1Voice: Voice,
  parent2Voice: Voice | null,
  childPersonality: { curiosity: number; sociality: number; creativity: number; courage: number },
  config: VoiceEvolutionConfig = DEFAULT_CONFIG
): Voice {
  // Se un solo genitore, usa quello con mutazioni
  if (!parent2Voice) {
    return mutateVoice(parent1Voice, config.baseMutation * 1.5)
  }

  // Crossover tra genitori
  const t = Math.random() // Peso casuale per mixing

  // Frequenza: media pesata con mutazione
  let baseFrequency = parent1Voice.baseFrequency * t + parent2Voice.baseFrequency * (1 - t)
  baseFrequency *= 1 + (Math.random() - 0.5) * config.baseMutation * 2

  // Armoniche: prende da entrambi con possibili nuove
  const harmonics: [number, number][] = []
  const maxHarmonics = Math.max(parent1Voice.harmonics.length, parent2Voice.harmonics.length)
  for (let i = 0; i < maxHarmonics; i++) {
    const h1 = parent1Voice.harmonics[i]
    const h2 = parent2Voice.harmonics[i]
    if (h1 && h2) {
      // Media dei due
      const ratio = h1[0] * t + h2[0] * (1 - t)
      const amplitude = h1[1] * t + h2[1] * (1 - t)
      harmonics.push([ratio, amplitude * (1 + (Math.random() - 0.5) * config.baseMutation)])
    } else if (h1 || h2) {
      // Prende quello disponibile
      const h = h1 || h2
      if (Math.random() > 0.3) { // 70% chance di ereditare
        harmonics.push([h[0], h[1] * (1 + (Math.random() - 0.5) * config.baseMutation)])
      }
    }
  }

  // Possibile nuova armonica (mutazione)
  if (Math.random() < config.baseMutation * 2) {
    const newRatio = 2 + Math.floor(Math.random() * 6)
    const newAmplitude = 0.1 + Math.random() * 0.3
    harmonics.push([newRatio, newAmplitude])
  }

  // Altre proprietà: mix con mutazioni
  return {
    baseFrequency: clamp(baseFrequency, config.frequencyRange.min, config.frequencyRange.max),
    harmonics,
    frequencyModulation: mixWithMutation(
      parent1Voice.frequencyModulation,
      parent2Voice.frequencyModulation,
      t,
      config.baseMutation
    ),
    amplitudeModulation: mixWithMutation(
      parent1Voice.amplitudeModulation,
      parent2Voice.amplitudeModulation,
      t,
      config.baseMutation
    ),
    attackSpeed: clamp(
      mixWithMutation(parent1Voice.attackSpeed, parent2Voice.attackSpeed, t, config.baseMutation),
      0.1,
      1
    ),
    decaySpeed: clamp(
      mixWithMutation(parent1Voice.decaySpeed, parent2Voice.decaySpeed, t, config.baseMutation),
      0.1,
      1
    ),
    roughness: clamp(
      mixWithMutation(parent1Voice.roughness, parent2Voice.roughness, t, config.baseMutation),
      0,
      1
    ),
    warmth: clamp(
      mixWithMutation(parent1Voice.warmth, parent2Voice.warmth, t, config.baseMutation),
      0,
      1
    ),
  }
}

/**
 * Muta una voce esistente
 */
export function mutateVoice(voice: Voice, mutationRate: number): Voice {
  return {
    baseFrequency: voice.baseFrequency * (1 + (Math.random() - 0.5) * mutationRate * 2),
    harmonics: voice.harmonics.map(([ratio, amp]) => [
      ratio,
      amp * (1 + (Math.random() - 0.5) * mutationRate),
    ] as [number, number]),
    frequencyModulation: voice.frequencyModulation * (1 + (Math.random() - 0.5) * mutationRate),
    amplitudeModulation: voice.amplitudeModulation * (1 + (Math.random() - 0.5) * mutationRate),
    attackSpeed: clamp(voice.attackSpeed * (1 + (Math.random() - 0.5) * mutationRate), 0.1, 1),
    decaySpeed: clamp(voice.decaySpeed * (1 + (Math.random() - 0.5) * mutationRate), 0.1, 1),
    roughness: clamp(voice.roughness + (Math.random() - 0.5) * mutationRate * 0.2, 0, 1),
    warmth: clamp(voice.warmth + (Math.random() - 0.5) * mutationRate * 0.2, 0, 1),
  }
}

// ============================================================================
// VOICE EVOLUTION
// ============================================================================

/**
 * Evolvi voce basata su appendici
 */
export function evolveVoiceFromAppendages(
  voice: Voice,
  appendages: Appendage[],
  config: VoiceEvolutionConfig = DEFAULT_CONFIG
): Voice {
  // Cerca appendici vocali
  const mouth = appendages.find(a => a.type === 'mouth')
  const vibrator = appendages.find(a => a.type === 'vibrator')
  const filter = appendages.find(a => a.type === 'filter')

  let frequencyMod = 1
  let harmonicsMod = 1
  let roughnessMod = 0
  let warmthMod = 0

  // Bocca grande = voce più grave
  if (mouth) {
    frequencyMod *= 1 - mouth.size * 0.2 * config.appendageInfluence
    warmthMod += mouth.development * 0.2
  }

  // Vibratore = più armoniche
  if (vibrator) {
    harmonicsMod *= 1 + vibrator.development * 0.5 * config.appendageInfluence
  }

  // Filtro = voce più pulita
  if (filter) {
    roughnessMod -= filter.development * 0.3 * config.appendageInfluence
  }

  // Applica modifiche
  const newHarmonics = voice.harmonics.map(([ratio, amp]) => [
    ratio,
    amp * harmonicsMod,
  ] as [number, number])

  // Aggiungi armoniche se vibrator forte
  if (vibrator && vibrator.development > 0.7 && voice.harmonics.length < 8) {
    const newRatio = voice.harmonics.length + 2
    newHarmonics.push([newRatio, 0.1 * vibrator.development])
  }

  return {
    ...voice,
    baseFrequency: voice.baseFrequency * frequencyMod,
    harmonics: newHarmonics,
    roughness: clamp(voice.roughness + roughnessMod, 0, 1),
    warmth: clamp(voice.warmth + warmthMod, 0, 1),
  }
}

/**
 * Evolvi voce con l'età
 */
export function evolveVoiceWithAge(
  voice: Voice,
  age: number,
  maxAge: number = 10000,
  config: VoiceEvolutionConfig = DEFAULT_CONFIG
): Voice {
  // Normalizza età (0-1)
  const ageFactor = Math.min(age / maxAge, 1)

  // Voce diventa più grave con l'età
  const frequencyMod = 1 - ageFactor * 0.15 * config.ageInfluence

  // Voce diventa più ruvida/rauca
  const roughnessAdd = ageFactor * 0.2 * config.ageInfluence

  // Attacco più lento
  const attackMod = 1 - ageFactor * 0.3 * config.ageInfluence

  // Ma più calda/saggia
  const warmthAdd = ageFactor * 0.15 * config.ageInfluence

  return {
    ...voice,
    baseFrequency: voice.baseFrequency * frequencyMod,
    roughness: clamp(voice.roughness + roughnessAdd, 0, 1),
    attackSpeed: clamp(voice.attackSpeed * attackMod, 0.1, 1),
    warmth: clamp(voice.warmth + warmthAdd, 0, 1),
  }
}

/**
 * Genera voce da NEAT genome
 */
export function generateVoiceFromNEAT(
  genome: NEATGenome,
  config: VoiceEvolutionConfig = DEFAULT_CONFIG
): Voice {
  // Estrai parametri dalla struttura della rete
  const nodes = genome.nodes
  const connections = genome.connections.filter(c => c.enabled)

  // Frequenza base dalla complessità
  const complexity = genome.complexity || (nodes.length + connections.length)
  const normalizedComplexity = Math.min(complexity / 50, 1)

  const baseFrequency =
    config.frequencyRange.min +
    (1 - normalizedComplexity) * (config.frequencyRange.max - config.frequencyRange.min) * 0.6

  // Armoniche dai pesi delle connessioni
  const weights = connections.map(c => Math.abs(c.weight))
  const avgWeight = weights.length > 0 ? weights.reduce((a, b) => a + b, 0) / weights.length : 0.5

  const harmonicCount = Math.min(Math.floor(connections.length / 3) + 2, 8)
  const harmonics: [number, number][] = []
  for (let i = 0; i < harmonicCount; i++) {
    const ratio = i + 2
    const amplitude = (1 / (i + 1)) * avgWeight * (0.5 + Math.random() * 0.5)
    harmonics.push([ratio, amplitude])
  }

  // Modulazioni dalla varianza dei pesi
  const weightVariance =
    weights.length > 0
      ? weights.reduce((sum, w) => sum + Math.pow(w - avgWeight, 2), 0) / weights.length
      : 0.1

  return {
    baseFrequency,
    harmonics,
    frequencyModulation: Math.min(weightVariance * 2, 1),
    amplitudeModulation: Math.min(avgWeight, 0.5),
    attackSpeed: 0.3 + normalizedComplexity * 0.4,
    decaySpeed: 0.4 + (1 - normalizedComplexity) * 0.3,
    roughness: Math.min(weightVariance, 0.5),
    warmth: 0.5 + avgWeight * 0.3,
  }
}

// ============================================================================
// VOICE EMISSION
// ============================================================================

/**
 * Genera emissione vocale modulata da emozione
 */
export function generateVoiceEmission(
  voice: Voice,
  emotion: Emotion,
  soundType: SoundType,
  position: Vector2D,
  dialect?: RegionalDialect
): VoiceEmission {
  const emotionMod = EMOTION_VOICE_MODULATION[emotion] || EMOTION_VOICE_MODULATION.peaceful

  // Applica modulazione emotiva
  let frequency = voice.baseFrequency * emotionMod.frequencyShift

  // Applica dialetto se presente
  if (dialect) {
    frequency *= (1 + dialect.characteristics.frequencyBias)
  }

  // Durata basata su tipo suono
  const baseDurations: Record<SoundType, number> = {
    pulse: 100,
    chirp: 150,
    tone: 300,
    warble: 400,
    call: 500,
    phrase: 800,
    word: 1000,
  }
  let duration = baseDurations[soundType] * emotionMod.speedMod

  if (dialect) {
    duration /= dialect.characteristics.typicalSpeed
  }

  // Modifica armoniche per emozione
  const harmonics = voice.harmonics.map(([ratio, amp]) => [
    ratio * (1 + emotionMod.harmonicShift * 0.2),
    amp * (1 + emotionMod.harmonicShift),
  ] as [number, number])

  // Envelope
  const envelope = {
    attack: (1 - voice.attackSpeed) * 0.2,
    decay: voice.decaySpeed * 0.3,
    sustain: 0.6,
    release: voice.decaySpeed * 0.4,
  }

  return {
    frequency,
    duration,
    harmonics,
    envelope,
    modulations: emotionMod,
    soundType,
    position,
  }
}

/**
 * Applica modulazione emotiva in tempo reale
 */
export function modulateVoiceRealtime(
  voice: Voice,
  emotion: Emotion,
  intensity: number
): Voice {
  const mod = EMOTION_VOICE_MODULATION[emotion]
  const t = intensity // 0-1

  return {
    ...voice,
    baseFrequency: voice.baseFrequency * (1 + (mod.frequencyShift - 1) * t),
    frequencyModulation: voice.frequencyModulation + mod.tremolo * t,
    amplitudeModulation: voice.amplitudeModulation + mod.tremolo * t * 0.5,
    roughness: clamp(voice.roughness + mod.roughnessAdd * t, 0, 1),
  }
}

// ============================================================================
// REGIONAL DIALECTS
// ============================================================================

/**
 * Calcola dialetto regionale da popolazione
 */
export function calculateRegionalDialect(
  animae: Anima[],
  center: Vector2D,
  radius: number,
  tick: number
): RegionalDialect | null {
  // Trova animae nella regione
  const regional = animae.filter(a => {
    const dx = a.position.x - center.x
    const dy = a.position.y - center.y
    return Math.sqrt(dx * dx + dy * dy) <= radius
  })

  if (regional.length < 3) return null

  // Calcola caratteristiche medie
  const voices = regional.map(a => a.voice)
  const avgFrequency = voices.reduce((sum, v) => sum + v.baseFrequency, 0) / voices.length
  const avgRoughness = voices.reduce((sum, v) => sum + v.roughness, 0) / voices.length
  const avgWarmth = voices.reduce((sum, v) => sum + v.warmth, 0) / voices.length
  const avgAttack = voices.reduce((sum, v) => sum + v.attackSpeed, 0) / voices.length

  // Bias rispetto alla media globale (assumiamo 300Hz come media)
  const globalAvgFreq = 300
  const frequencyBias = (avgFrequency - globalAvgFreq) / globalAvgFreq

  return {
    regionId: `dialect_${tick}_${Math.floor(center.x)}_${Math.floor(center.y)}`,
    center,
    radius,
    characteristics: {
      frequencyBias,
      harmonicPreference: avgWarmth, // Usa warmth come proxy
      typicalSpeed: avgAttack,
      typicalRoughness: avgRoughness,
    },
    founders: regional.slice(0, 5).map(a => a.id),
    formedAtTick: tick,
  }
}

/**
 * Applica influenza dialettale a una voce
 */
export function applyDialectInfluence(
  voice: Voice,
  dialect: RegionalDialect,
  influence: number // 0-1, quanto l'anima è influenzata
): Voice {
  const { characteristics } = dialect
  const t = influence

  return {
    ...voice,
    baseFrequency: voice.baseFrequency * (1 + characteristics.frequencyBias * t * 0.5),
    attackSpeed: voice.attackSpeed * (1 - t) + characteristics.typicalSpeed * t,
    roughness: voice.roughness * (1 - t * 0.5) + characteristics.typicalRoughness * t * 0.5,
  }
}

// ============================================================================
// COLLECTIVE SINGING
// ============================================================================

/**
 * Verifica se un gruppo può cantare insieme
 */
export function canSingTogether(animae: Anima[]): boolean {
  if (animae.length < 2) return false

  // Controlla stati compatibili
  const compatibleStates = ['socializing', 'bonding', 'creating']
  const allCompatible = animae.every(a => compatibleStates.includes(a.state))
  if (!allCompatible) return false

  // Controlla vicinanza
  const center = {
    x: animae.reduce((sum, a) => sum + a.position.x, 0) / animae.length,
    y: animae.reduce((sum, a) => sum + a.position.y, 0) / animae.length,
  }

  const allClose = animae.every(a => {
    const dx = a.position.x - center.x
    const dy = a.position.y - center.y
    return Math.sqrt(dx * dx + dy * dy) <= 5
  })

  return allClose
}

/**
 * Genera canto collettivo armonizzato
 */
export function generateCollectiveSong(
  animae: Anima[]
): VoiceEmission[] {
  if (!canSingTogether(animae)) return []

  const emissions: VoiceEmission[] = []

  // Trova la frequenza fondamentale (media)
  const avgFreq = animae.reduce((sum, a) => sum + a.voice.baseFrequency, 0) / animae.length

  // Ogni anima canta una nota armonicamente correlata
  animae.forEach((anima, index) => {
    // Calcola intervallo armonico (unisono, terza, quinta, ottava)
    const intervals = [1, 5/4, 3/2, 2] // Rapporti armonici
    const interval = intervals[index % intervals.length]

    const center = {
      x: animae.reduce((sum, a) => sum + a.position.x, 0) / animae.length,
      y: animae.reduce((sum, a) => sum + a.position.y, 0) / animae.length,
    }

    emissions.push({
      frequency: avgFreq * interval,
      duration: 2000, // Canto lungo
      harmonics: anima.voice.harmonics,
      envelope: {
        attack: 0.3,
        decay: 0.2,
        sustain: 0.7,
        release: 0.5,
      },
      modulations: EMOTION_VOICE_MODULATION[anima.emotion],
      soundType: 'phrase',
      position: center,
    })
  })

  return emissions
}

// ============================================================================
// UTILITY
// ============================================================================

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function mixWithMutation(v1: number, v2: number, t: number, mutation: number): number {
  const mixed = v1 * t + v2 * (1 - t)
  return mixed * (1 + (Math.random() - 0.5) * mutation * 2)
}

/**
 * Ottieni descrizione testuale della voce
 */
export function getVoiceDescription(voice: Voice): string {
  const parts: string[] = []

  // Frequenza
  if (voice.baseFrequency < 150) {
    parts.push('voce grave e profonda')
  } else if (voice.baseFrequency > 500) {
    parts.push('voce acuta e cristallina')
  } else {
    parts.push('voce di tono medio')
  }

  // Timbro
  if (voice.harmonics.length > 5) {
    parts.push('ricca di armoniche')
  }

  // Carattere
  if (voice.roughness > 0.5) {
    parts.push('roca')
  } else if (voice.warmth > 0.7) {
    parts.push('calda')
  }

  // Velocità
  if (voice.attackSpeed > 0.7) {
    parts.push('con attacco rapido')
  }

  return parts.join(', ')
}

/**
 * Calcola somiglianza tra due voci (0-1)
 */
export function calculateVoiceSimilarity(voice1: Voice, voice2: Voice): number {
  // Differenza frequenza (normalizzata)
  const freqDiff = Math.abs(voice1.baseFrequency - voice2.baseFrequency) / 400
  const freqSim = Math.max(0, 1 - freqDiff)

  // Differenza caratteristiche
  const roughDiff = Math.abs(voice1.roughness - voice2.roughness)
  const warmDiff = Math.abs(voice1.warmth - voice2.warmth)
  const charSim = 1 - (roughDiff + warmDiff) / 2

  // Somiglianza armoniche
  const h1 = new Set(voice1.harmonics.map(([r]) => Math.round(r)))
  const h2 = new Set(voice2.harmonics.map(([r]) => Math.round(r)))
  const intersection = [...h1].filter(x => h2.has(x)).length
  const union = new Set([...h1, ...h2]).size
  const harmonicSim = union > 0 ? intersection / union : 0.5

  // Media pesata
  return freqSim * 0.4 + charSim * 0.3 + harmonicSim * 0.3
}
