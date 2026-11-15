/**
 * Archivio della biblioteca: memoria lunga del mondo, aggiornata a ogni generazione del sito.
 * I log del server ruotano e il mondo dimentica le specie estinte; l'archivio no.
 * Ogni struttura ha un tetto: l'archivio resta piccolo anche dopo anni.
 */
import { createReadStream } from 'node:fs'
import { readFile, rename, stat, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { join } from 'node:path'

export const ARCHIVE_VERSION = 1
const MAX_SERIES = 2000
const MAX_CHRONICLE = 3000
const MAX_RECORDS = 12

export interface SpeciesEntry {
  id: number
  name: string
  parent: number | null
  bornTick: number
  extinctTick: number | null
  /** popolazione massima mai vista (campionata a ogni generazione del sito) */
  peak: number
  /** corpo rappresentativo, per il ritratto */
  rep: number[]
  /** P6c: programma di sviluppo rappresentativo, se il mondo ha il corpo generativo */
  repMorph?: number[]
  lastCount: number
}

export interface ChronicleEntry {
  tick: number
  kind: 'species' | 'extinct' | 'nest' | 'fruit' | 'predation' | 'generation' | 'intervention' | 'record' | 'genesis' | 'climate' | 'house' | 'blackout' | 'fire'
  text: string
}

export interface RecordEntry {
  id: number
  name: string
  body: number[]
  morph?: number[]
  species: number
  value: number
  tick: number
}

export interface SeriesPoint {
  tick: number
  population: number
  species: number
  diversity: number
  maxGeneration: number
  signalMI: number
  alarmMI: number
  inviteMI: number
  dialectMI: number
  nests: number
  births: number
  deaths: number
  bites: number
  gifts: number
  fruitsOpened: number
  predations: number
  meanFear: number
  /** P5b: piante vive e loro "specie" (assenti nei punti vecchi) */
  plants?: number
  plantSpecies?: number
  /** F9 (12/11): modi di vivere (erba, bacche, acqua), catena alimentare, clima. Assenti nei punti vecchi. */
  niche?: [number, number, number]
  carnShare?: number
  meatMean?: number
  kills?: number
  scavenged?: number
  predators?: number
  rainShare?: number
  soilMean?: number
  snowShare?: number
  /** contati dagli eventi: incendi, celle bruciate, fulmini caduti in questa finestra */
  fires?: number
  burned?: number
  strikes?: number
  /** quante finestre di metriche sono state fuse in questo punto */
  w: number
}

/** campi F9 da mediare e da sommare quando due punti si fondono */
const AVG_KEYS = ['carnShare', 'meatMean', 'predators', 'rainShare', 'soilMean', 'snowShare'] as const
const SUM_KEYS = ['kills', 'scavenged', 'fires', 'burned', 'strikes'] as const

export interface HouseEntry {
  id: number
  name: string
  bornTick: number
  endTick: number | null
  peak: number
  total: number
  generations: number
}

export interface Archive {
  v: number
  seed: number
  mapName: string
  ticksPerDay: number
  tps: number
  startedAt: string
  lastMetricTick: number
  lastEventTick: number
  lastWorldTick: number
  species: Record<string, SpeciesEntry>
  chronicle: ChronicleEntry[]
  /** primati di sempre: più anziani, più figli, più doni */
  records: { oldest: RecordEntry[]; children: RecordEntry[]; gifts: RecordEntry[] }
  /** casate notevoli (al massimo 200, le più grandi) */
  houses?: Record<string, HouseEntry>
  /** per nota: [usi, cibo, Ombra, frutto] cumulati */
  lexicon: number[][]
  /** 8.3: chi ha imparato il canto da chi (gli ultimi 4000 passaggi): l'albero dei canti */
  songs?: { id: number; from: number; tick: number }[]
  series: SeriesPoint[]
  /** F9: incendi e fulmini arrivati dopo l'ultimo punto di metriche, in attesa del prossimo */
  carry?: { fires: number; burned: number; strikes: number }
  firsts: Record<string, number>
  maxGeneration: number
  totals: { births: number; deaths: number; fruits: number; predations: number; nests: number; gifts: number; interventions: number }
}

export function emptyArchive(seed: number, mapName: string, ticksPerDay: number, tps: number): Archive {
  return {
    v: ARCHIVE_VERSION,
    seed,
    mapName,
    ticksPerDay,
    tps,
    startedAt: new Date().toISOString(),
    lastMetricTick: -1,
    lastEventTick: -1,
    lastWorldTick: -1,
    species: {},
    chronicle: [{ tick: 0, kind: 'genesis', text: 'The world begins: the first creatures wake up.' }],
    records: { oldest: [], children: [], gifts: [] },
    lexicon: [],
    series: [],
    firsts: {},
    maxGeneration: 0,
    totals: { births: 0, deaths: 0, fruits: 0, predations: 0, nests: 0, gifts: 0, interventions: 0 },
  }
}

export async function loadArchive(path: string): Promise<Archive | null> {
  try {
    const a = JSON.parse(await readFile(path, 'utf8')) as Archive
    return a.v === ARCHIVE_VERSION ? a : null
  } catch {
    return null
  }
}

export async function saveArchive(path: string, a: Archive): Promise<void> {
  await writeFile(path + '.tmp', JSON.stringify(a))
  await rename(path + '.tmp', path)
}

/** Righe JSONL di un log a rotazione, dal file più vecchio al più nuovo, a flusso (niente file interi in memoria). */
export async function* readRotated(path: string, keep = 8): AsyncGenerator<any> {
  for (let i = keep; i >= 0; i--) {
    const p = i === 0 ? path : `${path}.${i}`
    const ok = await stat(p).then(() => true).catch(() => false)
    if (!ok) continue
    const rl = createInterface({ input: createReadStream(p, 'utf8'), crlfDelay: Infinity })
    for await (const line of rl) {
      if (!line) continue
      try {
        yield JSON.parse(line)
      } catch {
        /* riga troncata da un crash: si salta */
      }
    }
  }
}

export function dayOf(a: Archive, tick: number): number {
  return Math.floor(tick / a.ticksPerDay) + 1
}

const CLIMATE_LINES: Record<string, string> = {
  drought: 'A drought begins: the ponds shrink and food grows scarce.',
  superbloom: 'A superbloom: for half a day, food is everywhere.',
  longnight: 'The Long Night: darkness lingers and the Shades multiply.',
  strangers: 'Strangers arrive from beyond the edge of the world, bringing new genes.',
}

function chronicle(a: Archive, e: ChronicleEntry): void {
  a.chronicle.push(e)
  if (a.chronicle.length > MAX_CHRONICLE) {
    // si tengono sempre i fatti rari; si sfoltiscono le predazioni e i nidi più vecchi
    const keepKinds = new Set(['species', 'extinct', 'genesis', 'generation', 'record'])
    const idx = a.chronicle.findIndex((c) => !keepKinds.has(c.kind))
    a.chronicle.splice(idx >= 0 ? idx : 0, 1)
  }
}

/** Un fatto succede per la prima volta: entra nella cronaca una volta sola. */
function first(a: Archive, key: string, tick: number, text: string, kind: ChronicleEntry['kind']): void {
  if (a.firsts[key] !== undefined) return
  a.firsts[key] = tick
  chronicle(a, { tick, kind, text })
}

export function speciesName(a: Archive, id: number | null | undefined): string {
  if (id === null || id === undefined) return '—'
  return a.species[id]?.name ?? `species ${id}`
}

/**
 * Il punto della serie a cui appartiene un evento: il primo con tick ≥ quello dell'evento. Se l'evento è più
 * recente dell'ultimo punto, si tiene da parte (`carry`) e va nel prossimo punto di metriche.
 */
function eventPoint(a: Archive, tick: number): { fires?: number; burned?: number; strikes?: number } {
  const s = a.series
  if (!s.length || s[s.length - 1].tick < tick) return (a.carry ??= { fires: 0, burned: 0, strikes: 0 })
  let lo = 0
  let hi = s.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (s[mid].tick >= tick) hi = mid
    else lo = mid + 1
  }
  return s[lo]
}

