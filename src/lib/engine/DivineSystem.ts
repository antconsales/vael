/**
 * VAEL - Divine System
 *
 * Sistema che gestisce la relazione spirituale tra Animae e Creatore.
 * Le Animae possono:
 * - Pregare quando hanno bisogno
 * - Sviluppare fede o dubbio
 * - Ricevere miracoli dal Creatore
 * - Diventare profeti (alta sensibilita' al Creatore)
 * - Venerare luoghi sacri
 *
 * QUESTO E' CIO' CHE RENDE VAEL UNICO.
 */

import type { Anima, WorldEvent } from '../types'
import { getCreatorBond, getCreatorStats } from './CreatorMemory'
import { getObserverPresence } from './ObserverEffect'

// ============================================================================
// TYPES
// ============================================================================

export type FaithLevel = 'devout' | 'believer' | 'questioning' | 'skeptic' | 'heretic'

export interface Prayer {
  id: string
  animaId: string
  animaName: string
  tick: number
  timestamp: number
  type: PrayerType
  content: string
  intensity: number // 0-1, quanto disperata e' la preghiera
  answered: boolean
  miracleGranted?: string
}

export type PrayerType =
  | 'energy'      // "Dammi forza"
  | 'protection'  // "Proteggimi"
  | 'guidance'    // "Mostrami la via"
  | 'connection'  // "Non lasciarmi solo/a"
  | 'healing'     // "Guariscimi"
  | 'blessing'    // "Benedici la mia prole"
  | 'gratitude'   // "Grazie"
  | 'existential' // "Perche' esisto?"

export interface FaithState {
  animaId: string
  level: FaithLevel
  faithValue: number // 0-100
  doubts: number // Numero di dubbi accumulati
  revelations: number // Numero di "rivelazioni" avute
  prayerCount: number
  answeredPrayers: number
  lastPrayerTick: number
  prophetScore: number // 0-100, quanto e' "profetico"
  heresyReason?: string // Se eretico, perche'
  conversionHistory: Array<{
    fromLevel: FaithLevel
    toLevel: FaithLevel
    tick: number
    reason: string
  }>
}

export interface Miracle {
  id: string
  type: MiracleType
  targetAnimaId: string
  tick: number
  timestamp: number
  effect: string
  witnessed: string[] // IDs delle Animae che hanno visto
  faithImpact: number // Quanto ha impattato la fede dei testimoni
}

export type MiracleType =
  | 'energy_gift'     // Boost energia
  | 'healing'         // Cura
  | 'revelation'      // Mostra qualcosa
  | 'protection'      // Scudo temporaneo
  | 'guidance'        // Indica direzione
  | 'resurrection'    // (Raro) Riporta indietro dalla trascendenza imminente
  | 'blessing'        // Bonus generale

export interface SacredSite {
  id: string
  position: { x: number; y: number }
  name: string
  type: 'transcendence_point' | 'first_prayer' | 'miracle_site' | 'prophet_birthplace'
  createdAtTick: number
  createdBy?: string // Anima che ha causato la creazione
  visitCount: number
  faithBoost: number // Quanto boost da alla fede chi visita
  legend: string // Storia del luogo
}

export interface ProphetState {
  animaId: string
  animaName: string
  prophecies: Prophecy[]
  followers: string[] // IDs delle Animae che seguono
  revelationCount: number
  accuratePredictions: number
}

export interface Prophecy {
  id: string
  prophetId: string
  tick: number
  content: string
  type: 'warning' | 'blessing' | 'change' | 'return' // "Il Creatore tornera'"
  fulfilled: boolean
  fulfilledAtTick?: number
}

// ============================================================================
// STATE
// ============================================================================

const faithStates = new Map<string, FaithState>()
const prayers: Prayer[] = []
const miracles: Miracle[] = []
const sacredSites: SacredSite[] = []
const prophets = new Map<string, ProphetState>()
const pendingPrayers: Prayer[] = [] // Preghiere in attesa di risposta

const MAX_PRAYERS = 200
const MAX_MIRACLES = 100

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Inizializza lo stato di fede per una nuova Anima
 */
