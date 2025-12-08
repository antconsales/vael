/**
 * VAEL - Memetic Tree System
 *
 * Traccia l'evoluzione dei "memi" - idee, glifi, comportamenti
 * che si propagano e mutano attraverso le generazioni.
 *
 * Un meme può essere:
 * - Un glifo inventato e insegnato
 * - Un comportamento appreso
 * - Una credenza/tradizione
 * - Un pattern di movimento
 */

// ============================================================================
// TYPES
// ============================================================================

export type MemeType =
  | 'glyph'       // Un glifo specifico
  | 'behavior'    // Un comportamento (es. esplorare, creare)
  | 'belief'      // Una credenza su una zona
  | 'tradition'   // Un rituale/tradizione
  | 'pattern'     // Un pattern artistico
  | 'phrase'      // Una frase/combinazione di glifi

export interface Meme {
  id: string
  type: MemeType
  content: string           // Descrizione/contenuto del meme
  originatorId: string      // Chi l'ha creato
  originatorName: string
  createdAtTick: number
  era: number
  zone: string              // Zona di origine

  // Evoluzione
  parentMemeId: string | null  // Da quale meme deriva (mutazione)
  mutationCount: number        // Quante volte è mutato
  mutations: string[]          // Descrizioni delle mutazioni

  // Propagazione
  carriers: Set<string>        // IDs delle Animae che "portano" il meme
  transmissions: number        // Quante volte è stato trasmesso
  successfulTransmissions: number

  // Fitness
  fitness: number              // 0-1 quanto il meme è "adatto" (sopravvive)
  lastActiveAtTick: number     // Ultimo tick in cui è stato usato

  // Metadata
  glyphs?: string[]            // Glifi associati
  emotionalAssociation?: string
}

export interface MemeNode {
  meme: Meme
  children: MemeNode[]
  depth: number
  x?: number  // Per visualizzazione
  y?: number
}

export interface MemeLineage {
  rootMeme: Meme
  descendants: Meme[]
  totalGenerations: number
  mostSuccessfulVariant: Meme | null
}

export interface MemeStats {
  totalMemes: number
  activeMemes: number
  extinctMemes: number
  memesByType: Record<string, number>
  averageFitness: number
  mostSpreadMeme: Meme | null
  oldestActiveMeme: Meme | null
  newestMeme: Meme | null
  totalTransmissions: number
  transmissionSuccessRate: number
}

// ============================================================================
// STATE
// ============================================================================

const allMemes: Map<string, Meme> = new Map()
const memesByOriginator: Map<string, string[]> = new Map()  // animaId -> memeIds
const memesByType: Map<MemeType, string[]> = new Map()

// Soglia di fitness sotto la quale un meme è considerato "estinto"
const EXTINCTION_FITNESS_THRESHOLD = 0.1
// Ticks senza attività per considerare un meme dormiente
const DORMANCY_TICKS = 500

// ============================================================================
// CORE FUNCTIONS
// ============================================================================

/**
 * Genera ID univoco per meme
 */
function generateMemeId(): string {
  return `meme_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`
}

/**
 * Crea un nuovo meme
 */
export function createMeme(
  type: MemeType,
  content: string,
  originatorId: string,
  originatorName: string,
  tick: number,
  era: number,
  zone: string,
  options?: {
    parentMemeId?: string
    glyphs?: string[]
    emotionalAssociation?: string
  }
): Meme {
  const meme: Meme = {
    id: generateMemeId(),
    type,
    content,
    originatorId,
    originatorName,
    createdAtTick: tick,
    era,
    zone,
    parentMemeId: options?.parentMemeId || null,
    mutationCount: options?.parentMemeId ? 1 : 0,
    mutations: options?.parentMemeId ? [`Derivato da ${options.parentMemeId}`] : [],
    carriers: new Set([originatorId]),
    transmissions: 0,
    successfulTransmissions: 0,
    fitness: 0.5,  // Fitness iniziale neutro
    lastActiveAtTick: tick,
    glyphs: options?.glyphs,
    emotionalAssociation: options?.emotionalAssociation,
  }

  allMemes.set(meme.id, meme)

  // Index by originator
  const originatorMemes = memesByOriginator.get(originatorId) || []
  originatorMemes.push(meme.id)
  memesByOriginator.set(originatorId, originatorMemes)

  // Index by type
  const typeMemes = memesByType.get(type) || []
  typeMemes.push(meme.id)
  memesByType.set(type, typeMemes)

  return meme
}

/**
 * Registra una trasmissione di meme
 */
