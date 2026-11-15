/**
 * Momenti forti: quali eventi del mondo meritano una clip verticale (TikTok, Shorts, Reels).
 * Funzione pura, così è testabile e il server resta semplice. Titoli in inglese (pubblici).
 */
import type { SimEvent } from '../shared/protocol.js'

export interface Highlight {
  /** millisecondi epoch: quando è successo davvero (serve al taglio della registrazione) */
  at: number
  tick: number
  kind: string
  /** 1..10: quanto è forte; il tagliaclip usa solo quelli sopra soglia */
  score: number
  title: string
  x?: number
  y?: number
}

const CLIMATE_TITLE: Record<string, string> = {
  drought: 'A drought hits the valley',
  superbloom: 'Superbloom: food everywhere',
  longnight: 'The Long Night begins',
  strangers: 'Strangers arrive from beyond the edge',
}

export function highlightOf(e: SimEvent, nameOf: (id: number) => string): Omit<Highlight, 'at' | 'tick'> | null {
  switch (e.t) {
    case 'climate':
      return e.phase === 'start' ? { kind: `climate-${e.kind}`, score: 9, title: CLIMATE_TITLE[e.kind] ?? e.kind } : null
    case 'species':
      return e.from !== null ? { kind: 'species', score: 6, title: `A new species is born: the ${e.name}` } : null
    case 'extinct':
      return { kind: 'extinct', score: 6, title: `The last of the ${e.name}` }
    case 'house':
      return e.phase === 'rise'
        ? { kind: 'house-rise', score: e.count >= 30 ? 8 : 6, title: `The House of ${e.name} reaches ${e.count}` }
        : { kind: 'house-end', score: 5, title: `The House of ${e.name} fades away` }
    case 'fire':
      // un incendio vero (non la scintilla che si spegne subito) è raro e si vede da lontano
      return e.cells >= 4 ? { kind: 'fire', score: 8, title: 'Lightning sets the valley on fire', x: e.x, y: e.y } : null
    case 'fruit':
      return { kind: 'fruit', score: 4, title: `${e.by.map(nameOf).join(' and ')} crack a fruit together`, x: e.x, y: e.y }
    case 'predation':
      if (e.killed) return null // la morte non diventa una clip: si racconta, non si mostra in loop
      return { kind: 'escape', score: 5, title: `${nameOf(e.id)} escapes a ${e.by === 'prowler' ? 'Prowler' : 'Shade'}`, x: e.x, y: e.y }
    case 'intervention':
      return e.kind === 'food_rain' ? { kind: 'light', score: 5, title: `${e.by} sends a light full of food`, x: e.x, y: e.y } : null
    default:
      return null
  }
}

/** Didascalia e hashtag per la piattaforma verticale. */
export function captionOf(h: Pick<Highlight, 'title' | 'kind'>): { caption: string; hashtags: string[] } {
  const tags = ['artificiallife', 'evolution', 'vael', 'simulation']
  if (h.kind.startsWith('climate') || h.kind === 'fire') tags.push('weather')
  if (h.kind === 'species' || h.kind === 'extinct') tags.push('speciation')
  if (h.kind.startsWith('house')) tags.push('family')
  return { caption: `${h.title}. Live 24/7: a world of tiny creatures that evolve, learn and sing.`, hashtags: tags }
}
