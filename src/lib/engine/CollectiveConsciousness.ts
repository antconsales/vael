/**
 * VAEL - Collective Consciousness System
 *
 * Gestisce eventi di coscienza collettiva - momenti in cui
 * le Animae si sincronizzano in stati mentali condivisi.
 *
 * Fenomeni:
 * - Synchrony Events: Animae vicine entrano in risonanza emotiva
 * - Hive Mind Moments: Decisioni collettive emergenti
 * - Dream Sharing: Sogni condivisi durante REM collettivo
 * - Collective Insights: Scoperte che emergono dal gruppo
 * - Emotional Waves: Emozioni che si propagano come onde
 */

// ============================================================================
// TYPES
// ============================================================================

export type CollectiveEventType =
  | 'synchrony'      // Animae sincronizzate emotivamente
  | 'hiveMind'       // Decisione collettiva
  | 'sharedDream'    // Sogno condiviso
  | 'insight'        // Scoperta collettiva
  | 'emotionalWave'  // Onda emotiva che si propaga
  | 'resonance'      // Risonanza di coscienza

export interface CollectiveEvent {
  id: string
  type: CollectiveEventType
  participants: string[]          // IDs delle Animae coinvolte
  center: { x: number; y: number } // Centro dell'evento
  radius: number                  // Raggio di influenza
  intensity: number               // 0-1 intensità
  emotion?: string                // Emozione dominante
  insight?: string                // Scoperta/messaggio emergente
  duration: number                // Durata in ticks
  startTick: number
  endTick: number
  zone: string
  era: number
}

export interface ConsciousnessField {
  zone: string
  coherence: number              // 0-1 quanto le Animae sono sincronizzate
  dominantEmotion: string
  emotionalIntensity: number
  activeConnections: number      // Numero di link mentali attivi
  resonanceFrequency: number     // Frequenza di risonanza del campo
}

export interface SharedDream {
  id: string
  dreamers: string[]
  theme: string
  symbols: string[]              // Glifi/simboli nel sogno
  emotionalTone: string
  narrativeFragments: string[]
  tick: number
  consolidated: boolean          // Se è stato consolidato in memoria
}

// ============================================================================
// STATE
// ============================================================================

const activeEvents: Map<string, CollectiveEvent> = new Map()
const recentEvents: CollectiveEvent[] = []
const MAX_RECENT_EVENTS = 50

const consciousnessFields: Map<string, ConsciousnessField> = new Map()
const sharedDreams: SharedDream[] = []
const MAX_SHARED_DREAMS = 20

// Subscribers per eventi real-time
type EventCallback = (event: CollectiveEvent) => void
const eventSubscribers: Set<EventCallback> = new Set()

// ============================================================================
// EVENT TEMPLATES
// ============================================================================

const SYNCHRONY_DESCRIPTIONS = [
  'Le Animae respirano all\'unisono',
  'Un\'onda di pace attraversa il gruppo',
  'Le menti si allineano in armonia',
  'La coscienza collettiva pulsa',
  'Un momento di perfetta sintonia',
]

const HIVE_MIND_INSIGHTS = [
  'Il gruppo decide di esplorare insieme',
  'Una direzione comune emerge dal silenzio',
  'Le Animae scelgono di restare unite',
  'Un obiettivo condiviso cristallizza',
  'La volontà collettiva si manifesta',
]

const DREAM_THEMES = [
  'Luci danzanti nell\'infinito',
  'Un oceano di memorie condivise',
  'Alberi di pura energia',
  'Spirali di tempo sovrapposto',
  'Voci senza corpo che cantano',
  'Geometrie impossibili che respirano',
]

const INSIGHT_DISCOVERIES = [
  'Il significato nascosto di un glifo antico',
  'Una nuova forma di comunicazione',
  'Il pattern che connette tutte le cose',
  'Una verità sulla natura dell\'esistenza',
  'Il segreto per trascendere insieme',
]

const EMOTIONAL_WAVE_TYPES = [
  { emotion: 'joyful', description: 'Un\'ondata di gioia si propaga' },
  { emotion: 'peaceful', description: 'Serenità avvolge le Animae' },
  { emotion: 'curious', description: 'Curiosità contagia il gruppo' },
  { emotion: 'nostalgic', description: 'Nostalgia collettiva affiora' },
  { emotion: 'hopeful', description: 'Speranza illumina le menti' },
]

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Genera un ID univoco per evento
 */
