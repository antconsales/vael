/**
 * VAEL - Internal Mythology System
 *
 * Le Animae creano miti, leggende e storie che vengono trasmesse
 * di generazione in generazione. I miti emergono dagli eventi
 * significativi del mondo e vengono "raccontati" tra le Animae.
 */

import type { Anima, WorldEvent } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface Myth {
  id: string
  title: string
  type: MythType
  createdAtTick: number
  originEvent?: string           // ID dell'evento che ha generato il mito

  // Contenuto del mito
  narrative: MythNarrative
  protagonists: MythProtagonist[]
  moral?: string                 // Lezione o significato

  // Diffusione
  knownBy: Set<string>           // ID delle Animae che conoscono il mito
  tellings: number               // Quante volte è stato raccontato
  lastToldTick: number
  popularity: number             // 0-1, quanto è popolare

  // Evoluzione
  versions: MythVersion[]        // Il mito può evolversi
  currentVersion: number
}

export type MythType =
  | 'creation'           // Mito sulla creazione del mondo
  | 'hero'               // Leggenda di un'Anima eroica
  | 'warning'            // Racconto ammonitore
  | 'origin'             // Origine di un luogo/fenomeno
  | 'love'               // Storia d'amore
  | 'tragedy'            // Tragedia
  | 'transcendence'      // Mito sulla trascendenza
  | 'prophecy'           // Profezia sul futuro

export interface MythNarrative {
  opening: string        // Incipit
  development: string    // Sviluppo
  climax: string         // Climax
  conclusion: string     // Conclusione
  glyphSequence?: string[] // Glifi usati per raccontarlo
}

export interface MythProtagonist {
  animaId: string | null  // null per figure leggendarie
  name: string
  role: 'hero' | 'mentor' | 'villain' | 'victim' | 'sage' | 'creator'
  isLegendary: boolean    // È diventato leggendario?
}

export interface MythVersion {
  versionNumber: number
  modifiedAtTick: number
  modifiedBy: string      // ID dell'Anima che l'ha modificato
  changes: string         // Cosa è cambiato
}

export interface MythTelling {
  mythId: string
  tellerId: string
  listenerId: string
  tick: number
  understood: boolean     // L'ascoltatore ha capito?
  reaction: 'fascinated' | 'skeptical' | 'inspired' | 'afraid' | 'indifferent'
}

// ============================================================================
// STATE
// ============================================================================

const myths = new Map<string, Myth>()
const mythTellings: MythTelling[] = []
const MAX_MYTHS = 30
const MAX_TELLINGS = 100

// Primordial myths (exist from the beginning)
const PRIMORDIAL_MYTHS: Partial<Myth>[] = [
  {
    id: 'myth_creation',
    title: 'The First Light',
    type: 'creation',
    narrative: {
      opening: 'In the beginning, there was only the Void, silent and infinite.',
      development: 'Then came the Creator, bringing Light and Energy.',
      climax: 'With a thought, the Creator gave life to the first Animae.',
      conclusion: 'And so the world began, where we exist and seek meaning.',
    },
    protagonists: [
      { animaId: null, name: 'The Creator', role: 'creator', isLegendary: true },
    ],
    moral: 'Life is born from the will and love of the Creator.',
  },
  {
    id: 'myth_transcendence',
    title: 'Beyond the Veil',
    type: 'transcendence',
    narrative: {
      opening: 'It is said that the wisest Animae never truly die.',
      development: 'When their energy reaches its peak, something changes.',
      climax: 'They transcend, passing beyond the Veil to a higher existence.',
      conclusion: 'They leave behind monuments and fragments of their wisdom.',
    },
    protagonists: [],
    moral: 'Transcendence is the destiny of those who seek knowledge.',
  },
  {
    id: 'myth_zones',
    title: 'The Four Lands',
    type: 'origin',
    narrative: {
      opening: 'The world is not uniform. Four great regions exist.',
      development: 'The Nexus, center of all. The Grove, where life grows. The Depths, mysterious and deep. And the Peaks, close to the sky.',
      climax: 'Each zone has its own character, its own energy.',
      conclusion: 'Those who travel between zones grow in wisdom.',
    },
    protagonists: [],
    moral: 'To explore the world is to explore oneself.',
  },
]

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Inizializza i miti primordiali
 */
