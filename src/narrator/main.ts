/**
 * Narratore di VAEL: un processo a parte che ascolta il mondo come un renderer, sceglie i fatti
 * notevoli e li racconta in una frase breve (in inglese, per il pubblico).
 * - Senza modello: frasi da modello fisso, sempre vere.
 * - Con Ollama (VAEL_NARRATOR_LLM): il modello riformula SOLO i fatti dati; se la frase non contiene
 *   i nomi giusti o è strana, si usa quella fissa. Il modello non entra mai nella simulazione.
 *
 * Uso: VAEL_ADMIN_TOKEN=... node dist/narrator/main.js
 */
import WebSocket from 'ws'
import type { ServerMsg, SimEvent } from '../shared/protocol.js'
import { cleanNarration, factCheck } from '../server/narration.js'

const API = process.env.VAEL_API ?? 'http://127.0.0.1:8080'
const WS_URL = process.env.VAEL_WS ?? API.replace(/^http/, 'ws') + '/ws'
const TOKEN = process.env.VAEL_ADMIN_TOKEN ?? ''
const LLM = process.env.VAEL_NARRATOR_LLM ?? '' // es. http://ollama.lan:11434
const MODEL = process.env.VAEL_NARRATOR_MODEL ?? 'qwen3.5:4b'
/** pausa minima tra due frasi, e ogni quanto raccontare comunque il mondo */
const MIN_GAP_S = Number(process.env.VAEL_NARRATOR_GAP_S ?? 75)
const AMBIENT_S = Number(process.env.VAEL_NARRATOR_AMBIENT_S ?? 300)
/** il modello gira sulla CPU dell'HP (~20 s a frase): lo si usa solo per i fatti importanti */
const LLM_MIN_PRIORITY = Number(process.env.VAEL_NARRATOR_LLM_MIN_PRIORITY ?? 7)
const LLM_TIMEOUT_S = Number(process.env.VAEL_NARRATOR_LLM_TIMEOUT_S ?? 60)

interface Fact {
  priority: number
  /** frase vera di riserva */
  text: string
  /** fatti grezzi per il modello */
  facts: Record<string, unknown>
  /** nomi che la frase deve contenere */
  must: string[]
  at: number
}

const names = new Map<number, string>()
const speciesNames = new Map<number, string>()
let state = { pop: 0, species: 0, dark: 0, season: 'spring', weather: 'mild', event: null as string | null }
const queue: Fact[] = []
let lastSaid = 0
let lastAmbient = Date.now()
const firsts = new Set<string>()

const nameOf = (id: number) => names.get(id) ?? 'a creature'
/** 8.6c: leggende: i fatti importanti già detti, da raccontare di nuovo nei momenti vuoti, come memoria del mondo */
const legends: Fact[] = []
let lastLegend = Date.now()
function remember(f: Fact): void {
  if (f.priority < 6 || 'remembered' in f.facts) return
  if (legends.some((l) => l.text === f.text)) return
  legends.push(f)
  if (legends.length > 40) legends.shift()
}
/** una leggenda = un fatto vero di almeno mezz'ora fa, ripresentato come ricordo; nessun dettaglio nuovo */
function legend(now: number): Fact | null {
  const old = legends.filter((l) => now - l.at > 30 * 60_000)
  if (!old.length) return null
  const l = old[Math.floor(Math.random() * old.length)]
  const h = Math.round((now - l.at) / 3_600_000)
  const when = h < 1 ? 'Not long ago' : h < 24 ? `${h} hours ago` : `${Math.round(h / 24)} days ago`
  return { priority: 1, text: `They still tell of it. ${when}: ${l.text}`, facts: { ...l.facts, remembered: true, hoursAgo: h }, must: l.must, at: now }
}
/** frasi dette di recente: lo stesso fatto due volte di fila annoia */
const recent: string[] = []
function push(f: Omit<Fact, 'at'>): void {
  if (recent.includes(f.text) || queue.some((q) => q.text === f.text)) return
  queue.push({ ...f, at: Date.now() })
  queue.sort((a, b) => b.priority - a.priority || b.at - a.at)
  if (queue.length > 30) queue.length = 30
}

