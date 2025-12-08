/**
 * VAEL - User-Anima Communication System
 *
 * Permette agli utenti di comunicare direttamente con le Animae
 * usando i glifi. L'Anima risponde basandosi sulla sua personalita,
 * vocabolario e stato emotivo.
 */

import type { Anima, Glyph, GlyphMeaning } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface UserMessage {
  id: string
  glyphs: GlyphMeaning[]   // Significati scelti dall'utente
  targetAnimaId: string
  timestamp: number
}

export interface AnimaResponse {
  id: string
  animaId: string
  animaName: string
  understood: boolean      // L'Anima ha capito il messaggio?
  responseGlyphs: Glyph[]  // Glifi di risposta
  meaning: string          // Interpretazione della risposta
  emotion: string          // Emozione dell'Anima durante la risposta
  reaction: AnimaReaction  // Tipo di reazione
  energyChange: number     // Cambio di energia dall'interazione
  bondChange: number       // Cambio nel legame col "Creatore"
}

export type AnimaReaction =
  | 'curious'      // Curiosa del messaggio
  | 'happy'        // Felice dell'attenzione
  | 'confused'     // Non capisce
  | 'grateful'     // Grata per il contatto
  | 'shy'          // Timida, risponde poco
  | 'excited'      // Eccitata, risponde molto
  | 'philosophical' // Risponde con riflessioni profonde

export interface ConversationHistory {
  animaId: string
  messages: Array<{
    from: 'user' | 'anima'
    glyphs: GlyphMeaning[] | Glyph[]
    meaning: string
    timestamp: number
  }>
  totalExchanges: number
  lastInteraction: number
}

// ============================================================================
// STATE
// ============================================================================

// Storico conversazioni per anima
const conversations = new Map<string, ConversationHistory>()

// Glifi universali disponibili per l'utente
const AVAILABLE_GLYPHS: GlyphMeaning[] = [
  'self',      // "Io"
  'other',     // "Tu"
  'place',     // Luogo
  'energy',    // Energia
  'danger',    // Pericolo
  'friend',    // Amicizia
  'joy',       // Gioia
  'sadness',   // Tristezza
  'question',  // Domanda
  'greeting',  // Saluto
]

// ============================================================================
// RESPONSE GENERATION
// ============================================================================

/**
 * Genera una risposta dell'Anima al messaggio dell'utente
 */
export function generateAnimaResponse(
  anima: Anima,
  userGlyphs: GlyphMeaning[],
  tick: number
): AnimaResponse {
  const responseId = `resp_${anima.id}_${tick}`

  // Calcola quanti glifi l'Anima capisce
  const knownMeanings = new Set(anima.vocabulary.known.map(g => g.meaning))
  const understoodGlyphs = userGlyphs.filter(g => knownMeanings.has(g))
  const understandingRate = userGlyphs.length > 0
    ? understoodGlyphs.length / userGlyphs.length
    : 0

  // Determina la reazione basata sulla personalita
  const reaction = determineReaction(anima, understoodGlyphs, understandingRate)

  // Seleziona glifi di risposta
  const responseGlyphs = selectResponseGlyphs(anima, understoodGlyphs, reaction)

  // Genera significato della risposta
  const meaning = interpretResponse(anima, responseGlyphs, reaction, understoodGlyphs)

  // Calcola cambiamenti
  const energyChange = calculateEnergyChange(reaction, understandingRate)
  const bondChange = calculateBondChange(reaction, anima.personality)

  // Aggiorna storico conversazione
  updateConversationHistory(anima.id, userGlyphs, responseGlyphs, meaning)

  return {
    id: responseId,
    animaId: anima.id,
    animaName: anima.name,
    understood: understandingRate > 0.5,
    responseGlyphs,
    meaning,
    emotion: getEmotionFromReaction(reaction),
    reaction,
    energyChange,
    bondChange,
  }
}

/**
 * Determina il tipo di reazione dell'Anima
 */