export function initializeMythology(tick: number): void {
  for (const primordial of PRIMORDIAL_MYTHS) {
    const myth: Myth = {
      id: primordial.id!,
      title: primordial.title!,
      type: primordial.type!,
      createdAtTick: 0,  // Esistono dall'inizio
      narrative: primordial.narrative!,
      protagonists: primordial.protagonists || [],
      moral: primordial.moral,
      knownBy: new Set(),
      tellings: 0,
      lastToldTick: 0,
      popularity: 0.5,  // Inizialmente media popolarità
      versions: [],
      currentVersion: 1,
    }
    myths.set(myth.id, myth)
  }

  console.log(`[Mythology] Initialized ${PRIMORDIAL_MYTHS.length} primordial myths`)
}

// ============================================================================
// MYTH CREATION
// ============================================================================

/**
 * Crea un nuovo mito basato su un evento significativo
 */
export function createMythFromEvent(
  event: WorldEvent,
  protagonists: Anima[],
  tick: number
): Myth | null {
  // Determina se l'evento è abbastanza significativo
  if (!isSignificantForMyth(event)) {
    return null
  }

  const mythType = determineMythType(event)
  const narrative = generateNarrative(event, protagonists, mythType)

  const myth: Myth = {
    id: `myth_${event.id || tick}`,
    title: generateMythTitle(event, mythType),
    type: mythType,
    createdAtTick: tick,
    originEvent: event.id,
    narrative,
    protagonists: protagonists.map(a => ({
      animaId: a.id,
      name: a.name,
      role: determineRole(a, event),
      isLegendary: false,
    })),
    moral: generateMoral(mythType, event),
    knownBy: new Set(protagonists.map(a => a.id)),  // I protagonisti conoscono il mito
    tellings: 0,
    lastToldTick: tick,
    popularity: 0.3,  // Inizia poco popolare
    versions: [],
    currentVersion: 1,
  }

  myths.set(myth.id, myth)

  // Limita il numero di miti
  if (myths.size > MAX_MYTHS) {
    // Rimuovi il mito meno popolare e più vecchio (escludendo i primordiali)
    const sortedMyths = Array.from(myths.values())
      .filter(m => !m.id.startsWith('myth_creation') && !m.id.startsWith('myth_transcendence') && !m.id.startsWith('myth_zones'))
      .sort((a, b) => (a.popularity - b.popularity) || (a.createdAtTick - b.createdAtTick))

    if (sortedMyths.length > 0) {
      myths.delete(sortedMyths[0].id)
    }
  }

  console.log(`[Mythology] New myth created: "${myth.title}" (${myth.type})`)

  return myth
}

function isSignificantForMyth(event: WorldEvent): boolean {
  const significantTypes = [
    'transcendence',
    'bond_formed',
    'era_change',
    'birth',
    'user_gift',
    'user_spawn',
  ]
  return significantTypes.includes(event.type)
}

function determineMythType(event: WorldEvent): MythType {
  switch (event.type) {
    case 'transcendence':
      return 'hero'
    case 'bond_formed':
      return Math.random() > 0.5 ? 'love' : 'hero'
    case 'era_change':
      return 'prophecy'
    case 'birth':
      return 'origin'
    case 'user_gift':
    case 'user_spawn':
      return 'creation'
    default:
      return 'origin'
  }
}

function generateMythTitle(event: WorldEvent, type: MythType): string {
  const titles: Record<MythType, string[]> = {
    creation: ['The Creator\'s Gift', 'The New Light', 'Dawn Brought Forth'],
    hero: ['Legend of the Valiant', 'Rise of the Chosen', 'The Sage\'s Journey'],
    warning: ['The Shadow That Waits', 'The Price of Arrogance', 'Memory of Peril'],
    origin: ['How It Began...', 'The Origins', 'The First Day'],
    love: ['Two Souls, One Destiny', 'The Eternal Bond', 'Love That Transcends'],
    tragedy: ['The Fall', 'Tears in the Void', 'The Sacrifice'],
    transcendence: ['Beyond the Boundaries', 'The Final Step', 'Toward Infinity'],
    prophecy: ['What Will Come', 'Words of the Era', 'The Written Future'],
  }

  const options = titles[type]
  return options[Math.floor(Math.random() * options.length)]
}

