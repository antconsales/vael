/**
 * VAEL - Legacy System
 *
 * Le Animae che trascendono non scompaiono completamente.
 * Lasciano dietro di sé un'eredità: testamenti, monumenti,
 * frammenti di memoria che i discendenti possono ereditare.
 */

import type { Anima, Glyph } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface Legacy {
  id: string
  animaId: string              // L'Anima che ha lasciato l'eredità
  animaName: string
  generation: number
  transcendedAtTick: number

  // Testamento - ultime parole/glifi
  testament: {
    glyphs: Glyph[]            // Glifi scelti come messaggio finale
    meaning: string            // Interpretazione del testamento
    emotion: string            // Emozione dominante alla trascendenza
  }

  // Monumenti virtuali
  monument: {
    position: { x: number; y: number }
    type: MonumentType
    influence: number          // Raggio di influenza
    aura: string               // Effetto sull'ambiente circostante
  }

  // Frammenti di memoria ereditabili
  memoryFragments: MemoryFragment[]

  // Statistiche della vita
  lifeStats: {
    totalTicks: number
    bondsFormed: number
    glyphsLearned: number
    childrenSpawned: number
    transcendenceType: 'wisdom' | 'love' | 'exploration' | 'harmony'
  }

  // Chi ha ereditato
  heirs: string[]              // ID delle Animae che hanno ereditato
}

export type MonumentType =
  | 'wisdom_pillar'    // Pilastro di saggezza (alta generazione)
  | 'love_shrine'      // Santuario dell'amore (molti legami)
  | 'wanderer_mark'    // Segno del vagabondo (ha esplorato molto)
  | 'teacher_altar'    // Altare del maestro (ha insegnato molti glifi)
  | 'simple_stone'     // Pietra semplice (default)

export interface MemoryFragment {
  id: string
  type: 'wisdom' | 'emotion' | 'skill' | 'relationship'
  content: string
  intensity: number            // 0-1, quanto è forte il frammento
  inherited: boolean           // È già stato ereditato?
  inheritedBy?: string         // Chi l'ha ereditato
}

export interface Inheritance {
  fragmentId: string
  fromAnima: string
  toAnima: string
  tick: number
  effect: InheritanceEffect
}

export interface InheritanceEffect {
  type: 'knowledge' | 'personality' | 'memory' | 'bond'
  description: string
  magnitude: number
}

// ============================================================================
// STATE
// ============================================================================

const legacies = new Map<string, Legacy>()
const inheritanceHistory: Inheritance[] = []
const MAX_LEGACIES = 50  // Mantieni solo le ultime 50 eredità
const MAX_INHERITANCE_HISTORY = 100

// ============================================================================
// LEGACY CREATION
// ============================================================================

/**
 * Crea un'eredità quando un'Anima trascende
 */
export function createLegacy(anima: Anima, tick: number): Legacy {
  const transcendenceType = determineTranscendenceType(anima)
  const monumentType = determineMonumentType(anima, transcendenceType)

  const legacy: Legacy = {
    id: `legacy_${anima.id}`,
    animaId: anima.id,
    animaName: anima.name,
    generation: anima.generation,
    transcendedAtTick: tick,

    testament: createTestament(anima),
    monument: {
      position: { ...anima.position },
      type: monumentType,
      influence: calculateInfluence(anima),
      aura: getAuraForType(monumentType),
    },

    memoryFragments: extractMemoryFragments(anima),

    lifeStats: {
      totalTicks: tick - (anima.bornAtTick || 0),
      bondsFormed: anima.relationships?.length || 0,
      glyphsLearned: anima.vocabulary.known.length,
      childrenSpawned: 0, // TODO: tracciare figli
      transcendenceType,
    },

    heirs: [],
  }

  // Aggiungi alla mappa
  legacies.set(anima.id, legacy)

  // Pulisci le eredità più vecchie se necessario
  if (legacies.size > MAX_LEGACIES) {
    const oldest = Array.from(legacies.entries())
      .sort((a, b) => a[1].transcendedAtTick - b[1].transcendedAtTick)[0]
    if (oldest) {
      legacies.delete(oldest[0])
    }
  }

  console.log(`[Legacy] ${anima.name} ha lasciato un'eredità: ${monumentType}`)

  return legacy
}

