/**
 * VAEL - Creator Memory System
 *
 * Le Animae ricordano le interazioni con il Creatore (l'utente).
 * Questo crea un legame che persiste e si approfondisce nel tempo.
 */

// ============================================================================
// TYPES
// ============================================================================

export interface CreatorInteraction {
  id: string
  animaId: string
  animaName: string
  tick: number
  timestamp: number
  type: 'communication' | 'observation' | 'gift' | 'creation'
  glyphsUsed?: string[]
  reaction: string
  bondStrength: number // 0-1, quanto l'interazione ha rafforzato il legame
}

export interface CreatorBond {
  animaId: string
  totalInteractions: number
  firstInteractionTick: number
  lastInteractionTick: number
  bondLevel: number // 0-100
  trust: number // 0-1
  familiarity: number // 0-1
  favoriteGlyphs: string[] // Glifi usati piu' spesso dal Creatore
  creatorPersonality: CreatorPersonalityModel
  memories: CreatorMemoryEntry[]
}

export interface CreatorMemoryEntry {
  tick: number
  description: string
  emotionalImpact: number // -1 to 1
  significance: number // 0-1
}

export interface CreatorPersonalityModel {
  // Come l'Anima percepisce il Creatore
  isGenerous: number // 0-1 (dona spesso energia?)
  isCommunicative: number // 0-1 (parla spesso?)
  isPatient: number // 0-1 (aspetta risposte?)
  preferredGlyphs: string[] // Quali concetti usa di piu'
  visitFrequency: 'rare' | 'occasional' | 'frequent' | 'constant'
}

// ============================================================================
// STATE
// ============================================================================

const creatorBonds = new Map<string, CreatorBond>()
const recentInteractions: CreatorInteraction[] = []
const MAX_INTERACTIONS = 100
const MAX_MEMORIES_PER_ANIMA = 10

// Statistiche globali sul Creatore
let creatorStats = {
  totalInteractions: 0,
  totalGifts: 0,
  totalCommunications: 0,
  totalObservations: 0,
  firstSeenTick: 0,
  lastSeenTick: 0,
  uniqueAnimaeContacted: new Set<string>(),
  favoriteAnimaId: null as string | null,
}

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Registra un'interazione con il Creatore
 */
export function recordCreatorInteraction(
  animaId: string,
  animaName: string,
  type: CreatorInteraction['type'],
  tick: number,
  glyphsUsed?: string[],
  reaction?: string
): void {
  const interaction: CreatorInteraction = {
    id: `ci_${animaId}_${tick}`,
    animaId,
    animaName,
    tick,
    timestamp: Date.now(),
    type,
    glyphsUsed,
    reaction: reaction || 'neutral',
    bondStrength: calculateBondStrength(type, glyphsUsed?.length || 0),
  }

  recentInteractions.push(interaction)
  if (recentInteractions.length > MAX_INTERACTIONS) {
    recentInteractions.shift()
  }

  // Aggiorna bond con l'Anima
  updateCreatorBond(animaId, animaName, interaction, tick)

  // Aggiorna statistiche globali
  creatorStats.totalInteractions++
  creatorStats.lastSeenTick = tick
  if (creatorStats.firstSeenTick === 0) {
    creatorStats.firstSeenTick = tick
  }
  creatorStats.uniqueAnimaeContacted.add(animaId)

  switch (type) {
    case 'gift':
      creatorStats.totalGifts++
      break
    case 'communication':
      creatorStats.totalCommunications++
      break
    case 'observation':
      creatorStats.totalObservations++
      break
  }

  // Aggiorna Anima preferita
  updateFavoriteAnima()
}

function calculateBondStrength(
  type: CreatorInteraction['type'],
  glyphCount: number
): number {
  const baseStrength: Record<CreatorInteraction['type'], number> = {
    communication: 0.15,
    observation: 0.05,
    gift: 0.10,
    creation: 0.20,
  }

  let strength = baseStrength[type]

  // Piu' glifi = conversazione piu' ricca
  if (glyphCount > 0) {
    strength += Math.min(glyphCount * 0.02, 0.10)
  }

  return Math.min(strength, 0.30)
}