/** Fonde le metriche nuove nella serie, dimezzando la risoluzione del passato quando serve. */
function addSeries(a: Archive, m: any): void {
  a.series.push({
    tick: m.tick,
    population: m.population,
    species: m.species,
    diversity: m.diversity,
    maxGeneration: m.maxGeneration,
    signalMI: m.signalMI ?? 0,
    alarmMI: m.alarmMI ?? 0,
    inviteMI: m.inviteMI ?? 0,
    dialectMI: m.dialectMI ?? 0,
    nests: m.nests ?? 0,
    births: m.births ?? 0,
    deaths: m.deaths ?? 0,
    bites: m.bites ?? 0,
    gifts: m.gifts ?? 0,
    fruitsOpened: m.fruitsOpened ?? 0,
    predations: m.predations ?? 0,
    meanFear: m.meanFear ?? 0,
    plants: m.plants ?? 0,
    plantSpecies: m.plantSpecies ?? 0,
    ...(Array.isArray(m.niche) ? { niche: m.niche } : {}),
    ...(typeof m.carnShare === 'number' ? { carnShare: m.carnShare, meatMean: m.meatMean ?? 0, kills: m.kills ?? 0, scavenged: m.scavenged ?? 0 } : {}),
    ...(typeof m.predators === 'number' ? { predators: m.predators } : {}),
    ...(typeof m.rainShare === 'number' ? { rainShare: m.rainShare, soilMean: m.soilMean ?? 0, snowShare: m.snowShare ?? 0 } : {}),
    // eventi arrivati prima di questo punto di metriche (vedi eventPoint)
    ...(a.carry ? { fires: a.carry.fires, burned: a.carry.burned, strikes: a.carry.strikes } : {}),
    w: 1,
  })
  a.carry = undefined
  if (a.series.length > MAX_SERIES) {
    // fonde a coppie la metà più vecchia: medie per gli stati, somme per i conteggi
    const half = Math.floor(a.series.length / 2)
    const old = a.series.slice(0, half)
    const merged: SeriesPoint[] = []
    for (let i = 0; i < old.length; i += 2) {
      const p = old[i]
      const q = old[i + 1]
      if (!q) {
        merged.push(p)
        continue
      }
      const w = p.w + q.w
      const avg = (k: keyof SeriesPoint) => ((p[k] as number) * p.w + (q[k] as number) * q.w) / w
      // F9: campi facoltativi. Si media o si somma solo se almeno uno dei due li ha.
      const extra: Partial<SeriesPoint> = {}
      for (const k of AVG_KEYS) if (p[k] !== undefined || q[k] !== undefined) extra[k] = ((p[k] ?? q[k]!) * p.w + (q[k] ?? p[k]!) * q.w) / w
      for (const k of SUM_KEYS) if (p[k] !== undefined || q[k] !== undefined) extra[k] = (p[k] ?? 0) + (q[k] ?? 0)
      if (p.niche || q.niche) {
        const pn = p.niche ?? q.niche!
        const qn = q.niche ?? p.niche!
        extra.niche = [0, 1, 2].map((i) => (pn[i] * p.w + qn[i] * q.w) / w) as [number, number, number]
      }
      merged.push({
        ...extra,
        tick: q.tick,
        population: avg('population'),
        species: avg('species'),
        diversity: avg('diversity'),
        maxGeneration: Math.max(p.maxGeneration, q.maxGeneration),
        signalMI: avg('signalMI'),
        alarmMI: avg('alarmMI'),
        inviteMI: avg('inviteMI'),
        dialectMI: avg('dialectMI'),
        nests: avg('nests'),
        plants: ((p.plants ?? 0) * p.w + (q.plants ?? 0) * q.w) / w,
        plantSpecies: ((p.plantSpecies ?? 0) * p.w + (q.plantSpecies ?? 0) * q.w) / w,
        births: p.births + q.births,
        deaths: p.deaths + q.deaths,
        bites: p.bites + q.bites,
        gifts: p.gifts + q.gifts,
        fruitsOpened: p.fruitsOpened + q.fruitsOpened,
        predations: p.predations + q.predations,
        meanFear: avg('meanFear'),
        w,
      })
    }
    a.series = [...merged, ...a.series.slice(half)]
  }
}