const CLIMATE_TEXT: Record<string, [string, string]> = {
  drought: ['A drought begins. The ponds shrink and food grows scarce.', 'The drought is over. Green returns to the valley.'],
  superbloom: ['A superbloom! Food is everywhere for a while.', 'The superbloom fades. Back to ordinary days.'],
  longnight: ['A long night is coming, and with it more Shades.', 'Dawn, at last. The long night is over.'],
  strangers: ['Strangers arrive from beyond the edge of the world.', ''],
}
const WEATHER_TEXT: Record<string, string> = { mild: 'mild', rain: 'rainy', dry: 'dry' }

function onEvent(e: SimEvent): void {
  switch (e.t) {
    case 'climate': {
      const t = CLIMATE_TEXT[e.kind]?.[e.phase === 'start' ? 0 : 1]
      if (t) push({ priority: 10, text: t, facts: { event: e.kind, phase: e.phase }, must: [] })
      break
    }
    case 'fire':
      push({ priority: 10, text: 'Fire. The dry brush burns, and the creatures flee the smoke. Ash today, new grass tomorrow.', facts: { event: 'fire' }, must: [] })
      break
    case 'blackout': {
      const h = Math.max(1, Math.round(e.sleptS / 3600))
      push({ priority: 9, text: e.sleptS >= 3600 ? `The world wakes after ${h} hours of darkness. Nothing moved while it slept.` : 'The world wakes after a long dark. Nothing moved while it slept.', facts: { event: 'blackout', sleptHours: h }, must: [] })
      break
    }
    case 'season':
      push({ priority: 8, text: `${cap(e.season)} arrives, and it will be ${WEATHER_TEXT[e.weather]}.`, facts: { season: e.season, weather: e.weather }, must: [] })
      break
    case 'species':
      if (e.from !== null) {
        speciesNames.set(e.id, e.name)
        push({ priority: 7, text: `A new species is born: the ${e.name}.`, facts: { newSpecies: e.name, parentSpecies: speciesNames.get(e.from) ?? null }, must: [e.name] })
      } else speciesNames.set(e.id, e.name)
      break
    case 'extinct':
      push({ priority: 7, text: `The last of the ${e.name} is gone. The species is extinct.`, facts: { extinctSpecies: e.name }, must: [e.name] })
      break
    case 'fruit': {
      const who = e.by.map(nameOf)
      push({ priority: firsts.has('fruit') ? 3 : 6, text: `${who.join(' and ')} cracked a fruit together.`, facts: { cooperation: 'two creatures opened a big fruit together', who }, must: who })
      firsts.add('fruit')
      break
    }
    case 'predation': {
      const pr = e.by === 'prowler' ? 'Prowler' : 'Shade'
      const where = e.by === 'prowler' ? 'in broad daylight' : 'in the dark'
      if (e.killed) push({ priority: 4, text: `${nameOf(e.id)} was carried away by a ${pr} ${where}, and the valley goes on.`, facts: { predator: pr, victim: nameOf(e.id) }, must: [nameOf(e.id)] })
      else push({ priority: 3, text: `${nameOf(e.id)} escaped a ${pr}, shaken but alive.`, facts: { predator: pr, survivor: nameOf(e.id) }, must: [nameOf(e.id)] })
      break
    }
    case 'predhit': {
      const pr = e.kind === 'prowler' ? 'Prowler' : 'Shade'
      push({ priority: 3, text: `${nameOf(e.id)} turned and struck back at a ${pr}.`, facts: { defender: nameOf(e.id), predator: pr }, must: [nameOf(e.id)] })
      break
    }
    case 'preddeath': {
      const pr = e.kind === 'prowler' ? 'Prowler' : 'Shade'
      if (e.cause === 'killed' && e.by !== undefined) push({ priority: 6, text: `${nameOf(e.by)} and the others stood together, and a ${pr} will hunt no more.`, facts: { predator: pr, slayer: nameOf(e.by) }, must: [nameOf(e.by)] })
      else push({ priority: 2, text: `A ${pr} grew weak and faded into the mist. The hunters have their hungers too.`, facts: { predator: pr }, must: [] })
      break
    }
    case 'predbirth':
      push({ priority: 2, text: `A young ${e.kind === 'prowler' ? 'Prowler' : 'Shade'} was born: the hunters have lineages now.`, facts: { predator: e.kind }, must: [] })
      break
    case 'leader':
      if (e.phase === 'rise') push({ priority: 6, text: `${nameOf(e.id)} has become a leader: ${e.followers} others now sing the song they learned from them.`, facts: { leader: nameOf(e.id), followers: e.followers }, must: [nameOf(e.id)] })
      else push({ priority: 3, text: `${nameOf(e.id)} is a leader no more; the followers have found other songs.`, facts: { former: nameOf(e.id) }, must: [nameOf(e.id)] })
      break
    case 'landmark':
      if (e.phase === 'rise') push({ priority: 5, text: `A place has a name now: ${e.name}. They go there to sing, though there is nothing to eat.`, facts: { place: e.name }, must: [] })
      else push({ priority: 2, text: `${e.name} is forgotten; no one sings there any more.`, facts: { place: e.name }, must: [] })
      break
    case 'cult':
      if (e.phase === 'rise') push({ priority: 6, text: `At ${e.placeName} almost every song is sung by the House of ${e.houseName}: a place has become theirs, though nothing grows there to eat.`, facts: { place: e.placeName, house: e.houseName, share: e.share }, must: [] })
      else push({ priority: 2, text: `${e.placeName} is no longer the gathering place of the House of ${e.houseName}.`, facts: { place: e.placeName, house: e.houseName }, must: [] })
      break
    case 'wall':
      push({ priority: 5, text: `Stones have been set in a line, ${e.stones} of them: the first walls of this world, and the Shades cannot cross them.`, facts: { stones: e.stones }, must: [] })
      break
    case 'rescue':
      push({ priority: 5, text: `Strangers came over the border: ${e.count} newcomers who know ${['the meadows', 'the waters', 'the berry groves'][e.niche] ?? 'far lands'}, a way of life this world had nearly lost.`, facts: { newcomers: e.count }, must: [] })
      break
    case 'house':
      if (e.phase === 'rise')
        push({ priority: 7, text: `The House of ${e.name} now counts ${e.count} living members, ${e.generations} generations on.`, facts: { house: e.name, living: e.count, generations: e.generations }, must: [e.name] })
      else push({ priority: 6, text: `The House of ${e.name} is no more, after ${e.count} lives.`, facts: { house: e.name, lives: e.count, generations: e.generations }, must: [e.name] })
      break
    case 'give':
      if (!firsts.has('give') || Math.random() < 0.05)
        push({ priority: 2, text: `${nameOf(e.id)} shared food with ${nameOf(e.target)}.`, facts: { giver: nameOf(e.id), receiver: nameOf(e.target) }, must: [nameOf(e.id)] })
      firsts.add('give')
      break
    case 'nest':
      if (e.size >= 10) push({ priority: 3, text: `A nest of ${e.size} stones and twigs has grown, though nobody planned it.`, facts: { nestSize: e.size }, must: [] })
      break
    case 'intervention':
      push({ priority: 5, text: e.kind === 'food_rain' ? `${e.by} sent a light full of food.` : `${e.by} sent a light from the sky.`, facts: { light: e.kind, by: e.by }, must: [e.by] })
      break
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function ambient(): Fact {
  const time = state.dark > 0.7 ? 'night' : state.dark > 0.35 ? 'twilight' : 'day'
  return {
    priority: 1,
    text: `${cap(time)} in the valley: ${state.pop} creatures of ${state.species} species, a ${WEATHER_TEXT[state.weather]} ${state.season}.`,
    facts: { timeOfDay: time, creatures: state.pop, species: state.species, season: state.season, weather: state.weather },
    must: [],
    at: Date.now(),
  }
}

/** se il modello non risponde 3 volte di fila, si riprova fra 10 minuti (intanto frasi fisse) */
let llmFailures = 0
let llmPausedUntil = 0
function llmFailed(): null {
  if (++llmFailures >= 3) {
    llmFailures = 0
    llmPausedUntil = Date.now() + 10 * 60_000
    console.error('narrator: model unreachable, template sentences for 10 minutes')
  }
  return null
}

/** Chiede al modello una riformulazione; null se non disponibile o non affidabile. */
async function rephrase(f: Fact): Promise<string | null> {
  if (!LLM || f.priority < LLM_MIN_PRIORITY || Date.now() < llmPausedUntil) return null
  const prompt = `You narrate a gentle live stream about tiny artificial creatures in a painted valley.
Rewrite the FACT as ONE short, warm English sentence (max 25 words). Use only the facts given; do not invent anything; keep every name exactly as written; write numbers as digits; no emojis, no hashtags, no quotes.
FACT: ${f.text}
DETAILS: ${JSON.stringify(f.facts)}
Sentence:`
  try {
    const r = await fetch(`${LLM}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, prompt, stream: false, think: false, options: { temperature: 0.7, num_predict: 70 } }),
      signal: AbortSignal.timeout(LLM_TIMEOUT_S * 1000),
    })
    if (!r.ok) return llmFailed()
    llmFailures = 0
    const data = (await r.json()) as { response?: string }
    const out = cleanNarration((data.response ?? '').replace(/^["'\s]+|["'\s]+$/g, '').split('\n')[0])
    if (out.length < 15 || out.length > 180) return null
    if (!f.must.every((n) => out.includes(n))) return null
    // numeri scritti in lettere: non verificabili, quindi no
    if (/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|hundred|thousand|dozen)\b/i.test(out)) return null
    // numeri in cifre: solo quelli presenti nei fatti
    const allowed = new Set((JSON.stringify(f.facts) + f.text).match(/\d+/g) ?? [])
    if ((out.match(/\d+/g) ?? []).some((n) => !allowed.has(n))) return null
    // niente nomi inventati, niente affermazioni che i fatti non contengono
    const why = factCheck(out, f.text, f.facts)
    if (why) {
      console.log(`[narrator:rejected] ${why}: ${out}`)
      return null
    }
    return out
  } catch {
    return llmFailed()
  }
}

async function say(text: string, source = 'template'): Promise<void> {
  try {
    const r = await fetch(`${API}/api/narration`, {
      method: 'POST',
      headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) console.error(`narration rejected: ${r.status}`)
    else console.log(`[narrator:${source}] ${text}`)
  } catch (e: any) {
    console.error(`narration failed: ${e?.message}`)
  }
}

let busy = false
async function tick(): Promise<void> {
  if (busy) return
  const now = Date.now()
  if (now - lastSaid < MIN_GAP_S * 1000) return
  // i fatti vecchi di più di 3 minuti non sono più notizie
  while (queue.length && now - queue[queue.length - 1].at > 180_000) queue.pop()
  let f = queue.shift()
  if (!f && now - lastAmbient > AMBIENT_S * 1000 && state.pop > 0) {
    // nei momenti vuoti si alternano il quadro del momento e una leggenda (un fatto vero del passato)
    f = (now - lastLegend > 2 * AMBIENT_S * 1000 && legend(now)) || ambient()
    if ('remembered' in f.facts) lastLegend = now
    lastAmbient = now
  }
  if (!f) return
  busy = true
  lastSaid = now
  remember(f)
  recent.push(f.text)
  if (recent.length > 20) recent.shift()
  try {
    const r = await rephrase(f)
    await say(r ?? f.text, r ? 'model' : 'template')
  } finally {
    busy = false
  }
}

function connect(): void {
  const ws = new WebSocket(WS_URL)
  ws.on('message', (raw) => {
    const m = JSON.parse(String(raw)) as ServerMsg
    if (m.type === 'hello') {
      for (const l of m.looks) names.set(l.id, l.name)
      for (const s of m.species) speciesNames.set(s.id, s.name)
      return
    }
    if (m.type !== 'frame') return
    for (const l of m.looks) names.set(l.id, l.name)
    state.dark = m.dark
    state.pop = m.c.length / 8
    if (m.species) state.species = m.species.filter((s) => s.count > 0).length
    if (m.climate) {
      state.season = m.climate.season
      state.weather = m.climate.weather
      state.event = m.climate.event
    }
    for (const e of m.events) {
      onEvent(e)
      if (e.t === 'death') names.delete(e.id)
    }
    if (names.size > 5000) names.clear()
  })
  ws.on('close', () => setTimeout(connect, 3000))
  ws.on('error', () => {})
}

if (!TOKEN) {
  console.error('VAEL_ADMIN_TOKEN is required')
  process.exit(1)
}
connect()
setInterval(() => void tick(), 2000)
console.log(`narrator: ${WS_URL}${LLM ? `, model ${MODEL} at ${LLM}` : ', template sentences only'}`)