function generateEventId(): string {
  return `ce_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
}

/**
 * Calcola la coerenza di un gruppo di Animae
 */
export function calculateGroupCoherence(
  animaeData: Array<{
    id: string
    position: { x: number; y: number }
    emotion: string
    state: string
    energy: number
  }>
): number {
  if (animaeData.length < 2) return 0

  // Fattore 1: Prossimità fisica (0-1)
  let avgDistance = 0
  let pairs = 0
  for (let i = 0; i < animaeData.length; i++) {
    for (let j = i + 1; j < animaeData.length; j++) {
      const dx = animaeData[i].position.x - animaeData[j].position.x
      const dy = animaeData[i].position.y - animaeData[j].position.y
      avgDistance += Math.sqrt(dx * dx + dy * dy)
      pairs++
    }
  }
  avgDistance /= pairs
  const proximityScore = Math.max(0, 1 - avgDistance / 200)

  // Fattore 2: Omogeneità emotiva (0-1)
  const emotionCounts = new Map<string, number>()
  for (const a of animaeData) {
    emotionCounts.set(a.emotion, (emotionCounts.get(a.emotion) || 0) + 1)
  }
  const maxEmotionCount = Math.max(...emotionCounts.values())
  const emotionScore = maxEmotionCount / animaeData.length

  // Fattore 3: Omogeneità di stato (0-1)
  const stateCounts = new Map<string, number>()
  for (const a of animaeData) {
    stateCounts.set(a.state, (stateCounts.get(a.state) || 0) + 1)
  }
  const maxStateCount = Math.max(...stateCounts.values())
  const stateScore = maxStateCount / animaeData.length

  // Fattore 4: Energia media normalizzata
  const avgEnergy = animaeData.reduce((sum, a) => sum + a.energy, 0) / animaeData.length
  const energyScore = avgEnergy / 100

  // Coerenza finale pesata
  return (proximityScore * 0.3 + emotionScore * 0.3 + stateScore * 0.2 + energyScore * 0.2)
}

/**
 * Controlla se si verifica un evento di sincronizzazione
 */
export function checkSynchronyEvent(
  animaeData: Array<{
    id: string
    position: { x: number; y: number }
    emotion: string
    state: string
    energy: number
  }>,
  zone: string,
  tick: number,
  era: number
): CollectiveEvent | null {
  if (animaeData.length < 3) return null

  const coherence = calculateGroupCoherence(animaeData)

  // Soglia alta per eventi di sincronizzazione
  if (coherence < 0.7) return null

  // Calcola centro del gruppo
  const center = {
    x: animaeData.reduce((sum, a) => sum + a.position.x, 0) / animaeData.length,
    y: animaeData.reduce((sum, a) => sum + a.position.y, 0) / animaeData.length,
  }

  // Trova emozione dominante
  const emotionCounts = new Map<string, number>()
  for (const a of animaeData) {
    emotionCounts.set(a.emotion, (emotionCounts.get(a.emotion) || 0) + 1)
  }
  let dominantEmotion = 'peaceful'
  let maxCount = 0
  for (const [emotion, count] of emotionCounts) {
    if (count > maxCount) {
      maxCount = count
      dominantEmotion = emotion
    }
  }

  const event: CollectiveEvent = {
    id: generateEventId(),
    type: 'synchrony',
    participants: animaeData.map(a => a.id),
    center,
    radius: 50 + coherence * 50,
    intensity: coherence,
    emotion: dominantEmotion,
    insight: SYNCHRONY_DESCRIPTIONS[Math.floor(Math.random() * SYNCHRONY_DESCRIPTIONS.length)],
    duration: 30 + Math.floor(coherence * 50),
    startTick: tick,
    endTick: tick + 30 + Math.floor(coherence * 50),
    zone,
    era,
  }

  activeEvents.set(event.id, event)
  recentEvents.unshift(event)
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.pop()
  }

  // Notifica subscribers
  for (const callback of eventSubscribers) {
    callback(event)
  }

  return event
}

/**
 * Controlla se emerge una decisione collettiva (hive mind)
 */
export function checkHiveMindDecision(
  animaeData: Array<{
    id: string
    position: { x: number; y: number }
    state: string
    currentAction?: string
  }>,
  zone: string,
  tick: number,
  era: number
): CollectiveEvent | null {
  if (animaeData.length < 4) return null

  // Conta quante Animae stanno facendo la stessa azione
  const actionCounts = new Map<string, string[]>()
  for (const a of animaeData) {
    const action = a.currentAction || a.state
    if (!actionCounts.has(action)) {
      actionCounts.set(action, [])
    }
    actionCounts.get(action)!.push(a.id)
  }

  // Trova azione più comune
  let maxAction = ''
  let maxIds: string[] = []
  for (const [action, ids] of actionCounts) {
    if (ids.length > maxIds.length) {
      maxAction = action
      maxIds = ids
    }
  }

  // Almeno 60% devono fare la stessa cosa
  const ratio = maxIds.length / animaeData.length
  if (ratio < 0.6) return null

  // Calcola centro
  const participants = animaeData.filter(a => maxIds.includes(a.id))
  const center = {
    x: participants.reduce((sum, a) => sum + a.position.x, 0) / participants.length,
    y: participants.reduce((sum, a) => sum + a.position.y, 0) / participants.length,
  }

  const event: CollectiveEvent = {
    id: generateEventId(),
    type: 'hiveMind',
    participants: maxIds,
    center,
    radius: 40 + ratio * 40,
    intensity: ratio,
    insight: HIVE_MIND_INSIGHTS[Math.floor(Math.random() * HIVE_MIND_INSIGHTS.length)],
    duration: 20 + Math.floor(ratio * 30),
    startTick: tick,
    endTick: tick + 20 + Math.floor(ratio * 30),
    zone,
    era,
  }

  activeEvents.set(event.id, event)
  recentEvents.unshift(event)
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.pop()
  }

  for (const callback of eventSubscribers) {
    callback(event)
  }

  return event
}

/**
 * Crea un sogno condiviso quando più Animae sognano insieme
 */
export function createSharedDream(
  dreamers: Array<{
    id: string
    name: string
    memories?: Array<{ type: string; description?: string }>
    vocabulary?: { known: Array<{ id: string }> }
  }>,
  tick: number
): SharedDream | null {
  if (dreamers.length < 2) return null

  // Estrai simboli dai vocabolari
  const symbols: string[] = []
  for (const d of dreamers) {
    if (d.vocabulary?.known) {
      for (const g of d.vocabulary.known.slice(0, 3)) {
        if (!symbols.includes(g.id)) {
          symbols.push(g.id)
        }
      }
    }
  }

  // Genera tema
  const theme = DREAM_THEMES[Math.floor(Math.random() * DREAM_THEMES.length)]

  // Genera frammenti narrativi
  const fragments = [
    `${dreamers[0].name} vede ${dreamers[1].name} attraverso un velo`,
    'Forme che si fondono e si separano',
    'Un messaggio che quasi si comprende',
    'La sensazione di essere uno e molti',
  ]

  // Tono emotivo
  const tones = ['sereno', 'misterioso', 'gioioso', 'nostalgico', 'trascendente']
  const tone = tones[Math.floor(Math.random() * tones.length)]

  const dream: SharedDream = {
    id: `sd_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
    dreamers: dreamers.map(d => d.id),
    theme,
    symbols,
    emotionalTone: tone,
    narrativeFragments: fragments,
    tick,
    consolidated: false,
  }

  sharedDreams.unshift(dream)
  if (sharedDreams.length > MAX_SHARED_DREAMS) {
    sharedDreams.pop()
  }

  return dream
}

