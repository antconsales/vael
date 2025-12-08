/**
 * VAEL - Culture System
 *
 * Sistema per la cultura emergente delle Animae.
 * Le Animae possono sviluppare:
 * - Rituali condivisi
 * - Tradizioni passate alle generazioni
 * - "Credenze" su zone speciali
 * - Memorie collettive
 */

import { Glyph } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface Ritual {
  id: string
  name: string
  description: string
  type: RitualType
  zone: string | null           // Zona dove si svolge (null = ovunque)
  cycle: string | null          // Ciclo temporale (dawn, day, dusk, night)
  requiredGlyphs: string[]      // Significati dei glifi necessari
  participants: number          // Numero minimo di partecipanti
  energyCost: number
  energyReward: number
  bondBonus: number             // Bonus ai legami tra partecipanti
  discoveredAtTick: number
  discoveredBy: string[]        // IDs delle Animae che l'hanno scoperto
  performanceCount: number
  lastPerformedTick: number
}

export type RitualType =
  | 'greeting'      // Saluto rituale
  | 'gathering'     // Raduno
  | 'dance'         // Danza collettiva
  | 'meditation'    // Meditazione di gruppo
  | 'celebration'   // Celebrazione
  | 'mourning'      // Commemorazione
  | 'teaching'      // Insegnamento rituale
  | 'creation'      // Creazione artistica

export interface Tradition {
  id: string
  name: string
  description: string
  originEra: number
  originZone: string
  glyphSequence: Glyph[]        // Sequenza di glifi associata
  followers: Set<string>        // IDs delle Animae che la seguono
  strength: number              // 0-1, quanto è radicata
  generationsActive: number     // Per quante generazioni è stata attiva
}

export interface ZoneBelief {
  zone: string
  beliefs: Map<string, number>  // belief -> strength
  sacredTo: string[]            // IDs delle Animae per cui è sacra
  taboos: string[]              // Azioni considerate tabù nella zona
}

export interface CollectiveMemory {
  id: string
  type: 'event' | 'discovery' | 'loss' | 'triumph'
  description: string
  tick: number
  era: number
  witnesses: string[]           // Chi era presente
  rememberers: Set<string>      // Chi lo ricorda ancora
  emotionalTone: string
  associatedGlyphs: Glyph[]
  retellCount: number           // Quante volte è stato raccontato
}

export interface CultureState {
  rituals: Map<string, Ritual>
  traditions: Map<string, Tradition>
  zoneBeliefs: Map<string, ZoneBelief>
  collectiveMemories: Map<string, CollectiveMemory>
  culturalComplexity: number    // Indice 0-1 della complessità culturale
}

// ============================================================================
// CULTURE STATE (singleton)
// ============================================================================

let cultureState: CultureState = {
  rituals: new Map(),
  traditions: new Map(),
  zoneBeliefs: new Map(),
  collectiveMemories: new Map(),
  culturalComplexity: 0,
}

// ============================================================================
// RITUAL TEMPLATES (possibili rituali che possono emergere)
// ============================================================================

const POTENTIAL_RITUALS: Omit<Ritual, 'id' | 'discoveredAtTick' | 'discoveredBy' | 'performanceCount' | 'lastPerformedTick'>[] = [
  {
    name: "Danza dell'Alba",
    description: "Le Animae si muovono insieme in cerchio all'alba",
    type: 'dance',
    zone: null,
    cycle: 'dawn',
    requiredGlyphs: ['joy', 'greeting'],
    participants: 3,
    energyCost: 5,
    energyReward: 15,
    bondBonus: 0.1,
  },
  {
    name: "Meditazione del Nexus",
    description: "Raccoglimento silenzioso nel cuore del Nexus",
    type: 'meditation',
    zone: 'nexus',
    cycle: null,
    requiredGlyphs: ['self'],
    participants: 2,
    energyCost: 3,
    energyReward: 10,
    bondBonus: 0.05,
  },
  {
    name: "Canto delle Profondità",
    description: "Risonanza collettiva nelle Depths",
    type: 'gathering',
    zone: 'depths',
    cycle: 'night',
    requiredGlyphs: ['place', 'friend'],
    participants: 4,
    energyCost: 8,
    energyReward: 25,
    bondBonus: 0.15,
  },
  {
    name: "Veglia dei Trascesi",
    description: "Commemorazione di chi ha trasceso",
    type: 'mourning',
    zone: null,
    cycle: 'dusk',
    requiredGlyphs: ['sadness', 'friend'],
    participants: 2,
    energyCost: 5,
    energyReward: 8,
    bondBonus: 0.2,
  },
  {
    name: "Festa dell'Energia",
    description: "Celebrazione quando c'è abbondanza di energia",
    type: 'celebration',
    zone: 'grove',
    cycle: 'day',
    requiredGlyphs: ['energy', 'joy'],
    participants: 5,
    energyCost: 10,
    energyReward: 35,
    bondBonus: 0.1,
  },
  {
    name: "Cerchio dell'Insegnamento",
    description: "Le Animae anziane insegnano ai giovani",
    type: 'teaching',
    zone: null,
    cycle: null,
    requiredGlyphs: ['other', 'question'],
    participants: 3,
    energyCost: 5,
    energyReward: 20,
    bondBonus: 0.25,
  },
  {
    name: "Creazione Collettiva",
    description: "Insieme si crea un nuovo glifo",
    type: 'creation',
    zone: 'peaks',
    cycle: null,
    requiredGlyphs: ['abstract'],
    participants: 2,
    energyCost: 15,
    energyReward: 40,
    bondBonus: 0.3,
  },
  {
    name: "Saluto della Notte",
    description: "Saluto rituale prima del riposo",
    type: 'greeting',
    zone: null,
    cycle: 'night',
    requiredGlyphs: ['greeting', 'friend'],
    participants: 2,
    energyCost: 2,
    energyReward: 5,
    bondBonus: 0.05,
  },
]

