/**
 * VAEL - DreamConsolidation
 *
 * Sistema di consolidamento delle memorie durante il sonno.
 * Quando un'Anima dorme/sogna:
 * - Le memorie episodiche vengono fuse in memorie semantiche
 * - I pattern vengono estratti dall'esperienza
 * - L'apprendimento viene generalizzato
 * - Nuove connessioni emergono tra concetti distanti
 *
 * ISPIRAZIONE:
 * - Teoria del consolidamento della memoria (sleep spindles, slow-wave sleep)
 * - Memory replay in hippocampus
 * - Creative problem solving in dreams
 *
 * Il sonno NON è tempo perso: è quando l'intelligenza si COSTRUISCE!
 */

import {
  Anima as AnimaType,
  AnimaId,
  Memory,
  MemoryType,
  Bond,
  Personality,
  GlyphMeaning,
  Brain,
} from '../types'
import { generateId, clamp, randomBetween, randomChance, randomInt } from './utils'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Fase del sonno - ogni fase ha funzioni diverse.
 */
export type SleepPhase =
  | 'light'      // Sonno leggero - transizione
  | 'deep'       // Sonno profondo - consolidamento memorie
  | 'rem'        // REM - sogni creativi, integrazione emotiva
  | 'awake'      // Sveglio

/**
 * Una memoria semantica: conoscenza generale estratta da episodi.
 */
export interface SemanticMemory {
  /** ID univoco */
  id: string
  /** Tipo di conoscenza */
  type: 'fact' | 'rule' | 'association' | 'pattern' | 'skill'
  /** Contenuto della conoscenza */
  content: {
    /** Chiave/concetto principale */
    key: string
    /** Valore/regola */
    value: string
    /** Confidenza (0-1) */
    confidence: number
    /** Esempi da cui deriva (memory IDs) */
    sourceMemories: string[]
  }
  /** Quante volte è stata rinforzata */
  reinforcementCount: number
  /** Tick di creazione */
  createdAtTick: number
  /** Ultimo tick di accesso */
  lastAccessTick: number
}

/**
 * Un sogno: sequenza di memorie riattivate e trasformate.
 */
export interface Dream {
  /** ID univoco */
  id: string
  /** Memorie coinvolte */
  involvedMemories: string[] // Memory IDs
  /** "Narrazione" del sogno (emergente) */
  narrative: string
  /** Emozione dominante */
  dominantEmotion: string
  /** Intensità del sogno (0-1) */
  vividness: number
  /** Se il sogno ha prodotto un insight */
  producedInsight: boolean
  /** Insight generato (se presente) */
  insight?: {
    type: 'connection' | 'solution' | 'prediction' | 'creative'
    description: string
    relatedConcepts: string[]
  }
  /** Tick di inizio */
  startTick: number
  /** Durata (ticks) */
  duration: number
}

/**
 * Stato del sistema di consolidamento.
 */
export interface DreamState {
  /** Fase attuale del sonno */
  sleepPhase: SleepPhase
  /** Tick in cui è iniziato il sonno */
  sleepStartTick: number | null
  /** Durata totale del sonno attuale */
  sleepDuration: number
  /** Memorie semantiche consolidate */
  semanticMemories: SemanticMemory[]
  /** Sogni recenti */
  recentDreams: Dream[]
  /** Sogno attuale (se in REM) */
  currentDream: Dream | null
  /** Buffer di memorie da processare */
  memoryBuffer: Memory[]
  /** Statistiche consolidamento */
  stats: {
    totalConsolidations: number
    totalDreams: number
    insightsGenerated: number
    memoriesProcessed: number
  }
  /** Qualità del sonno (0-1, influenza efficacia) */
  sleepQuality: number
  /** Ultimo tick */
  lastTick: number
}

/**
 * Pattern estratto dalle memorie.
 */
