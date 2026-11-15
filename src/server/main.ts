import { generateMap, mapFromName, SCREEN_H } from '../sim/worldgen.js'
/**
 * VAEL v2 - server.
 * Un solo processo: simulazione a tick fissi, WebSocket verso i renderer,
 * file statici, log di eventi e metriche per la ricerca, salvataggi periodici.
 */
import { cullFrame, parseView, type Rect } from '../shared/interest.js'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { copyFile, mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { appendFileSync, closeSync, existsSync, fsyncSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from 'node:fs'
import { RotatingLog } from './rotlog.js'
import { cleanNarration, publicName } from './narration.js'
import { highlightOf, type Highlight } from './highlights.js'
import { creatureName } from '../sim/names.js'
import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { extname, join, normalize, resolve } from 'node:path'
import { WebSocketServer, type WebSocket } from 'ws'
import { SEASONS, World, type Intervention } from '../sim/world.js'
import { CONFIG } from '../sim/config.js'
import { GENE_INDEX } from '../sim/genome.js'
import { MAPS, MEADOW } from '../sim/map.js'
import { VEG_CELL } from '../sim/vegetation.js'
import { EXP, setExperiments } from '../sim/experiments.js'
import type { VegInfo, FrameMsg, GenesisInfo, HelloMsg, SimEvent } from '../shared/protocol.js'
import { pickReplays, type Replay } from './replay.js'

const PORT = Number(process.env.PORT ?? 8080)

/** P6b/P7: taglia di un predatore per il disegno (i giovani crescono in 20 minuti); 1 per quelli classici */
function predSize(p: { age?: number; genes?: number[] }): number {
  if (!p.genes) return 1
  return Math.min(1, 0.5 + ((p.age ?? 18000) / 18000) * 0.5)
}
const HOST = process.env.HOST ?? '0.0.0.0'
const DATA = resolve(process.env.VAEL_DATA ?? 'data')
const PUBLIC = resolve('public')
/** ogni quanto si salva: un blackout costa al massimo questo tempo di mondo (gli interventi si rigiocano) */
const SAVE_EVERY_MS = Number(process.env.VAEL_SAVE_EVERY_S ?? 60) * 1000
const STATE_FILE = join(DATA, 'world.json')
/** il salvataggio precedente: se l'ultimo è rotto (corrente mancata durante la scrittura) si riparte da qui */
const PREV_FILE = join(DATA, 'world.prev.json')
/** Un mondo nuovo nasce solo al primo avvio o se esiste questo file (lo crea chi decide, poi viene cancellato). */
const GENESIS_FILE = join(DATA, 'GENESIS')
/** oltre questa assenza il risveglio diventa un evento raccontato ("The long dark") */
const BLACKOUT_MIN_S = Number(process.env.VAEL_BLACKOUT_MIN_S ?? 600)
/** un istante per riga per ogni crash: 3 in 10 minuti = ciclo di crash, si va in attesa */
const CRASH_FILE = join(DATA, 'crashes.log')
let inStep = false
/** solo per i test di resilienza: lancia un'eccezione dentro il tick indicato */
const TEST_CRASH_AT = Number(process.env.VAEL_TEST_CRASH_AT_TICK ?? 0)
/** Token per gli interventi (donazioni, pannello admin). Senza token l'endpoint è spento. */
const ADMIN_TOKEN = process.env.VAEL_ADMIN_TOKEN ?? ''
/** D1: token separato per le API esterne (ponte chat, donazioni, narratore, tagliaclip); se manca vale quello della Regia */
const API_TOKEN = process.env.VAEL_API_TOKEN ?? ''
/** D1: origini (schema://host[:porta]) ammesse per il WebSocket oltre a quella del server stesso */
const ALLOWED_ORIGINS = new Set((process.env.VAEL_ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean))
/** Tetto di interventi per ora: il mondo deve restare loro, non nostro. */
const INTERVENTIONS_PER_HOUR = Number(process.env.VAEL_INTERVENTIONS_PER_HOUR ?? 30)
/** Oltre questa memoria il processo salva ed esce: systemd lo riavvia pulito (rete di sicurezza contro i leak). */
const MAX_RSS_MB = Number(process.env.VAEL_MAX_RSS_MB ?? 1500)
const MAX_CLIENTS = Number(process.env.VAEL_MAX_CLIENTS ?? 16)
const BACKUPS = join(DATA, 'backups')
/** backup orari tenuti; i giornalieri (uno per data) sono tenuti 30 giorni */
const KEEP_HOURLY = 48
const KEEP_DAILY = 30
/** versione del codice, mostrata in dashboard (impostata dal deploy) */
const VERSION = process.env.VAEL_VERSION ?? 'dev'
/** le donazioni hanno una quota loro (non consumano quella della regia) e un tetto per persona */
const DONATIONS_PER_HOUR = Number(process.env.VAEL_DONATIONS_PER_HOUR ?? 60)
const DONATIONS_PER_USER_HOUR = Number(process.env.VAEL_DONATIONS_PER_USER_HOUR ?? 3)

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.map': 'application/json',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
}

async function backupFiles(): Promise<string[]> {
  const names = await readdir(BACKUPS).catch(() => [] as string[])
  return names.filter((n) => /^world-.*\.json$/.test(n)).sort().reverse()
}

interface Loaded {
  world: World
  /** quando era stato salvato (ms), se il file lo dice */
  savedAt: number | null
}

async function tryLoad(file: string): Promise<Loaded> {
  const data = JSON.parse(await readFile(file, 'utf8'))
  return { world: World.fromJSON(data), savedAt: typeof data.savedAt === 'number' ? data.savedAt : null }
}

/**
 * Riprende il mondo, nell'ordine: world.json, world.prev.json, backup orari e giornalieri.
 * Non crea MAI un mondo nuovo da solo se esiste una storia: in quel caso restituisce null
 * (modalità d'attesa) e decide un umano. Un mondo nuovo nasce solo al primo avvio assoluto
 * o se è presente il file GENESIS.
 */
async function loadWorld(): Promise<Loaded | null> {
  await mkdir(DATA, { recursive: true })
  await mkdir(BACKUPS, { recursive: true })
  const backups = await backupFiles()
  const genesis = existsSync(GENESIS_FILE)
  const anyHistory = existsSync(STATE_FILE) || existsSync(PREV_FILE) || backups.length > 0
  if (genesis || !anyHistory) {
    if (genesis) {
      // decisione umana: la storia vecchia resta da parte, mai cancellata
      const stamp = Date.now()
      for (const f of [STATE_FILE, PREV_FILE]) if (existsSync(f)) await rename(f, join(DATA, `world.retired-${stamp}-${f.endsWith('prev.json') ? 'prev' : 'last'}.json`))
      await rm(GENESIS_FILE, { force: true })
    }
    const seed = process.env.VAEL_SEED ? Number(process.env.VAEL_SEED) : randomInt(1, 2 ** 31)
    // regole del mondo nuovo (interruttori di src/sim/experiments.ts): solo alla nascita, poi viaggiano con il salvataggio
    // regole del mondo nuovo: da VAEL_EXP (JSON) o da un file VAEL_EXP_FILE (più comodo per le virgolette)
    const expText = process.env.VAEL_EXP_FILE ? readFileSync(process.env.VAEL_EXP_FILE, 'utf8') : process.env.VAEL_EXP
    if (expText) {
      setExperiments(JSON.parse(expText))
      log(`regole del mondo nuovo: ${expText.replace(/\s+/g, ' ')}`)
    }
    const w = new World(seed)
    // fondatori dal laboratorio (EXP.foundersFile), come nel laboratorio stesso
    const gm = /^(\d+)x(\d+)$/.exec(EXP.genMap)
    w.genesis(gm ? generateMap(seed, Number(gm[1]), Number(gm[2])) : MEADOW, EXP.foundersFile ? JSON.parse(readFileSync(EXP.foundersFile, 'utf8')) : undefined)
    log(genesis ? `GENESIS richiesta: nuovo mondo, seed ${seed} (il vecchio è in world.retired-*)` : `primo avvio: nuovo mondo, seed ${seed}`)
    return { world: w, savedAt: null }
  }
  const tried: string[] = []
  for (const file of [STATE_FILE, PREV_FILE, ...backups.map((n) => join(BACKUPS, n))]) {
    if (!existsSync(file)) continue
    try {
      const l = await tryLoad(file)
      if (tried.length) log(`ATTENZIONE: ${tried.join('; ')} -> ripreso da ${file}`)
      log(`mondo ripreso: seed ${l.world.seed}, tick ${l.world.tick}, ${l.world.creatures.length} creature`)
      if (file !== STATE_FILE && existsSync(STATE_FILE)) await rename(STATE_FILE, join(DATA, `world.broken-${Date.now()}.json`)).catch(() => {})
      return l
    } catch (e: any) {
      tried.push(`${file.split(/[\\/]/).pop()} non caricabile (${e?.message ?? e})`)
    }
  }
  log(`MODALITÀ D'ATTESA: nessun salvataggio caricabile. ${tried.join('; ')}`)
  log(`per ripartire: ripristinare un world.json valido, oppure creare ${GENESIS_FILE} per un mondo nuovo, poi riavviare`)
  return null
}

let lastSaveAt = 0
let saving = false

function snapshot(world: World): string {
  // F8: nei mondi generati (grandi) i cervelli si salvano compatti; il prato di lancio resta nel formato di sempre
  return JSON.stringify({ ...world.toJSON(world.mapName.startsWith('gen-')), savedAt: Date.now() })
}

/** fsync della cartella: rende durevole il rename (su Windows non si può, e va bene così) */
async function syncDir(): Promise<void> {
  try {
    const d = await open(DATA, 'r')
    try {
      await d.sync()
    } finally {
      await d.close()
    }
  } catch {
    /* non supportato */
  }
}

/**
 * Salvataggio durevole: file temporaneo + fsync, il salvataggio vecchio diventa world.prev.json,
 * poi rename e fsync della cartella. Se la corrente manca in qualsiasi momento resta almeno
 * un file completo tra world.json e world.prev.json.
 */
async function save(world: World): Promise<void> {
  if (saving) return
  saving = true
  try {
    const tmp = STATE_FILE + '.tmp'
    const fh = await open(tmp, 'w')
    try {
      await fh.writeFile(snapshot(world))
      await fh.sync()
    } finally {
      await fh.close()
    }
    if (existsSync(STATE_FILE)) await rename(STATE_FILE, PREV_FILE)
    await rename(tmp, STATE_FILE)
    await syncDir()
    lastSaveAt = Date.now()
  } finally {
    saving = false
  }
}

/** Salvataggio sincrono, solo per l'uscita d'emergenza (eccezione non gestita, memoria oltre soglia). */
function saveSync(world: World): void {
  const tmp = STATE_FILE + '.sync.tmp'
  const fd = openSync(tmp, 'w')
  try {
    writeSync(fd, snapshot(world))
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  if (existsSync(STATE_FILE)) renameSync(STATE_FILE, PREV_FILE)
  renameSync(tmp, STATE_FILE)
}

/** Backup orario (world-YYYYMMDD-HH.json) e giornaliero (world-YYYYMMDD-day.json), con potatura. */
async function backup(): Promise<void> {
  const d = new Date().toISOString()
  const day = d.slice(0, 10).replace(/-/g, '')
  const hour = d.slice(11, 13)
  await copyFile(STATE_FILE, join(BACKUPS, `world-${day}-${hour}.json`))
  await copyFile(STATE_FILE, join(BACKUPS, `world-${day}-day.json`))
  const all = await backupFiles()
  const hourly = all.filter((n) => !n.endsWith('-day.json'))
  const daily = all.filter((n) => n.endsWith('-day.json'))
  for (const n of [...hourly.slice(KEEP_HOURLY), ...daily.slice(KEEP_DAILY)]) await rm(join(BACKUPS, n), { force: true })
}

function log(msg: string): void {
  console.log(`[vael ${new Date().toISOString()}] ${msg}`)
}

/** Ciclo di crash: tre uscite d'emergenza negli ultimi 10 minuti. */
function crashLoop(): boolean {
  try {
    const now = Date.now()
    const recentCrashes = readFileSync(CRASH_FILE, 'utf8')
      .split('\n')
      .map(Number)
      .filter((t) => t > 0 && now - t < 600_000)
    return recentCrashes.length >= 3
  } catch {
    return false
  }
}
if (crashLoop()) {
  log(`MODALITÀ D'ATTESA: 3 crash in 10 minuti. Per riprovare: correggere il bug, poi cancellare ${CRASH_FILE} e riavviare`)
  await runStandby()
}
const loaded = await loadWorld()
if (!loaded) await runStandby()
const world = loaded!.world
/** quanti secondi il mondo è rimasto spento (solo se oltre BLACKOUT_MIN_S) */
const sleptS = loaded!.savedAt ? Math.round((Date.now() - loaded!.savedAt) / 1000) : 0
const wokeFromDark = sleptS >= BLACKOUT_MIN_S
if (wokeFromDark) log(`risveglio dopo ${Math.round(sleptS / 60)} minuti di buio (tick ${world.tick})`)
/** interventi già applicati dopo l'ultimo salvataggio: si rigiocano allo stesso tick, così il mondo ripreso è identico */
const replays: Replay[] = await pickReplays(join(DATA, 'interventions.jsonl'), world.tick)
if (replays.length) log(`rigioco ${replays.length} interventi registrati dopo l'ultimo salvataggio`)
const logs = {
  metrics: new RotatingLog(join(DATA, 'metrics.jsonl'), 64 * 1024 * 1024, 8),
  events: new RotatingLog(join(DATA, 'events.jsonl'), 64 * 1024 * 1024, 8),
  interventions: new RotatingLog(join(DATA, 'interventions.jsonl'), 16 * 1024 * 1024, 20, 8 * 1024 * 1024, true),
  highlights: new RotatingLog(join(DATA, 'highlights.jsonl'), 4 * 1024 * 1024, 4),
}
/** momenti forti recenti, per il tagliaclip (in memoria, al massimo 300) */
const highlights: Highlight[] = []
const clients = new Set<WebSocket>()
/** F5: il rettangolo che un renderer dice di guardare; chi non lo dichiara riceve il mondo intero, come sempre */
const views = new Map<WebSocket, Rect>()
/** F5: la zona per cui ogni renderer ha ricevuto la vegetazione l'ultima volta */
const vegSent = new Map<WebSocket, Rect>()
/** in questo tick tocca mandare la vegetazione (ogni 10 secondi) */
let vegDue = false

// ------------------------------------------------------------------ genesi
/**
 * La sequenza d'apertura. Con VAEL_GENESIS_HOLD=1 un mondo al tick 0 non parte da solo: resta fermo ('waiting')
 * finché la Regia non dà il via (start_genesis); poi la sequenza dura GENESIS_S secondi ('running') e solo alla fine
 * il mondo fa il primo tick. Non tocca la simulazione: nessun tick, nessun numero casuale, nessun evento.
 * Non si può ripetere: appena il mondo ha un tick alle spalle, lo stato è 'off' per sempre.
 */
const GENESIS_HOLD = process.env.VAEL_GENESIS_HOLD === '1'
const GENESIS_S = Math.max(10, Number(process.env.VAEL_GENESIS_SECONDS ?? 96))
const GENESIS_INFO_FILE = join(DATA, 'genesis.json')
let prelude: 'off' | 'waiting' | 'running' = world.tick === 0 && GENESIS_HOLD ? 'waiting' : 'off'
let genesisAt = 0
let genesisLine = 0
/**
 * Orario della genesi in diretta (13/11): VAEL_GENESIS_AT, data ISO con il fuso (per esempio 2026-11-13T21:00:00+01:00).
 * In attesa i renderer mostrano il conto alla rovescia; all'orario la genesi parte da sola. Il via della Regia resta valido prima.
 */
const GENESIS_AT = (() => {
  const raw = process.env.VAEL_GENESIS_AT ?? ''
  if (!raw) return 0
  const ms = Date.parse(raw)
  if (!Number.isFinite(ms)) {
    log(`VAEL_GENESIS_AT non valido (${raw}): nessun via automatico`)
    return 0
  }
  return ms
})()
if (prelude === 'waiting')
  log(
    GENESIS_AT
      ? `GENESI in attesa: il mondo è fermo al tick 0, via automatico alle ${new Date(GENESIS_AT).toISOString()} (o prima, dalla Regia)`
      : 'GENESI in attesa: il mondo è fermo al tick 0, parte quando la Regia dà il via',
  )

/** nicchia di una creatura dai geni del corpo, come la conta il mondo: 0 erba, 1 acqua, 2 bacche */
function nicheOfBody(b: ArrayLike<number>): number {
  return b[GENE_INDEX.diet] > 0.6 ? 1 : b[GENE_INDEX.sweet] > 0.6 ? 2 : 0
}
/** raggio del "cuore" della genesi: più o meno quello che la telecamera verticale inquadra */
const GENESIS_HEART_R = 420
/**
 * L'ordine del risveglio. Nel prato (mondo piccolo): per nicchia e da sinistra a destra, come sempre.
 * Nel mondo generato (12 schermi, 40 creature sparse) quell'ordine faceva saltare la telecamera da un capo
 * all'altro: si parte invece dalla creatura con più vicini (il "cuore") e ci si allontana, così i primi
 * risvegli avvengono tutti nella stessa inquadratura.
 */
function genesisOrder(): { id: number; niche: number }[] {
  const cs = world.creatures
  if (!world.mapName.startsWith('gen-') || cs.length === 0) {
    return cs
      .map((c) => ({ id: c.id, niche: nicheOfBody(c.genome.body), x: c.x }))
      .sort((a, b) => a.niche - b.niche || a.x - b.x)
      .map(({ id, niche }) => ({ id, niche }))
  }
  let heart = cs[0]
  let best = -1
  for (const c of cs) {
    let n = 0
    for (const o of cs) if (o !== c && Math.hypot(o.x - c.x, o.y - c.y) < GENESIS_HEART_R) n++
    if (n > best || (n === best && c.id < heart.id)) {
      best = n
      heart = c
    }
  }
  return cs
    .map((c) => ({ id: c.id, niche: nicheOfBody(c.genome.body), d: Math.hypot(c.x - heart.x, c.y - heart.y) }))
    .sort((a, b) => a.d - b.d || a.id - b.id)
    .map(({ id, niche }) => ({ id, niche }))
}
function genesisMsg(withOrder = false): GenesisInfo | undefined {
  if (prelude === 'off') return undefined
  const g: GenesisInfo = { phase: prelude, t: prelude === 'running' ? Math.round((Date.now() - genesisAt) / 100) / 10 : 0, total: GENESIS_S }
  if (prelude === 'waiting' && GENESIS_AT) g.startsIn = Math.max(0, Math.round((GENESIS_AT - Date.now()) / 100) / 10)
  if (withOrder) g.order = genesisOrder().map((o) => o.id)
  return g
}
/** Le frasi del narratore per la genesi: scritte da noi, fisse, vere per costruzione. [frazione della durata, testo] */
function genesisLines(): [number, string][] {
  const n = [0, 0, 0]
  for (const o of genesisOrder()) n[o.niche]++
  // con un solo antenato (regole di lancio del 12/11) le frasi sulle tre nicchie non sarebbero vere
  const oneAncestor = world.founders?.length === 1
  return [
    [0.03, 'Before the first day, the land waits in the dark.'],
    [0.15, 'Light reaches VAEL for the first time. The plants answer first.'],
    oneAncestor
      ? [0.38, `${world.creatures.length} creatures wake, one by one. All of them carry the same first genome, each with small differences.`]
      : [0.38, `${world.creatures.length} creatures wake, one by one: ${n[0]} for the grass, ${n[1]} for the water, ${n[2]} for the berries.`],
    oneAncestor
      ? [0.6, 'There is one way of living today. Any other will have to be found by their descendants.']
      : [0.6, 'Each of them was shaped by generations of trial, not drawn by hand.'],
    [0.85, 'From here on nobody steers them. What follows is theirs.'],
  ]
}
/** Il via dalla Regia: una volta sola. Scrive genesis.json (data, seed, regole, prime creature) per la biblioteca. */
function startGenesis(by = 'dalla Regia'): { ok: boolean; error?: string } {
  if (prelude !== 'waiting') return { ok: false, error: prelude === 'running' ? 'la genesi è già in corso' : 'la genesi non è disponibile: il mondo è già partito' }
  genesisAt = Date.now()
  genesisLine = 0
  prelude = 'running'
  const order = genesisOrder()
  try {
    writeFileSync(
      GENESIS_INFO_FILE,
      JSON.stringify({
        startedAt: new Date(genesisAt).toISOString(),
        seconds: GENESIS_S,
        seed: world.seed,
        version: VERSION,
        rules: { ...EXP },
        first: order.map((o) => {
          const l = world.lookOf(world.creatures.find((c) => c.id === o.id)!)
          return { id: o.id, name: l.name, niche: o.niche, house: l.house, body: l.body, morph: l.morph }
        }),
      }),
    )
  } catch (e: any) {
    log(`genesi: genesis.json non scritto (${e?.message ?? e})`)
  }
  log(`GENESI: via ${by}, ${order.length} creature, ${GENESIS_S} s di sequenza, seed ${world.seed}`)
  return { ok: true }
}
let tickMsAvg = 0
let lastMetrics: unknown = null
const startedAt = Date.now()

/** P5: istantanea della vegetazione per i renderer */
/** F5: margine della vegetazione attorno alla zona guardata: la telecamera può muoversi un po' senza chiedere di nuovo */
const VEG_MARGIN = 500

/** La vegetazione di tutto il mondo, oppure (con `zone`) solo quella di una zona più un margine: nei mondi grandi è l'unico modo sostenibile. */
function vegMsg(zone?: Rect): VegInfo | undefined {
  const v = world.veg
  if (!v) return undefined
  let msg: VegInfo
  let inZone: ((x: number, y: number) => boolean) | null = null
  if (zone) {
    const c0 = Math.max(0, Math.floor((zone.x - VEG_MARGIN) / VEG_CELL))
    const r0 = Math.max(0, Math.floor((zone.y - VEG_MARGIN) / VEG_CELL))
    const c1 = Math.min(v.cols, Math.ceil((zone.x + zone.w + VEG_MARGIN) / VEG_CELL))
    const r1 = Math.min(v.rows, Math.ceil((zone.y + zone.h + VEG_MARGIN) / VEG_CELL))
    const cols = Math.max(1, c1 - c0)
    const rows = Math.max(1, r1 - r0)
    const all = v.snapshot()
    const part = Buffer.alloc(cols * rows * 4)
    for (let r = 0; r < rows; r++) part.set(all.subarray(((r0 + r) * v.cols + c0) * 4, ((r0 + r) * v.cols + c0 + cols) * 4), r * cols * 4)
    msg = { cols, rows, cell: VEG_CELL, data: part.toString('base64'), x0: c0 * VEG_CELL, y0: r0 * VEG_CELL }
    const X0 = c0 * VEG_CELL
    const Y0 = r0 * VEG_CELL
    const X1 = c1 * VEG_CELL
    const Y1 = r1 * VEG_CELL
    inZone = (x, y) => x >= X0 && x < X1 && y >= Y0 && y < Y1
  } else msg = { cols: v.cols, rows: v.rows, cell: VEG_CELL, data: Buffer.from(v.snapshot()).toString('base64') }
  const ps = world.plants
  if (ps) {
    const list = inZone ? ps.list.filter((p) => inZone!(p.x, p.y)) : ps.list
    const b = Buffer.alloc(list.length * 8)
    let k = 0
    for (const p of list) {
      const x = Math.max(0, Math.min(65535, Math.round(p.x)))
      const y = Math.max(0, Math.min(65535, Math.round(p.y)))
      b[k++] = x >> 8
      b[k++] = x & 255
      b[k++] = y >> 8
      b[k++] = y & 255
      b[k++] = Math.round(p.size * 255)
      b[k++] = Math.round(p.genes[8] * 255)
      b[k++] = Math.round(p.genes[9] * 255)
      b[k++] = (p.genes[1] > 0.5 ? 1 : 0) | (p.water ? 2 : 0) | (Math.round(p.genes[4] * 63) << 2)
    }
    msg.plants = b.toString('base64')
  }
  return msg
}

/** F5: le regioni del mondo generato (ricostruite dal nome della mappa, una volta) */
let genRegions: HelloMsg['regions'] | null | undefined
function hello(): HelloMsg {
  if (genRegions === undefined) genRegions = mapFromName(world.mapName)?.regions ?? null
  return {
    regions: genRegions ?? undefined,
    screenH: genRegions ? SCREEN_H : undefined,
    type: 'hello',
    width: world.width,
    height: world.height,
    dayTicks: CONFIG.DAY_TICKS,
    maturityTicks: CONFIG.MATURITY_TICKS,
    // chi si collega nei primi 3 minuti dopo un buio lungo vede il titolo del risveglio
    slept: wokeFromDark && Date.now() - startedAt < 180_000 ? sleptS : undefined,
    tps: CONFIG.TICKS_PER_SECOND,
    seed: world.seed,
    tick: world.tick,
    genesis: genesisMsg(true),
    minY: world.minY,
    // F5: in un mondo generato la vegetazione arriva dopo, solo per la zona che il renderer dichiara di guardare
    veg: genRegions ? undefined : vegMsg(),
    panels: MAPS[world.mapName]?.panels ?? [],
    water: world.water,
    rocks: world.rocks,
    occluders: (MAPS[world.mapName]?.occluders ?? []).map((o) => ({ poly: o.poly.map((v) => Math.round(v)), base: Math.round(o.base) })),
    patches: world.patches,
    looks: world.creatures.map((c) => world.lookOf(c)),
    species: world.speciesList(),
    lights: lightsMsg(),
  }
}

function lightsMsg(): HelloMsg['lights'] {
  return world.lights.map((l) => ({ x: Math.round(l.x), y: Math.round(l.y), r: l.r, until: l.until, food: l.food }))
}

// ------------------------------------------------------------------ interventi

/** Coda: gli interventi si applicano tra un tick e l'altro, mai a metà. */
const pending: Intervention[] = []
const recent: number[] = []
/** ultimi interventi applicati, per la dashboard (tetto 50) */
const recentInterventions: { tick: number; kind: string; by: string; at: string }[] = []
/** un campione al minuto per 24 ore: memoria, durata del tick, popolazione, renderer */
const healthHistory: { at: number; rss: number; heap: number; tickMs: number; pop: number; clients: number; lagS: number }[] = []

/** confronto a tempo costante */
function sameToken(got: string, want: string): boolean {
  if (!want) return false
  const a = createHash('sha256').update(got).digest()
  const b = createHash('sha256').update(want).digest()
  return timingSafeEqual(a, b)
}

/**
 * D1: 'admin' = Regia e azioni sul mondo (solo VAEL_ADMIN_TOKEN); 'api' = ponte chat, voti, donazioni, narratore,
 * tagliaclip (VAEL_API_TOKEN, oppure il token della Regia se quello delle API non è impostato o per compatibilità).
 */
function tokenOk(req: IncomingMessage, kind: 'admin' | 'api' = 'admin'): boolean {
  if (!ADMIN_TOKEN) return false
  const got = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (sameToken(got, ADMIN_TOKEN)) return true
  return kind === 'api' && sameToken(got, API_TOKEN)
}

/**
 * D1: il WebSocket accetta solo pagine servite da questo stesso server (Origin = Host), le origini elencate in
 * VAEL_ALLOWED_ORIGINS e i client senza Origin (strumenti, renderer in kiosk). Un sito terzo non può incorporare il flusso.
 */
let originRefusals = 0
function originOk(req: IncomingMessage): boolean {
  const origin = req.headers.origin
  if (!origin) return true
  if (ALLOWED_ORIGINS.has(origin)) return true
  try {
    const o = new URL(origin)
    const host = req.headers.host ?? ''
    if (o.host === host) return true
    if ((o.hostname === 'localhost' || o.hostname === '127.0.0.1') && (host.startsWith('localhost') || host.startsWith('127.0.0.1'))) return true
  } catch {
    /* origine malformata */
  }
  if (originRefusals++ < 20) log(`websocket rifiutato: origine ${origin} (Host ${req.headers.host ?? '?'})`)
  return false
}

async function readBody(req: IncomingMessage, limit = 2048): Promise<string> {
  let body = ''
  for await (const chunk of req) {
    body += chunk
    if (body.length > limit) throw new Error('body too large')
  }
  return body
}

async function handleIntervene(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!ADMIN_TOKEN) return json(res, { error: 'interventions disabled (VAEL_ADMIN_TOKEN not set)' }, 503)
  if (!tokenOk(req, 'api')) return json(res, { error: 'unauthorized' }, 401)
  let data: any
  try {
    data = JSON.parse(await readBody(req))
  } catch {
    return json(res, { error: 'invalid json' }, 400)
  }
  const r = queueIntervention(data)
  json(res, r.body, r.status)
}

function queueIntervention(data: any, pool: number[] = recent, perHour = INTERVENTIONS_PER_HOUR): { status: number; body: unknown } {
  const kind = data?.kind
  if (kind !== 'food_rain' && kind !== 'light') return { status: 400, body: { error: "kind must be 'food_rain' or 'light'" } }
  if (prelude !== 'off') return { status: 409, body: { error: 'the world has not started yet' } }
  const now = Date.now()
  while (pool.length && now - pool[0] > 3_600_000) pool.shift()
  if (pool.length >= perHour) return { status: 429, body: { error: 'hourly limit reached', retryInS: Math.ceil((3_600_000 - (now - pool[0])) / 1000) } }
  // posizione: quella data, oppure vicino a un gruppo di creature scelto senza toccare l'RNG del mondo
  let x = Number(data.x)
  let y = Number(data.y)
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    const cs = world.creatures
    const c = cs.length ? cs[randomInt(cs.length)] : null
    x = c ? c.x : world.width / 2
    y = c ? c.y : world.height * 0.7
  }
  // il nome va in onda: filtrato (lettere, lunghezza, parole vietate), altrimenti "a friend"
  const by = publicName(data.by)
  pool.push(now)
  pending.push({ kind, x, y, by })
  return { status: 200, body: { ok: true, queued: pending.length, leftThisHour: perHour - pool.length } }
}

