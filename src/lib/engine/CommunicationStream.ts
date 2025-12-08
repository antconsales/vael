/**
 * VAEL - Communication Stream
 *
 * Sistema per rendere visibile la comunicazione tra Animae.
 * Traccia i messaggi glifo scambiati e permette la visualizzazione in tempo reale.
 */

import { Glyph } from '../types'

// ============================================================================
// TYPES
// ============================================================================

export interface GlyphMessage {
  id: string
  senderId: string
  senderName: string
  receiverId: string | null  // null = broadcast
  receiverName: string | null
  glyphs: Glyph[]
  meaning: string           // Interpretazione del messaggio
  position: { x: number; y: number }
  timestamp: number
  tick: number
  success: boolean          // Se il ricevente ha capito
  response?: GlyphMessage   // Eventuale risposta
}

export interface Conversation {
  id: string
  participants: string[]    // IDs delle Animae
  messages: GlyphMessage[]
  startTick: number
  endTick: number | null
  topic: string             // Argomento emergente
}

export interface CommunicationEvent {
  type: 'message' | 'response' | 'broadcast' | 'teach' | 'create_glyph'
  message: GlyphMessage
  metadata?: Record<string, unknown>
}

// ============================================================================
// MESSAGE MEANING INTERPRETER
// ============================================================================

const GLYPH_COMBINATIONS: Record<string, string> = {
  'greeting,self': "Ti saluto",
  'greeting,other': "Saluto a te",
  'self,energy': "Ho bisogno di energia",
  'other,energy': "Tu hai energia",
  'question,place': "Dove siamo?",
  'question,self': "Chi sono?",
  'question,other': "Chi sei?",
  'danger,place': "Questo posto è pericoloso",
  'friend,joy': "Sono felice di vederti",
  'friend,sadness': "Mi manchi, amico",
  'self,joy': "Sono felice",
  'self,sadness': "Sono triste",
  'place,energy': "C'è energia qui",
  'question,energy': "Dove trovo energia?",
}

export function interpretMessage(glyphs: Glyph[]): string {
  if (glyphs.length === 0) return "..."
  if (glyphs.length === 1) return getSingleMeaning(glyphs[0])

  // Combina i primi due glifi per cercare un significato
  const combo = glyphs.slice(0, 2).map(g => g.meaning).join(',')
  if (GLYPH_COMBINATIONS[combo]) {
    return GLYPH_COMBINATIONS[combo]
  }

  // Fallback: concatena i significati
  return glyphs.map(g => getSingleMeaning(g)).join(' ')
}

function getSingleMeaning(glyph: Glyph): string {
  const meanings: Record<string, string> = {
    self: "io",
    other: "tu",
    place: "qui",
    energy: "energia",
    danger: "pericolo",
    friend: "amico",
    joy: "gioia",
    sadness: "tristezza",
    question: "?",
    greeting: "ciao",
    abstract: "...",
  }
  return meanings[glyph.meaning] || glyph.meaning
}

// ============================================================================
// COMMUNICATION STREAM (in-memory circular buffer)
// ============================================================================

const MAX_MESSAGES = 100
const messageBuffer: GlyphMessage[] = []
const conversations = new Map<string, Conversation>()
const subscribers = new Set<(event: CommunicationEvent) => void>()

/**
 * Registra un nuovo messaggio nel stream
 */
export function recordMessage(
  senderId: string,
  senderName: string,
  receiverId: string | null,
  receiverName: string | null,
  glyphs: Glyph[],
  position: { x: number; y: number },
  tick: number,
  success: boolean
): GlyphMessage {
  const message: GlyphMessage = {
    id: `msg_${tick}_${senderId}_${Math.random().toString(36).slice(2, 6)}`,
    senderId,
    senderName,
    receiverId,
    receiverName,
    glyphs: [...glyphs],
    meaning: interpretMessage(glyphs),
    position,
    timestamp: Date.now(),
    tick,
    success,
  }

  // Aggiungi al buffer circolare
  messageBuffer.push(message)
  if (messageBuffer.length > MAX_MESSAGES) {
    messageBuffer.shift()
  }

  // Aggiorna o crea conversazione
  if (receiverId) {
    updateConversation(senderId, receiverId, message, tick)
  }

  // Notifica subscribers
  notifySubscribers({
    type: receiverId ? 'message' : 'broadcast',
    message,
  })

  return message
}

/**
 * Registra una risposta a un messaggio
 */
export function recordResponse(
  originalMessage: GlyphMessage,
  responderId: string,
  responderName: string,
  glyphs: Glyph[],
  position: { x: number; y: number },
  tick: number,
  success: boolean
): GlyphMessage {
  const response = recordMessage(
    responderId,
    responderName,
    originalMessage.senderId,
    originalMessage.senderName,
    glyphs,
    position,
    tick,
    success
  )

  // Link alla risposta
  originalMessage.response = response

  notifySubscribers({
    type: 'response',
    message: response,
    metadata: { originalMessageId: originalMessage.id },
  })

  return response
}

/**
 * Registra l'insegnamento di un glifo
 */
export function recordTeaching(
  teacherId: string,
  teacherName: string,
  studentId: string,
  studentName: string,
  glyph: Glyph,
  position: { x: number; y: number },
  tick: number
): GlyphMessage {
  const message: GlyphMessage = {
    id: `teach_${tick}_${teacherId}`,
    senderId: teacherId,
    senderName: teacherName,
    receiverId: studentId,
    receiverName: studentName,
    glyphs: [glyph],
    meaning: `Insegna: "${getSingleMeaning(glyph)}"`,
    position,
    timestamp: Date.now(),
    tick,
    success: true,
  }

  messageBuffer.push(message)
  if (messageBuffer.length > MAX_MESSAGES) {
    messageBuffer.shift()
  }

  notifySubscribers({
    type: 'teach',
    message,
    metadata: { glyphMeaning: glyph.meaning },
  })

  return message
}

