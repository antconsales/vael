/**
 * VAEL - CompositionalLanguage
 *
 * Sistema di linguaggio compositivo per le Animae.
 * Permette di:
 * - Combinare glifi in sequenze (frasi)
 * - Sviluppare grammatica emergente
 * - Creare significati complessi da significati semplici
 * - Recursività: frasi dentro frasi
 *
 * ISPIRAZIONE:
 * - Principio di composizionalità di Frege
 * - Language emergence in agent simulations
 * - Prototype theory (Rosch)
 *
 * Il linguaggio NON è pre-programmato: emerge dalle interazioni!
 */

import {
  Anima as AnimaType,
  AnimaId,
  Glyph,
  GlyphMeaning,
  Vocabulary,
} from '../types'
import { generateId, clamp, randomBetween, randomChance, randomInt } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Ruolo sintattico di un glifo in una frase.
 * Emerge dall'uso, non è pre-definito!
 */
export type SyntacticRole =
  | 'subject'    // Chi fa l'azione
  | 'object'     // Su cosa/chi si fa l'azione
  | 'action'     // Cosa si fa
  | 'modifier'   // Modifica altro elemento
  | 'connector'  // Collega elementi
  | 'marker'     // Marca inizio/fine
  | 'unknown'    // Non ancora classificato

/**
 * Relazione semantica tra due glifi.
 */
export type SemanticRelation =
  | 'agent_of'     // X fa Y
  | 'patient_of'   // X subisce Y
  | 'modifier_of'  // X modifica Y
  | 'location_of'  // X è dove succede Y
  | 'cause_of'     // X causa Y
  | 'follows'      // X viene dopo Y (temporale)
  | 'opposite_of'  // X è opposto a Y
  | 'similar_to'   // X è simile a Y
  | 'part_of'      // X è parte di Y

/**
 * Un elemento in una frase: glifo + ruolo + metadati.
 */
export interface PhraseElement {
  /** ID del glifo */
  glyphId: string
  /** Significato del glifo */
  meaning: GlyphMeaning
  /** Ruolo sintattico (emergente) */
  role: SyntacticRole
  /** Posizione nella frase (0-based) */
  position: number
  /** Intensità/enfasi (0-1) */
  emphasis: number
}

/**
 * Una frase completa: sequenza ordinata di glifi.
 */
export interface Phrase {
  /** ID univoco della frase */
  id: string
  /** Elementi della frase in ordine */
  elements: PhraseElement[]
  /** Significato compositivo emergente */
  compositeMeaning: string
  /** Chi l'ha creata */
  creatorId: AnimaId
  /** Tick di creazione */
  createdAtTick: number
  /** Quante volte è stata usata/condivisa */
  usageCount: number
  /** Contesto in cui è stata creata */
  context: {
    emotion: string
    zone: string
    nearbyCount: number
  }
  /** Se è una domanda */
  isQuestion: boolean
  /** Se è stata "capita" dal ricevente */
  wasUnderstood: boolean
}

/**
 * Regola grammaticale emergente.
 * Le regole NON sono pre-definite, emergono dall'uso!
 */
export interface GrammaticalRule {
  /** ID della regola */
  id: string
  /** Pattern: sequenza di ruoli/significati */
  pattern: Array<{
    role?: SyntacticRole
    meaning?: GlyphMeaning
  }>
  /** Frequenza con cui questo pattern è stato osservato */
  frequency: number
  /** Chi ha usato per primo questo pattern */
  originatorId: AnimaId
  /** Tick di prima osservazione */
  firstObserved: number
  /** Interpretazione del pattern */
  interpretation: string
  /** Se la regola è stata ereditata da un genitore */
  inherited?: boolean
  /** Tick in cui è stata ereditata */
  inheritedAtTick?: number
  /** Catena di eredità (IDs delle Animae che l'hanno trasmessa) */
  inheritanceChain?: string[]
}

/**
 * Concetto compositivo: significato complesso costruito da significati semplici.
 */