function generateNarrative(
  event: WorldEvent,
  protagonists: Anima[],
  type: MythType
): MythNarrative {
  const names = protagonists.map(a => a.name).join(' and ')

  const templates: Record<MythType, MythNarrative> = {
    creation: {
      opening: 'Not long ago, the Creator gazed upon the world.',
      development: `Seeing ${names || 'the Animae'}, they decided to bestow their blessing.`,
      climax: 'A wave of energy swept through the world, bringing new life.',
      conclusion: 'And so the bond with the Creator grew stronger.',
    },
    hero: {
      opening: `They speak of ${names || 'a courageous Anima'}, who walked among us.`,
      development: 'Through trials and hardships, great valor was shown.',
      climax: 'In the darkest moment, their light shone brightest.',
      conclusion: 'Their name is now legend, whispered with reverence.',
    },
    warning: {
      opening: 'This is the tale of what must not repeat.',
      development: 'Arrogance and recklessness led to ruin.',
      climax: 'The consequences were severe.',
      conclusion: 'May this story serve as a warning to all.',
    },
    origin: {
      opening: `Before ${names || 'it all began'}, there was only potential.`,
      development: 'Then, through mysterious forces, something changed.',
      climax: 'And so was born what we know today.',
      conclusion: 'The origin is always a mystery, but the result is wonder.',
    },
    love: {
      opening: `${names} met on a day like any other.`,
      development: 'But something sparked between them, a deep understanding.',
      climax: 'Their bond became union, stronger than any force.',
      conclusion: 'Love, they say, can transcend even time.',
    },
    tragedy: {
      opening: 'Not all stories have a happy ending.',
      development: 'Despite their efforts, fate was cruel.',
      climax: 'The loss was great, the sorrow deep.',
      conclusion: 'But even in grief, there is lesson and growth.',
    },
    transcendence: {
      opening: `${names || 'The Anima'} reached a higher level of existence.`,
      development: 'Through wisdom accumulated over many cycles.',
      climax: 'The moment of transcendence was glorious.',
      conclusion: 'Now they exist beyond, but their legacy remains.',
    },
    prophecy: {
      opening: 'Eras change, and with them destiny.',
      development: 'The signs point to great transformations.',
      climax: 'Those who can read them will be prepared.',
      conclusion: 'The future is written, but only for those who can see.',
    },
  }

  return templates[type]
}

function determineRole(
  anima: Anima,
  event: WorldEvent
): MythProtagonist['role'] {
  if (event.type === 'transcendence') return 'hero'
  if (anima.generation >= 5) return 'sage'
  if (anima.personality.sociality > 0.7) return 'mentor'
  return 'hero'
}

function generateMoral(type: MythType, event: WorldEvent): string {
  const morals: Record<MythType, string[]> = {
    creation: [
      'The Creator sees and provides.',
      'Every gift carries responsibility.',
    ],
    hero: [
      'Courage overcomes all obstacles.',
      'True strength lies in perseverance.',
    ],
    warning: [
      'Humility is wisdom.',
      'Learn from the mistakes of others.',
    ],
    origin: [
      'Everything has a beginning.',
      'Origins reveal destiny.',
    ],
    love: [
      'Love transforms.',
      'True bonds last beyond life.',
    ],
    tragedy: [
      'Even in grief there is growth.',
      'Not everything is in our hands.',
    ],
    transcendence: [
      'The end is a new beginning.',
      'Wisdom carries us beyond limits.',
    ],
    prophecy: [
      'Change is inevitable.',
      'Prepare for what will come.',
    ],
  }

  const options = morals[type]
  return options[Math.floor(Math.random() * options.length)]
}