/**
 * Registra la creazione di un nuovo glifo
 */
export function recordGlyphCreation(
  creatorId: string,
  creatorName: string,
  glyph: Glyph,
  position: { x: number; y: number },
  tick: number
): GlyphMessage {
  const message: GlyphMessage = {
    id: `create_${tick}_${creatorId}`,
    senderId: creatorId,
    senderName: creatorName,
    receiverId: null,
    receiverName: null,
    glyphs: [glyph],
    meaning: `Crea nuovo glifo: "${getSingleMeaning(glyph)}"`,
    position,
    timestamp: Date.now(),
    tick,
    success: true,
  }

  messageBuffer.push(message)
  if (messageBuffer.length > MAX_MESSAGES) {
    messageBuffer.shift()
  }

  notifySubscribers({
    type: 'create_glyph',
    message,
    metadata: { glyph },
  })

  return message
}

// ============================================================================
// CONVERSATIONS
// ============================================================================

function updateConversation(
  senderId: string,
  receiverId: string,
  message: GlyphMessage,
  tick: number
): void {
  // Crea ID conversazione ordinato
  const ids = [senderId, receiverId].sort()
  const convId = `conv_${ids.join('_')}`

  let conv = conversations.get(convId)

  if (!conv || (tick - (conv.endTick || conv.startTick)) > 100) {
    // Nuova conversazione (o la precedente è troppo vecchia)
    conv = {
      id: convId,
      participants: ids,
      messages: [],
      startTick: tick,
      endTick: null,
      topic: inferTopic([message]),
    }
    conversations.set(convId, conv)
  }

  conv.messages.push(message)
  conv.endTick = tick
  conv.topic = inferTopic(conv.messages)

  // Limita messaggi per conversazione
  if (conv.messages.length > 20) {
    conv.messages = conv.messages.slice(-20)
  }
}

function inferTopic(messages: GlyphMessage[]): string {
  const allGlyphs = messages.flatMap(m => m.glyphs)
  const meaningCounts = new Map<string, number>()

  allGlyphs.forEach(g => {
    meaningCounts.set(g.meaning, (meaningCounts.get(g.meaning) || 0) + 1)
  })

  // Trova il significato più frequente
  let topMeaning = 'generale'
  let topCount = 0
  meaningCounts.forEach((count, meaning) => {
    if (count > topCount && meaning !== 'greeting') {
      topCount = count
      topMeaning = meaning
    }
  })

  const topicLabels: Record<string, string> = {
    energy: "Discussione sull'energia",
    place: "Esplorazione del territorio",
    friend: "Socializzazione",
    danger: "Avvertimento di pericolo",
    joy: "Condivisione di gioia",
    sadness: "Consolazione",
    question: "Domande esistenziali",
    self: "Introspezione condivisa",
    other: "Conoscenza reciproca",
    generale: "Conversazione generale",
  }

  return topicLabels[topMeaning] || "Scambio di idee"
}

// ============================================================================
// SUBSCRIPTIONS
// ============================================================================

export function subscribeToMessages(
  callback: (event: CommunicationEvent) => void
): () => void {
  subscribers.add(callback)
  return () => subscribers.delete(callback)
}

function notifySubscribers(event: CommunicationEvent): void {
  subscribers.forEach(callback => {
    try {
      callback(event)
    } catch (e) {
      console.error('[CommunicationStream] Subscriber error:', e)
    }
  })
}

// ============================================================================
// QUERIES
// ============================================================================

export function getRecentMessages(limit: number = 20): GlyphMessage[] {
  return messageBuffer.slice(-limit)
}

export function getMessagesByAnima(animaId: string, limit: number = 10): GlyphMessage[] {
  return messageBuffer
    .filter(m => m.senderId === animaId || m.receiverId === animaId)
    .slice(-limit)
}

export function getActiveConversations(): Conversation[] {
  const now = Date.now()
  const recent = Array.from(conversations.values())
    .filter(c => c.endTick && (now - c.messages[c.messages.length - 1].timestamp) < 60000)
  return recent
}

export function getConversationBetween(id1: string, id2: string): Conversation | null {
  const ids = [id1, id2].sort()
  const convId = `conv_${ids.join('_')}`
  return conversations.get(convId) || null
}

// ============================================================================
// STATISTICS
// ============================================================================

export function getCommunicationStats(): {
  totalMessages: number
  successRate: number
  activeConversations: number
  mostActiveAnimaId: string | null
  popularTopics: string[]
} {
  const successful = messageBuffer.filter(m => m.success).length
  const successRate = messageBuffer.length > 0 ? successful / messageBuffer.length : 0

  // Conta messaggi per Anima
  const animaCounts = new Map<string, number>()
  messageBuffer.forEach(m => {
    animaCounts.set(m.senderId, (animaCounts.get(m.senderId) || 0) + 1)
  })

  let mostActiveAnimaId: string | null = null
  let maxCount = 0
  animaCounts.forEach((count, id) => {
    if (count > maxCount) {
      maxCount = count
      mostActiveAnimaId = id
    }
  })

  // Topic popolari
  const topicCounts = new Map<string, number>()
  conversations.forEach(conv => {
    topicCounts.set(conv.topic, (topicCounts.get(conv.topic) || 0) + 1)
  })
  const popularTopics = Array.from(topicCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([topic]) => topic)

  return {
    totalMessages: messageBuffer.length,
    successRate,
    activeConversations: getActiveConversations().length,
    mostActiveAnimaId,
    popularTopics,
  }
}