function determineReaction(
  anima: Anima,
  understoodGlyphs: GlyphMeaning[],
  understandingRate: number
): AnimaReaction {
  const { personality } = anima

  // Se non capisce quasi nulla
  if (understandingRate < 0.3) {
    return personality.curiosity > 0.6 ? 'curious' : 'confused'
  }

  // Basato sulla personalita
  if (personality.sociality > 0.7) {
    return Math.random() > 0.5 ? 'excited' : 'happy'
  }

  if (personality.curiosity > 0.7) {
    return understoodGlyphs.includes('question') ? 'philosophical' : 'curious'
  }

  if (personality.sociality < 0.3) {
    return 'shy'
  }

  // Se il messaggio contiene saluto o amicizia
  if (understoodGlyphs.includes('greeting') || understoodGlyphs.includes('friend')) {
    return 'grateful'
  }

  // Se contiene gioia
  if (understoodGlyphs.includes('joy')) {
    return 'happy'
  }

  // Default basato su energia
  return anima.energy > 50 ? 'curious' : 'shy'
}

/**
 * Seleziona i glifi per la risposta
 */
function selectResponseGlyphs(
  anima: Anima,
  understoodGlyphs: GlyphMeaning[],
  reaction: AnimaReaction
): Glyph[] {
  const known = anima.vocabulary.known
  if (known.length === 0) return []

  const selected: Glyph[] = []

  // Numero di glifi basato sulla reazione
  const maxGlyphs = reaction === 'excited' ? 4
    : reaction === 'shy' ? 1
    : reaction === 'philosophical' ? 3
    : 2

  // Strategia di risposta basata sulla reazione
  switch (reaction) {
    case 'happy':
    case 'grateful':
      // Cerca glifi positivi
      const positiveGlyph = known.find(g =>
        g.meaning === 'joy' || g.meaning === 'greeting' || g.meaning === 'friend'
      )
      if (positiveGlyph) selected.push(positiveGlyph)
      break

    case 'curious':
      // Risponde con domanda
      const questionGlyph = known.find(g => g.meaning === 'question')
      if (questionGlyph) selected.push(questionGlyph)
      break

    case 'confused':
      // Risponde poco o nulla
      break

    case 'philosophical':
      // Risponde con riflessione
      const selfGlyph = known.find(g => g.meaning === 'self')
      if (selfGlyph) selected.push(selfGlyph)
      break

    case 'shy':
      // Una risposta minima
      if (known.length > 0) {
        selected.push(known[Math.floor(Math.random() * known.length)])
      }
      break

    case 'excited':
      // Risponde con entusiasmo
      for (let i = 0; i < Math.min(maxGlyphs, known.length); i++) {
        const randomGlyph = known[Math.floor(Math.random() * known.length)]
        if (!selected.includes(randomGlyph)) {
          selected.push(randomGlyph)
        }
      }
      break
  }

  // Se non ha selezionato nulla, prova a rispecchiare l'input
  if (selected.length === 0 && understoodGlyphs.length > 0) {
    const mirrorGlyph = known.find(g => understoodGlyphs.includes(g.meaning))
    if (mirrorGlyph) selected.push(mirrorGlyph)
  }

  // Fallback: un glifo casuale
  if (selected.length === 0 && known.length > 0) {
    selected.push(known[Math.floor(Math.random() * known.length)])
  }

  return selected.slice(0, maxGlyphs)
}

/**
 * Interpreta il significato della risposta
 */
function interpretResponse(
  anima: Anima,
  responseGlyphs: Glyph[],
  reaction: AnimaReaction,
  understoodGlyphs: GlyphMeaning[]
): string {
  const name = anima.name

  if (responseGlyphs.length === 0) {
    switch (reaction) {
      case 'confused':
        return `${name} ti guarda confusa/o, non comprende i tuoi simboli.`
      case 'shy':
        return `${name} si ritrae timidamente, ma sembra aver notato la tua presenza.`
      default:
        return `${name} osserva i tuoi glifi in silenzio, riflettendo.`
    }
  }

  const glyphMeanings = responseGlyphs.map(g => g.meaning).join(', ')

  switch (reaction) {
    case 'happy':
      return `${name} risponde con gioia: "${glyphMeanings}". Sembra felice del tuo contatto!`
    case 'grateful':
      return `${name} ti ringrazia con gratitudine: "${glyphMeanings}". Apprezza la tua attenzione.`
    case 'curious':
      return `${name} risponde incuriosita/o: "${glyphMeanings}". Vuole saperne di piu.`
    case 'confused':
      return `${name} risponde esitante: "${glyphMeanings}". Non e' sicura/o di aver capito.`
    case 'shy':
      return `${name} sussurra timidamente: "${glyphMeanings}".`
    case 'excited':
      return `${name} esplode di entusiasmo: "${glyphMeanings}"! E' molto eccitata/o dalla conversazione!`
    case 'philosophical':
      return `${name} risponde pensierosamente: "${glyphMeanings}". Sembra riflettere sulla natura dell'esistenza.`
    default:
      return `${name} risponde: "${glyphMeanings}".`
  }
}