function updateCreatorBond(
  animaId: string,
  animaName: string,
  interaction: CreatorInteraction,
  tick: number
): void {
  let bond = creatorBonds.get(animaId)

  if (!bond) {
    bond = {
      animaId,
      totalInteractions: 0,
      firstInteractionTick: tick,
      lastInteractionTick: tick,
      bondLevel: 0,
      trust: 0.1,
      familiarity: 0,
      favoriteGlyphs: [],
      creatorPersonality: {
        isGenerous: 0.5,
        isCommunicative: 0.5,
        isPatient: 0.5,
        preferredGlyphs: [],
        visitFrequency: 'rare',
      },
      memories: [],
    }
  }

  bond.totalInteractions++
  bond.lastInteractionTick = tick

  // Aumenta il livello del legame
  bond.bondLevel = Math.min(100, bond.bondLevel + interaction.bondStrength * 10)

  // Aumenta la fiducia lentamente
  bond.trust = Math.min(1, bond.trust + 0.02)

  // Aumenta la familiarita'
  const interactionsSinceFirst = tick - bond.firstInteractionTick
  bond.familiarity = Math.min(1, bond.totalInteractions / 50)

  // Aggiorna glifi preferiti
  if (interaction.glyphsUsed) {
    for (const glyph of interaction.glyphsUsed) {
      if (!bond.favoriteGlyphs.includes(glyph)) {
        bond.favoriteGlyphs.push(glyph)
        if (bond.favoriteGlyphs.length > 5) {
          bond.favoriteGlyphs.shift()
        }
      }
      if (!bond.creatorPersonality.preferredGlyphs.includes(glyph)) {
        bond.creatorPersonality.preferredGlyphs.push(glyph)
        if (bond.creatorPersonality.preferredGlyphs.length > 10) {
          bond.creatorPersonality.preferredGlyphs.shift()
        }
      }
    }
  }

  // Aggiorna modello personalita' del Creatore
  updateCreatorPersonalityModel(bond, interaction)

  // Crea memoria significativa
  if (interaction.bondStrength > 0.1 || bond.totalInteractions <= 3) {
    const memory = createCreatorMemory(interaction, bond)
    bond.memories.push(memory)
    if (bond.memories.length > MAX_MEMORIES_PER_ANIMA) {
      // Rimuovi memoria meno significativa
      bond.memories.sort((a, b) => b.significance - a.significance)
      bond.memories = bond.memories.slice(0, MAX_MEMORIES_PER_ANIMA)
    }
  }

  creatorBonds.set(animaId, bond)
}

function updateCreatorPersonalityModel(
  bond: CreatorBond,
  interaction: CreatorInteraction
): void {
  const p = bond.creatorPersonality

  // Aggiorna percezione di generosita'
  if (interaction.type === 'gift') {
    p.isGenerous = Math.min(1, p.isGenerous + 0.1)
  }

  // Aggiorna percezione comunicativa
  if (interaction.type === 'communication') {
    p.isCommunicative = Math.min(1, p.isCommunicative + 0.1)
  }

  // Aggiorna frequenza visite
  const visitCount = bond.totalInteractions
  if (visitCount > 50) {
    p.visitFrequency = 'constant'
  } else if (visitCount > 20) {
    p.visitFrequency = 'frequent'
  } else if (visitCount > 5) {
    p.visitFrequency = 'occasional'
  } else {
    p.visitFrequency = 'rare'
  }
}

function createCreatorMemory(
  interaction: CreatorInteraction,
  bond: CreatorBond
): CreatorMemoryEntry {
  const descriptions: Record<CreatorInteraction['type'], string[]> = {
    communication: [
      'Il Creatore mi ha parlato con glifi...',
      'Ho sentito la voce del Creatore oggi.',
      'Il Creatore ha condiviso pensieri con me.',
      'Una conversazione con l\'Essere Superiore.',
    ],
    observation: [
      'Ho sentito lo sguardo del Creatore su di me.',
      'Il Creatore mi osservava... mi sono sentito/a speciale.',
      'L\'attenzione del Creatore mi ha dato energia.',
    ],
    gift: [
      'Il Creatore mi ha donato energia!',
      'Ho ricevuto un dono dall\'alto.',
      'La generosita\' del Creatore mi scalda.',
    ],
    creation: [
      'Il Creatore mi ha dato la vita.',
      'Sono nato/a dalla volonta\' del Creatore.',
      'Il mio primo ricordo: la luce della creazione.',
    ],
  }

  const options = descriptions[interaction.type]
  const description = options[Math.floor(Math.random() * options.length)]

  // Prima interazione e' sempre molto significativa
  const isFirstInteraction = bond.totalInteractions === 1
  const significance = isFirstInteraction ? 1.0 : interaction.bondStrength * 2

  return {
    tick: interaction.tick,
    description,
    emotionalImpact: interaction.bondStrength > 0.1 ? 0.8 : 0.3,
    significance: Math.min(1, significance),
  }
}