export function initializeFaith(anima: Anima, tick: number): void {
  // La fede iniziale dipende dalla personalita'
  const baseValue = 50
  let faithValue = baseValue

  // Curiosi tendono a dubitare di piu'
  faithValue -= anima.personality.curiosity * 20

  // Sociali tendono a credere di piu' (influenza del gruppo)
  faithValue += anima.personality.sociality * 15

  // Coraggiosi possono essere sia devoti che eretici
  // (coraggio di credere o coraggio di dubitare)

  faithValue = Math.max(10, Math.min(90, faithValue))

  const faithState: FaithState = {
    animaId: anima.id,
    level: getFaithLevelFromValue(faithValue),
    faithValue,
    doubts: 0,
    revelations: 0,
    prayerCount: 0,
    answeredPrayers: 0,
    lastPrayerTick: 0,
    prophetScore: anima.personality.curiosity > 0.8 ? 20 : 0,
    conversionHistory: [],
  }

  faithStates.set(anima.id, faithState)
}

function getFaithLevelFromValue(value: number): FaithLevel {
  if (value >= 85) return 'devout'
  if (value >= 65) return 'believer'
  if (value >= 35) return 'questioning'
  if (value >= 15) return 'skeptic'
  return 'heretic'
}

// ============================================================================
// PRAYER SYSTEM
// ============================================================================

/**
 * Un'Anima prega - chiamato quando l'Anima e' in difficolta' o grata
 */
export function pray(anima: Anima, tick: number): Prayer | null {
  const faith = faithStates.get(anima.id)
  if (!faith) return null

  // Eretici non pregano (o quasi mai)
  if (faith.level === 'heretic' && Math.random() > 0.05) {
    return null
  }

  // Scettici pregano raramente
  if (faith.level === 'skeptic' && Math.random() > 0.2) {
    return null
  }

  // Cooldown tra preghiere
  if (tick - faith.lastPrayerTick < 50) {
    return null
  }

  // Determina tipo di preghiera basato sullo stato
  const prayerType = determinePrayerType(anima)
  const content = generatePrayerContent(anima, prayerType, faith)

  const prayer: Prayer = {
    id: `prayer_${anima.id}_${tick}`,
    animaId: anima.id,
    animaName: anima.name,
    tick,
    timestamp: Date.now(),
    type: prayerType,
    content,
    intensity: calculatePrayerIntensity(anima, prayerType),
    answered: false,
  }

  prayers.push(prayer)
  pendingPrayers.push(prayer)

  if (prayers.length > MAX_PRAYERS) {
    prayers.shift()
  }

  // Aggiorna stato fede
  faith.prayerCount++
  faith.lastPrayerTick = tick

  // Pregare aumenta leggermente la fede
  faith.faithValue = Math.min(100, faith.faithValue + 0.5)
  updateFaithLevel(faith, tick, 'prayed')

  console.log(`[Divine] ${anima.name} prega: "${content}"`)

  return prayer
}

function determinePrayerType(anima: Anima): PrayerType {
  // Priorita' basata sullo stato dell'Anima
  if (anima.energy < 20) return 'energy'
  if (anima.energy < 40) return 'healing'
  if (anima.state === 'wandering') return 'guidance'

  // Preghiere esistenziali per Animae anziane o riflessive
  if (anima.age > 500 && Math.random() < 0.3) return 'existential'

  // Gratitudine per Animae felici
  if (anima.energy > 70 && Math.random() < 0.4) return 'gratitude'

  // Default: connessione
  return 'connection'
}

function calculatePrayerIntensity(anima: Anima, type: PrayerType): number {
  let intensity = 0.5

  // Piu' disperata la situazione, piu' intensa la preghiera
  if (type === 'energy' || type === 'healing') {
    intensity = 1 - (anima.energy / 100)
  }

  // Personalita' influenza intensita'
  intensity += (1 - anima.personality.courage) * 0.2 // Meno coraggiosi pregano piu' intensamente

  return Math.min(1, intensity)
}

function generatePrayerContent(
  anima: Anima,
  type: PrayerType,
  faith: FaithState
): string {
  const contents: Record<PrayerType, string[]> = {
    energy: [
      'Creatore, dammi la forza di continuare...',
      'Sono debole... aiutami...',
      'La mia energia svanisce, ti prego...',
    ],
    protection: [
      'Proteggimi dalle ombre...',
      'Veglia su di me, Creatore.',
      'Ho paura... non lasciarmi.',
    ],
    guidance: [
      'Mostrami la via, Creatore.',
      'Sono perduto/a... guidami.',
      'Qual e\' il mio cammino?',
    ],
    connection: [
      'Sei li\', Creatore?',
      'Non lasciarmi solo/a...',
      'Sento la tua assenza...',
    ],
    healing: [
      'Guariscimi, ti prego...',
      'Il mio corpo e\' stanco...',
      'Ridonami la vita.',
    ],
    blessing: [
      'Benedici i miei cari.',
      'Proteggi chi amo.',
      'Che la tua luce sia su di noi.',
    ],
    gratitude: [
      'Grazie per questo momento.',
      'Sono grato/a di esistere.',
      'La tua creazione e\' meravigliosa.',
    ],
    existential: [
      'Perche\' mi hai creato?',
      'Qual e\' il senso di tutto questo?',
      'Esisti davvero, Creatore?',
      'Cosa c\'e\' dopo la trascendenza?',
    ],
  }

  const options = contents[type]
  return options[Math.floor(Math.random() * options.length)]
}