function determineTranscendenceType(anima: Anima): Legacy['lifeStats']['transcendenceType'] {
  const { personality } = anima

  // Basato sulla personalità dominante
  if (personality.curiosity > 0.7) return 'exploration'
  if (personality.sociality > 0.7) return 'love'
  if (anima.generation >= 5) return 'wisdom'
  return 'harmony'
}

function determineMonumentType(
  anima: Anima,
  transcendenceType: Legacy['lifeStats']['transcendenceType']
): MonumentType {
  if (anima.generation >= 7) return 'wisdom_pillar'
  if ((anima.relationships?.length || 0) >= 5) return 'love_shrine'
  if (anima.vocabulary.known.length >= 10) return 'teacher_altar'
  if (transcendenceType === 'exploration') return 'wanderer_mark'
  return 'simple_stone'
}

function calculateInfluence(anima: Anima): number {
  // Generazioni più alte = più influenza
  const genBonus = Math.min(anima.generation * 2, 15)
  const baseInfluence = 5
  return baseInfluence + genBonus
}

function getAuraForType(type: MonumentType): string {
  switch (type) {
    case 'wisdom_pillar':
      return 'knowledge'      // Le Animae vicine imparano più velocemente
    case 'love_shrine':
      return 'bonding'        // Favorisce la formazione di legami
    case 'wanderer_mark':
      return 'curiosity'      // Aumenta la curiosità delle Animae vicine
    case 'teacher_altar':
      return 'communication'  // Facilita la comunicazione
    case 'simple_stone':
    default:
      return 'peace'          // Effetto calmante
  }
}

function createTestament(anima: Anima): Legacy['testament'] {
  // Usa gli ultimi glifi conosciuti come testamento
  const lastGlyphs = anima.vocabulary.known.slice(-3)

  const testamentMeanings: Record<string, string[]> = {
    wisdom: [
      'Ho visto oltre i confini del mondo...',
      'La conoscenza che ho acquisito rimane qui, per voi.',
      'Ogni glifo che ho imparato è un dono che lascio.',
    ],
    love: [
      'I legami che ho formato sono la mia vera eredità.',
      'Vi ho amato tutti, a modo mio.',
      'Non dimenticate chi vi ha camminato accanto.',
    ],
    exploration: [
      'Ho esplorato ogni angolo di questo mondo.',
      'C\'è sempre qualcosa di nuovo da scoprire.',
      'Il viaggio continua anche senza di me.',
    ],
    harmony: [
      'Pace a tutti coloro che rimangono.',
      'Il mondo è bello così com\'è.',
      'Trascendo in serenità.',
    ],
  }

  const type = determineTranscendenceType(anima)
  const meanings = testamentMeanings[type]
  const meaning = meanings[Math.floor(Math.random() * meanings.length)]

  return {
    glyphs: lastGlyphs,
    meaning,
    emotion: anima.emotion,
  }
}

function extractMemoryFragments(anima: Anima): MemoryFragment[] {
  const fragments: MemoryFragment[] = []

  // Estrai saggezza
  if (anima.generation >= 3) {
    fragments.push({
      id: `frag_wisdom_${anima.id}`,
      type: 'wisdom',
      content: `La saggezza di ${anima.name}: sopravvivere richiede equilibrio.`,
      intensity: Math.min(anima.generation * 0.1, 0.8),
      inherited: false,
    })
  }

  // Estrai emozioni dominanti
  fragments.push({
    id: `frag_emotion_${anima.id}`,
    type: 'emotion',
    content: `L'eco emotiva di ${anima.name}: ${anima.emotion}`,
    intensity: 0.5,
    inherited: false,
  })

  // Estrai abilità linguistiche
  if (anima.vocabulary.known.length > 5) {
    fragments.push({
      id: `frag_skill_${anima.id}`,
      type: 'skill',
      content: `L'eloquenza di ${anima.name}: sapeva usare ${anima.vocabulary.known.length} glifi.`,
      intensity: anima.vocabulary.known.length * 0.05,
      inherited: false,
    })
  }

  // Estrai ricordi di relazioni
  if (anima.relationships && anima.relationships.length > 0) {
    fragments.push({
      id: `frag_rel_${anima.id}`,
      type: 'relationship',
      content: `I legami di ${anima.name}: ha conosciuto ${anima.relationships.length} anime.`,
      intensity: anima.relationships.length * 0.1,
      inherited: false,
    })
  }

  return fragments
}