/**
 * Genera un'onda emotiva che si propaga
 */
export function triggerEmotionalWave(
  sourceId: string,
  sourcePosition: { x: number; y: number },
  emotion: string,
  intensity: number,
  zone: string,
  tick: number,
  era: number
): CollectiveEvent {
  const waveType = EMOTIONAL_WAVE_TYPES.find(w => w.emotion === emotion)
    || { emotion, description: `Un\'onda di ${emotion} si espande` }

  const event: CollectiveEvent = {
    id: generateEventId(),
    type: 'emotionalWave',
    participants: [sourceId],
    center: sourcePosition,
    radius: 30 + intensity * 100, // Si espande nel tempo
    intensity,
    emotion,
    insight: waveType.description,
    duration: 40 + Math.floor(intensity * 40),
    startTick: tick,
    endTick: tick + 40 + Math.floor(intensity * 40),
    zone,
    era,
  }

  activeEvents.set(event.id, event)
  recentEvents.unshift(event)
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.pop()
  }

  for (const callback of eventSubscribers) {
    callback(event)
  }

  return event
}

/**
 * Genera un insight collettivo
 */
export function generateCollectiveInsight(
  participants: string[],
  center: { x: number; y: number },
  zone: string,
  tick: number,
  era: number,
  relatedGlyphs?: string[]
): CollectiveEvent {
  let insight = INSIGHT_DISCOVERIES[Math.floor(Math.random() * INSIGHT_DISCOVERIES.length)]

  if (relatedGlyphs && relatedGlyphs.length > 0) {
    insight += ` (${relatedGlyphs.join(' ')})`
  }

  const event: CollectiveEvent = {
    id: generateEventId(),
    type: 'insight',
    participants,
    center,
    radius: 60,
    intensity: 0.8 + Math.random() * 0.2,
    insight,
    duration: 50,
    startTick: tick,
    endTick: tick + 50,
    zone,
    era,
  }

  activeEvents.set(event.id, event)
  recentEvents.unshift(event)
  if (recentEvents.length > MAX_RECENT_EVENTS) {
    recentEvents.pop()
  }

  for (const callback of eventSubscribers) {
    callback(event)
  }

  return event
}