export interface CompositeConcept {
  /** ID del concetto */
  id: string
  /** Glifi che lo compongono (in ordine) */
  components: string[] // Glyph IDs
  /** Significato emergente */
  emergentMeaning: string
  /** Relazioni tra componenti */
  relations: Array<{
    from: number // Index in components
    to: number
    relation: SemanticRelation
  }>
  /** Forza dell'associazione (0-1) */
  strength: number
  /** Quanti lo conoscono */
  knownBy: AnimaId[]
  /** Tick di creazione */
  createdAtTick: number
  /** Storia della forza nel tempo (per tracking culturale) */
  strengthHistory?: Array<{ tick: number; strength: number }>
  /** Se il concetto è stato ereditato */
  inherited?: boolean
  /** Tick in cui è stato ereditato */
  inheritedAtTick?: number
}

/**
 * Stato del sistema linguistico di un'Anima.
 */
export interface LanguageState {
  /** Frasi create */
  createdPhrases: Phrase[]
  /** Frasi ricevute/capite */
  understoodPhrases: Phrase[]
  /** Regole grammaticali apprese */
  grammarRules: GrammaticalRule[]
  /** Concetti compositivi conosciuti */
  compositeConcepts: CompositeConcept[]
  /** Associazioni ruolo per ogni glifo conosciuto */
  glyphRoles: Map<string, { role: SyntacticRole; confidence: number }[]>
  /** Statistiche */
  stats: {
    phrasesCreated: number
    phrasesUnderstood: number
    communicationSuccessRate: number
    vocabularyComplexity: number
  }
  /** Ultimo tick */
  lastTick: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato linguistico iniziale.
 */
export function createLanguageState(
  anima: AnimaType,
  tick: number
): LanguageState {
  return {
    createdPhrases: [],
    understoodPhrases: [],
    grammarRules: [],
    compositeConcepts: [],
    glyphRoles: new Map(),
    stats: {
      phrasesCreated: 0,
      phrasesUnderstood: 0,
      communicationSuccessRate: 0.5,
      vocabularyComplexity: 0,
    },
    lastTick: tick,
  }
}

/**
 * Eredita stato linguistico dai genitori.
 * CULTURA PERSISTENTE: Le regole ereditate vengono rafforzate del 10%
 * e tracciano la catena di eredità per preservare la cultura.
 */
export function inheritLanguageState(
  parentState: LanguageState,
  childAnima: AnimaType,
  tick: number,
  otherParentState?: LanguageState,
  parentId?: string
): LanguageState {
  // Eredita regole grammaticali (le più frequenti) - RAFFORZATE
  // Le regole ereditate guadagnano +10% frequenza (cultura che si rafforza)
  const inheritedRules: GrammaticalRule[] = parentState.grammarRules
    .filter(r => r.frequency > 3)
    .slice(0, 10)
    .map(r => ({
      ...r,
      // Rafforza frequenza del 10%, cap a 15
      frequency: Math.min(r.frequency * 1.1, 15),
      inherited: true,
      inheritedAtTick: tick,
      // Traccia catena di eredità
      inheritanceChain: [
        ...(r.inheritanceChain || []),
        ...(parentId ? [parentId] : []),
      ].slice(-10), // Mantieni ultimi 10 antenati
    }))

  if (otherParentState) {
    for (const rule of otherParentState.grammarRules) {
      if (rule.frequency > 3 && !inheritedRules.find(r => r.id === rule.id)) {
        inheritedRules.push({
          ...rule,
          frequency: Math.min(rule.frequency * 1.1, 15),
          inherited: true,
          inheritedAtTick: tick,
          inheritanceChain: [
            ...(rule.inheritanceChain || []),
          ].slice(-10),
        })
      }
    }
  }

  // Eredita concetti compositivi (i più forti) - CON STORIA FORZA
  const inheritedConcepts: CompositeConcept[] = parentState.compositeConcepts
    .filter(c => c.strength > 0.5)
    .slice(0, 10)
    .map(c => ({
      ...c,
      knownBy: [childAnima.id],
      inherited: true,
      inheritedAtTick: tick,
      // Mantieni e aggiorna storia della forza
      strengthHistory: [
        ...(c.strengthHistory || []),
        { tick, strength: c.strength },
      ].slice(-20), // Ultimi 20 punti
    }))

  if (otherParentState) {
    for (const concept of otherParentState.compositeConcepts) {
      if (concept.strength > 0.5 && !inheritedConcepts.find(c => c.id === concept.id)) {
        inheritedConcepts.push({
          ...concept,
          knownBy: [childAnima.id],
          inherited: true,
          inheritedAtTick: tick,
          strengthHistory: [
            ...(concept.strengthHistory || []),
            { tick, strength: concept.strength },
          ].slice(-20),
        })
      }
    }
  }

  // Eredita associazioni ruolo glifo
  const glyphRoles = new Map<string, { role: SyntacticRole; confidence: number }[]>()
  for (const [glyphId, roles] of parentState.glyphRoles) {
    // Eredita solo associazioni forti
    const strongRoles = roles.filter(r => r.confidence > 0.6)
    if (strongRoles.length > 0) {
      glyphRoles.set(glyphId, strongRoles.map(r => ({
        ...r,
        confidence: r.confidence * 0.7, // Ridotta nel figlio
      })))
    }
  }

  return {
    createdPhrases: [],
    understoodPhrases: [],
    grammarRules: inheritedRules.slice(0, 15),
    compositeConcepts: inheritedConcepts.slice(0, 15),
    glyphRoles,
    stats: {
      phrasesCreated: 0,
      phrasesUnderstood: 0,
      communicationSuccessRate: 0.5,
      vocabularyComplexity: inheritedRules.length * 0.1,
    },
    lastTick: tick,
  }
}

// ============================================================================
// GLYPH ROLE INFERENCE
// ============================================================================

/**
 * Inferisce il ruolo sintattico di un glifo basandosi sul suo significato e contesto.
 */
export function inferGlyphRole(
  meaning: GlyphMeaning,
  position: number,
  phraseLength: number,
  context?: { isSubject?: boolean; isAction?: boolean }
): SyntacticRole {
  // Regole di base (emergenti dall'uso)

  // Self/Other tendono a essere soggetti se all'inizio
  if ((meaning === 'self' || meaning === 'other') && position === 0) {
    return 'subject'
  }

  // Self/Other possono essere oggetti se non all'inizio
  if ((meaning === 'self' || meaning === 'other') && position > 0) {
    return context?.isSubject ? 'object' : 'subject'
  }

  // Emozioni tendono a essere modificatori
  if (meaning === 'joy' || meaning === 'sadness') {
    return 'modifier'
  }

  // Energy, place possono essere oggetti o location
  if (meaning === 'energy') {
    return position > 0 ? 'object' : 'subject'
  }

  if (meaning === 'place') {
    return 'modifier' // "dove"
  }

  // Danger può essere modificatore o oggetto
  if (meaning === 'danger') {
    return position === phraseLength - 1 ? 'modifier' : 'object'
  }

  // Friend può essere soggetto o oggetto
  if (meaning === 'friend') {
    return position === 0 ? 'subject' : 'object'
  }

  // Greeting e question sono marker
  if (meaning === 'greeting') {
    return position === 0 ? 'marker' : 'connector'
  }

  if (meaning === 'question') {
    return 'marker' // Marca la frase come domanda
  }

  // Abstract può essere qualsiasi cosa
  if (meaning === 'abstract') {
    return 'unknown'
  }

  return 'unknown'
}

/**
 * Aggiorna le associazioni ruolo-glifo basandosi su nuova evidenza.
 */
export function updateGlyphRoleAssociation(
  state: LanguageState,
  glyphId: string,
  observedRole: SyntacticRole,
  confidence: number
): LanguageState {
  const glyphRoles = new Map(state.glyphRoles)
  const existing = glyphRoles.get(glyphId) || []

  // Cerca ruolo esistente
  const roleIndex = existing.findIndex(r => r.role === observedRole)

  if (roleIndex >= 0) {
    // Aggiorna confidenza esistente (media mobile)
    existing[roleIndex].confidence =
      existing[roleIndex].confidence * 0.7 + confidence * 0.3
  } else {
    // Aggiungi nuovo ruolo
    existing.push({ role: observedRole, confidence })
  }

  // Ordina per confidenza e limita
  existing.sort((a, b) => b.confidence - a.confidence)
  glyphRoles.set(glyphId, existing.slice(0, 3))

  return { ...state, glyphRoles }
}

// ============================================================================
// PHRASE CREATION
// ============================================================================

/**
 * Crea una frase da una sequenza di glifi.
 */
export function createPhrase(
  state: LanguageState,
  anima: AnimaType,
  glyphs: Glyph[],
  context: Phrase['context'],
  tick: number
): { state: LanguageState; phrase: Phrase } {
  if (glyphs.length === 0) {
    throw new Error('Cannot create empty phrase')
  }

  // Costruisci elementi con ruoli inferiti
  const elements: PhraseElement[] = glyphs.map((glyph, index) => {
    // Controlla se abbiamo associazioni apprese per questo glifo
    const learnedRoles = state.glyphRoles.get(glyph.id)
    let role: SyntacticRole

    if (learnedRoles && learnedRoles.length > 0 && learnedRoles[0].confidence > 0.6) {
      // Usa ruolo appreso
      role = learnedRoles[0].role
    } else {
      // Inferisci dal significato
      role = inferGlyphRole(
        glyph.meaning,
        index,
        glyphs.length,
        { isSubject: index > 0 && glyphs[0].meaning === 'self' }
      )
    }

    return {
      glyphId: glyph.id,
      meaning: glyph.meaning,
      role,
      position: index,
      emphasis: index === 0 ? 0.8 : 0.5 + randomBetween(-0.2, 0.2),
    }
  })

  // Determina se è una domanda
  const isQuestion = elements.some(e => e.meaning === 'question')

  // Genera significato compositivo
  const compositeMeaning = generateCompositeMeaning(elements)

  const phrase: Phrase = {
    id: generateId(),
    elements,
    compositeMeaning,
    creatorId: anima.id,
    createdAtTick: tick,
    usageCount: 1,
    context,
    isQuestion,
    wasUnderstood: false,
  }

  // Aggiorna stato
  const createdPhrases = [...state.createdPhrases.slice(-49), phrase]

  // Estrai pattern grammaticale
  const pattern = extractGrammaticalPattern(elements)
  const updatedState = updateGrammarFromPhrase(
    { ...state, createdPhrases },
    phrase,
    pattern
  )

  return {
    state: {
      ...updatedState,
      stats: {
        ...updatedState.stats,
        phrasesCreated: updatedState.stats.phrasesCreated + 1,
      },
    },
    phrase,
  }
}

/**
 * Genera un significato compositivo dalla combinazione di elementi.
 */
function generateCompositeMeaning(elements: PhraseElement[]): string {
  if (elements.length === 0) return 'empty'
  if (elements.length === 1) return elements[0].meaning

  // Trova soggetto e altri elementi
  const subject = elements.find(e => e.role === 'subject')
  const object = elements.find(e => e.role === 'object')
  const modifier = elements.find(e => e.role === 'modifier')
  const marker = elements.find(e => e.role === 'marker')

  // Costruisci significato
  const parts: string[] = []

  if (marker && marker.meaning === 'question') {
    parts.push('?')
  }

  if (subject) {
    parts.push(subject.meaning)
  }

  if (object) {
    parts.push('->' + object.meaning)
  }

  if (modifier) {
    parts.push('[' + modifier.meaning + ']')
  }

  if (marker && marker.meaning === 'greeting') {
    parts.unshift('!')
  }

  return parts.join(' ') || elements.map(e => e.meaning).join('+')
}

// ============================================================================
// GRAMMAR EXTRACTION
// ============================================================================

/**
 * Estrae un pattern grammaticale da una frase.
 */
function extractGrammaticalPattern(
  elements: PhraseElement[]
): GrammaticalRule['pattern'] {
  return elements.map(e => ({
    role: e.role,
    meaning: e.meaning,
  }))
}

/**
 * Aggiorna le regole grammaticali basandosi su una nuova frase.
 */
function updateGrammarFromPhrase(
  state: LanguageState,
  phrase: Phrase,
  pattern: GrammaticalRule['pattern']
): LanguageState {
  // Cerca regola esistente con pattern simile
  const patternKey = pattern.map(p => `${p.role || '*'}:${p.meaning || '*'}`).join('|')

  const existingRuleIndex = state.grammarRules.findIndex(r => {
    const ruleKey = r.pattern.map(p => `${p.role || '*'}:${p.meaning || '*'}`).join('|')
    return ruleKey === patternKey
  })

  const grammarRules = [...state.grammarRules]

  if (existingRuleIndex >= 0) {
    // Incrementa frequenza
    grammarRules[existingRuleIndex] = {
      ...grammarRules[existingRuleIndex],
      frequency: grammarRules[existingRuleIndex].frequency + 1,
    }
  } else {
    // Crea nuova regola
    const newRule: GrammaticalRule = {
      id: generateId(),
      pattern,
      frequency: 1,
      originatorId: phrase.creatorId,
      firstObserved: phrase.createdAtTick,
      interpretation: phrase.compositeMeaning,
    }
    grammarRules.push(newRule)
  }

  // Limita numero di regole
  grammarRules.sort((a, b) => b.frequency - a.frequency)

  return {
    ...state,
    grammarRules: grammarRules.slice(0, 50),
    stats: {
      ...state.stats,
      vocabularyComplexity: Math.min(1, grammarRules.length / 30),
    },
  }
}

// ============================================================================
// PHRASE UNDERSTANDING
// ============================================================================

/**
 * Tenta di comprendere una frase ricevuta.
 * Ritorna la comprensione (0-1) e l'interpretazione.
 */
export function understandPhrase(
  state: LanguageState,
  receiverAnima: AnimaType,
  phrase: Phrase,
  tick: number
): {
  state: LanguageState
  understanding: number
  interpretation: string
  emotionalResponse: string
} {
  let understanding = 0
  const interpretations: string[] = []
  let emotionalResponse = 'neutral'

  // 1. Comprensione base: quanti glifi conosce il ricevente
  const knownGlyphs = phrase.elements.filter(e =>
    receiverAnima.vocabulary.known.some(g => g.id === e.glyphId)
  )
  const glyphUnderstanding = knownGlyphs.length / phrase.elements.length
  understanding += glyphUnderstanding * 0.4

  // 2. Comprensione grammaticale: conosce pattern simili?
  const phrasePattern = extractGrammaticalPattern(phrase.elements)
  const matchingRules = state.grammarRules.filter(rule => {
    // Confronta pattern (permetti wildcard)
    if (rule.pattern.length !== phrasePattern.length) return false
    return rule.pattern.every((p, i) => {
      const target = phrasePattern[i]
      const roleMatch = !p.role || p.role === target.role
      const meaningMatch = !p.meaning || p.meaning === target.meaning
      return roleMatch || meaningMatch
    })
  })

  if (matchingRules.length > 0) {
    // Usa interpretazione della regola più frequente
    const bestRule = matchingRules.sort((a, b) => b.frequency - a.frequency)[0]
    interpretations.push(bestRule.interpretation)
    understanding += Math.min(0.3, bestRule.frequency * 0.05)
  }

  // 3. Comprensione semantica: concetti compositivi conosciuti
  const phraseGlyphIds = phrase.elements.map(e => e.glyphId)
  for (const concept of state.compositeConcepts) {
    // Controlla sovrapposizione componenti
    const overlap = concept.components.filter(c => phraseGlyphIds.includes(c))
    if (overlap.length >= 2) {
      interpretations.push(concept.emergentMeaning)
      understanding += 0.2 * (overlap.length / concept.components.length)
    }
  }

  // 4. Risposta emotiva basata su contenuto
  for (const element of phrase.elements) {
    switch (element.meaning) {
      case 'joy':
        emotionalResponse = 'joyful'
        break
      case 'sadness':
        emotionalResponse = 'empathetic'
        break
      case 'danger':
        emotionalResponse = 'anxious'
        break
      case 'friend':
      case 'greeting':
        emotionalResponse = 'friendly'
        break
    }
  }

  // Normalizza comprensione
  understanding = clamp(understanding, 0, 1)

  // Genera interpretazione finale
  const interpretation = interpretations.length > 0
    ? interpretations.join('; ')
    : `[partially understood: ${phrase.compositeMeaning}]`

  // Aggiorna stato
  const understoodPhrases = [...state.understoodPhrases.slice(-49), {
    ...phrase,
    wasUnderstood: understanding > 0.5,
  }]

  // Aggiorna associazioni ruolo se comprensione alta
  let updatedState = { ...state, understoodPhrases }
  if (understanding > 0.6) {
    for (const element of phrase.elements) {
      updatedState = updateGlyphRoleAssociation(
        updatedState,
        element.glyphId,
        element.role,
        understanding
      )
    }
  }

  // Aggiorna grammar se pattern nuovo
  updatedState = updateGrammarFromPhrase(updatedState, phrase, phrasePattern)

  // Aggiorna statistiche
  const totalPhrases = updatedState.stats.phrasesUnderstood + 1
  const successRate =
    (updatedState.stats.communicationSuccessRate * (totalPhrases - 1) +
      (understanding > 0.5 ? 1 : 0)) / totalPhrases

  return {
    state: {
      ...updatedState,
      stats: {
        ...updatedState.stats,
        phrasesUnderstood: totalPhrases,
        communicationSuccessRate: successRate,
      },
    },
    understanding,
    interpretation,
    emotionalResponse,
  }
}

// ============================================================================
// COMPOSITE CONCEPTS
// ============================================================================

/**
 * Crea un nuovo concetto compositivo quando due glifi sono usati insieme ripetutamente.
 */
export function createCompositeConcept(
  state: LanguageState,
  glyphIds: string[],
  meanings: GlyphMeaning[],
  relation: SemanticRelation,
  creatorId: AnimaId,
  tick: number
): LanguageState {
  if (glyphIds.length < 2) return state

  // Genera significato emergente
  const emergentMeaning = generateEmergentMeaning(meanings, relation)

  // Controlla se concetto simile esiste
  const existingConcept = state.compositeConcepts.find(c =>
    c.components.length === glyphIds.length &&
    c.components.every((comp, i) => glyphIds.includes(comp))
  )

  if (existingConcept) {
    // Rafforza concetto esistente
    const compositeConcepts = state.compositeConcepts.map(c =>
      c.id === existingConcept.id
        ? {
            ...c,
            strength: Math.min(1, c.strength + 0.1),
            knownBy: c.knownBy.includes(creatorId)
              ? c.knownBy
              : [...c.knownBy, creatorId],
          }
        : c
    )
    return { ...state, compositeConcepts }
  }

  // Crea nuovo concetto
  const newConcept: CompositeConcept = {
    id: generateId(),
    components: glyphIds,
    emergentMeaning,
    relations: glyphIds.slice(0, -1).map((_, i) => ({
      from: i,
      to: i + 1,
      relation,
    })),
    strength: 0.3,
    knownBy: [creatorId],
    createdAtTick: tick,
  }

  const compositeConcepts = [...state.compositeConcepts, newConcept].slice(-30)

  return { ...state, compositeConcepts }
}

/**
 * Genera un significato emergente dalla combinazione di significati.
 */
function generateEmergentMeaning(
  meanings: GlyphMeaning[],
  relation: SemanticRelation
): string {
  if (meanings.length === 0) return 'unknown'
  if (meanings.length === 1) return meanings[0]

  // Combinazioni speciali
  const combo = meanings.slice().sort().join('+')

  const specialCombos: Record<string, string> = {
    'friend+joy': 'friendship-happiness',
    'danger+place': 'dangerous-area',
    'energy+self': 'vitality',
    'other+joy': 'shared-joy',
    'other+sadness': 'empathy',
    'friend+greeting': 'warm-welcome',
    'energy+danger': 'risky-resource',
    'self+other': 'we/us',
    'question+place': 'where?',
    'question+energy': 'need-food?',
    'question+self': 'who-am-I?',
  }

  if (specialCombos[combo]) {
    return specialCombos[combo]
  }

  // Genera basato su relazione
  switch (relation) {
    case 'agent_of':
      return `${meanings[0]}-does-${meanings[1]}`
    case 'patient_of':
      return `${meanings[1]}-affects-${meanings[0]}`
    case 'modifier_of':
      return `${meanings[0]}-${meanings[1]}`
    case 'location_of':
      return `${meanings[0]}-at-${meanings[1]}`
    case 'cause_of':
      return `${meanings[0]}-causes-${meanings[1]}`
    case 'follows':
      return `${meanings[0]}-then-${meanings[1]}`
    case 'opposite_of':
      return `${meanings[0]}-vs-${meanings[1]}`
    case 'similar_to':
      return `${meanings[0]}~${meanings[1]}`
    case 'part_of':
      return `${meanings[0]}-in-${meanings[1]}`
    default:
      return meanings.join('+')
  }
}

// ============================================================================
// PHRASE GENERATION (Produzione linguistica)
// ============================================================================

/**
 * Genera una frase per esprimere un'intenzione comunicativa.
 */
export function generatePhrase(
  state: LanguageState,
  anima: AnimaType,
  intention: {
    type: 'greet' | 'express_emotion' | 'ask' | 'warn' | 'share' | 'describe'
    target?: AnimaId
    emotion?: string
    about?: GlyphMeaning
  },
  tick: number
): { state: LanguageState; phrase: Phrase | null } {
  const vocabulary = anima.vocabulary
  if (vocabulary.known.length === 0) {
    return { state, phrase: null }
  }

  const selectedGlyphs: Glyph[] = []

  // Seleziona glifi in base all'intenzione
  switch (intention.type) {
    case 'greet': {
      // Cerca glifo greeting
      const greeting = vocabulary.known.find(g => g.meaning === 'greeting')
      if (greeting) selectedGlyphs.push(greeting)

      // Aggiungi self o other
      const self = vocabulary.known.find(g => g.meaning === 'self')
      const other = vocabulary.known.find(g => g.meaning === 'other')
      if (self) selectedGlyphs.push(self)
      if (other) selectedGlyphs.push(other)
      break
    }

    case 'express_emotion': {
      // Glifo self + emozione
      const self = vocabulary.known.find(g => g.meaning === 'self')
      if (self) selectedGlyphs.push(self)

      // Trova glifo per l'emozione
      const emotionMeaning = intention.emotion === 'joyful' ? 'joy' : 'sadness'
      const emotion = vocabulary.known.find(g => g.meaning === emotionMeaning)
      if (emotion) selectedGlyphs.push(emotion)
      break
    }

    case 'ask': {
      // Glifo question + about
      const question = vocabulary.known.find(g => g.meaning === 'question')
      if (question) selectedGlyphs.push(question)

      if (intention.about) {
        const about = vocabulary.known.find(g => g.meaning === intention.about)
        if (about) selectedGlyphs.push(about)
      }
      break
    }

    case 'warn': {
      // Glifo danger + contesto
      const danger = vocabulary.known.find(g => g.meaning === 'danger')
      if (danger) selectedGlyphs.push(danger)

      const place = vocabulary.known.find(g => g.meaning === 'place')
      if (place) selectedGlyphs.push(place)
      break
    }

    case 'share': {
      // Self + energy/friend
      const self = vocabulary.known.find(g => g.meaning === 'self')
      if (self) selectedGlyphs.push(self)

      const toShare = vocabulary.known.find(g =>
        g.meaning === 'energy' || g.meaning === 'friend'
      )
      if (toShare) selectedGlyphs.push(toShare)
      break
    }

    case 'describe': {
      // Descrivi qualcosa
      if (intention.about) {
        const about = vocabulary.known.find(g => g.meaning === intention.about)
        if (about) selectedGlyphs.push(about)
      }
      // Aggiungi modificatore casuale
      const modifier = vocabulary.known.find(g =>
        g.meaning === 'joy' || g.meaning === 'danger'
      )
      if (modifier && randomChance(0.5)) selectedGlyphs.push(modifier)
      break
    }
  }

  // Se non abbiamo abbastanza glifi, usa quelli disponibili
  if (selectedGlyphs.length === 0 && vocabulary.known.length > 0) {
    selectedGlyphs.push(vocabulary.known[randomInt(0, vocabulary.known.length - 1)])
  }

  // Limita lunghezza frase
  const phraseGlyphs = selectedGlyphs.slice(0, 4)

  if (phraseGlyphs.length === 0) {
    return { state, phrase: null }
  }

  // Crea la frase
  const context: Phrase['context'] = {
    emotion: anima.emotion,
    zone: 'nexus', // Default
    nearbyCount: 0,
  }

  return createPhrase(state, anima, phraseGlyphs, context, tick)
}

// ============================================================================
// LANGUAGE COMPLEXITY METRICS
// ============================================================================

/**
 * Calcola la complessità linguistica di un'Anima.
 */
export function calculateLanguageComplexity(state: LanguageState): {
  grammaticalComplexity: number
  vocabularyUsage: number
  compositionalDepth: number
  communicationSuccess: number
  total: number
} {
  // Complessità grammaticale: quante regole diverse usa
  const grammaticalComplexity = Math.min(1, state.grammarRules.length / 20)

  // Uso vocabolario: varietà di glifi nelle frasi
  const usedGlyphs = new Set<string>()
  for (const phrase of state.createdPhrases) {
    for (const element of phrase.elements) {
      usedGlyphs.add(element.glyphId)
    }
  }
  const vocabularyUsage = Math.min(1, usedGlyphs.size / 30)

  // Profondità compositiva: concetti compositivi creati
  const compositionalDepth = Math.min(1, state.compositeConcepts.length / 15)

  // Successo comunicativo
  const communicationSuccess = state.stats.communicationSuccessRate

  // Media pesata
  const total = (
    grammaticalComplexity * 0.25 +
    vocabularyUsage * 0.25 +
    compositionalDepth * 0.25 +
    communicationSuccess * 0.25
  )

  return {
    grammaticalComplexity,
    vocabularyUsage,
    compositionalDepth,
    communicationSuccess,
    total,
  }
}

// ============================================================================
// COMMUNICATION HELPERS
// ============================================================================

/**
 * Facilita lo scambio di frasi tra due Animae.
 */
export function exchangePhrases(
  speakerState: LanguageState,
  listenerState: LanguageState,
  speaker: AnimaType,
  listener: AnimaType,
  phrase: Phrase,
  tick: number
): {
  speakerState: LanguageState
  listenerState: LanguageState
  understanding: number
  interpretation: string
} {
  // Listener prova a capire
  const result = understandPhrase(listenerState, listener, phrase, tick)

  // Se comprensione alta, speaker riceve feedback positivo
  const updatedSpeakerState = { ...speakerState }
  if (result.understanding > 0.5) {
    // Incrementa usage count della frase
    updatedSpeakerState.createdPhrases = updatedSpeakerState.createdPhrases.map(p =>
      p.id === phrase.id
        ? { ...p, usageCount: p.usageCount + 1, wasUnderstood: true }
        : p
    )

    // Se usata spesso e capita, potrebbe diventare concetto compositivo
    const matchingPhrase = updatedSpeakerState.createdPhrases.find(p => p.id === phrase.id)
    if (matchingPhrase && matchingPhrase.usageCount >= 3) {
      // Crea concetto compositivo
      const glyphIds = phrase.elements.map(e => e.glyphId)
      const meanings = phrase.elements.map(e => e.meaning)

      // Determina relazione più probabile
      let relation: SemanticRelation = 'similar_to'
      if (phrase.elements.length >= 2) {
        const hasSubject = phrase.elements.some(e => e.role === 'subject')
        const hasObject = phrase.elements.some(e => e.role === 'object')
        if (hasSubject && hasObject) {
          relation = 'agent_of'
        } else if (phrase.elements.some(e => e.role === 'modifier')) {
          relation = 'modifier_of'
        }
      }

      const conceptState = createCompositeConcept(
        updatedSpeakerState,
        glyphIds,
        meanings,
        relation,
        speaker.id,
        tick
      )
      Object.assign(updatedSpeakerState, conceptState)
    }
  }

  return {
    speakerState: updatedSpeakerState,
    listenerState: result.state,
    understanding: result.understanding,
    interpretation: result.interpretation,
  }
}