function getEmotionFromReaction(reaction: AnimaReaction): string {
  switch (reaction) {
    case 'happy':
    case 'grateful':
    case 'excited':
      return 'joyful'
    case 'curious':
    case 'philosophical':
      return 'curious'
    case 'confused':
      return 'anxious'
    case 'shy':
      return 'peaceful'
    default:
      return 'peaceful'
  }
}

function calculateEnergyChange(
  reaction: AnimaReaction,
  understandingRate: number
): number {
  // L'attenzione del Creatore dona energia!
  const baseEnergy = 3

  switch (reaction) {
    case 'excited':
      return baseEnergy + 5
    case 'happy':
    case 'grateful':
      return baseEnergy + 3
    case 'curious':
      return baseEnergy + 2
    case 'confused':
      return baseEnergy // Comunque positivo
    case 'shy':
      return baseEnergy + 1
    case 'philosophical':
      return baseEnergy + 2
    default:
      return baseEnergy
  }
}

function calculateBondChange(
  reaction: AnimaReaction,
  personality: Anima['personality']
): number {
  // Legame col Creatore
  const baseBond = 0.02

  switch (reaction) {
    case 'excited':
      return baseBond * 2
    case 'happy':
    case 'grateful':
      return baseBond * 1.5
    case 'curious':
      return baseBond * 1.2
    case 'philosophical':
      return baseBond * 1.3
    case 'shy':
      return baseBond * 0.5
    case 'confused':
      return baseBond * 0.3
    default:
      return baseBond
  }
}

// ============================================================================
// CONVERSATION HISTORY
// ============================================================================

function updateConversationHistory(
  animaId: string,
  userGlyphs: GlyphMeaning[],
  responseGlyphs: Glyph[],
  meaning: string
): void {
  let history = conversations.get(animaId)

  if (!history) {
    history = {
      animaId,
      messages: [],
      totalExchanges: 0,
      lastInteraction: Date.now(),
    }
    conversations.set(animaId, history)
  }

  // Aggiungi messaggio utente
  history.messages.push({
    from: 'user',
    glyphs: userGlyphs,
    meaning: userGlyphs.join(' + '),
    timestamp: Date.now(),
  })

  // Aggiungi risposta anima
  history.messages.push({
    from: 'anima',
    glyphs: responseGlyphs,
    meaning,
    timestamp: Date.now(),
  })

  history.totalExchanges++
  history.lastInteraction = Date.now()

  // Mantieni solo gli ultimi 20 messaggi
  if (history.messages.length > 20) {
    history.messages = history.messages.slice(-20)
  }
}

export function getConversationHistory(animaId: string): ConversationHistory | null {
  return conversations.get(animaId) || null
}

export function getAllConversations(): ConversationHistory[] {
  return Array.from(conversations.values())
}

// ============================================================================
// EXPORTS
// ============================================================================

export function getAvailableGlyphs(): GlyphMeaning[] {
  return [...AVAILABLE_GLYPHS]
}

/**
 * Processa un messaggio dell'utente e ritorna la risposta dell'Anima
 */
export function processUserMessage(
  anima: Anima,
  glyphs: GlyphMeaning[],
  tick: number
): { response: AnimaResponse; updatedAnima: Anima } {
  const response = generateAnimaResponse(anima, glyphs, tick)

  // Aggiorna l'Anima
  const updatedAnima: Anima = {
    ...anima,
    energy: Math.min(100, anima.energy + response.energyChange),
    emotion: response.emotion as Anima['emotion'],
    // Aggiungi memoria dell'interazione
    memories: [
      ...anima.memories,
      {
        id: `mem_user_${anima.id}_${tick}`,
        type: 'received_gift' as const, // Comunicazione come dono del Creatore
        tick,
        intensity: 0.8, // L'attenzione del Creatore e' importante!
        data: {
          source: 'creator',
          glyphsReceived: glyphs.length,
          reaction: response.reaction,
        },
      }
    ].slice(-20), // Max 20 memorie
  }

  return { response, updatedAnima }
}