// ------------------------------------------------------------------ donazioni, narratore
// Il voto del pubblico sul meteo è stato tolto il 12/11/2026: dopo la genesi nessuno sceglie il tempo del mondo.

/** donazioni già viste (piattaforma:id), quota oraria delle donazioni, donazioni per persona */
const seenDonations = new Set<string>()
const recentDonations: number[] = []
const perUser = new Map<string, number[]>()

/** Donazione da un ponte (Streamlabs, StreamElements, Twitch, YouTube, Kick): diventa un grazie del narratore, mai un intervento sul mondo. */
async function handleDonation(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!tokenOk(req, 'api')) return json(res, { error: 'unauthorized' }, 401)
  let data: any
  try {
    data = JSON.parse(await readBody(req))
  } catch {
    return json(res, { error: 'invalid json' }, 400)
  }
  const amount = Number(data?.amount)
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return json(res, { error: 'amount must be a positive number' }, 400)
  // id della donazione dalla piattaforma: un webhook ripetuto non vale due volte
  const id = String(data?.id ?? '').slice(0, 120)
  if (!id) return json(res, { error: 'id is required (the platform donation id)' }, 400)
  const key = `${String(data.platform ?? '').slice(0, 20)}:${id}`
  if (seenDonations.has(key)) return json(res, { ok: true, duplicate: true })
  seenDonations.add(key)
  if (seenDonations.size > 5000) seenDonations.delete(seenDonations.values().next().value!)
  // tetto per persona: lo spam di micro-donazioni di uno solo non riempie il cielo
  const user = String(data.user ?? '').toLowerCase().slice(0, 80)
  const now = Date.now()
  const mine = (perUser.get(user) ?? []).filter((t) => now - t < 3_600_000)
  let r: { status: number; body: unknown }
  while (recentDonations.length && now - recentDonations[0] > 3_600_000) recentDonations.shift()
  if (user && mine.length >= DONATIONS_PER_USER_HOUR) r = { status: 429, body: { error: 'per-user hourly limit reached' } }
  else if (recentDonations.length >= DONATIONS_PER_HOUR) r = { status: 429, body: { error: 'hourly limit reached' } }
  else {
    // 12/11/2026: la donazione non tocca il mondo (niente cibo, niente luce: le creature la percepirebbero).
    // Diventa solo un grazie del narratore, come quello della Regia.
    const t = queueThanks(publicName(data.user))
    r = t.ok ? { status: 200, body: { ok: true, thanks: t.name } } : { status: 429, body: { error: t.error } }
    if (t.ok) recentDonations.push(now)
    if (r.status === 200 && user) {
      mine.push(now)
      perUser.set(user, mine)
      if (perUser.size > 5000) perUser.delete(perUser.keys().next().value!)
    }
  }
  logs.interventions.write(JSON.stringify({ donation: true, id: key, platform: String(data.platform ?? '').slice(0, 20), amount, currency: String(data.currency ?? '').slice(0, 8), at: new Date().toISOString(), accepted: r.status === 200 }))
  json(res, r.body, r.status)
}