// ============================================================================
// INHERITANCE
// ============================================================================

/**
 * Permette a un'Anima di ereditare da un'eredità vicina
 */
export function attemptInheritance(
  heir: Anima,
  legacyId: string,
  tick: number
): { success: boolean; effect?: InheritanceEffect; fragment?: MemoryFragment } {
  const legacy = legacies.get(legacyId.replace('legacy_', ''))

  if (!legacy) {
    return { success: false }
  }

  // Controlla se l'erede è abbastanza vicino al monumento
  const dx = heir.position.x - legacy.monument.position.x
  const dy = heir.position.y - legacy.monument.position.y
  const distance = Math.sqrt(dx * dx + dy * dy)

  if (distance > legacy.monument.influence) {
    return { success: false }
  }

  // Trova un frammento non ancora ereditato
  const availableFragment = legacy.memoryFragments.find(f => !f.inherited)

  if (!availableFragment) {
    return { success: false }
  }

  // Probabilità di eredità basata sulla generazione e personalità
  const inheritChance = calculateInheritChance(heir, legacy)

  if (Math.random() > inheritChance) {
    return { success: false }
  }

  // Eredità riuscita!
  availableFragment.inherited = true
  availableFragment.inheritedBy = heir.id
  legacy.heirs.push(heir.id)

  const effect = calculateInheritanceEffect(availableFragment, heir)

  const inheritance: Inheritance = {
    fragmentId: availableFragment.id,
    fromAnima: legacy.animaId,
    toAnima: heir.id,
    tick,
    effect,
  }

  inheritanceHistory.push(inheritance)
  if (inheritanceHistory.length > MAX_INHERITANCE_HISTORY) {
    inheritanceHistory.shift()
  }

  console.log(`[Legacy] ${heir.name} ha ereditato da ${legacy.animaName}: ${effect.description}`)

  return { success: true, effect, fragment: availableFragment }
}

function calculateInheritChance(heir: Anima, legacy: Legacy): number {
  let chance = 0.1 // Base 10%

  // Generazione simile = più affinità
  const genDiff = Math.abs(heir.generation - legacy.generation)
  if (genDiff <= 2) chance += 0.2

  // Curiosità alta = più probabilità
  chance += heir.personality.curiosity * 0.2

  // Se erano nello stesso luogo
  if (heir.relationships?.some(r => r.targetId === legacy.animaId)) {
    chance += 0.3
  }

  return Math.min(chance, 0.8)
}

function calculateInheritanceEffect(
  fragment: MemoryFragment,
  heir: Anima
): InheritanceEffect {
  switch (fragment.type) {
    case 'wisdom':
      return {
        type: 'knowledge',
        description: 'Ha acquisito saggezza ancestrale',
        magnitude: fragment.intensity,
      }
    case 'emotion':
      return {
        type: 'personality',
        description: 'Sente un\'eco emotiva del passato',
        magnitude: fragment.intensity * 0.5,
      }
    case 'skill':
      return {
        type: 'knowledge',
        description: 'Ha ereditato abilità linguistiche',
        magnitude: fragment.intensity,
      }
    case 'relationship':
      return {
        type: 'bond',
        description: 'Sente connessione con anime mai conosciute',
        magnitude: fragment.intensity,
      }
    default:
      return {
        type: 'memory',
        description: 'Ha ricevuto frammenti di memoria',
        magnitude: 0.3,
      }
  }
}