export function recordTransmission(
  memeId: string,
  fromAnimaId: string,
  toAnimaId: string,
  success: boolean,
  tick: number
): void {
  const meme = allMemes.get(memeId)
  if (!meme) return

  meme.transmissions++
  if (success) {
    meme.successfulTransmissions++
    meme.carriers.add(toAnimaId)

    // Aumenta fitness per trasmissioni riuscite
    meme.fitness = Math.min(1, meme.fitness + 0.05)
  } else {
    // Leggero calo per trasmissioni fallite
    meme.fitness = Math.max(0, meme.fitness - 0.01)
  }

  meme.lastActiveAtTick = tick
}

/**
 * Crea una mutazione di un meme esistente
 */
export function mutateMeme(
  parentMemeId: string,
  newContent: string,
  mutatorId: string,
  mutatorName: string,
  mutationDescription: string,
  tick: number,
  era: number,
  zone: string
): Meme | null {
  const parentMeme = allMemes.get(parentMemeId)
  if (!parentMeme) return null

  const mutatedMeme = createMeme(
    parentMeme.type,
    newContent,
    mutatorId,
    mutatorName,
    tick,
    era,
    zone,
    {
      parentMemeId,
      glyphs: parentMeme.glyphs,
      emotionalAssociation: parentMeme.emotionalAssociation,
    }
  )

  mutatedMeme.mutationCount = parentMeme.mutationCount + 1
  mutatedMeme.mutations = [...parentMeme.mutations, mutationDescription]

  // Fitness iniziale basato sul parent
  mutatedMeme.fitness = parentMeme.fitness * 0.8 // Parte da 80% del parent

  return mutatedMeme
}

/**
 * Segna un meme come usato (mantiene attivo)
 */
export function markMemeActive(memeId: string, tick: number): void {
  const meme = allMemes.get(memeId)
  if (meme) {
    meme.lastActiveAtTick = tick
    meme.fitness = Math.min(1, meme.fitness + 0.01)
  }
}

/**
 * Rimuovi un carrier (quando un'Anima trascende)
 */
export function removeCarrier(animaId: string): void {
  for (const meme of allMemes.values()) {
    meme.carriers.delete(animaId)
    // Se nessun carrier, meme in pericolo
    if (meme.carriers.size === 0) {
      meme.fitness = Math.max(0, meme.fitness - 0.1)
    }
  }
}

/**
 * Tick del sistema - decay dei memi inattivi
 */