/** Frasi del narratore: testo breve, ripulito, mostrato come sottotitolo. Non tocca mai il mondo. */
let narration: string | null = null
async function handleNarration(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!tokenOk(req, 'api')) return json(res, { error: 'unauthorized' }, 401)
  let data: any
  try {
    data = JSON.parse(await readBody(req))
  } catch {
    return json(res, { error: 'invalid json' }, 400)
  }
  const text = cleanNarration(String(data?.text ?? ''))
  if (!text) return json(res, { error: 'empty or rejected text' }, 400)
  // durante la genesi parlano solo le frasi fisse
  if (prelude !== 'off') return json(res, { error: 'the world has not started yet' }, 409)
  narration = text
  json(res, { ok: true, text })
}

// ------------------------------------------------------------------ sostenitori
/**
 * Il grazie del narratore a chi sostiene il progetto. Lo mette in coda la Regia (azione 'thank'), mai il pubblico
 * direttamente. Frasi fisse scritte da noi, nessun LLM; il nome passa dal filtro dei nomi in onda.
 * Non tocca il mondo: è solo un sottotitolo, detto quando il narratore tace. Resta in supporters.jsonl per la biblioteca.
 */
const SUPPORTERS_FILE = join(DATA, 'supporters.jsonl')
const THANKS_LINES = [
  (n: string) => `Thank you, ${n}. The world stays awake a little longer.`,
  (n: string) => `${n} helps keep VAEL running. Thank you.`,
  (n: string) => `A thank you to ${n}, who helps this world go on.`,
]
const thanksQueue: string[] = []
let thanksN = 0
let lastNarrationAt = 0
function queueThanks(raw: unknown): { ok: boolean; name?: string; error?: string } {
  const name = publicName(raw)
  if (name === 'a friend' && String(raw ?? '').trim().toLowerCase() !== 'a friend') return { ok: false, error: 'nome non accettato dal filtro (troppo corto, vietato o con un link)' }
  if (thanksQueue.length >= 30) return { ok: false, error: 'troppi ringraziamenti in coda' }
  thanksQueue.push(name)
  try {
    appendFileSync(SUPPORTERS_FILE, JSON.stringify({ at: new Date().toISOString(), name }) + '\n')
  } catch (e: any) {
    log(`sostenitori: supporters.jsonl non scritto (${e?.message ?? e})`)
  }
  log(`dashboard: ringraziamento in coda per "${name}"`)
  return { ok: true, name }
}
/** Un grazie alla volta, solo a mondo partito e dopo almeno 25 s di silenzio del narratore. */
function thanksBeat(): void {
  if (narration) lastNarrationAt = Date.now()
  if (!thanksQueue.length || narration || prelude !== 'off' || Date.now() - lastNarrationAt < 25_000) return
  narration = THANKS_LINES[thanksN++ % THANKS_LINES.length](thanksQueue.shift()!)
  lastNarrationAt = Date.now()
}
setInterval(thanksBeat, 1000).unref()