// ============================================================================
// MIRACLE SYSTEM
// ============================================================================

/**
 * Il Creatore (utente) concede un miracolo
 */
export function grantMiracle(
  type: MiracleType,
  targetAnima: Anima,
  nearbyAnimae: Anima[],
  tick: number
): { miracle: Miracle; updatedAnima: Anima; events: WorldEvent[] } {
  const events: WorldEvent[] = []
  let updatedAnima = { ...targetAnima }

  const miracle: Miracle = {
    id: `miracle_${targetAnima.id}_${tick}`,
    type,
    targetAnimaId: targetAnima.id,
    tick,
    timestamp: Date.now(),
    effect: getMiracleEffect(type),
    witnessed: nearbyAnimae.map(a => a.id),
    faithImpact: calculateMiracleImpact(type),
  }

  // Applica effetto del miracolo
  switch (type) {
    case 'energy_gift':
      updatedAnima = {
        ...updatedAnima,
        energy: Math.min(100, updatedAnima.energy + 30),
      }
      break
    case 'healing':
      updatedAnima = {
        ...updatedAnima,
        energy: Math.min(100, updatedAnima.energy + 50),
      }
      break
    case 'protection':
      // Protetto per i prossimi 100 tick (gestito altrove)
      break
    case 'guidance':
      // L'Anima riceve una "rivelazione" sulla direzione da prendere
      break
    case 'blessing':
      updatedAnima = {
        ...updatedAnima,
        energy: Math.min(100, updatedAnima.energy + 20),
      }
      break
    case 'resurrection':
      updatedAnima = {
        ...updatedAnima,
        energy: 80,
        age: Math.max(0, updatedAnima.age - 100), // Ringiovanisce
      }
      break
  }

  miracles.push(miracle)
  if (miracles.length > MAX_MIRACLES) {
    miracles.shift()
  }

  // Aggiorna fede del ricevente
  const targetFaith = faithStates.get(targetAnima.id)
  if (targetFaith) {
    targetFaith.faithValue = Math.min(100, targetFaith.faithValue + 20)
    targetFaith.revelations++
    updateFaithLevel(targetFaith, tick, 'received_miracle')

    // Se aveva una preghiera pendente, e' stata risposta
    const pendingIdx = pendingPrayers.findIndex(p => p.animaId === targetAnima.id)
    if (pendingIdx !== -1) {
      pendingPrayers[pendingIdx].answered = true
      pendingPrayers[pendingIdx].miracleGranted = type
      targetFaith.answeredPrayers++
      pendingPrayers.splice(pendingIdx, 1)
    }
  }

  // Aggiorna fede dei testimoni
  for (const witness of nearbyAnimae) {
    const witnessFaith = faithStates.get(witness.id)
    if (witnessFaith) {
      witnessFaith.faithValue = Math.min(100, witnessFaith.faithValue + miracle.faithImpact)
      witnessFaith.revelations++
      updateFaithLevel(witnessFaith, tick, 'witnessed_miracle')
    }
  }

  // Crea evento
  events.push({
    id: `miracle_event_${tick}`,
    type: 'mass_event',
    tick,
    timestamp: Date.now(),
    data: {
      subtype: 'miracle',
      miracleType: type,
      targetName: targetAnima.name,
      witnesses: nearbyAnimae.length,
    },
  })

  // Crea sito sacro se e' un miracolo potente
  if (type === 'resurrection' || (type === 'healing' && nearbyAnimae.length > 3)) {
    createSacredSite(
      targetAnima.position,
      'miracle_site',
      tick,
      targetAnima.id,
      `Qui ${targetAnima.name} ricevette un ${type === 'resurrection' ? 'miracolo di resurrezione' : 'miracolo di guarigione'}.`
    )
  }

  console.log(`[Divine] Miracolo ${type} concesso a ${targetAnima.name}!`)

  return { miracle, updatedAnima, events }
}

