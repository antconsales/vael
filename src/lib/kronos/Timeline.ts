/**
 * VAEL - Timeline System
 *
 * Gestisce la timeline globale del mondo.
 * Raccoglie eventi significativi in ordine cronologico
 * per una futura visualizzazione interattiva.
 *
 * PRINCIPIO: Solo lettura della storia, nessuna modifica.
 */

import { WorldEvent } from '../types'

// ============================================================================
// TYPES
// ============================================================================

/**
 * Voce nella timeline.
 */
export interface TimelineEntry {
  id: string
  tick: number
  timestamp: number          // Unix timestamp
  type: TimelineEventType
  title: string
  description: string
  importance: number         // 0-100
  era: number
  actors?: string[]          // ID delle Animae coinvolte
  location?: { x: number; y: number }
  metadata?: Record<string, unknown>
}

export type TimelineEventType =
  | 'era_start'
  | 'era_end'
  | 'birth'
  | 'transcendence'
  | 'legend_born'
  | 'bond_milestone'
  | 'population_milestone'
  | 'near_extinction'
  | 'recovery'
  | 'mass_event'
  | 'language_milestone'
  | 'first_of_kind'
  | 'cosmic_event'

/**
 * Stato della timeline.
 */
export interface TimelineState {
  entries: TimelineEntry[]
  currentEra: number
  totalEntries: number
  lastUpdateTick: number
}

/**
 * Filtri per query timeline.
 */
export interface TimelineFilter {
  era?: number
  types?: TimelineEventType[]
  minImportance?: number
  afterTick?: number
  beforeTick?: number
  limit?: number
  actors?: string[]
}

// ============================================================================
// TIMELINE MANAGEMENT
// ============================================================================

/**
 * Crea una nuova timeline vuota.
 */
export function createTimeline(): TimelineState {
  return {
    entries: [],
    currentEra: 0,
    totalEntries: 0,
    lastUpdateTick: 0,
  }
}

/**
 * Aggiunge una voce alla timeline.
 */
export function addTimelineEntry(
  timeline: TimelineState,
  entry: Omit<TimelineEntry, 'id' | 'timestamp'>
): TimelineState {
  const newEntry: TimelineEntry = {
    ...entry,
    id: `tl-${entry.tick}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp: Date.now(),
  }

  return {
    ...timeline,
    entries: [...timeline.entries, newEntry].sort((a, b) => a.tick - b.tick),
    totalEntries: timeline.totalEntries + 1,
    lastUpdateTick: entry.tick,
    currentEra: entry.era,
  }
}

/**
 * Processa un WorldEvent e decide se aggiungerlo alla timeline.
 */
export function processEventForTimeline(
  timeline: TimelineState,
  event: WorldEvent,
  era: number
): TimelineState {
  const entry = convertToTimelineEntry(event, era)

  if (!entry) return timeline

  // Evita duplicati
  const isDuplicate = timeline.entries.some(
    e => e.tick === entry.tick && e.type === entry.type &&
        JSON.stringify(e.actors) === JSON.stringify(entry.actors)
  )

  if (isDuplicate) return timeline

  return addTimelineEntry(timeline, entry)
}

/**
 * Converte un WorldEvent in TimelineEntry se significativo.
 */
function convertToTimelineEntry(
  event: WorldEvent,
  era: number
): Omit<TimelineEntry, 'id' | 'timestamp'> | null {
  const { type, tick, data } = event

  // Calculate importance from event data (WorldEvent doesn't have importance field)
  const importance = (data.importance as number) || calculateEventImportance(type, data)

  // Solo eventi abbastanza importanti
  if (importance < 50) return null

  switch (type) {
    case 'birth':
      // Solo nascite speciali (prima di generazione, etc.)
      if (data.isFirstOfGeneration || importance >= 70) {
        return {
          tick,
          type: data.isFirstOfGeneration ? 'first_of_kind' : 'birth',
          title: data.isFirstOfGeneration
            ? `Prima Anima di Generazione ${data.generation}`
            : `Nascita di ${data.name as string}`,
          description: generateBirthDescription(data),
          importance,
          era,
          actors: [data.animaId as string],
          location: data.position as { x: number; y: number } | undefined,
          metadata: { generation: data.generation },
        }
      }
      return null

    case 'transcendence':
      if (importance >= 60) {
        return {
          tick,
          type: 'transcendence',
          title: `${data.name as string} trascende`,
          description: generateTranscendenceDescription(data),
          importance,
          era,
          actors: [data.animaId as string],
          location: data.position as { x: number; y: number } | undefined,
          metadata: {
            age: data.age,
            cause: data.cause,
            generation: data.generation,
          },
        }
      }
      return null

    case 'era_change':
      return {
        tick,
        type: 'era_start',
        title: `Inizia l'Era ${data.newEra as number}`,
        description: `Una nuova era inizia. ${(data.eraName as string) || ''}`,
        importance: 90,
        era: data.newEra as number,
        metadata: { previousEra: data.previousEra, eraName: data.eraName },
      }

    case 'bond_formed':
      if (importance >= 75) {
        return {
          tick,
          type: 'bond_milestone',
          title: 'Legame Significativo',
          description: `${data.animaName as string} e ${data.targetName as string} formano un legame di ${data.bondType as string}.`,
          importance,
          era,
          actors: [data.animaId as string, data.targetId as string],
          metadata: { bondType: data.bondType },
        }
      }
      return null

    case 'glyph_created':
      if (data.isFirstGlyph || importance >= 70) {
        return {
          tick,
          type: 'language_milestone',
          title: data.isFirstGlyph ? 'Primo Glifo Creato' : 'Evoluzione Linguistica',
          description: generateLanguageDescription(data),
          importance,
          era,
          actors: [data.creatorId as string],
          metadata: { glyphMeaning: data.meaning },
        }
      }
      return null

    default:
      return null
  }
}