/** F6: l'ultima versione dei contorni dell'acqua mandata ai renderer */
let sentWaterVersion = 0

/** F6: nuvole, suolo e pioggia per cella, un byte l'uno, più il vento */
function skyMsg(): FrameMsg['sky'] {
  const cl = world.climate
  if (!cl) return undefined
  const n = cl.cols * cl.rows
  const b = Buffer.alloc(n * 4)
  for (let i = 0; i < n; i++) {
    b[i] = Math.round(cl.clouds[i] * 255)
    b[n + i] = Math.round(cl.soil[i] * 255)
    b[2 * n + i] = Math.round(cl.rain[i] * 255)
    b[3 * n + i] = Math.round(cl.snow[i] * 255)
  }
  const w = cl.windAt(cl.t)
  return { cols: cl.cols, rows: cl.rows, cell: cl.cell, data: b.toString('base64'), wind: [Math.round(w.angle * 100), Math.round(w.speed * 100)] }
}

function climateMsg(): FrameMsg['climate'] {
  const seasonTicks = CONFIG.DAY_TICKS * CONFIG.SEASON_DAYS
  const e = world.climateEvent
  return {
    season: SEASONS[world.season()],
    weather: world.weather,
    event: e && e.kind !== 'strangers' && world.tick >= e.from ? e.kind : null,
    nextSeasonS: Math.round((seasonTicks - (world.tick % seasonTicks)) / CONFIG.TICKS_PER_SECOND),
  }
}

