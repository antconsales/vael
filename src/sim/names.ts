/**
 * Nomi deterministici da hash (non toccano l'RNG della simulazione).
 * Sillabe morbide, coerenti con il tono del mondo.
 */
const ONSETS = ['', 'b', 'l', 'm', 'n', 'p', 's', 't', 'v', 'k', 'r', 'f', 'sh', 'th', 'y', 'z']
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'ae', 'ou', 'ia', 'ei']
const ENDS = ['', '', 'n', 'l', 's', 'r', 'th', 'm']

function hash(a: number, b: number): () => number {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b, 0xc2b2ae35)) >>> 0
  return () => {
    h ^= h << 13
    h >>>= 0
    h ^= h >>> 17
    h ^= h << 5
    h >>>= 0
    return h
  }
}

function word(next: () => number, syllables: number): string {
  let w = ''
  for (let i = 0; i < syllables; i++) w += ONSETS[next() % ONSETS.length] + VOWELS[next() % VOWELS.length]
  w += ENDS[next() % ENDS.length]
  return w.charAt(0).toUpperCase() + w.slice(1)
}

export function creatureName(id: number, seed: number): string {
  const next = hash(id, seed)
  return word(next, 2 + (next() % 2))
}

const PLACE_KINDS = ['Hollow', 'Rise', 'Shore', 'Stones', 'Glade', 'Crossing', 'Hill', 'Rest', 'Pool', 'Bend']

/** 8.6b: nome di un luogo (inglese, pubblico): una parola morbida più il tipo di posto. */
export function placeName(id: number, seed: number): string {
  const next = hash(id * 104729 + 3, seed ^ 0x27d4eb2f)
  return word(next, 2) + ' ' + PLACE_KINDS[next() % PLACE_KINDS.length]
}

export function speciesName(id: number, seed: number): string {
  const next = hash(id * 7919 + 1, seed ^ 0x5bd1e995)
  return word(next, 2) + ' ' + word(next, 2).toLowerCase()
}