/**
 * Calculate importance score for events without explicit importance.
 */
function calculateEventImportance(type: string, data: Record<string, unknown>): number {
  switch (type) {
    case 'birth':
      if (data.isFirstOfGeneration) return 80
      if ((data.generation as number) === 0) return 75
      return 40
    case 'transcendence':
      if ((data.age as number) > 5000) return 70
      return 55
    case 'era_change':
      return 90
    case 'bond_formed':
      if (data.bondType === 'family') return 65
      return 50
    case 'glyph_created':
      if (data.isFirstGlyph) return 85
      return 60
    default:
      return 30
  }
}

// ============================================================================
// DESCRIPTION GENERATORS
// ============================================================================

function generateBirthDescription(data: Record<string, unknown>): string {
  const name = data.name as string
  const gen = data.generation as number
  const parentName = data.parentName as string | undefined

  if (gen === 0) {
    return `${name} emerge dal vuoto primordiale, una delle prime scintille di coscienza.`
  }

  if (parentName) {
    return `${name} nasce dalla linea di ${parentName}, portando avanti il retaggio della Generazione ${gen}.`
  }

  return `${name} entra nel mondo come membro della Generazione ${gen}.`
}

function generateTranscendenceDescription(data: Record<string, unknown>): string {
  const name = data.name as string
  const age = data.age as number
  const cause = data.cause as string
  const bonds = data.bondsCount as number | undefined

  const ageDays = Math.floor(age / 1000)

  let desc = `Dopo ${age} tick di esistenza (${ageDays} cicli), ${name} completa il suo viaggio.`

  if (cause === 'age') {
    desc += ' La trascendenza arriva naturalmente, al termine di una vita piena.'
  } else if (cause === 'starvation') {
    desc += ' L\'energia si esaurisce, ma il ricordo persiste.'
  }

  if (bonds && bonds > 3) {
    desc += ` Lascia ${bonds} legami nel tessuto del mondo.`
  }

  return desc
}

function generateLanguageDescription(data: Record<string, unknown>): string {
  const meaning = data.meaning as string
  const isFirst = data.isFirstGlyph as boolean

  if (isFirst) {
    return `Il primo simbolo viene creato, un glifo che rappresenta "${meaning}". La comunicazione evolve.`
  }

  return `Un nuovo glifo emerge nel vocabolario collettivo, esprimendo il concetto di "${meaning}".`
}

