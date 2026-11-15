/**
 * Tagliaclip di VAEL: legge i momenti forti dal server e ritaglia la registrazione circolare
 * dello stream verticale (scritta da deploy/stream.sh) in clip MP4 pronte per TikTok/Shorts/Reels,
 * con un file .json accanto (titolo, didascalia, hashtag). Non pubblica nulla da solo.
 *
 * Uso: VAEL_ADMIN_TOKEN=... node dist/clips/main.js
 */
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { captionOf, type Highlight } from '../server/highlights.js'
import { choose, clipName, pickSegments, pruneOrder, type Segment } from './cut.js'

const run = promisify(execFile)
const API = process.env.VAEL_API ?? 'http://127.0.0.1:8080'
const TOKEN = process.env.VAEL_ADMIN_TOKEN ?? ''
const BUFFER = process.env.VAEL_CLIP_BUFFER ?? '/var/lib/vael-stream/buffer'
const OUT = process.env.VAEL_CLIPS_OUT ?? '/var/lib/vael-clips'
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg'
const SEG_S = Number(process.env.VAEL_CLIP_SEG_S ?? 4)
/** quanto dura il buffer circolare (segment_wrap * SEG_S) */
const BUFFER_S = Number(process.env.VAEL_CLIP_BUFFER_S ?? 480)
const PRE_S = Number(process.env.VAEL_CLIP_PRE_S ?? 22)
const POST_S = Number(process.env.VAEL_CLIP_POST_S ?? 18)
/**
 * Solo i momenti rari (12/11/2026): eventi del clima (9), incendi veri (8), casate oltre 30 (8).
 * Fughe, specie nuove ed estinzioni (5-6) succedono ogni ora e riempivano il disco dell'HP.
 */
const MIN_SCORE = Number(process.env.VAEL_CLIP_MIN_SCORE ?? 7)
/** al massimo una clip ogni N minuti e M al giorno: meglio poche e belle */
const GAP_MIN = Number(process.env.VAEL_CLIP_GAP_MIN ?? 45)
const PER_DAY = Number(process.env.VAEL_CLIP_PER_DAY ?? 4)
const KEEP = Number(process.env.VAEL_CLIP_KEEP ?? 60)
/** tetto di spazio della cartella: oltre, si cancellano prima le clip meno forti, poi le più vecchie */
const MAX_MB = Number(process.env.VAEL_CLIP_MAX_MB ?? 1500)

let since = Date.now()
const pending: Highlight[] = []
let lastClip = 0
let today = ''
let todayCount = 0

/** Al riavvio il conto del giorno riparte da ciò che è già sul disco (prima ripartiva da zero a ogni riavvio). */
async function restoreCounters(): Promise<void> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  for (const c of await listClips()) {
    if (c.name.startsWith(day)) todayCount++
    lastClip = Math.max(lastClip, c.mtime)
  }
  today = new Date().toISOString().slice(0, 10)
}

interface ClipFile {
  name: string
  bytes: number
  mtime: number
  score: number
}

async function listClips(): Promise<ClipFile[]> {
  const out: ClipFile[] = []
  for (const f of await readdir(OUT).catch(() => [] as string[])) {
    if (!f.endsWith('.mp4')) continue
    const s = await stat(join(OUT, f)).catch(() => null)
    if (!s) continue
    let score = 0
    try {
      score = Number(JSON.parse(await readFile(join(OUT, f.replace(/\.mp4$/, '.json')), 'utf8')).score) || 0
    } catch {
      // clip senza scheda: conta come la meno forte
    }
    out.push({ name: f, bytes: s.size, mtime: s.mtimeMs, score })
  }
  return out
}