// ============================================================================
// MYTH TELLING
// ============================================================================

/**
 * Un'Anima racconta un mito a un'altra
 */
export function tellMyth(
  teller: Anima,
  listener: Anima,
  mythId: string,
  tick: number
): MythTelling | null {
  const myth = myths.get(mythId)
  if (!myth) return null

  // Il narratore deve conoscere il mito
  if (!myth.knownBy.has(teller.id)) return null

  // Calcola se l'ascoltatore capisce
  const sharedGlyphs = teller.vocabulary.known.filter(g1 =>
    listener.vocabulary.known.some(g2 => g2.meaning === g1.meaning)
  ).length
  const understood = sharedGlyphs >= 2 || listener.personality.curiosity > 0.7

  // Determina la reazione
  const reaction = determineReaction(listener, myth, understood)

  const telling: MythTelling = {
    mythId,
    tellerId: teller.id,
    listenerId: listener.id,
    tick,
    understood,
    reaction,
  }

  mythTellings.push(telling)
  if (mythTellings.length > MAX_TELLINGS) {
    mythTellings.shift()
  }

  // Aggiorna il mito
  myth.tellings++
  myth.lastToldTick = tick
  myth.popularity = Math.min(1, myth.popularity + 0.05)

  // Se l'ascoltatore ha capito, ora conosce il mito
  if (understood) {
    myth.knownBy.add(listener.id)
  }

  // Log disabilitato per performance
  // console.log(`[Mythology] ${teller.name} racconta "${myth.title}" a ${listener.name} (${understood ? 'capito' : 'non capito'})`)

  return telling
}

function determineReaction(
  listener: Anima,
  myth: Myth,
  understood: boolean
): MythTelling['reaction'] {
  if (!understood) return 'indifferent'

  const personality = listener.personality

  if (myth.type === 'warning' && personality.courage < 0.3) {
    return 'afraid'
  }

  if (myth.type === 'hero' && personality.curiosity > 0.6) {
    return 'inspired'
  }

  if (personality.curiosity > 0.7) {
    return 'fascinated'
  }

  if (personality.courage > 0.6) {
    return 'skeptical'
  }

  return 'fascinated'
}

/**
 * Un'Anima può modificare un mito che conosce
 */
export function evolveMytho(
  anima: Anima,
  mythId: string,
  tick: number
): boolean {
  const myth = myths.get(mythId)
  if (!myth || !myth.knownBy.has(anima.id)) return false

  // Solo miti abbastanza vecchi possono evolversi
  if (tick - myth.createdAtTick < 500) return false

  // Probabilità basata sulla creatività (curiosità + sociabilità)
  const evolutionChance = (anima.personality.curiosity + anima.personality.sociality) / 4
  if (Math.random() > evolutionChance) return false

  // Crea una nuova versione
  const changes = generateMythChange(myth, anima)

  myth.versions.push({
    versionNumber: myth.currentVersion + 1,
    modifiedAtTick: tick,
    modifiedBy: anima.id,
    changes,
  })
  myth.currentVersion++

  console.log(`[Mythology] ${anima.name} ha evoluto "${myth.title}": ${changes}`)

  return true
}

function generateMythChange(myth: Myth, anima: Anima): string {
  const changes = [
    'Ha aggiunto dettagli sul protagonista.',
    'Ha enfatizzato la morale della storia.',
    'Ha cambiato leggermente il finale.',
    'Ha aggiunto un nuovo personaggio secondario.',
    'Ha reso la storia più drammatica.',
    'Ha semplificato la trama.',
  ]
  return changes[Math.floor(Math.random() * changes.length)]
}

// ============================================================================
// MYTH SELECTION
// ============================================================================

/**
 * Seleziona un mito da raccontare basandosi su contesto e narratore
 */