// ------------------------------------------------------------------ dashboard privata

/** La dashboard risponde solo da rete locale/privata (difesa in più oltre al token). */
function fromPrivateNet(req: IncomingMessage): boolean {
  const a = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '')
  if (a === '127.0.0.1' || a === '::1') return true
  if (/^10\./.test(a) || /^192\.168\./.test(a) || /^172\.(1[6-9]|2\d|3[01])\./.test(a)) return true
  // Tailscale (CGNAT 100.64.0.0/10)
  const m = /^100\.(\d+)\./.exec(a)
  return !!m && Number(m[1]) >= 64 && Number(m[1]) <= 127
}

/** ultimo battito di ogni renderer dello stream */
const beats: Partial<Record<'portrait' | 'landscape', { at: number; fps: number }>> = {}

function healthNow() {
  const mem = process.memoryUsage()
  const lagS = Math.round((performance.now() - nextTickAt) / 100) / 10
  return {
    ok: tickMsAvg < tickInterval * 0.5 && lagS < 5 && Date.now() - lastSaveAt < Math.max(SAVE_EVERY_MS * 3, 300_000),
    // F2: secondi di tempo reale lasciati cadere perché la macchina non stava dietro (il mondo è andato più piano)
    slowedS: Math.round(slowedMs / 1000),
    tick: world.tick,
    population: world.creatures.length,
    species: world.species.size,
    food: world.food.length,
    tickMs: Math.round(tickMsAvg * 1000) / 1000,
    clients: clients.size,
    uptimeS: Math.round((Date.now() - startedAt) / 1000),
    rssMb: Math.round(mem.rss / 1e6),
    heapMb: Math.round(mem.heapUsed / 1e6),
    lagS,
    lastSaveS: lastSaveAt ? Math.round((Date.now() - lastSaveAt) / 1000) : null,
    eventQueue: eventLog.length,
    logDropped: logs.metrics.dropped + logs.events.dropped + logs.interventions.dropped,
    // renderer dello stream: da quanti secondi tace e a quanti fps disegna
    renderers: Object.fromEntries(Object.entries(beats).map(([k, b]) => [k, { ageS: Math.round((Date.now() - b!.at) / 1000), fps: b!.fps }])),
  }
}

