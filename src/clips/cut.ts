/**
 * Tagliaclip, parte pura: quali segmenti della registrazione circolare coprono un momento,
 * e quale momento scegliere fra quelli in attesa. Testabile senza ffmpeg.
 */
import type { Highlight } from '../server/highlights.js'

export interface Segment {
  path: string
  /** fine del segmento (mtime dell'ultimo byte scritto), ms epoch */
  end: number
}

/**
 * Segmenti che coprono [at - pre, at + post]. Un segmento lungo `segS` secondi copre [end - segS, end].
 * Il segmento ancora in scrittura (il più recente) è escluso: potrebbe essere incompleto.
 */
export function pickSegments(segs: Segment[], at: number, preS: number, postS: number, segS: number): Segment[] {
  const sorted = [...segs].sort((a, b) => a.end - b.end)
  const done = sorted.slice(0, -1)
  const from = at - preS * 1000
  const to = at + postS * 1000
  return done.filter((s) => s.end > from && s.end - segS * 1000 < to)
}

/**
 * Sceglie il momento da tagliare: il più forte fra quelli abbastanza vecchi da avere il "dopo" registrato,
 * ma non così vecchi da essere già usciti dal buffer circolare.
 */
export function choose(pending: Highlight[], now: number, minScore: number, postS: number, bufferS: number): Highlight | null {
  let best: Highlight | null = null
  for (const h of pending) {
    if (h.score < minScore) continue
    if (now - h.at < (postS + 6) * 1000) continue
    if (now - h.at > (bufferS - 30) * 1000) continue
    if (!best || h.score > best.score || (h.score === best.score && h.at > best.at)) best = h
  }
  return best
}

/**
 * Quali clip cancellare per stare sotto i tetti (numero di file e byte): prima le meno forti,
 * a parità le più vecchie. Restituisce i nomi dei file .mp4 da togliere.
 */
export function pruneOrder(files: { name: string; bytes: number; mtime: number; score: number }[], keep: number, maxBytes: number): string[] {
  const order = [...files].sort((a, b) => a.score - b.score || a.mtime - b.mtime)
  let count = files.length
  let bytes = files.reduce((s, f) => s + f.bytes, 0)
  const drop: string[] = []
  for (const f of order) {
    if (count <= keep && bytes <= maxBytes) break
    drop.push(f.name)
    count--
    bytes -= f.bytes
  }
  return drop
}

/** Nome di file sicuro e leggibile: data, ora e tipo. */
export function clipName(h: Pick<Highlight, 'at' | 'kind'>): string {
  const d = new Date(h.at).toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15)
  return `${d}-${h.kind.replace(/[^a-z0-9-]/gi, '')}`
}