export interface ExtractedPattern {
  /** Tipo di pattern */
  type: 'temporal' | 'causal' | 'spatial' | 'social' | 'emotional'
  /** Antecedente (cosa precede) */
  antecedent: Partial<Memory>
  /** Conseguente (cosa segue) */
  consequent: Partial<Memory>
  /** Forza dell'associazione (0-1) */
  strength: number
  /** Quanti esempi supportano il pattern */
  supportCount: number
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Crea stato di consolidamento iniziale.
 */
export function createDreamState(
  anima: AnimaType,
  tick: number
): DreamState {
  return {
    sleepPhase: 'awake',
    sleepStartTick: null,
    sleepDuration: 0,
    semanticMemories: [],
    recentDreams: [],
    currentDream: null,
    memoryBuffer: [...anima.memories.slice(-10)], // Ultime memorie
    stats: {
      totalConsolidations: 0,
      totalDreams: 0,
      insightsGenerated: 0,
      memoriesProcessed: 0,
    },
    sleepQuality: 0.7,
    lastTick: tick,
  }
}

/**
 * Eredita stato di consolidamento dai genitori.
 */
export function inheritDreamState(
  parentState: DreamState,
  childAnima: AnimaType,
  tick: number,
  otherParentState?: DreamState
): DreamState {
  // Eredita memorie semantiche (conoscenza "innata")
  const inheritedSemantic = parentState.semanticMemories
    .filter(m => m.reinforcementCount > 3) // Solo quelle ben rinforzate
    .slice(0, 10)
    .map(m => ({
      ...m,
      id: generateId(), // Nuovo ID
      content: {
        ...m.content,
        confidence: m.content.confidence * 0.7, // Ridotta nel figlio
        sourceMemories: [], // Non eredita i source
      },
      reinforcementCount: 1,
      createdAtTick: tick,
    }))

  if (otherParentState) {
    for (const mem of otherParentState.semanticMemories) {
      if (mem.reinforcementCount > 3 && randomChance(0.5)) {
        inheritedSemantic.push({
          ...mem,
          id: generateId(),
          content: {
            ...mem.content,
            confidence: mem.content.confidence * 0.6,
            sourceMemories: [],
          },
          reinforcementCount: 1,
          createdAtTick: tick,
        })
      }
    }
  }

  return {
    sleepPhase: 'awake',
    sleepStartTick: null,
    sleepDuration: 0,
    semanticMemories: inheritedSemantic.slice(0, 15),
    recentDreams: [],
    currentDream: null,
    memoryBuffer: [],
    stats: {
      totalConsolidations: 0,
      totalDreams: 0,
      insightsGenerated: 0,
      memoriesProcessed: 0,
    },
    sleepQuality: 0.6 + randomBetween(0, 0.3), // Varia tra individui
    lastTick: tick,
  }
}

// ============================================================================
// SLEEP CYCLE MANAGEMENT
// ============================================================================

/**
 * Inizia il ciclo del sonno.
 */
export function enterSleep(
  state: DreamState,
  anima: AnimaType,
  tick: number
): DreamState {
  // Raccogli memorie recenti da processare
  const memoryBuffer = [...anima.memories.slice(-20)]

  return {
    ...state,
    sleepPhase: 'light',
    sleepStartTick: tick,
    sleepDuration: 0,
    memoryBuffer,
    lastTick: tick,
  }
}

/**
 * Termina il ciclo del sonno.
 */
export function exitSleep(state: DreamState, tick: number): DreamState {
  return {
    ...state,
    sleepPhase: 'awake',
    sleepStartTick: null,
    sleepDuration: 0,
    currentDream: null,
    memoryBuffer: [],
    lastTick: tick,
  }
}

/**
 * Avanza la fase del sonno (ciclo naturale).
 */
export function advanceSleepPhase(
  state: DreamState,
  tick: number
): DreamState {
  if (state.sleepPhase === 'awake') return state

  const duration = state.sleepDuration + 1

  // Ciclo sonno: light → deep → rem → light → ...
  // Ogni ciclo dura circa 100 ticks

  let newPhase = state.sleepPhase
  const cyclePosition = duration % 100

  if (cyclePosition < 20) {
    newPhase = 'light'
  } else if (cyclePosition < 60) {
    newPhase = 'deep'
  } else {
    newPhase = 'rem'
  }

  return {
    ...state,
    sleepPhase: newPhase,
    sleepDuration: duration,
    lastTick: tick,
  }
}

// ============================================================================
// MEMORY CONSOLIDATION
// ============================================================================

/**
 * Processa le memorie durante il sonno profondo.
 * Estrae pattern e crea memorie semantiche.
 */
export function consolidateMemories(
  state: DreamState,
  anima: AnimaType,
  tick: number
): DreamState {
  if (state.sleepPhase !== 'deep' || state.memoryBuffer.length < 2) {
    return state
  }

  // Estrai pattern dalle memorie
  const patterns = extractPatterns(state.memoryBuffer)

  // Crea/rafforza memorie semantiche dai pattern
  let semanticMemories = [...state.semanticMemories]

  for (const pattern of patterns) {
    const semanticMem = patternToSemantic(pattern, state.memoryBuffer, tick)

    // Cerca memoria semantica esistente simile
    const existingIndex = semanticMemories.findIndex(m =>
      m.content.key === semanticMem.content.key &&
      m.type === semanticMem.type
    )

    if (existingIndex >= 0) {
      // Rafforza esistente
      semanticMemories[existingIndex] = {
        ...semanticMemories[existingIndex],
        reinforcementCount: semanticMemories[existingIndex].reinforcementCount + 1,
        content: {
          ...semanticMemories[existingIndex].content,
          confidence: Math.min(0.95,
            semanticMemories[existingIndex].content.confidence + 0.1
          ),
          sourceMemories: [
            ...semanticMemories[existingIndex].content.sourceMemories,
            ...semanticMem.content.sourceMemories,
          ].slice(-10),
        },
        lastAccessTick: tick,
      }
    } else {
      // Aggiungi nuova
      semanticMemories.push(semanticMem)
    }
  }

  // Limita numero di memorie semantiche
  semanticMemories = semanticMemories
    .sort((a, b) => b.reinforcementCount - a.reinforcementCount)
    .slice(0, 50)

  // Svuota parte del buffer (processate)
  const remainingBuffer = state.memoryBuffer.slice(Math.floor(state.memoryBuffer.length / 2))

  return {
    ...state,
    semanticMemories,
    memoryBuffer: remainingBuffer,
    stats: {
      ...state.stats,
      totalConsolidations: state.stats.totalConsolidations + patterns.length,
      memoriesProcessed: state.stats.memoriesProcessed + state.memoryBuffer.length,
    },
    lastTick: tick,
  }
}

/**
 * Estrae pattern dalle memorie episodiche.
 */
function extractPatterns(memories: Memory[]): ExtractedPattern[] {
  const patterns: ExtractedPattern[] = []

  // Pattern temporali: cosa succede dopo cosa
  for (let i = 0; i < memories.length - 1; i++) {
    const current = memories[i]
    const next = memories[i + 1]

    // Solo se consecutivi (entro 50 ticks)
    if (next.tick - current.tick < 50) {
      patterns.push({
        type: 'temporal',
        antecedent: { type: current.type },
        consequent: { type: next.type },
        strength: 0.5 + (current.intensity + next.intensity) / 4,
        supportCount: 1,
      })
    }
  }

  // Pattern emotivi: correlazione tipo-emozione
  const typeEmotionPairs = new Map<string, number>()
  for (const mem of memories) {
    const key = `${mem.type}:${mem.intensity > 0.5 ? 'intense' : 'mild'}`
    typeEmotionPairs.set(key, (typeEmotionPairs.get(key) || 0) + 1)
  }

  for (const [key, count] of typeEmotionPairs) {
    if (count >= 2) {
      const [type, intensity] = key.split(':')
      patterns.push({
        type: 'emotional',
        antecedent: { type: type as MemoryType },
        consequent: { intensity: intensity === 'intense' ? 0.8 : 0.3 },
        strength: count / memories.length,
        supportCount: count,
      })
    }
  }

  // Pattern sociali: chi appare spesso nelle memorie
  const entityFrequency = new Map<string, number>()
  for (const mem of memories) {
    if (mem.data.targetId) {
      const id = mem.data.targetId as string
      entityFrequency.set(id, (entityFrequency.get(id) || 0) + 1)
    }
    if (mem.data.parentId) {
      const id = mem.data.parentId as string
      entityFrequency.set(id, (entityFrequency.get(id) || 0) + 1)
    }
  }

  for (const [entityId, count] of entityFrequency) {
    if (count >= 2) {
      patterns.push({
        type: 'social',
        antecedent: { data: { targetId: entityId } },
        consequent: {},
        strength: count / memories.length,
        supportCount: count,
      })
    }
  }

  return patterns
}

/**
 * Converte un pattern in memoria semantica.
 */
function patternToSemantic(
  pattern: ExtractedPattern,
  sourceMemories: Memory[],
  tick: number
): SemanticMemory {
  let type: SemanticMemory['type'] = 'association'
  let key = ''
  let value = ''

  switch (pattern.type) {
    case 'temporal':
      type = 'rule'
      key = `after:${pattern.antecedent.type}`
      value = `often:${pattern.consequent.type}`
      break

    case 'emotional':
      type = 'association'
      key = `emotion:${pattern.antecedent.type}`
      value = `intensity:${pattern.consequent.intensity}`
      break

    case 'social':
      type = 'fact'
      key = `frequent_entity:${(pattern.antecedent.data as Record<string, unknown>)?.targetId}`
      value = `importance:${pattern.strength}`
      break

    case 'causal':
      type = 'rule'
      key = `cause:${pattern.antecedent.type}`
      value = `effect:${pattern.consequent.type}`
      break

    case 'spatial':
      type = 'pattern'
      key = 'location_pattern'
      value = JSON.stringify(pattern)
      break
  }

  return {
    id: generateId(),
    type,
    content: {
      key,
      value,
      confidence: pattern.strength,
      sourceMemories: sourceMemories.map(m => m.id),
    },
    reinforcementCount: pattern.supportCount,
    createdAtTick: tick,
    lastAccessTick: tick,
  }
}

// ============================================================================
// DREAMING (REM)
// ============================================================================

/**
 * Genera un sogno durante la fase REM.
 */
export function generateDream(
  state: DreamState,
  anima: AnimaType,
  tick: number
): DreamState {
  if (state.sleepPhase !== 'rem') {
    return state
  }

  // Se c'è già un sogno in corso, continua
  if (state.currentDream) {
    return continueDream(state, anima, tick)
  }

  // Seleziona memorie per il sogno (combinazione casuale ma pesata per intensità)
  const memoryPool = [...anima.memories.slice(-30), ...state.memoryBuffer]
  if (memoryPool.length < 2) return state

  // Seleziona memorie (bias verso quelle intense)
  const selectedMemories: Memory[] = []
  const dreamLength = randomInt(2, 5)

  for (let i = 0; i < dreamLength && memoryPool.length > 0; i++) {
    // Seleziona pesato per intensità
    const weights = memoryPool.map(m => m.intensity + 0.1)
    const totalWeight = weights.reduce((a, b) => a + b, 0)
    let random = Math.random() * totalWeight

    for (let j = 0; j < memoryPool.length; j++) {
      random -= weights[j]
      if (random <= 0) {
        selectedMemories.push(memoryPool[j])
        memoryPool.splice(j, 1)
        break
      }
    }
  }

  // Genera narrazione del sogno
  const narrative = generateDreamNarrative(selectedMemories, anima)

  // Determina emozione dominante
  const emotions = selectedMemories.map(m => m.type)
  const dominantEmotion = getMostFrequent(emotions.map(e =>
    e === 'bond_formed' ? 'joy' :
    e === 'witnessed_death' ? 'sadness' :
    e === 'near_death' ? 'fear' :
    e === 'discovery' ? 'curiosity' :
    e === 'creation' ? 'creativity' :
    'neutral'
  ))

  // Possibilità di insight creativo
  const producedInsight = randomChance(0.2 + state.sleepQuality * 0.2)
  let insight: Dream['insight'] | undefined

  if (producedInsight) {
    insight = generateInsight(selectedMemories, state.semanticMemories, anima)
  }

  const dream: Dream = {
    id: generateId(),
    involvedMemories: selectedMemories.map(m => m.id),
    narrative,
    dominantEmotion,
    vividness: randomBetween(0.3, 1) * state.sleepQuality,
    producedInsight,
    insight,
    startTick: tick,
    duration: 0,
  }

  return {
    ...state,
    currentDream: dream,
    lastTick: tick,
  }
}

/**
 * Continua il sogno in corso.
 */
function continueDream(
  state: DreamState,
  anima: AnimaType,
  tick: number
): DreamState {
  if (!state.currentDream) return state

  const dream = {
    ...state.currentDream,
    duration: state.currentDream.duration + 1,
  }

  // Sogno finisce dopo ~20 ticks
  if (dream.duration >= 20) {
    // Salva il sogno completato
    const recentDreams = [...state.recentDreams.slice(-9), dream]

    return {
      ...state,
      currentDream: null,
      recentDreams,
      stats: {
        ...state.stats,
        totalDreams: state.stats.totalDreams + 1,
        insightsGenerated: state.stats.insightsGenerated + (dream.producedInsight ? 1 : 0),
      },
      lastTick: tick,
    }
  }

  return {
    ...state,
    currentDream: dream,
    lastTick: tick,
  }
}

/**
 * Genera una narrazione del sogno.
 */
function generateDreamNarrative(memories: Memory[], anima: AnimaType): string {
  const parts: string[] = []

  for (const mem of memories) {
    switch (mem.type) {
      case 'birth':
        parts.push('nascita nella luce')
        break
      case 'encounter':
        parts.push(`incontro con ${(mem.data.targetName as string) || 'un\'ombra'}`)
        break
      case 'bond_formed':
        parts.push('connessione profonda')
        break
      case 'bond_broken':
        parts.push('distacco')
        break
      case 'discovery':
        parts.push('un luogo nuovo')
        break
      case 'near_death':
        parts.push('il vuoto')
        break
      case 'witnessed_death':
        parts.push('trascendenza di un altro')
        break
      case 'creation':
        parts.push('creazione')
        break
      case 'received_gift':
        parts.push('dono di luce')
        break
      case 'dream':
        parts.push('un sogno dentro il sogno')
        break
    }
  }

  // Connetti le parti in modo "onirico"
  const connectors = [' poi ', ' mentre ', ' e improvvisamente ', ' nel frattempo ', ' dove ']
  let narrative = parts[0] || 'silenzio'

  for (let i = 1; i < parts.length; i++) {
    narrative += connectors[randomInt(0, connectors.length - 1)] + parts[i]
  }

  return narrative
}

/**
 * Genera un insight creativo dal sogno.
 */
function generateInsight(
  dreamMemories: Memory[],
  semanticMemories: SemanticMemory[],
  anima: AnimaType
): NonNullable<Dream['insight']> {
  // Tipi di insight possibili
  type InsightType = 'connection' | 'solution' | 'prediction' | 'creative'
  const insightTypes: InsightType[] = ['connection', 'solution', 'prediction', 'creative']
  const type = insightTypes[randomInt(0, insightTypes.length - 1)]

  const relatedConcepts: string[] = []
  for (const mem of dreamMemories) {
    relatedConcepts.push(mem.type)
    if (mem.data.targetName) relatedConcepts.push(String(mem.data.targetName))
  }

  let description = ''

  switch (type) {
    case 'connection':
      // Trova connessione tra concetti distanti
      if (dreamMemories.length >= 2) {
        description = `${dreamMemories[0].type} è collegato a ${dreamMemories[dreamMemories.length - 1].type}`
      } else {
        description = 'tutto è connesso'
      }
      break

    case 'solution':
      // "Soluzione" a un problema (simulato)
      if (anima.energy < 50) {
        description = 'ho capito come trovare energia'
      } else if (anima.relationships.length < 2) {
        description = 'ho capito come fare amicizia'
      } else {
        description = 'ho trovato una via'
      }
      break

    case 'prediction':
      // Predizione basata su pattern
      const temporalPatterns = semanticMemories.filter(m => m.type === 'rule')
      if (temporalPatterns.length > 0) {
        const pattern = temporalPatterns[randomInt(0, temporalPatterns.length - 1)]
        description = `dopo ${pattern.content.key.split(':')[1] || 'X'} verrà ${pattern.content.value.split(':')[1] || 'Y'}`
      } else {
        description = 'qualcosa sta per accadere'
      }
      break

    case 'creative':
      // Combinazione creativa
      if (dreamMemories.length >= 2) {
        const concepts = dreamMemories.map(m => m.type)
        description = `e se ${concepts[0]} e ${concepts[1]} fossero uniti?`
      } else {
        description = 'una nuova forma'
      }
      break
  }

  return {
    type,
    description,
    relatedConcepts: relatedConcepts.slice(0, 5),
  }
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Trova l'elemento più frequente in un array.
 */
function getMostFrequent<T>(arr: T[]): T {
  const freq = new Map<T, number>()
  for (const item of arr) {
    freq.set(item, (freq.get(item) || 0) + 1)
  }
  let maxItem = arr[0]
  let maxCount = 0
  for (const [item, count] of freq) {
    if (count > maxCount) {
      maxCount = count
      maxItem = item
    }
  }
  return maxItem
}

// ============================================================================
// MEMORY ACCESS & RECALL
// ============================================================================

/**
 * Accede a una memoria semantica (e la rinforza).
 */
export function accessSemanticMemory(
  state: DreamState,
  key: string,
  tick: number
): { state: DreamState; memory: SemanticMemory | null } {
  const memoryIndex = state.semanticMemories.findIndex(m =>
    m.content.key === key || m.content.key.includes(key)
  )

  if (memoryIndex < 0) {
    return { state, memory: null }
  }

  // Aggiorna accesso
  const semanticMemories = [...state.semanticMemories]
  semanticMemories[memoryIndex] = {
    ...semanticMemories[memoryIndex],
    lastAccessTick: tick,
    reinforcementCount: semanticMemories[memoryIndex].reinforcementCount + 1,
  }

  return {
    state: { ...state, semanticMemories },
    memory: semanticMemories[memoryIndex],
  }
}

/**
 * Cerca memorie semantiche rilevanti per un contesto.
 */
export function recallRelevantMemories(
  state: DreamState,
  context: {
    memoryType?: MemoryType
    entityId?: string
    keyword?: string
  }
): SemanticMemory[] {
  return state.semanticMemories.filter(m => {
    if (context.memoryType && !m.content.key.includes(context.memoryType)) {
      return false
    }
    if (context.entityId && !m.content.key.includes(context.entityId)) {
      return false
    }
    if (context.keyword &&
        !m.content.key.includes(context.keyword) &&
        !m.content.value.includes(context.keyword)) {
      return false
    }
    return true
  })
}

// ============================================================================
// BEHAVIORAL MODIFIERS
// ============================================================================

/**
 * Ottiene modificatori comportamentali dalle memorie semantiche.
 */
export function getDreamModifiers(state: DreamState): {
  socialBonus: number
  cautionBonus: number
  explorationBonus: number
  creativityBonus: number
  restBonus: number
} {
  let socialBonus = 0
  let cautionBonus = 0
  let explorationBonus = 0
  let creativityBonus = 0
  let restBonus = 0

  // Basato su memorie semantiche
  for (const mem of state.semanticMemories) {
    if (mem.content.key.includes('bond') || mem.content.key.includes('social')) {
      socialBonus += 0.1 * mem.content.confidence
    }
    if (mem.content.key.includes('danger') || mem.content.key.includes('death')) {
      cautionBonus += 0.15 * mem.content.confidence
    }
    if (mem.content.key.includes('discovery') || mem.content.key.includes('location')) {
      explorationBonus += 0.1 * mem.content.confidence
    }
    if (mem.content.key.includes('creation')) {
      creativityBonus += 0.1 * mem.content.confidence
    }
  }

  // Basato su sogni recenti con insight
  for (const dream of state.recentDreams) {
    if (dream.insight) {
      switch (dream.insight.type) {
        case 'connection':
          socialBonus += 0.1
          break
        case 'solution':
          explorationBonus += 0.15
          break
        case 'creative':
          creativityBonus += 0.15
          break
        case 'prediction':
          cautionBonus += 0.1
          break
      }
    }
  }

  // Se ha dormito poco, bonus a riposo
  if (state.sleepDuration < 50 && state.sleepPhase === 'awake') {
    restBonus += 0.2
  }

  return {
    socialBonus: clamp(socialBonus, 0, 0.5),
    cautionBonus: clamp(cautionBonus, 0, 0.5),
    explorationBonus: clamp(explorationBonus, 0, 0.5),
    creativityBonus: clamp(creativityBonus, 0, 0.5),
    restBonus: clamp(restBonus, 0, 0.5),
  }
}

// ============================================================================
// TICK PROCESSING
// ============================================================================

/**
 * Processa un tick del sistema di consolidamento.
 */
export function processDreamTick(
  state: DreamState,
  anima: AnimaType,
  tick: number
): DreamState {
  // Se sveglio, non fare niente
  if (state.sleepPhase === 'awake') {
    return state
  }

  // Avanza fase sonno
  let updated = advanceSleepPhase(state, tick)

  // Processa in base alla fase
  switch (updated.sleepPhase) {
    case 'light':
      // Transizione - aggiungi nuove memorie al buffer
      if (anima.memories.length > 0) {
        const newMem = anima.memories[anima.memories.length - 1]
        if (!updated.memoryBuffer.find(m => m.id === newMem.id)) {
          updated = {
            ...updated,
            memoryBuffer: [...updated.memoryBuffer.slice(-29), newMem],
          }
        }
      }
      break

    case 'deep':
      // Consolidamento memorie
      updated = consolidateMemories(updated, anima, tick)
      break

    case 'rem':
      // Generazione sogni
      updated = generateDream(updated, anima, tick)
      break
  }

  return updated
}

/**
 * Crea una memoria del sogno appena fatto (da aggiungere alle memorie dell'Anima).
 */
export function createDreamMemory(dream: Dream, tick: number): Memory {
  return {
    id: generateId(),
    tick,
    type: 'dream',
    data: {
      narrative: dream.narrative,
      emotion: dream.dominantEmotion,
      vividness: dream.vividness,
      hadInsight: dream.producedInsight,
      insightType: dream.insight?.type,
      insightDescription: dream.insight?.description,
    },
    intensity: dream.vividness,
  }
}