async function handleAdmin(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
  if (!fromPrivateNet(req)) return json(res, { error: 'solo rete locale' }, 403)
  if (!ADMIN_TOKEN) return json(res, { error: 'dashboard disattivata (VAEL_ADMIN_TOKEN non impostato)' }, 503)
  if (!tokenOk(req)) return json(res, { error: 'unauthorized' }, 401)
  if (path === '/api/admin/status' && req.method === 'GET') {
    const backups = (await backupFiles()).slice(0, 6)
    return json(res, {
      version: VERSION,
      seed: world.seed,
      map: world.mapName,
      dayTicks: CONFIG.DAY_TICKS,
      health: healthNow(),
      history: healthHistory,
      metrics: lastMetrics,
      species: world.speciesList(),
      interventions: recentInterventions,
      interventionsLeftThisHour: INTERVENTIONS_PER_HOUR - recent.filter((t) => Date.now() - t < 3_600_000).length,
      backups,
      maxRssMb: MAX_RSS_MB,
      climate: climateMsg(),
      houses: world.topHouses(5),
      genesis: genesisMsg() ?? null,
    })
  }
  if (path === '/api/admin/action' && req.method === 'POST') {
    let data: any
    try {
      data = JSON.parse(await readBody(req))
    } catch {
      return json(res, { error: 'json non valido' }, 400)
    }
    switch (data?.action) {
      case 'save':
        await save(world)
        log('dashboard: salvataggio manuale')
        return json(res, { ok: true, savedAt: new Date(lastSaveAt).toISOString() })
      case 'backup':
        await save(world)
        await backup()
        log('dashboard: backup manuale')
        return json(res, { ok: true })
      case 'start_genesis': {
        const r = startGenesis()
        return r.ok ? json(res, { ok: true, seconds: GENESIS_S }) : json(res, { error: r.error }, 409)
      }
      case 'thank': {
        const r = queueThanks(data.name)
        return r.ok ? json(res, { ok: true, name: r.name, queued: thanksQueue.length }) : json(res, { error: r.error }, 400)
      }
      case 'reload_renderers': {
        const msg = JSON.stringify({ type: 'reload' })
        for (const ws of clients) if (ws.readyState === ws.OPEN) ws.send(msg)
        log(`dashboard: ricarica di ${clients.size} renderer`)
        return json(res, { ok: true, renderers: clients.size })
      }
      case 'light':
      case 'food_rain': {
        const r = queueIntervention({ kind: data.action, by: 'the keepers' })
        return json(res, r.body, r.status)
      }
    }
    return json(res, { error: 'azione sconosciuta' }, 400)
  }
  json(res, { error: 'not found' }, 404)
}

// ------------------------------------------------------------------ loop

const eventLog: SimEvent[] = []
const tickInterval = 1000 / CONFIG.TICKS_PER_SECOND
let nextTickAt = performance.now()

/** Stato delle creature per i renderer: [id, x, y, angolo*100, energia%, flag, paura, affetto] per ognuna. */
function creatureArray(): number[] {
  const c: number[] = []
  const kinds = new Map<number, number>()
  for (const it of world.items) if (it.carriedBy >= 0) kinds.set(it.id, it.kind)
  for (const k of world.creatures) {
    const flags =
      (k.sleeping ? 1 : 0) |
      (k.wantsMate ? 2 : 0) |
      (k.inWater ? 4 : 0) |
      (k.touched ? 8 : 0) |
      (k.carrying >= 0 ? 16 : 0) |
      (kinds.get(k.carrying) === 1 ? 32 : 0) |
      (k.inNest ? 64 : 0) |
      (k.pain > 0.5 ? 128 : 0)
    c.push(
      k.id,
      Math.round(k.x * 10) / 10,
      Math.round(k.y * 10) / 10,
      Math.round(k.angle * 100),
      Math.round((k.energy / k.traits.maxEnergy) * 100),
      flags,
      Math.round(k.fear * 99),
      Math.round(k.affection * 99),
    )
  }
  return c
}

/** Durante la genesi il mondo non fa tick: i renderer ricevono lo stato fermo e il tempo della sequenza. */
function preludeBeat(): void {
  nextTickAt = performance.now()
  if (prelude === 'waiting' && GENESIS_AT && Date.now() >= GENESIS_AT) startGenesis('automatico (orario)')
  if (prelude === 'running') {
    const t = (Date.now() - genesisAt) / 1000
    const lines = genesisLines()
    while (genesisLine < lines.length && t >= lines[genesisLine][0] * GENESIS_S) narration = lines[genesisLine++][1]
    if (t >= GENESIS_S) {
      prelude = 'off'
      log('GENESI finita: il mondo fa il suo primo tick')
      return
    }
  }
  if (clients.size === 0) return
  const msg: FrameMsg = { type: 'frame', tick: world.tick, dark: Math.round(world.darkness() * 1000) / 1000, c: creatureArray(), looks: [], events: [], preds: [], prowls: [], genesis: genesisMsg() }
  msg.food = []
  for (const f of world.food) msg.food.push(Math.round(f.x), Math.round(f.y), f.kind ?? (f.water ? 1 : 0))
  msg.species = world.speciesList()
  msg.items = []
  for (const it of world.items) if (it.carriedBy < 0) msg.items.push(Math.round(it.x), Math.round(it.y), it.kind)
  msg.fruits = []
  for (const f of world.fruits) msg.fruits.push(Math.round(f.x), Math.round(f.y), f.hits)
  msg.nests = []
  msg.climate = climateMsg()
  if (world.climate) msg.sky = skyMsg()
  if (narration) {
    msg.narration = narration
    narration = null
  }
  let data = ''
  for (const ws of clients) {
    if (ws.readyState !== ws.OPEN || ws.bufferedAmount >= 2_000_000) continue
    const view = views.get(ws)
    if (!view) {
      ws.send((data ||= JSON.stringify(msg)))
      continue
    }
    // 12/11: nel mondo generato la vegetazione arriva solo per zona; durante la genesi non arrivava mai,
    // e le piante vive non comparivano. Il mondo è fermo: basta mandarla quando la telecamera esce dalla zona.
    const out = cullFrame(msg, view)
    if (world.veg) {
      const had = vegSent.get(ws)
      const covered = had && view.x >= had.x - VEG_MARGIN && view.y >= had.y - VEG_MARGIN && view.x + view.w <= had.x + had.w + VEG_MARGIN && view.y + view.h <= had.y + had.h + VEG_MARGIN
      if (!covered) {
        out.veg = vegMsg(view)
        vegSent.set(ws, view)
      }
    }
    ws.send(JSON.stringify(out))
  }
}

/** F2: quanto tempo reale il mondo ha lasciato cadere perché la macchina non stava dietro (dall'avvio) */
let slowedMs = 0