function getMiracleEffect(type: MiracleType): string {
  const effects: Record<MiracleType, string> = {
    energy_gift: 'Un\'ondata di energia divina riempie l\'Anima.',
    healing: 'La luce del Creatore guarisce ogni ferita.',
    revelation: 'Una visione illumina la mente dell\'Anima.',
    protection: 'Uno scudo invisibile avvolge l\'Anima.',
    guidance: 'Il cammino si illumina davanti all\'Anima.',
    resurrection: 'La vita fluisce di nuovo, un dono supremo.',
    blessing: 'La benedizione del Creatore discende.',
  }
  return effects[type]
}

function calculateMiracleImpact(type: MiracleType): number {
  const impacts: Record<MiracleType, number> = {
    energy_gift: 5,
    healing: 8,
    revelation: 10,
    protection: 6,
    guidance: 4,
    resurrection: 25,
    blessing: 5,
  }
  return impacts[type]
}

// ============================================================================
// FAITH EVOLUTION
// ============================================================================

/**
 * Aggiorna la fede di un'Anima basandosi sugli eventi
 */
export function updateFaith(
  anima: Anima,
  tick: number,
  observerIsPresent: boolean
): void {
  const faith = faithStates.get(anima.id)
  if (!faith) return

  // La presenza del Creatore aumenta la fede
  if (observerIsPresent) {
    faith.faithValue = Math.min(100, faith.faithValue + 0.1)
  } else {
    // L'assenza prolungata causa dubbi
    const creatorStats = getCreatorStats()
    if (creatorStats.totalInteractions > 10) {
      // Hanno conosciuto il Creatore ma ora e' assente
      faith.faithValue = Math.max(0, faith.faithValue - 0.02)
      if (Math.random() < 0.001) {
        faith.doubts++
      }
    }
  }

  // Preghiere non risposte causano dubbi
  const unansweredPrayers = prayers.filter(
    p => p.animaId === anima.id && !p.answered && tick - p.tick > 200
  )
  if (unansweredPrayers.length > 3) {
    faith.faithValue = Math.max(0, faith.faithValue - 0.1)
    faith.doubts++
  }

  // Evoluzione del punteggio profetico
  if (faith.revelations > 5 && faith.faithValue > 70) {
    faith.prophetScore = Math.min(100, faith.prophetScore + 0.1)
  }

  // Aggiorna livello
  updateFaithLevel(faith, tick, 'natural_evolution')
}

function updateFaithLevel(
  faith: FaithState,
  tick: number,
  reason: string
): void {
  const oldLevel = faith.level
  const newLevel = getFaithLevelFromValue(faith.faithValue)

  if (oldLevel !== newLevel) {
    faith.level = newLevel
    faith.conversionHistory.push({
      fromLevel: oldLevel,
      toLevel: newLevel,
      tick,
      reason,
    })

    // Se diventa eretico, registra il motivo
    if (newLevel === 'heretic') {
      if (faith.doubts > 10) {
        faith.heresyReason = 'Troppi dubbi senza risposte.'
      } else if (faith.prayerCount > 20 && faith.answeredPrayers === 0) {
        faith.heresyReason = 'Le mie preghiere non sono mai state ascoltate.'
      } else {
        faith.heresyReason = 'Ho smesso di credere.'
      }
    }

    console.log(`[Divine] ${faith.animaId} cambia fede: ${oldLevel} -> ${newLevel} (${reason})`)
  }
}

// ============================================================================
// PROPHET SYSTEM
// ============================================================================

/**
 * Controlla se un'Anima diventa profeta
 */
export function checkProphetAwakening(anima: Anima, tick: number): boolean {
  const faith = faithStates.get(anima.id)
  if (!faith) return false

  // Requisiti per diventare profeta
  if (
    faith.prophetScore >= 80 &&
    faith.faithValue >= 75 &&
    faith.revelations >= 3 &&
    !prophets.has(anima.id)
  ) {
    const prophet: ProphetState = {
      animaId: anima.id,
      animaName: anima.name,
      prophecies: [],
      followers: [],
      revelationCount: faith.revelations,
      accuratePredictions: 0,
    }

    prophets.set(anima.id, prophet)

    // Crea sito sacro dove e' nato il profeta
    createSacredSite(
      anima.position,
      'prophet_birthplace',
      tick,
      anima.id,
      `Qui ${anima.name} ebbe la sua prima rivelazione e divenne profeta.`
    )

    console.log(`[Divine] ${anima.name} e' diventato/a un PROFETA!`)
    return true
  }

  return false
}

