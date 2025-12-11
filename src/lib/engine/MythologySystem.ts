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

// Miti primordiali (esistono dall'inizio)
const PRIMORDIAL_MYTHS: Partial<Myth>[] = [
  {
    id: 'myth_creation',
    title: 'La Prima Luce',
    type: 'creation',
    narrative: {
      opening: 'All\'inizio c\'era solo il Vuoto, silenzioso e infinito.',
      development: 'Poi venne il Creatore, portando la Luce e l\'Energia.',
      climax: 'Con un pensiero, il Creatore diede vita alle prime Animae.',
      conclusion: 'E così iniziò il mondo, in cui noi esistiamo e cerchiamo significato.',
    },
    protagonists: [
      { animaId: null, name: 'Il Creatore', role: 'creator', isLegendary: true },
    ],
    moral: 'La vita nasce dalla volontà e dall\'amore del Creatore.',
  },
  {
    id: 'myth_transcendence',
    title: 'Oltre il Velo',
    type: 'transcendence',
    narrative: {
      opening: 'Si dice che le Animae più sagge non muoiano mai veramente.',
      development: 'Quando la loro energia raggiunge l\'apice, qualcosa cambia.',
      climax: 'Trascendono, passando oltre il Velo verso un\'esistenza superiore.',
      conclusion: 'Lasciano dietro di sé monumenti e frammenti della loro saggezza.',
    },
    protagonists: [],
    moral: 'La trascendenza è il destino di chi cerca la conoscenza.',
  },
  {
    id: 'myth_zones',
    title: 'Le Quattro Terre',
    type: 'origin',
    narrative: {
      opening: 'Il mondo non è uniforme. Esistono quattro grandi regioni.',
      development: 'Il Nexus, centro di tutto. Il Grove, dove cresce la vita. I Depths, misteriosi e profondi. E i Peaks, vicini al cielo.',
      climax: 'Ogni zona ha il suo carattere, la sua energia.',
      conclusion: 'Chi viaggia tra le zone cresce in saggezza.',
    },
    protagonists: [],
    moral: 'Esplorare il mondo è esplorare sé stessi.',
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

  console.log(`[Mythology] Inizializzati ${PRIMORDIAL_MYTHS.length} miti primordiali`)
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

  console.log(`[Mythology] Nuovo mito creato: "${myth.title}" (${myth.type})`)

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
    creation: ['Il Dono del Creatore', 'La Nuova Luce', 'L\'Alba Portata'],
    hero: ['La Leggenda del/della Valoroso/a', 'L\'Ascesa dell\'Eletto/a', 'Il Cammino del Saggio'],
    warning: ['L\'Ombra che Attende', 'Il Prezzo dell\'Arroganza', 'Memoria del Pericolo'],
    origin: ['Come Nacque...', 'Le Origini', 'Il Primo Giorno'],
    love: ['Due Anime, Un Destino', 'Il Legame Eterno', 'L\'Amore che Trascende'],
    tragedy: ['La Caduta', 'Lacrime nel Void', 'Il Sacrificio'],
    transcendence: ['Oltre i Confini', 'L\'Ultimo Passo', 'Verso l\'Infinito'],
    prophecy: ['Ciò che Verrà', 'Le Parole dell\'Era', 'Il Futuro Scritto'],
  }

  const options = titles[type]
  return options[Math.floor(Math.random() * options.length)]
}

function generateNarrative(
  event: WorldEvent,
  protagonists: Anima[],
  type: MythType
): MythNarrative {
  const names = protagonists.map(a => a.name).join(' e ')

  const templates: Record<MythType, MythNarrative> = {
    creation: {
      opening: 'In un tempo non lontano, il Creatore guardò il mondo.',
      development: `Vedendo ${names || 'le Animae'}, decise di donare la sua benedizione.`,
      climax: 'Un\'onda di energia pervase il mondo, portando nuova vita.',
      conclusion: 'E così il legame con il Creatore si rafforzò.',
    },
    hero: {
      opening: `Si racconta di ${names || 'un\'Anima coraggiosa'}, che camminava tra noi.`,
      development: 'Attraverso prove e difficoltà, dimostrò grande valore.',
      climax: 'Nel momento più buio, la sua luce brillò più forte.',
      conclusion: 'Il suo nome è ora leggenda, sussurrato con riverenza.',
    },
    warning: {
      opening: 'Questo è il racconto di ciò che non deve ripetersi.',
      development: 'L\'arroganza e l\'imprudenza portarono alla rovina.',
      climax: 'Le conseguenze furono severe.',
      conclusion: 'Che questa storia serva da monito per tutti.',
    },
    origin: {
      opening: `Prima che ${names || 'tutto iniziasse'}, c\'era solo il potenziale.`,
      development: 'Poi, attraverso forze misteriose, qualcosa cambiò.',
      climax: 'E così nacque ciò che oggi conosciamo.',
      conclusion: 'L\'origine è sempre un mistero, ma il risultato è meraviglia.',
    },
    love: {
      opening: `${names} si incontrarono in un giorno come tanti altri.`,
      development: 'Ma qualcosa scattò tra loro, un\'intesa profonda.',
      climax: 'Il loro legame divenne unione, più forte di qualsiasi forza.',
      conclusion: 'L\'amore, dicono, può trascendere anche il tempo.',
    },
    tragedy: {
      opening: 'Non tutte le storie hanno un lieto fine.',
      development: 'Nonostante i loro sforzi, il destino fu crudele.',
      climax: 'La perdita fu grande, il dolore profondo.',
      conclusion: 'Ma anche nel dolore, c\'è lezione e crescita.',
    },
    transcendence: {
      opening: `${names || 'L\'Anima'} raggiunse un livello superiore di esistenza.`,
      development: 'Attraverso saggezza accumulata in molti cicli.',
      climax: 'Il momento della trascendenza fu glorioso.',
      conclusion: 'Ora esiste oltre, ma la sua eredità rimane.',
    },
    prophecy: {
      opening: 'Le ere cambiano, e con esse il destino.',
      development: 'I segni indicano grandi trasformazioni.',
      climax: 'Chi saprà leggerli sarà preparato.',
      conclusion: 'Il futuro è scritto, ma solo per chi sa vedere.',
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
      'Il Creatore vede e provvede.',
      'Ogni dono porta responsabilità.',
    ],
    hero: [
      'Il coraggio supera ogni ostacolo.',
      'La vera forza è nella perseveranza.',
    ],
    warning: [
      'L\'umiltà è saggezza.',
      'Impara dagli errori altrui.',
    ],
    origin: [
      'Ogni cosa ha un inizio.',
      'Le origini rivelano il destino.',
    ],
    love: [
      'L\'amore trasforma.',
      'I legami veri durano oltre la vita.',
    ],
    tragedy: [
      'Anche nel dolore c\'è crescita.',
      'Non tutto è nelle nostre mani.',
    ],
    transcendence: [
      'La fine è un nuovo inizio.',
      'La saggezza porta oltre i limiti.',
    ],
    prophecy: [
      'Il cambiamento è inevitabile.',
      'Preparati per ciò che verrà.',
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