function addRecord(list: RecordEntry[], r: RecordEntry): boolean {
  const i = list.findIndex((x) => x.id === r.id)
  if (i >= 0) {
    if (list[i].value >= r.value) return false
    list.splice(i, 1)
  }
  list.push(r)
  list.sort((x, y) => y.value - x.value)
  if (list.length > MAX_RECORDS) list.length = MAX_RECORDS
  return list[0].id === r.id && list.length > 1
}

/** Nome di una creatura: lo stesso del server (deterministico dall'id e dal seed). */
export type NameFn = (id: number, seed: number) => string

/**
 * Aggiorna l'archivio da stato del mondo, metriche ed eventi nuovi.
 * Idempotente: rieseguire con gli stessi file non duplica nulla.
 */
export async function updateArchive(a: Archive, dataDir: string, world: any, nameOf: NameFn): Promise<Archive> {
  // --- metriche nuove
  // Dopo un crash il mondo riparte dall'ultimo salvataggio (fino a 5 minuti prima) e rigioca quel tratto.
  // Le righe con tick già visti si saltano: resta la storia andata in onda, senza contare due volte.
  for await (const m of readRotated(join(dataDir, 'metrics.jsonl'))) {
    if (typeof m?.tick !== 'number' || m.tick <= a.lastMetricTick) continue
    a.lastMetricTick = m.tick
    addSeries(a, m)
    if (Array.isArray(m.lexicon)) {
      m.lexicon.forEach((row: number[], d: number) => {
        a.lexicon[d] ??= [0, 0, 0, 0]
        for (let k = 0; k < 4; k++) a.lexicon[d][k] += row[k] ?? 0
      })
    }
    a.totals.births += m.births ?? 0
    a.totals.deaths += m.deaths ?? 0
    a.totals.fruits += m.fruitsOpened ?? 0
    a.totals.predations += m.predations ?? 0
    a.totals.gifts += m.gifts ?? 0
    a.totals.interventions += m.interventions ?? 0
    if (m.maxGeneration > a.maxGeneration) {
      for (let g = Math.floor(a.maxGeneration / 10) * 10 + 10; g <= m.maxGeneration; g += 10)
        chronicle(a, { tick: m.tick, kind: 'generation', text: `Generation ${g} is born.` })
      a.maxGeneration = m.maxGeneration
    }
  }

  // --- eventi nuovi
  const lastEvent = a.lastEventTick
  for await (const e of readRotated(join(dataDir, 'events.jsonl'))) {
    if (typeof e?.tick !== 'number' || e.tick <= lastEvent) continue
    if (e.tick > a.lastEventTick) a.lastEventTick = e.tick
    switch (e.t) {
      case 'species': {
        const s = (a.species[e.id] ??= { id: e.id, name: e.name, parent: e.from ?? null, bornTick: e.tick, extinctTick: null, peak: 0, rep: [], lastCount: 0 })
        s.name = e.name
        if (e.from !== null && e.from !== undefined)
          chronicle(a, { tick: e.tick, kind: 'species', text: `A new species appears: ${e.name}, descended from ${speciesName(a, e.from)}.` })
        break
      }
      case 'extinct': {
        const s = a.species[e.id]
        if (s && s.extinctTick === null) s.extinctTick = e.tick
        chronicle(a, { tick: e.tick, kind: 'extinct', text: `${e.name} goes extinct after ${Math.max(1, Math.round(e.lifespan / a.ticksPerDay))} days.` })
        break
      }
      case 'nest':
        a.totals.nests++
        first(a, 'nest', e.tick, `The first nest: ${e.size} things piled up by no one in particular.`, 'nest')
        if (e.size >= 12) first(a, 'bignest', e.tick, `The biggest nest yet: ${e.size} things.`, 'nest')
        break
      case 'fruit':
        first(a, 'fruit', e.tick, `For the first time two creatures crack a fruit together: ${e.by.map((id: number) => nameOf(id, a.seed)).join(' and ')}.`, 'fruit')
        break
      case 'predation':
        if (e.killed) first(a, 'predkill', e.tick, `The first creature carried away by a Shade: ${nameOf(e.id, a.seed)}.`, 'predation')
        else first(a, 'predescape', e.tick, `${nameOf(e.id, a.seed)} survives a Shade: the first escape.`, 'predation')
        break
      case 'predhit':
        first(a, 'predhit', e.tick, `${nameOf(e.id, a.seed)} is the first to strike back at a ${e.kind === 'prowler' ? 'Prowler' : 'Shade'}.`, 'predation')
        break
      case 'preddeath':
        if (e.cause === 'killed' && e.by !== undefined) first(a, 'predslain', e.tick, `The first hunter overcome: ${nameOf(e.by, a.seed)} and the others stand together against a ${e.kind === 'prowler' ? 'Prowler' : 'Shade'}.`, 'predation')
        break
      case 'leader':
        if (e.phase === 'rise') first(a, 'leader', e.tick, `The first leader: ${nameOf(e.id, a.seed)}, whose song ${e.followers} others took up.`, 'house')
        break
      case 'imitate':
        first(a, 'imitate', e.tick, `The first song learned from another: ${nameOf(e.id, a.seed)} takes up the call of ${nameOf(e.from, a.seed)}.`, 'house')
        ;(a.songs ??= []).push({ id: e.id, from: e.from, tick: e.tick })
        if (a.songs.length > 4000) a.songs.splice(0, a.songs.length - 4000)
        break
      case 'landmark':
        if (e.phase === 'rise') first(a, 'landmark', e.tick, `The first named place: ${e.name}, where they gather and sing with no food to find.`, 'nest')
        break
      case 'cult':
        if (e.phase === 'rise') first(a, 'cult', e.tick, `The first gathering place of a house: at ${e.placeName}, the House of ${e.houseName} sings together, with no food to find.`, 'house')
        break
      case 'wall':
        first(a, 'wall', e.tick, `The first wall: ${e.stones} stones set side by side, and the Shades could not pass.`, 'nest')
        break
      case 'rescue':
        first(a, 'rescue', e.tick, `The first newcomers from beyond the border: ${e.count} strangers who know ${['the meadows', 'the waters', 'the berry groves'][e.niche] ?? 'far lands'}.`, 'climate')
        break
      case 'predbirth':
        first(a, 'predbirth', e.tick, `The first ${e.kind === 'prowler' ? 'Prowler' : 'Shade'} born inside the world: the hunters have lineages.`, 'predation')
        break
      case 'give':
        first(a, 'gift', e.tick, `The first gift: ${nameOf(e.id, a.seed)} shares food with ${nameOf(e.target, a.seed)}.`, 'record')
        break
      case 'house':
        if (e.phase === 'rise')
          chronicle(a, { tick: e.tick, kind: 'house', text: `The House of ${e.name} grows to ${e.count} living members, ${e.generations} generations after its founder.` })
        else {
          chronicle(a, { tick: e.tick, kind: 'house', text: `The House of ${e.name} fades away after ${e.count} lives and ${e.generations} generations.` })
          const h = a.houses?.[e.id]
          if (h) h.endTick = e.tick
        }
        break
      case 'fire': {
        const p = eventPoint(a, e.tick)
        p.fires = (p.fires ?? 0) + 1
        p.burned = (p.burned ?? 0) + (e.cells ?? 0)
        // 12/11: nel mondo col clima gli incendi nascono dai fulmini e sono decine al giorno: in cronaca solo quelli grandi
        if ((e.cells ?? 0) >= 4) chronicle(a, { tick: e.tick, kind: 'fire', text: `Wildfire: a fire burned ${e.cells} patches of dry land. The ash will feed new growth.` })
        break
      }
      case 'strike': {
        const p = eventPoint(a, e.tick)
        p.strikes = (p.strikes ?? 0) + 1
        break
      }
      case 'blackout': {
        const h = Math.floor(e.sleptS / 3600)
        const m = Math.round((e.sleptS % 3600) / 60)
        chronicle(a, { tick: e.tick, kind: 'blackout', text: `The long dark: the lab lost power and the world slept for ${h > 0 ? `${h} h ${m} min` : `${m} min`}. It woke up exactly where it stopped.` })
        break
      }
      case 'climate':
        if (e.phase === 'start' && CLIMATE_LINES[e.kind]) chronicle(a, { tick: e.tick, kind: 'climate', text: CLIMATE_LINES[e.kind] })
        break
      case 'season':
        // il meteo scelto dal pubblico (la stagione mite non fa notizia)
        if (e.weather !== 'mild') chronicle(a, { tick: e.tick, kind: 'climate', text: `The viewers chose a ${e.weather === 'rain' ? 'rainy' : 'dry'} ${e.season}.` })
        break
      case 'intervention':
        first(a, 'intervention', e.tick, `For the first time a light comes down from the sky, lit by ${e.by}.`, 'intervention')
        break
    }
  }

  // --- stato del mondo: specie vive, ritratti, primati
  if (world && world.tick > a.lastWorldTick) {
    a.lastWorldTick = world.tick
    const counts = new Map<number, number>()
    for (const c of world.creatures) counts.set(c.species, (counts.get(c.species) ?? 0) + 1)
    for (const s of world.species) {
      const e = (a.species[s.id] ??= { id: s.id, name: s.name, parent: s.parent ?? null, bornTick: s.bornTick, extinctTick: null, peak: 0, rep: [], lastCount: 0 })
      e.name = s.name
      e.rep = s.rep.map((v: number) => Math.round(v * 1000) / 1000)
      if (s.repMorph) e.repMorph = s.repMorph.map((v: number) => Math.round(v * 1000) / 1000)
      e.parent ??= s.parent ?? null
      e.lastCount = counts.get(s.id) ?? 0
      e.peak = Math.max(e.peak, e.lastCount)
      e.extinctTick = null
    }
    // specie che il mondo non ha più ma l'archivio crede vive: estinte (evento perso nei log)
    const alive = new Set(world.species.map((s: any) => s.id))
    for (const e of Object.values(a.species)) {
      if (!alive.has(e.id) && e.extinctTick === null) e.extinctTick = world.tick
      if (!alive.has(e.id)) e.lastCount = 0
    }
    // casate: si tengono le più grandi
    a.houses ??= {}
    const liveHouses = new Set<number>()
    for (const h of world.houses ?? []) {
      if (h.total < 5) continue
      liveHouses.add(h.id)
      const e = (a.houses[h.id] ??= { id: h.id, name: h.name, bornTick: h.bornTick, endTick: null, peak: 0, total: 0, generations: 0 })
      e.peak = Math.max(e.peak, h.peak)
      e.total = Math.max(e.total, h.total)
      e.generations = Math.max(e.generations, h.maxGen)
      e.endTick = null
    }
    for (const e of Object.values(a.houses)) if (!liveHouses.has(e.id) && e.endTick === null) e.endTick = world.tick
    const hs = Object.values(a.houses)
    if (hs.length > 200) {
      hs.sort((x, y) => y.peak - x.peak)
      for (const e of hs.slice(200)) delete a.houses[e.id]
    }
    for (const c of world.creatures) {
      const base = { id: c.id, name: nameOf(c.id, a.seed), body: c.genome.body.map((v: number) => Math.round(v * 1000) / 1000), morph: c.genome.morph ? c.genome.morph.map((v: number) => Math.round(v * 1000) / 1000) : undefined, species: c.species, tick: world.tick }
      // la cronaca registra solo il passaggio del primato, non ogni giorno in più del detentore
      if (addRecord(a.records.oldest, { ...base, value: c.age }) && c.age > a.ticksPerDay * 2 && a.firsts.oldestHolder !== c.id) {
        a.firsts.oldestHolder = c.id
        chronicle(a, { tick: world.tick, kind: 'record', text: `${base.name} becomes the oldest creature that ever lived: ${Math.floor(c.age / a.ticksPerDay)} days.` })
      }
      addRecord(a.records.children, { ...base, value: c.children })
      addRecord(a.records.gifts, { ...base, value: c.gifts ?? 0 })
    }
  }
  return a
}