function loop(): void {
  if (prelude !== 'off') {
    preludeBeat()
    setTimeout(loop, 250)
    return
  }
  const now = performance.now()
  // F2: se la macchina fatica il tempo del mondo rallenta, non si rincorre. Si recupera al massimo un tick di
  // ritardo (un singhiozzo passa inosservato); oltre, il ritardo si lascia cadere: niente raffiche di tick che
  // fanno scattare la scena e tengono il processore al massimo.
  let steps = 0
  while (now >= nextTickAt && steps < 2) {
    const t0 = performance.now()
    // dentro il tick lo stato è a metà: se qualcosa esplode qui non va salvato (vedi emergencyExit)
    inStep = true
    if (TEST_CRASH_AT && world.tick === TEST_CRASH_AT) throw new Error('crash di prova (VAEL_TEST_CRASH_AT_TICK)')
    while (replays.length && replays[0].tick <= world.tick) {
      const r = replays.shift()!
      // già nel registro: si applica senza riscriverlo
      if (r.tick === world.tick) world.intervene(r.iv)
    }
    for (const iv of pending.splice(0)) {
      world.intervene(iv)
      // registro per la riproducibilità: tick + parametri bastano a rigiocare la storia
      logs.interventions.write(JSON.stringify({ tick: world.tick, ...iv, at: new Date().toISOString() }))
      recentInterventions.push({ tick: world.tick, kind: iv.kind, by: iv.by, at: new Date().toISOString() })
      if (recentInterventions.length > 50) recentInterventions.shift()
    }
    world.step()
    inStep = false
    // a una stagione già decisa prima del blackout (rigiocata) non si rivota con i voti persi
    if (world.tick % (CONFIG.DAY_TICKS * CONFIG.SEASON_DAYS) === 0 && !replays.some((r) => r.tick === world.tick && r.iv.kind === 'weather')) {
      // nessun voto: ogni stagione parte mite, esattamente come prima quando nessuno votava
      // (l'intervento resta nel registro, così la storia si rigioca identica)
      pending.push({ kind: 'weather', weather: 'mild', x: 0, y: 0, by: 'season' })
      log(`nuova stagione ${SEASONS[world.season()]}`)
    }
    tickMsAvg = tickMsAvg * 0.98 + (performance.now() - t0) * 0.02
    nextTickAt += tickInterval
    steps++
    broadcastFrame()
  }
  if (now - nextTickAt > tickInterval * 3) {
    // troppo indietro: il mondo ha perso tempo, e va bene così
    slowedMs += now - nextTickAt
    nextTickAt = now
  }
  setTimeout(loop, Math.max(0, nextTickAt - performance.now()))
}

let blackoutPending = wokeFromDark
function broadcastFrame(): void {
  const { events, looks } = world.drainEvents()
  if (blackoutPending) {
    blackoutPending = false
    events.push({ t: 'blackout', sleptS })
    // nel registro subito (non a blocchi): se il mondo ricade a breve, il buio resta nella cronaca
    logs.events.write(JSON.stringify({ tick: world.tick, t: 'blackout', sleptS }))
  }
  for (const e of events) {
    if (e.t === 'signal' || e.t === 'bite') continue
    if (e.t !== 'blackout') eventLog.push(e) // il buio è già scritto
    const h = highlightOf(e, (id) => creatureName(id, world.seed))
    if (h) {
      const full: Highlight = { at: Date.now(), tick: world.tick, ...h }
      highlights.push(full)
      if (highlights.length > 300) highlights.splice(0, highlights.length - 300)
      logs.highlights.write(JSON.stringify(full))
    }
  }
  // tetto: se per qualche motivo non si scrive, non si accumula all'infinito
  if (eventLog.length > 20000) eventLog.splice(0, eventLog.length - 20000)
  const c = creatureArray()
  const preds: number[] = []
  for (const p of world.predators) if (!p.hidden) preds.push(Math.round(p.x), Math.round(p.y), Math.round(p.angle * 100), Math.round(predSize(p) * 100))
  const prowls: number[] = []
  for (const p of world.prowlers) if (!p.hidden) prowls.push(Math.round(p.x), Math.round(p.y), Math.round(p.angle * 100), Math.round(predSize(p) * 100))
  const msg: FrameMsg = { type: 'frame', tick: world.tick, dark: Math.round(world.darkness() * 1000) / 1000, c, looks, events, preds, prowls }
  if (world.tick % CONFIG.TICKS_PER_SECOND === 0) {
    msg.food = []
    for (const f of world.food) msg.food.push(Math.round(f.x), Math.round(f.y), f.kind ?? (f.water ? 1 : 0))
    vegDue = !!world.veg && world.tick % (CONFIG.TICKS_PER_SECOND * 10) === 0
    msg.species = world.speciesList()
    msg.houses = world.topHouses(3).map((h) => ({ id: h.id, name: h.name, count: h.count, gen: h.gen }))
    msg.lights = lightsMsg()
    msg.items = []
    for (const it of world.items) if (it.carriedBy < 0) msg.items.push(Math.round(it.x), Math.round(it.y), it.kind)
    msg.fruits = []
    for (const f of world.fruits) msg.fruits.push(Math.round(f.x), Math.round(f.y), f.hits)
    msg.nests = []
    for (const n of world.nests) msg.nests.push(Math.round(n.x), Math.round(n.y), n.size)
    // i predatori fuori orario non spariscono: dormono dove sono, e chi guarda li vede
    msg.sleep = []
    for (const p of world.predators) if (p.hidden) msg.sleep.push(Math.round(p.x), Math.round(p.y), Math.round(predSize(p) * 100), 0)
    for (const p of world.prowlers) if (p.hidden) msg.sleep.push(Math.round(p.x), Math.round(p.y), Math.round(predSize(p) * 100), 1)
    msg.climate = climateMsg()
    if (world.climate) msg.sky = skyMsg()
    if (world.waterVersion !== sentWaterVersion) {
      sentWaterVersion = world.waterVersion
      msg.water = world.water.map((p) => p.map((n) => Math.round(n)))
    }
    if (narration) {
      msg.narration = narration
      narration = null
    }
  }
  if (world.tick % CONFIG.METRICS_EVERY_TICKS === 0) {
    lastMetrics = world.collectMetrics()
    logs.metrics.write(JSON.stringify(lastMetrics))
    if (eventLog.length) logs.events.write(eventLog.splice(0).map((e) => JSON.stringify({ tick: world.tick, ...e })).join('\n'))
  }
  if (clients.size === 0) return
  // F5: a chi ha dichiarato una zona va solo quella (creature, cibo, oggetti, vegetazione); agli altri tutto il mondo
  const second = world.tick % CONFIG.TICKS_PER_SECOND === 0
  let data = ''
  for (const ws of clients) {
    if (ws.readyState !== ws.OPEN || ws.bufferedAmount >= 2_000_000) continue
    const view = views.get(ws)
    if (!view) {
      if (!data) {
        if (vegDue) msg.veg = vegMsg()
        data = JSON.stringify(msg)
        delete msg.veg
      }
      ws.send(data)
      continue
    }
    const out = cullFrame(msg, view)
    if (second && world.veg) {
      // la vegetazione della zona: ogni 10 secondi, o subito se la telecamera è uscita da quella mandata l'ultima volta
      const had = vegSent.get(ws)
      const covered = had && view.x >= had.x - VEG_MARGIN && view.y >= had.y - VEG_MARGIN && view.x + view.w <= had.x + had.w + VEG_MARGIN && view.y + view.h <= had.y + had.h + VEG_MARGIN
      if (vegDue || !covered) {
        out.veg = vegMsg(view)
        vegSent.set(ws, view)
      }
    }
    ws.send(JSON.stringify(out))
  }
  vegDue = false
}

// ------------------------------------------------------------------ http

/** Percorso della richiesta, o null se l'URL è malformato (mai un'eccezione: un URL non deve poter spegnere il mondo). */
function safePath(req: IncomingMessage): string | null {
  try {
    return decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname)
  } catch {
    return null
  }
}

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let path = safePath(req)
  if (path === null) {
    res.writeHead(400, { 'content-type': 'text/plain' }).end('bad request')
    return
  }
  if (path === '/') path = '/index.html'
  const file = normalize(join(PUBLIC, path))
  if (!file.startsWith(PUBLIC)) {
    res.writeHead(403).end()
    return
  }
  try {
    const s = await stat(file)
    if (!s.isFile()) throw new Error('not a file')
    const admin = path.startsWith('/admin')
    if (admin && !fromPrivateNet(req)) {
      res.writeHead(403).end()
      return
    }
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/') ? 'max-age=86400' : 'no-cache',
      'x-content-type-options': 'nosniff',
      ...(admin
        ? {
            'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
            'referrer-policy': 'no-referrer',
            'x-frame-options': 'DENY',
          }
        : {}),
    })
    res.end(await readFile(file))
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found')
  }
}

/**
 * Modalità d'attesa: nessun mondo caricabile. Serve le pagine statiche, risponde a /api/health
 * con standby e dice ai renderer di mostrare la pagina di cortesia. Non ritorna mai: systemd non
 * deve riavviare in loop, serve un umano (ripristino di un salvataggio o file GENESIS).
 */