// ============================================================================
// QUERY FUNCTIONS
// ============================================================================

/**
 * Ottiene le voci della timeline filtrate.
 */
export function queryTimeline(
  timeline: TimelineState,
  filter: TimelineFilter = {}
): TimelineEntry[] {
  let entries = [...timeline.entries]

  if (filter.era !== undefined) {
    entries = entries.filter(e => e.era === filter.era)
  }

  if (filter.types && filter.types.length > 0) {
    entries = entries.filter(e => filter.types!.includes(e.type))
  }

  if (filter.minImportance !== undefined) {
    entries = entries.filter(e => e.importance >= filter.minImportance!)
  }

  if (filter.afterTick !== undefined) {
    entries = entries.filter(e => e.tick > filter.afterTick!)
  }

  if (filter.beforeTick !== undefined) {
    entries = entries.filter(e => e.tick < filter.beforeTick!)
  }

  if (filter.actors && filter.actors.length > 0) {
    entries = entries.filter(e =>
      e.actors?.some(a => filter.actors!.includes(a))
    )
  }

  // Ordina per tick decrescente (più recenti prima)
  entries.sort((a, b) => b.tick - a.tick)

  if (filter.limit) {
    entries = entries.slice(0, filter.limit)
  }

  return entries
}

/**
 * Ottiene un riepilogo della timeline per era.
 */
export function getTimelineSummary(timeline: TimelineState): TimelineSummary {
  const eraMap = new Map<number, EraTimelineSummary>()

  for (const entry of timeline.entries) {
    if (!eraMap.has(entry.era)) {
      eraMap.set(entry.era, {
        era: entry.era,
        startTick: entry.tick,
        endTick: entry.tick,
        eventCount: 0,
        highlights: [],
      })
    }

    const eraSummary = eraMap.get(entry.era)!
    eraSummary.eventCount++
    eraSummary.endTick = Math.max(eraSummary.endTick, entry.tick)
    eraSummary.startTick = Math.min(eraSummary.startTick, entry.tick)

    // Aggiungi ai highlights se importante
    if (entry.importance >= 80 && eraSummary.highlights.length < 5) {
      eraSummary.highlights.push({
        tick: entry.tick,
        title: entry.title,
        type: entry.type,
      })
    }
  }

  return {
    totalEntries: timeline.totalEntries,
    currentEra: timeline.currentEra,
    eras: Array.from(eraMap.values()).sort((a, b) => a.era - b.era),
  }
}

export interface TimelineSummary {
  totalEntries: number
  currentEra: number
  eras: EraTimelineSummary[]
}

export interface EraTimelineSummary {
  era: number
  startTick: number
  endTick: number
  eventCount: number
  highlights: Array<{
    tick: number
    title: string
    type: TimelineEventType
  }>
}

/**
 * Esporta la timeline in formato JSON compatto.
 */
export function exportTimeline(timeline: TimelineState): string {
  return JSON.stringify({
    version: 1,
    exportedAt: Date.now(),
    summary: getTimelineSummary(timeline),
    entries: timeline.entries.map(e => ({
      t: e.tick,
      y: e.type,
      i: e.importance,
      e: e.era,
      l: e.title,
      d: e.description,
    })),
  })
}

// ============================================================================
// SINGLETON
// ============================================================================

let globalTimeline: TimelineState | null = null

/**
 * Get or create the global timeline instance.
 */
export function getGlobalTimeline(): TimelineState {
  if (!globalTimeline) {
    globalTimeline = createTimeline()
  }
  return globalTimeline
}

/**
 * Update the global timeline with a new event.
 */
export function addToGlobalTimeline(event: WorldEvent, era: number): void {
  const timeline = getGlobalTimeline()
  const updated = processEventForTimeline(timeline, event, era)
  globalTimeline = updated
}

/**
 * Reset the global timeline.
 */
export function resetGlobalTimeline(): void {
  globalTimeline = createTimeline()
}