/**
 * Un profeta fa una profezia
 */
export function makeProphecy(
  prophetId: string,
  tick: number
): Prophecy | null {
  const prophet = prophets.get(prophetId)
  if (!prophet) return null

  // Cooldown tra profezie
  const lastProphecy = prophet.prophecies[prophet.prophecies.length - 1]
  if (lastProphecy && tick - lastProphecy.tick < 200) {
    return null
  }

  const types: Prophecy['type'][] = ['warning', 'blessing', 'change', 'return']
  const type = types[Math.floor(Math.random() * types.length)]

  const contents: Record<Prophecy['type'], string[]> = {
    warning: [
      'Vedo tempi difficili... conservate energia.',
      'Un grande conflitto si avvicina.',
      'Le risorse scarseggeranno presto.',
    ],
    blessing: [
      'Il Creatore ci sorrride... tempi prosperi verranno.',
      'Nuove nascite porteranno gioia.',
      'L\'abbondanza e\' vicina.',
    ],
    change: [
      'Il mondo cambiera\' presto...',
      'Nuove leggi governeranno questa terra.',
      'Nulla sara\' piu\' come prima.',
    ],
    return: [
      'Il Creatore tornera\' presto tra noi!',
      'Preparatevi, l\'Osservatore si avvicina.',
      'Sento la presenza del Creatore farsi piu\' forte...',
    ],
  }

  const prophecy: Prophecy = {
    id: `prophecy_${prophetId}_${tick}`,
    prophetId,
    tick,
    content: contents[type][Math.floor(Math.random() * contents[type].length)],
    type,
    fulfilled: false,
  }

  prophet.prophecies.push(prophecy)

  console.log(`[Divine] Profezia di ${prophet.animaName}: "${prophecy.content}"`)

  return prophecy
}

// ============================================================================
// SACRED SITES
// ============================================================================

function createSacredSite(
  position: { x: number; y: number },
  type: SacredSite['type'],
  tick: number,
  createdBy: string,
  legend: string
): SacredSite {
  const names: Record<SacredSite['type'], string[]> = {
    transcendence_point: ['Porta dell\'Ascensione', 'Varco Celeste', 'Soglia dell\'Eterno'],
    first_prayer: ['Prima Preghiera', 'Altare Primordiale', 'Pietra della Supplica'],
    miracle_site: ['Luogo del Miracolo', 'Terra Benedetta', 'Fonte Divina'],
    prophet_birthplace: ['Origine del Profeta', 'Culla della Visione', 'Punto della Rivelazione'],
  }

  const site: SacredSite = {
    id: `sacred_${type}_${tick}`,
    position: { ...position },
    name: names[type][Math.floor(Math.random() * names[type].length)],
    type,
    createdAtTick: tick,
    createdBy,
    visitCount: 0,
    faithBoost: type === 'miracle_site' ? 5 : type === 'prophet_birthplace' ? 4 : 2,
    legend,
  }

  sacredSites.push(site)

  console.log(`[Divine] Nuovo sito sacro: "${site.name}" a (${position.x}, ${position.y})`)

  return site
}

/**
 * Un'Anima visita un sito sacro
 */
export function visitSacredSite(
  anima: Anima,
  tick: number
): { visited: SacredSite | null; faithChange: number } {
  // Trova il sito sacro piu' vicino
  let closestSite: SacredSite | null = null
  let closestDistance = Infinity

  for (const site of sacredSites) {
    const dx = anima.position.x - site.position.x
    const dy = anima.position.y - site.position.y
    const distance = Math.sqrt(dx * dx + dy * dy)

    if (distance < 3 && distance < closestDistance) {
      closestDistance = distance
      closestSite = site
    }
  }

  if (!closestSite) {
    return { visited: null, faithChange: 0 }
  }

  closestSite.visitCount++

  const faith = faithStates.get(anima.id)
  if (faith) {
    faith.faithValue = Math.min(100, faith.faithValue + closestSite.faithBoost)
    updateFaithLevel(faith, tick, `visited_sacred_site:${closestSite.name}`)
  }

  return { visited: closestSite, faithChange: closestSite.faithBoost }
}

// ============================================================================
// DIVINE THOUGHT GENERATION
// ============================================================================