async function runStandby(): Promise<never> {
  const srv = createServer((req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    if (path === '/api/health') return json(res, { ok: false, standby: true, version: VERSION }, 503)
    if (req.method !== 'GET' || path.startsWith('/api/')) return json(res, { error: 'standby' }, 503)
    void serveStatic(req, res).catch(() => res.end())
  })
  const wssStandby = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 1024, verifyClient: ({ req }: { req: IncomingMessage }) => originOk(req) })
  wssStandby.on('connection', (ws) => ws.send(JSON.stringify({ type: 'standby' })))
  srv.listen(PORT, HOST, () => log(`in attesa su http://${HOST}:${PORT}: va in onda la pagina di cortesia`))
  process.on('SIGTERM', () => process.exit(0))
  process.on('SIGINT', () => process.exit(0))
  return new Promise<never>(() => {})
}

function json(res: ServerResponse, body: unknown, status = 200): void {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
}

const server = createServer((req, res) => {
  try {
    route(req, res)
  } catch (e: any) {
    log(`richiesta rifiutata (${e?.message ?? e})`)
    if (!res.headersSent) res.writeHead(400, { 'content-type': 'text/plain' })
    res.end()
  }
})

function route(req: IncomingMessage, res: ServerResponse): void {
  const path = (req.url ?? '/').split('?')[0]
  if (path === '/api/health') return json(res, healthNow())
  if (path.startsWith('/api/admin/')) {
    void handleAdmin(req, res, path).catch((e) => json(res, { error: e.message }, 500))
    return
  }
  if (path === '/api/highlights' && req.method === 'GET') {
    // per il tagliaclip: solo con il token (dice cosa sta per succedere in video)
    if (!tokenOk(req, 'api')) return json(res, { error: 'unauthorized' }, 401)
    const since = Number(/[?&]since=(\d+)/.exec(req.url ?? '')?.[1] ?? 0) || 0
    return json(res, { now: Date.now(), highlights: highlights.filter((h) => h.at > since) })
  }
  if (path === '/api/stats') return json(res, { metrics: lastMetrics, species: world.speciesList() })
  if (path === '/api/donation' && req.method === 'POST') {
    void handleDonation(req, res).catch((e) => json(res, { error: e.message }, 400))
    return
  }
  if (path === '/api/narration' && req.method === 'POST') {
    void handleNarration(req, res).catch((e) => json(res, { error: e.message }, 400))
    return
  }
  if (path === '/api/intervene' && req.method === 'POST') {
    void handleIntervene(req, res).catch((e) => json(res, { error: e.message }, 400))
    return
  }
  if (req.method !== 'GET') return json(res, { error: 'method not allowed' }, 405)
  void serveStatic(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500)
    res.end()
  })
}

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, verifyClient: ({ req }: { req: IncomingMessage }) => originOk(req) })
const alive = new WeakSet<WebSocket>()
wss.on('connection', (ws) => {
  if (clients.size >= MAX_CLIENTS) {
    ws.close(1013, 'troppi renderer')
    return
  }
  alive.add(ws)
  ws.on('pong', () => alive.add(ws))
  clients.add(ws)
  ws.send(JSON.stringify(hello()))
  ws.on('close', () => (clients.delete(ws), views.delete(ws), vegSent.delete(ws)))
  ws.on('error', () => (clients.delete(ws), views.delete(ws), vegSent.delete(ws)))
  // i renderer non inviano comandi (gli interventi passano da POST con token): solo il battito
  // dello stream, che non tocca il mondo
  ws.on('message', (d) => {
    const raw = String(d)
    if (raw.length > 200) return
    try {
      const m = JSON.parse(raw)
      if (m?.type === 'view') {
        // F5: il renderer dichiara la zona che guarda (o la toglie): è solo un filtro su cosa gli si manda
        const r = parseView(m)
        if (r) views.set(ws, r)
        else views.delete(ws)
        return
      }
      if (m?.type === 'beat' && (m.view === 'portrait' || m.view === 'landscape')) beats[m.view as 'portrait'] = { at: Date.now(), fps: Math.max(0, Math.min(240, Number(m.fps) || 0)) }
    } catch {
      /* ignorato */
    }
  })
})

server.listen(PORT, HOST, () => log(`in ascolto su http://${HOST}:${PORT}  (renderer: /?view=landscape | /?view=portrait)`))
loop()
// primo salvataggio subito: un mondo nuovo esiste su disco fin dal primo minuto, e health lo sa
void save(world).catch((e) => log(`salvataggio iniziale fallito: ${e.message}`))

const autosave = setInterval(() => void save(world).catch((e) => log(`salvataggio fallito: ${e.message}`)), SAVE_EVERY_MS)
let lastBackupHour = ''
const housekeeping = setInterval(() => {
  // renderer morti (rete caduta senza chiusura): ping, e chi non risponde viene chiuso
  for (const ws of clients) {
    if (!alive.has(ws)) {
      ws.terminate()
      clients.delete(ws)
      continue
    }
    alive.delete(ws)
    ws.ping()
  }
  const hour = new Date().toISOString().slice(0, 13)
  if (hour !== lastBackupHour && lastSaveAt) {
    lastBackupHour = hour
    void backup().catch((e) => log(`backup fallito: ${e.message}`))
  }
  if (!healthHistory.length || Date.now() - healthHistory[healthHistory.length - 1].at >= 59_000) {
    const h = healthNow()
    healthHistory.push({ at: Date.now(), rss: h.rssMb, heap: h.heapMb, tickMs: h.tickMs, pop: h.population, clients: h.clients, lagS: h.lagS })
    if (healthHistory.length > 1440) healthHistory.shift()
  }
  const rss = process.memoryUsage().rss / 1e6
  if (rss > MAX_RSS_MB) emergencyExit(`memoria ${Math.round(rss)} MB oltre ${MAX_RSS_MB}`, false)
}, 30_000)
housekeeping.unref()

let stopping = false
async function shutdown(sig: string): Promise<void> {
  if (stopping) return
  stopping = true
  log(`${sig}: salvo e chiudo`)
  clearInterval(autosave)
  clearInterval(housekeeping)
  try {
    await save(world)
    // gli eventi ancora in memoria (si scrivono a blocchi) non devono andare persi allo spegnimento
    if (eventLog.length) logs.events.write(eventLog.splice(0).map((e) => JSON.stringify({ tick: world.tick, ...e })).join('\n'))
    await Promise.all(Object.values(logs).map((l) => l.flush()))
  } finally {
    for (const ws of clients) ws.close(1001)
    server.close()
    process.exit(0)
  }
}
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

/**
 * Uscita d'emergenza ed esce con errore, così systemd riavvia.
 * - Se l'eccezione è nata dentro un tick lo stato è a metà: NON si salva, si riparte dall'ultimo
 *   salvataggio coerente (al massimo un minuto fa) e il registro rigioca gli interventi.
 * - Ogni crash viene annotato: tre crash in 10 minuti fermano il ciclo (modalità d'attesa all'avvio),
 *   perché un bug deterministico rifarebbe lo stesso crash allo stesso tick.
 */
function emergencyExit(why: string, crash = true): void {
  if (stopping) return
  stopping = true
  log(`USCITA D'EMERGENZA: ${why}`)
  if (crash) {
    try {
      appendFileSync(CRASH_FILE, `${Date.now()}\n`)
    } catch {
      /* il registro dei crash non deve impedire l'uscita */
    }
  }
  if (inStep) log("eccezione dentro il tick: lo stato è a metà, non lo salvo (riparto dall'ultimo salvataggio coerente)")
  else
    try {
      saveSync(world)
      log('stato salvato')
    } catch (e: any) {
      log(`salvataggio d'emergenza fallito: ${e?.message}`)
    }
  process.exit(1)
}
process.on('uncaughtException', (e) => emergencyExit(`eccezione: ${e?.stack ?? e}`))
process.on('unhandledRejection', (e: any) => emergencyExit(`promessa rifiutata: ${e?.stack ?? e}`))