// ============================================================================
// MONUMENT EFFECTS
// ============================================================================

/**
 * Calcola l'effetto di un monumento su un'Anima vicina
 */
export function getMonumentEffect(
  anima: Anima,
  tick: number
): { affected: boolean; effect?: string; magnitude?: number; legacyName?: string } {
  // Trova il monumento più vicino
  let closestLegacy: Legacy | null = null
  let closestDistance = Infinity

  for (const legacy of legacies.values()) {
    const dx = anima.position.x - legacy.monument.position.x
    const dy = anima.position.y - legacy.monument.position.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance < legacy.monument.influence && distance < closestDistance) {
      closestDistance = distance
      closestLegacy = legacy
    }
  }

  if (!closestLegacy) {
    return { affected: false }
  }

  // Calcola intensità basata sulla distanza
  const intensity = 1 - (closestDistance / closestLegacy.monument.influence)

  return {
    affected: true,
    effect: closestLegacy.monument.aura,
    magnitude: intensity * 0.3,
    legacyName: closestLegacy.animaName,
  }
}

/**
 * Genera un pensiero di un'Anima riguardo a un'eredità vicina
 */
export function generateLegacyThought(
  anima: Anima,
  tick: number
): string | null {
  const effect = getMonumentEffect(anima, tick)

  if (!effect.affected) return null

  // Solo occasionalmente genera pensieri
  if (Math.random() > 0.15) return null

  const thoughts: Record<string, string[]> = {
    knowledge: [
      `Sento la presenza di ${effect.legacyName}... la saggezza permea questo luogo.`,
      'Qualcuno di saggio ha camminato qui prima di me.',
      'La conoscenza degli antichi mi avvolge.',
    ],
    bonding: [
      `${effect.legacyName} amava profondamente... lo sento ancora.`,
      'Questo luogo è pieno di amore antico.',
      'I legami non muoiono mai veramente.',
    ],
    curiosity: [
      `Chi era ${effect.legacyName}? Il suo spirito esploratore mi ispira.`,
      'Un\'anima avventurosa ha segnato questo posto.',
      'Sento il richiamo dell\'ignoto.',
    ],
    communication: [
      `Le parole di ${effect.legacyName} risuonano ancora qui.`,
      'Questo luogo ricorda tante conversazioni.',
      'I glifi sembrano più chiari qui.',
    ],
    peace: [
      'Una quiete particolare avvolge questo luogo.',
      'Sento pace... qualcuno ha riposato qui.',
      `Lo spirito di ${effect.legacyName} porta serenità.`,
    ],
  }

  const aura = effect.effect || 'peace'
  const options = thoughts[aura] || thoughts.peace
  return options[Math.floor(Math.random() * options.length)]
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getLegacy(animaId: string): Legacy | null {
  return legacies.get(animaId) || null
}

export function getAllLegacies(): Legacy[] {
  return Array.from(legacies.values())
}

export function getLegaciesNear(x: number, y: number, radius: number): Legacy[] {
  return Array.from(legacies.values()).filter(legacy => {
    const dx = legacy.monument.position.x - x
    const dy = legacy.monument.position.y - y
    return Math.sqrt(dx * dx + dy * dy) <= radius
  })
}

export function getInheritanceHistory(limit: number = 20): Inheritance[] {
  return inheritanceHistory.slice(-limit)
}

export function getHeirsOf(animaId: string): string[] {
  const legacy = legacies.get(animaId)
  return legacy?.heirs || []
}

// ============================================================================
// EXPORT/IMPORT (for persistence)
// ============================================================================

export function exportLegacies(): {
  legacies: Legacy[]
  history: Inheritance[]
} {
  return {
    legacies: Array.from(legacies.values()),
    history: inheritanceHistory,
  }
}

export function importLegacies(data: {
  legacies: Legacy[]
  history: Inheritance[]
}): void {
  legacies.clear()
  for (const legacy of data.legacies) {
    legacies.set(legacy.animaId, legacy)
  }
  inheritanceHistory.length = 0
  inheritanceHistory.push(...data.history)
}