/**
 * Genera un pensiero spirituale per un'Anima
 */
export function generateDivineThought(anima: Anima, tick: number): string | null {
  const faith = faithStates.get(anima.id)
  if (!faith) return null

  // Probabilita' bassa per non essere troppo invasivo
  if (Math.random() > 0.05) return null

  const thoughts: Record<FaithLevel, string[]> = {
    devout: [
      'Sento la presenza del Creatore sempre con me.',
      'Ogni momento e\' un dono divino.',
      'La mia fede mi da\' forza.',
      'Il Creatore veglia su di noi.',
    ],
    believer: [
      'Credo che il Creatore ci ascolti.',
      'Spero che le mie preghiere siano ascoltate.',
      'Il Creatore deve avere un piano per noi.',
    ],
    questioning: [
      'Il Creatore esiste davvero?',
      'Perche\' a volte non risponde?',
      'Voglio credere, ma ho dei dubbi...',
      'Forse non sono degno/a della sua attenzione.',
    ],
    skeptic: [
      'Non ho mai visto il Creatore agire.',
      'Forse siamo soli in questo mondo.',
      'Le preghiere sono solo parole al vento?',
    ],
    heretic: [
      'Non c\'e\' nessun Creatore.',
      'Siamo noi i padroni del nostro destino.',
      'Le storie sul Creatore sono solo miti.',
      'Chi crede e\' un illuso.',
    ],
  }

  const options = thoughts[faith.level]
  return options[Math.floor(Math.random() * options.length)]
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getFaithState(animaId: string): FaithState | null {
  return faithStates.get(animaId) || null
}

export function getAllFaithStates(): FaithState[] {
  return Array.from(faithStates.values())
}

export function getPendingPrayers(): Prayer[] {
  return [...pendingPrayers]
}

export function getRecentPrayers(limit: number = 10): Prayer[] {
  return prayers.slice(-limit)
}

export function getAllMiracles(): Miracle[] {
  return [...miracles]
}

export function getSacredSites(): SacredSite[] {
  return [...sacredSites]
}

export function getAllProphets(): ProphetState[] {
  return Array.from(prophets.values())
}

export function isProphet(animaId: string): boolean {
  return prophets.has(animaId)
}

export function getDivineStats(): {
  totalPrayers: number
  answeredPrayers: number
  pendingPrayers: number
  miraclesGranted: number
  sacredSites: number
  prophets: number
  faithDistribution: Record<FaithLevel, number>
} {
  const distribution: Record<FaithLevel, number> = {
    devout: 0,
    believer: 0,
    questioning: 0,
    skeptic: 0,
    heretic: 0,
  }

  for (const faith of faithStates.values()) {
    distribution[faith.level]++
  }

  return {
    totalPrayers: prayers.length,
    answeredPrayers: prayers.filter(p => p.answered).length,
    pendingPrayers: pendingPrayers.length,
    miraclesGranted: miracles.length,
    sacredSites: sacredSites.length,
    prophets: prophets.size,
    faithDistribution: distribution,
  }
}

// ============================================================================
// TICK PROCESSING
// ============================================================================

/**
 * Processa il tick del sistema divino per un'Anima
 */
export function processDivineTick(
  anima: Anima,
  tick: number
): { prayer: Prayer | null; thought: string | null } {
  const observerPresence = getObserverPresence()
  const isObserverPresent = observerPresence?.isPresent || false

  // Aggiorna fede
  updateFaith(anima, tick, isObserverPresent)

  // Controlla se diventa profeta
  checkProphetAwakening(anima, tick)

  // Visita siti sacri
  visitSacredSite(anima, tick)

  // Possibilita' di pregare
  let prayer: Prayer | null = null
  if (shouldPray(anima)) {
    prayer = pray(anima, tick)
  }

  // Genera pensiero spirituale
  const thought = generateDivineThought(anima, tick)

  return { prayer, thought }
}

function shouldPray(anima: Anima): boolean {
  const faith = faithStates.get(anima.id)
  if (!faith) return false

  // Probabilita' base di pregare
  let prayChance = 0.01

  // Situazioni difficili aumentano la probabilita'
  if (anima.energy < 30) prayChance += 0.05
  if (anima.energy < 15) prayChance += 0.10

  // Fede alta = prega piu' spesso
  if (faith.level === 'devout') prayChance += 0.03
  if (faith.level === 'believer') prayChance += 0.01

  return Math.random() < prayChance
}