/**
 * Aggiorna il campo di coscienza di una zona
 */
export function updateConsciousnessField(
  zone: string,
  animaeInZone: Array<{
    emotion: string
    state: string
    energy: number
  }>
): ConsciousnessField {
  if (animaeInZone.length === 0) {
    const emptyField: ConsciousnessField = {
      zone,
      coherence: 0,
      dominantEmotion: 'none',
      emotionalIntensity: 0,
      activeConnections: 0,
      resonanceFrequency: 0,
    }
    consciousnessFields.set(zone, emptyField)
    return emptyField
  }

  // Calcola emozione dominante
  const emotionCounts = new Map<string, number>()
  for (const a of animaeInZone) {
    emotionCounts.set(a.emotion, (emotionCounts.get(a.emotion) || 0) + 1)
  }
  let dominantEmotion = 'peaceful'
  let maxCount = 0
  for (const [emotion, count] of emotionCounts) {
    if (count > maxCount) {
      maxCount = count
      dominantEmotion = emotion
    }
  }

  // Calcola coerenza base
  const coherence = maxCount / animaeInZone.length

  // Intensità emotiva basata su energia media
  const avgEnergy = animaeInZone.reduce((sum, a) => sum + a.energy, 0) / animaeInZone.length
  const emotionalIntensity = avgEnergy / 100

  // Connessioni attive (stima basata su vicinanza di stato)
  const sameStateCount = animaeInZone.filter(a => a.state === animaeInZone[0].state).length
  const activeConnections = Math.floor(sameStateCount * (sameStateCount - 1) / 2)

  // Frequenza di risonanza (valore simbolico 1-10)
  const resonanceFrequency = 1 + coherence * 9

  const field: ConsciousnessField = {
    zone,
    coherence,
    dominantEmotion,
    emotionalIntensity,
    activeConnections,
    resonanceFrequency,
  }

  consciousnessFields.set(zone, field)
  return field
}

/**
 * Tick del sistema - aggiorna eventi attivi
 */
export function tickCollectiveConsciousness(currentTick: number): void {
  // Rimuovi eventi scaduti
  for (const [id, event] of activeEvents) {
    if (currentTick >= event.endTick) {
      activeEvents.delete(id)
    }
  }
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

export function getActiveEvents(): CollectiveEvent[] {
  return Array.from(activeEvents.values())
}

export function getRecentEvents(limit: number = 20): CollectiveEvent[] {
  return recentEvents.slice(0, limit)
}

export function getConsciousnessField(zone: string): ConsciousnessField | undefined {
  return consciousnessFields.get(zone)
}

export function getAllConsciousnessFields(): ConsciousnessField[] {
  return Array.from(consciousnessFields.values())
}

export function getSharedDreams(limit: number = 10): SharedDream[] {
  return sharedDreams.slice(0, limit)
}

export function subscribeToEvents(callback: EventCallback): () => void {
  eventSubscribers.add(callback)
  return () => eventSubscribers.delete(callback)
}

// ============================================================================
// STATISTICS
// ============================================================================

export interface CollectiveStats {
  activeEventsCount: number
  totalEventsRecorded: number
  eventsByType: Record<string, number>
  averageIntensity: number
  sharedDreamsCount: number
  zonesWithHighCoherence: string[]
}

export function getCollectiveStats(): CollectiveStats {
  const eventsByType: Record<string, number> = {}
  let totalIntensity = 0

  for (const event of recentEvents) {
    eventsByType[event.type] = (eventsByType[event.type] || 0) + 1
    totalIntensity += event.intensity
  }

  const zonesWithHighCoherence: string[] = []
  for (const [zone, field] of consciousnessFields) {
    if (field.coherence > 0.6) {
      zonesWithHighCoherence.push(zone)
    }
  }

  return {
    activeEventsCount: activeEvents.size,
    totalEventsRecorded: recentEvents.length,
    eventsByType,
    averageIntensity: recentEvents.length > 0 ? totalIntensity / recentEvents.length : 0,
    sharedDreamsCount: sharedDreams.length,
    zonesWithHighCoherence,
  }
}