// ============================================================================
// RITUAL DISCOVERY & PERFORMANCE
// ============================================================================

/**
 * Controlla se un gruppo di Animae ha scoperto un nuovo rituale
 * sharedGlyphs può essere array di Glyph objects o array di stringhe glifo
 */
export function checkRitualDiscovery(
  animaeIds: string[],
  zone: string,
  cycle: string,
  sharedGlyphs: string[],  // Array di stringhe glifo
  tick: number
): Ritual | null {
  // Per ora usiamo i glifi direttamente come "significati" per semplicità
  const glyphMeanings = new Set<string>(sharedGlyphs)

  for (const template of POTENTIAL_RITUALS) {
    // Controlla se già scoperto
    const existing = Array.from(cultureState.rituals.values())
      .find(r => r.name === template.name)
    if (existing) continue

    // Controlla requisiti
    const zoneMatch = template.zone === null || template.zone === zone
    const cycleMatch = template.cycle === null || template.cycle === cycle
    const participantsMatch = animaeIds.length >= template.participants
    const glyphsMatch = template.requiredGlyphs.every(g => glyphMeanings.has(g))

    if (zoneMatch && cycleMatch && participantsMatch && glyphsMatch) {
      // Probabilità di scoperta basata sul numero di condizioni soddisfatte
      const discoveryChance = 0.1 * (animaeIds.length / template.participants)

      if (Math.random() < discoveryChance) {
        const ritual: Ritual = {
          ...template,
          id: `ritual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          discoveredAtTick: tick,
          discoveredBy: animaeIds,
          performanceCount: 0,
          lastPerformedTick: tick,
        }

        cultureState.rituals.set(ritual.id, ritual)
        updateCulturalComplexity()

        console.log(`[Culture] Nuovo rituale scoperto: "${ritual.name}" da ${animaeIds.length} Animae`)
        return ritual
      }
    }
  }

  return null
}

/**
 * Esegue un rituale e restituisce i benefici
 */
export function performRitual(
  ritualId: string,
  participantIds: string[],
  tick: number
): { success: boolean; energyGained: number; bondBonus: number } | null {
  const ritual = cultureState.rituals.get(ritualId)
  if (!ritual) return null

  if (participantIds.length < ritual.participants) {
    return { success: false, energyGained: 0, bondBonus: 0 }
  }

  ritual.performanceCount++
  ritual.lastPerformedTick = tick

  return {
    success: true,
    energyGained: ritual.energyReward - ritual.energyCost,
    bondBonus: ritual.bondBonus,
  }
}

// ============================================================================
// TRADITIONS
// ============================================================================

/**
 * Crea una nuova tradizione da un pattern ripetuto
 */
export function createTradition(
  name: string,
  description: string,
  originZone: string,
  glyphSequence: Glyph[],
  founderIds: string[],
  era: number
): Tradition {
  const tradition: Tradition = {
    id: `tradition_${Date.now()}`,
    name,
    description,
    originEra: era,
    originZone,
    glyphSequence: [...glyphSequence],
    followers: new Set(founderIds),
    strength: 0.3, // Inizia debole
    generationsActive: 1,
  }

  cultureState.traditions.set(tradition.id, tradition)
  updateCulturalComplexity()

  return tradition
}

/**
 * Un'Anima adotta una tradizione
 */
export function adoptTradition(traditionId: string, animaId: string): boolean {
  const tradition = cultureState.traditions.get(traditionId)
  if (!tradition) return false

  tradition.followers.add(animaId)
  tradition.strength = Math.min(1, tradition.strength + 0.02)

  return true
}

/**
 * Una tradizione passa alla generazione successiva
 */
export function inheritTradition(traditionId: string, parentId: string, childId: string): boolean {
  const tradition = cultureState.traditions.get(traditionId)
  if (!tradition || !tradition.followers.has(parentId)) return false

  tradition.followers.add(childId)
  tradition.generationsActive++
  tradition.strength = Math.min(1, tradition.strength + 0.05)

  return true
}

// ============================================================================
// ZONE BELIEFS
// ============================================================================

/**
 * Aggiorna le credenze su una zona
 */
export function updateZoneBelief(
  zone: string,
  belief: string,
  animaId: string,
  strength: number
): void {
  let zoneBelief = cultureState.zoneBeliefs.get(zone)

  if (!zoneBelief) {
    zoneBelief = {
      zone,
      beliefs: new Map(),
      sacredTo: [],
      taboos: [],
    }
    cultureState.zoneBeliefs.set(zone, zoneBelief)
  }

  const currentStrength = zoneBelief.beliefs.get(belief) || 0
  zoneBelief.beliefs.set(belief, Math.min(1, currentStrength + strength * 0.1))

  // Se strength alta, la zona diventa sacra
  if (!zoneBelief.sacredTo.includes(animaId) && strength > 0.7) {
    zoneBelief.sacredTo.push(animaId)
  }
}

const BELIEF_TYPES = [
  'fonte_energia',      // Credenza che la zona sia fonte di energia
  'luogo_nascita',      // Credenza che sia un buon posto per nascere
  'pericolo',           // Credenza che sia pericolosa
  'saggezza',           // Credenza che porti saggezza
  'guarigione',         // Credenza che guarisca
  'connessione',        // Credenza che connetta con altri
  'trascendenza',       // Credenza che sia legata alla trascendenza
]

/**
 * Genera una credenza basata sull'esperienza di un'Anima in una zona
 */
export function generateBeliefFromExperience(
  zone: string,
  animaId: string,
  experience: 'positive' | 'negative' | 'neutral',
  context: string
): string | null {
  if (Math.random() > 0.1) return null // Solo 10% chance di formare credenza

  let belief: string

  if (experience === 'positive') {
    if (context === 'energy') belief = 'fonte_energia'
    else if (context === 'birth') belief = 'luogo_nascita'
    else if (context === 'social') belief = 'connessione'
    else belief = BELIEF_TYPES[Math.floor(Math.random() * 4)]
  } else if (experience === 'negative') {
    belief = 'pericolo'
  } else {
    belief = BELIEF_TYPES[Math.floor(Math.random() * BELIEF_TYPES.length)]
  }

  updateZoneBelief(zone, belief, animaId, experience === 'positive' ? 0.3 : -0.1)
  return belief
}

// ============================================================================
// COLLECTIVE MEMORIES
// ============================================================================

/**
 * Crea una memoria collettiva
 */
export function createCollectiveMemory(
  type: CollectiveMemory['type'],
  description: string,
  tick: number,
  era: number,
  witnessIds: string[],
  emotionalTone: string,
  glyphs: Glyph[] = []
): CollectiveMemory {
  const memory: CollectiveMemory = {
    id: `memory_${tick}_${Math.random().toString(36).slice(2, 6)}`,
    type,
    description,
    tick,
    era,
    witnesses: witnessIds,
    rememberers: new Set(witnessIds),
    emotionalTone,
    associatedGlyphs: [...glyphs],
    retellCount: 0,
  }

  cultureState.collectiveMemories.set(memory.id, memory)
  updateCulturalComplexity()

  return memory
}

/**
 * Un'Anima racconta una memoria collettiva ad un'altra
 */
export function retellMemory(
  memoryId: string,
  tellerId: string,
  listenerId: string
): boolean {
  const memory = cultureState.collectiveMemories.get(memoryId)
  if (!memory || !memory.rememberers.has(tellerId)) return false

  // Il listener ora ricorda questa memoria
  memory.rememberers.add(listenerId)
  memory.retellCount++

  return true
}

/**
 * Memoria sbiadisce se non raccontata
 */
export function fadeMemories(tick: number): void {
  cultureState.collectiveMemories.forEach((memory, id) => {
    const age = tick - memory.tick

    // Dopo 5000 tick senza racconti, inizia a sbiadire
    if (age > 5000 && memory.retellCount < Math.floor(age / 1000)) {
      // Rimuovi ricordatori casuali
      const rememberers = Array.from(memory.rememberers)
      if (rememberers.length > 1 && Math.random() > 0.9) {
        const toForget = rememberers[Math.floor(Math.random() * rememberers.length)]
        memory.rememberers.delete(toForget)
      }

      // Se nessuno ricorda più, la memoria è persa
      if (memory.rememberers.size === 0) {
        cultureState.collectiveMemories.delete(id)
        console.log(`[Culture] Memoria perduta: "${memory.description}"`)
      }
    }
  })
}

// ============================================================================
// CULTURAL COMPLEXITY
// ============================================================================

function updateCulturalComplexity(): void {
  const ritualScore = cultureState.rituals.size * 0.1
  const traditionScore = cultureState.traditions.size * 0.15
  const beliefScore = Array.from(cultureState.zoneBeliefs.values())
    .reduce((sum, zb) => sum + zb.beliefs.size * 0.05, 0)
  const memoryScore = cultureState.collectiveMemories.size * 0.02

  cultureState.culturalComplexity = Math.min(1,
    ritualScore + traditionScore + beliefScore + memoryScore
  )
}

// ============================================================================
// PUBLIC API
// ============================================================================

export function getCultureState(): CultureState {
  return cultureState
}

export function getRituals(): Ritual[] {
  return Array.from(cultureState.rituals.values())
}

export function getTraditions(): Tradition[] {
  return Array.from(cultureState.traditions.values())
}

export function getZoneBeliefs(zone: string): ZoneBelief | undefined {
  return cultureState.zoneBeliefs.get(zone)
}

export function getCollectiveMemories(): CollectiveMemory[] {
  return Array.from(cultureState.collectiveMemories.values())
}

export function getCulturalComplexity(): number {
  return cultureState.culturalComplexity
}

/** Ritorna statistiche culturali */
export function getCultureStats() {
  const rituals = Array.from(cultureState.rituals.values())
  const traditions = Array.from(cultureState.traditions.values())
  const memories = Array.from(cultureState.collectiveMemories.values())

  return {
    totalRituals: rituals.length,
    totalTraditions: traditions.length,
    totalMemories: memories.length,
    averageRitualPerformances: rituals.length > 0
      ? rituals.reduce((sum, r) => sum + r.performanceCount, 0) / rituals.length
      : 0,
    averageTraditionStrength: traditions.length > 0
      ? traditions.reduce((sum, t) => sum + t.strength, 0) / traditions.length
      : 0,
    culturalComplexity: cultureState.culturalComplexity,
    zonesWithBeliefs: cultureState.zoneBeliefs.size,
  }
}

/** Ritorna rituali attivi (eseguiti di recente) */
export function getActiveRituals(): Ritual[] {
  // Considera "attivi" i rituali eseguiti negli ultimi 500 ticks
  const recentThreshold = 500
  return Array.from(cultureState.rituals.values())
    .filter(r => r.performanceCount > 0)
    .sort((a, b) => b.lastPerformedTick - a.lastPerformedTick)
    .slice(0, 10)
}

/**
 * Tick culturale - chiamato ogni N tick del mondo
 */
export function tickCulture(tick: number): void {
  // Sbiadisci memorie ogni 100 tick
  if (tick % 100 === 0) {
    fadeMemories(tick)
  }

  // Aggiorna tradizioni deboli ogni 500 tick
  if (tick % 500 === 0) {
    cultureState.traditions.forEach((tradition, id) => {
      // Tradizioni con pochi follower si indeboliscono
      if (tradition.followers.size < 3) {
        tradition.strength = Math.max(0, tradition.strength - 0.05)
        if (tradition.strength <= 0) {
          cultureState.traditions.delete(id)
          console.log(`[Culture] Tradizione dimenticata: "${tradition.name}"`)
        }
      }
    })

    updateCulturalComplexity()
  }
}

/**
 * Reset cultura (per debug/testing)
 */
export function resetCulture(): void {
  cultureState = {
    rituals: new Map(),
    traditions: new Map(),
    zoneBeliefs: new Map(),
    collectiveMemories: new Map(),
    culturalComplexity: 0,
  }
}