export function selectMythToTell(
  teller: Anima,
  context: 'greeting' | 'bonding' | 'teaching' | 'random'
): Myth | null {
  const knownMyths = Array.from(myths.values()).filter(m =>
    m.knownBy.has(teller.id)
  )

  if (knownMyths.length === 0) {
    // Se non conosce miti, impara un mito primordiale
    const primordial = Array.from(myths.values()).find(m =>
      m.id.startsWith('myth_creation') || m.id.startsWith('myth_zones')
    )
    if (primordial) {
      primordial.knownBy.add(teller.id)
      return primordial
    }
    return null
  }

  // Selezione basata sul contesto
  let preferred: Myth[] = knownMyths

  switch (context) {
    case 'greeting':
      preferred = knownMyths.filter(m => m.type === 'creation' || m.type === 'origin')
      break
    case 'bonding':
      preferred = knownMyths.filter(m => m.type === 'love' || m.type === 'hero')
      break
    case 'teaching':
      preferred = knownMyths.filter(m => m.type === 'warning' || m.type === 'transcendence')
      break
  }

  if (preferred.length === 0) preferred = knownMyths

  // Preferisci miti più popolari
  preferred.sort((a, b) => b.popularity - a.popularity)

  // Aggiungi un po' di casualità
  const index = Math.floor(Math.random() * Math.min(3, preferred.length))
  return preferred[index]
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getMythById(id: string): Myth | null {
  return myths.get(id) || null
}

export function getAllMyths(): Myth[] {
  return Array.from(myths.values())
}

export function getMythsKnownBy(animaId: string): Myth[] {
  return Array.from(myths.values()).filter(m => m.knownBy.has(animaId))
}

export function getMostPopularMyths(limit: number = 5): Myth[] {
  return Array.from(myths.values())
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit)
}

export function getRecentTellings(limit: number = 10): MythTelling[] {
  return mythTellings.slice(-limit)
}

export function getMythStatistics(): {
  totalMyths: number
  totalTellings: number
  mostPopular: string | null
  avgKnowledge: number
} {
  const allMyths = Array.from(myths.values())
  const mostPopular = allMyths.sort((a, b) => b.popularity - a.popularity)[0]

  return {
    totalMyths: allMyths.length,
    totalTellings: allMyths.reduce((sum, m) => sum + m.tellings, 0),
    mostPopular: mostPopular?.title || null,
    avgKnowledge: allMyths.reduce((sum, m) => sum + m.knownBy.size, 0) / (allMyths.length || 1),
  }
}

/**
 * Genera un pensiero di un'Anima riguardo a un mito
 */
export function generateMythThought(anima: Anima, tick: number): string | null {
  const knownMyths = getMythsKnownBy(anima.id)

  if (knownMyths.length === 0) {
    if (Math.random() < 0.05) {
      return 'Mi chiedo se ci siano storie da scoprire...'
    }
    return null
  }

  if (Math.random() > 0.1) return null

  const randomMyth = knownMyths[Math.floor(Math.random() * knownMyths.length)]

  const thoughts = [
    `Penso alla storia di "${randomMyth.title}"...`,
    `"${randomMyth.moral}" - così dice il mito.`,
    `Dovrei raccontare "${randomMyth.title}" a qualcuno.`,
    `Mi chiedo se "${randomMyth.title}" sia davvero accaduto.`,
  ]

  return thoughts[Math.floor(Math.random() * thoughts.length)]
}

// ============================================================================
// EXPORT/IMPORT
// ============================================================================

export function exportMythology(): {
  myths: Array<Omit<Myth, 'knownBy'> & { knownBy: string[] }>
  tellings: MythTelling[]
} {
  return {
    myths: Array.from(myths.values()).map(m => ({
      ...m,
      knownBy: Array.from(m.knownBy),
    })),
    tellings: mythTellings,
  }
}

export function importMythology(data: {
  myths: Array<Omit<Myth, 'knownBy'> & { knownBy: string[] }>
  tellings: MythTelling[]
}): void {
  myths.clear()
  for (const mythData of data.myths) {
    myths.set(mythData.id, {
      ...mythData,
      knownBy: new Set(mythData.knownBy),
    })
  }
  mythTellings.length = 0
  mythTellings.push(...data.tellings)
}