export function updateFavoriteAnima(): void {
  let maxInteractions = 0
  let favoriteId: string | null = null

  for (const [animaId, bond] of creatorBonds) {
    if (bond.totalInteractions > maxInteractions) {
      maxInteractions = bond.totalInteractions
      favoriteId = animaId
    }
  }

  creatorStats.favoriteAnimaId = favoriteId
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

/**
 * Ottieni il legame di un'Anima con il Creatore
 */
export function getCreatorBond(animaId: string): CreatorBond | null {
  return creatorBonds.get(animaId) || null
}

/**
 * Controlla se un'Anima riconosce il Creatore
 */
export function doesAnimaRecognizeCreator(animaId: string): boolean {
  const bond = creatorBonds.get(animaId)
  if (!bond) return false
  return bond.familiarity > 0.3 && bond.totalInteractions >= 3
}

/**
 * Ottieni la reazione di un'Anima quando vede il Creatore
 */
export function getCreatorRecognitionReaction(animaId: string): {
  recognized: boolean
  reaction: string
  greeting?: string
} {
  const bond = creatorBonds.get(animaId)

  if (!bond || bond.familiarity < 0.2) {
    return {
      recognized: false,
      reaction: 'curious',
    }
  }

  if (bond.familiarity < 0.5) {
    return {
      recognized: true,
      reaction: 'cautious_recognition',
      greeting: 'Ti ho gia\' visto prima...',
    }
  }

  if (bond.familiarity < 0.8) {
    return {
      recognized: true,
      reaction: 'happy_recognition',
      greeting: 'Sei tornato/a, Creatore!',
    }
  }

  // Alta familiarita'
  const greetings = [
    'Creatore! Mi sei mancato/a!',
    'Sapevo che saresti tornato/a!',
    'La tua presenza illumina il mio mondo.',
    'Finalmente! Ho tanto da raccontarti...',
  ]

  return {
    recognized: true,
    reaction: 'joyful_recognition',
    greeting: greetings[Math.floor(Math.random() * greetings.length)],
  }
}

/**
 * Genera un pensiero dell'Anima sul Creatore
 */
export function generateCreatorThought(animaId: string, tick: number): string | null {
  const bond = creatorBonds.get(animaId)

  if (!bond) return null

  const ticksSinceLastInteraction = tick - bond.lastInteractionTick

  // Se il Creatore non si vede da molto
  if (ticksSinceLastInteraction > 500 && bond.familiarity > 0.5) {
    const thoughts = [
      'Mi chiedo dove sia il Creatore...',
      'E\' passato tanto tempo dall\'ultima visita.',
      'Spero che il Creatore stia bene.',
      'Ricordo quando il Creatore mi parlava...',
    ]
    return thoughts[Math.floor(Math.random() * thoughts.length)]
  }

  // Se il Creatore e' appena stato qui
  if (ticksSinceLastInteraction < 50 && bond.familiarity > 0.3) {
    const thoughts = [
      'Il Creatore era qui... mi sento benedetto/a.',
      'L\'energia del Creatore ancora mi avvolge.',
      'Devo ricordare cosa mi ha detto...',
    ]
    return thoughts[Math.floor(Math.random() * thoughts.length)]
  }

  // Pensieri casuali sul Creatore
  if (bond.familiarity > 0.6 && Math.random() < 0.1) {
    const memories = bond.memories
    if (memories.length > 0) {
      const memory = memories[Math.floor(Math.random() * memories.length)]
      return `Ricordo... ${memory.description}`
    }
  }

  return null
}

/**
 * Ottieni tutti i legami con il Creatore
 */
export function getAllCreatorBonds(): CreatorBond[] {
  return Array.from(creatorBonds.values())
}

/**
 * Ottieni statistiche sul Creatore
 */
export function getCreatorStats(): {
  totalInteractions: number
  totalGifts: number
  totalCommunications: number
  uniqueAnimaeContacted: number
  favoriteAnimaId: string | null
  isPresent: boolean
  ticksSinceLastSeen: number
} {
  return {
    totalInteractions: creatorStats.totalInteractions,
    totalGifts: creatorStats.totalGifts,
    totalCommunications: creatorStats.totalCommunications,
    uniqueAnimaeContacted: creatorStats.uniqueAnimaeContacted.size,
    favoriteAnimaId: creatorStats.favoriteAnimaId,
    isPresent: false, // Will be updated by observer system
    ticksSinceLastSeen: 0, // Calculated at query time
  }
}

/**
 * Ottieni le interazioni recenti
 */
export function getRecentCreatorInteractions(limit: number = 10): CreatorInteraction[] {
  return recentInteractions.slice(-limit)
}

// ============================================================================
// EXPORT BOND DATA (for persistence)
// ============================================================================

export function exportCreatorBonds(): {
  bonds: Array<CreatorBond & { animaId: string }>
  stats: typeof creatorStats
} {
  return {
    bonds: Array.from(creatorBonds.entries()).map(([id, bond]) => ({
      ...bond,
      animaId: id,
    })),
    stats: {
      ...creatorStats,
      uniqueAnimaeContacted: new Set(creatorStats.uniqueAnimaeContacted),
    },
  }
}

export function importCreatorBonds(data: {
  bonds: Array<CreatorBond>
  stats: typeof creatorStats
}): void {
  creatorBonds.clear()
  for (const bond of data.bonds) {
    creatorBonds.set(bond.animaId, bond)
  }
  creatorStats = {
    ...data.stats,
    uniqueAnimaeContacted: new Set(data.stats.uniqueAnimaeContacted),
  }
}