export function tickMemeticTree(currentTick: number): void {
  for (const meme of allMemes.values()) {
    // Decay per inattività
    const ticksSinceActive = currentTick - meme.lastActiveAtTick
    if (ticksSinceActive > DORMANCY_TICKS) {
      meme.fitness = Math.max(0, meme.fitness - 0.001)
    }
  }
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

/**
 * Ottieni tutti i memi
 */
export function getAllMemes(): Meme[] {
  return Array.from(allMemes.values())
}

/**
 * Ottieni memi attivi (fitness > threshold)
 */
export function getActiveMemes(): Meme[] {
  return Array.from(allMemes.values())
    .filter(m => m.fitness > EXTINCTION_FITNESS_THRESHOLD)
}

/**
 * Ottieni memi per tipo
 */
export function getMemesByType(type: MemeType): Meme[] {
  const ids = memesByType.get(type) || []
  return ids
    .map(id => allMemes.get(id))
    .filter((m): m is Meme => m !== undefined)
}

/**
 * Ottieni memi di un'Anima
 */
export function getMemesByCarrier(animaId: string): Meme[] {
  return Array.from(allMemes.values())
    .filter(m => m.carriers.has(animaId))
}

/**
 * Ottieni memi creati da un'Anima
 */
export function getMemesCreatedBy(animaId: string): Meme[] {
  const ids = memesByOriginator.get(animaId) || []
  return ids
    .map(id => allMemes.get(id))
    .filter((m): m is Meme => m !== undefined)
}

/**
 * Cerca un meme per contenuto
 */
export function findMemeByContent(content: string): Meme | undefined {
  return Array.from(allMemes.values())
    .find(m => m.content === content)
}

/**
 * Ottieni la lineage di un meme (tutti gli antenati e discendenti)
 */
export function getMemeLineage(memeId: string): MemeLineage | null {
  const targetMeme = allMemes.get(memeId)
  if (!targetMeme) return null

  // Trova root
  let root = targetMeme
  while (root.parentMemeId) {
    const parent = allMemes.get(root.parentMemeId)
    if (!parent) break
    root = parent
  }

  // Trova tutti i discendenti del root
  const descendants: Meme[] = []
  const findDescendants = (parentId: string) => {
    for (const meme of allMemes.values()) {
      if (meme.parentMemeId === parentId) {
        descendants.push(meme)
        findDescendants(meme.id)
      }
    }
  }
  findDescendants(root.id)

  // Calcola generazioni
  let maxDepth = 0
  for (const desc of descendants) {
    let depth = 1
    let current = desc
    while (current.parentMemeId) {
      const parent = allMemes.get(current.parentMemeId)
      if (!parent) break
      depth++
      current = parent
    }
    maxDepth = Math.max(maxDepth, depth)
  }

  // Trova variante più di successo
  const allVariants = [root, ...descendants]
  const mostSuccessful = allVariants.reduce((best, current) =>
    current.fitness > best.fitness ? current : best
  )

  return {
    rootMeme: root,
    descendants,
    totalGenerations: maxDepth,
    mostSuccessfulVariant: mostSuccessful,
  }
}

/**
 * Costruisci albero di nodi per visualizzazione
 */
export function buildMemeTree(rootMemeId?: string): MemeNode[] {
  // Se non specificato, trova tutti i root memes
  const rootMemes = rootMemeId
    ? [allMemes.get(rootMemeId)].filter((m): m is Meme => m !== undefined)
    : Array.from(allMemes.values()).filter(m => !m.parentMemeId)

  const buildNode = (meme: Meme, depth: number): MemeNode => {
    const children: MemeNode[] = []

    for (const otherMeme of allMemes.values()) {
      if (otherMeme.parentMemeId === meme.id) {
        children.push(buildNode(otherMeme, depth + 1))
      }
    }

    return {
      meme,
      children,
      depth,
    }
  }

  return rootMemes.map(m => buildNode(m, 0))
}

/**
 * Calcola statistiche
 */
export function getMemeStats(): MemeStats {
  const memes = Array.from(allMemes.values())
  const activeMemes = memes.filter(m => m.fitness > EXTINCTION_FITNESS_THRESHOLD)
  const extinctMemes = memes.filter(m => m.fitness <= EXTINCTION_FITNESS_THRESHOLD)

  const typeCount: Record<string, number> = {}
  for (const m of memes) {
    typeCount[m.type] = (typeCount[m.type] || 0) + 1
  }

  const totalTransmissions = memes.reduce((sum, m) => sum + m.transmissions, 0)
  const totalSuccessful = memes.reduce((sum, m) => sum + m.successfulTransmissions, 0)

  // Meme più diffuso
  const mostSpread = memes.length > 0
    ? memes.reduce((best, m) => m.carriers.size > best.carriers.size ? m : best)
    : null

  // Meme attivo più vecchio
  const oldestActive = activeMemes.length > 0
    ? activeMemes.reduce((oldest, m) => m.createdAtTick < oldest.createdAtTick ? m : oldest)
    : null

  // Meme più recente
  const newest = memes.length > 0
    ? memes.reduce((latest, m) => m.createdAtTick > latest.createdAtTick ? m : latest)
    : null

  return {
    totalMemes: memes.length,
    activeMemes: activeMemes.length,
    extinctMemes: extinctMemes.length,
    memesByType: typeCount,
    averageFitness: memes.length > 0
      ? memes.reduce((sum, m) => sum + m.fitness, 0) / memes.length
      : 0,
    mostSpreadMeme: mostSpread,
    oldestActiveMeme: oldestActive,
    newestMeme: newest,
    totalTransmissions,
    transmissionSuccessRate: totalTransmissions > 0
      ? totalSuccessful / totalTransmissions
      : 0,
  }
}

// ============================================================================
// SERIALIZATION (for visualization)
// ============================================================================

export interface SerializedMeme {
  id: string
  type: MemeType
  content: string
  originatorName: string
  era: number
  zone: string
  fitness: number
  carriersCount: number
  transmissions: number
  successRate: number
  mutationCount: number
  parentMemeId: string | null
  childrenCount: number
}

export function serializeMeme(meme: Meme): SerializedMeme {
  const childrenCount = Array.from(allMemes.values())
    .filter(m => m.parentMemeId === meme.id).length

  return {
    id: meme.id,
    type: meme.type,
    content: meme.content,
    originatorName: meme.originatorName,
    era: meme.era,
    zone: meme.zone,
    fitness: meme.fitness,
    carriersCount: meme.carriers.size,
    transmissions: meme.transmissions,
    successRate: meme.transmissions > 0
      ? meme.successfulTransmissions / meme.transmissions
      : 0,
    mutationCount: meme.mutationCount,
    parentMemeId: meme.parentMemeId,
    childrenCount,
  }
}

export function serializeAllMemes(): SerializedMeme[] {
  return Array.from(allMemes.values()).map(serializeMeme)
}

export function serializeMemeTree(): Array<{ node: SerializedMeme; children: string[] }> {
  return Array.from(allMemes.values()).map(meme => ({
    node: serializeMeme(meme),
    children: Array.from(allMemes.values())
      .filter(m => m.parentMemeId === meme.id)
      .map(m => m.id),
  }))
}