async function poll(): Promise<void> {
  const r = await fetch(`${API}/api/highlights?since=${since}`, { headers: { authorization: `Bearer ${TOKEN}` }, signal: AbortSignal.timeout(5000) })
  if (!r.ok) throw new Error(`highlights: ${r.status}`)
  const data = (await r.json()) as { now: number; highlights: Highlight[] }
  for (const h of data.highlights) {
    pending.push(h)
    since = Math.max(since, h.at)
  }
  // dimentica ciò che è uscito dal buffer
  const old = Date.now() - BUFFER_S * 1000
  for (let i = pending.length - 1; i >= 0; i--) if (pending[i].at < old) pending.splice(i, 1)
}

async function segments(): Promise<Segment[]> {
  const out: Segment[] = []
  for (const f of await readdir(BUFFER).catch(() => [] as string[])) {
    if (!f.endsWith('.ts')) continue
    const p = join(BUFFER, f)
    const s = await stat(p).catch(() => null)
    if (s && s.size > 0) out.push({ path: p, end: s.mtimeMs })
  }
  return out
}

export async function cut(h: Highlight, segs: Segment[]): Promise<string | null> {
  const use = pickSegments(segs, h.at, PRE_S, POST_S, SEG_S)
  if (use.length < Math.ceil((PRE_S + POST_S) / SEG_S) * 0.6) {
    console.error(`clip ${h.kind}: too few segments (${use.length}), skipped`)
    return null
  }
  await mkdir(OUT, { recursive: true })
  const name = clipName(h)
  const mp4 = join(OUT, `${name}.mp4`)
  // concat a livello di protocollo: i segmenti .ts si uniscono senza ricodificare
  await run(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', `concat:${use.map((s) => s.path).join('|')}`, '-c', 'copy', '-bsf:a', 'aac_adtstoasc', '-movflags', '+faststart', mp4], {
    timeout: 120_000,
  })
  const { caption, hashtags } = captionOf(h)
  await writeFile(join(OUT, `${name}.json`), JSON.stringify({ title: h.title, caption, hashtags, kind: h.kind, score: h.score, at: new Date(h.at).toISOString(), tick: h.tick }, null, 2))
  return mp4
}

async function prune(): Promise<void> {
  const files = await listClips()
  const drop = pruneOrder(files, KEEP, MAX_MB * 1024 * 1024)
  for (const f of drop) {
    await rm(join(OUT, f), { force: true })
    await rm(join(OUT, f.replace(/\.mp4$/, '.json')), { force: true })
  }
  if (drop.length) console.log(`[clips] pruned ${drop.length} clips (cap ${KEEP} files, ${MAX_MB} MB)`)
}

async function tick(): Promise<void> {
  await poll()
  const now = Date.now()
  const day = new Date(now).toISOString().slice(0, 10)
  if (day !== today) {
    today = day
    todayCount = 0
  }
  if (now - lastClip < GAP_MIN * 60_000 || todayCount >= PER_DAY) return
  const h = choose(pending, now, MIN_SCORE, POST_S, BUFFER_S)
  if (!h) return
  pending.splice(pending.indexOf(h), 1)
  const mp4 = await cut(h, await segments())
  if (!mp4) return
  lastClip = now
  todayCount++
  console.log(`[clips] ${mp4} — ${h.title}`)
  await prune()
}

if (process.argv[1]?.endsWith('main.js') || process.argv[1]?.endsWith('main.ts')) {
  if (!TOKEN) {
    console.error('VAEL_ADMIN_TOKEN is required')
    process.exit(1)
  }
  let busy = true
  restoreCounters()
    .then(prune)
    .catch((e) => console.error(`clips: ${e?.message ?? e}`))
    .finally(() => (busy = false))
  setInterval(() => {
    if (busy) return
    busy = true
    tick()
      .catch((e) => console.error(`clips: ${e?.message ?? e}`))
      .finally(() => (busy = false))
  }, 10_000)
  console.log(`clips: ${API} -> ${OUT} (buffer ${BUFFER}, min score ${MIN_SCORE}, every ${GAP_MIN} min, ${PER_DAY}/day)`)
}
