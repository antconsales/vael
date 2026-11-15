/**
 * Biblioteca di VAEL: genera un sito statico dai dati veri del mondo.
 * Uso: node dist/library/build.js   (VAEL_DATA = dati del server, VAEL_LIBRARY_OUT = cartella del sito)
 * Pensato per girare ogni ora (systemd timer). Nessuna dipendenza esterna, nessun JS inline (CSP stretta).
 */
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { creatureName } from '../sim/names.js'
import { PG, expandPlantList, plantDistance } from '../sim/plants.js'
import { CONFIG, SCALE_DEGREES } from '../sim/config.js'
import { glyphPath } from '../shared/glyphs.js'
import {
  dayOf,
  emptyArchive,
  loadArchive,
  saveArchive,
  speciesName,
  updateArchive,
  type Archive,
  type ChronicleEntry,
  type RecordEntry,
  type SeriesPoint,
  type SpeciesEntry,
} from './archive.js'
import { climatePage, complexityPage, foodWebPage, isGenerated, worldPage } from './world-pages.js'

const DATA = resolve(process.env.VAEL_DATA ?? 'data')
const OUT = resolve(process.env.VAEL_LIBRARY_OUT ?? 'library-site')
/** link alla diretta pubblica: solo https e mai un indirizzo di casa (192.168…, localhost), che fuori non si apre */
export function publicStreamUrl(raw: string): string {
  if (!/^https:\/\/[^\s"<>]+$/.test(raw)) return ''
  const host = new URL(raw).hostname
  return /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$|\.lan$/.test(host) ? '' : raw
}
const STREAM_URL = publicStreamUrl(process.env.VAEL_STREAM_URL ?? '')
/** genesi in diretta (13/11): orario del via, lo stesso VAEL_GENESIS_AT del server. Finché il mondo non è partito la home lo annuncia. */
const GENESIS_AT = Date.parse(process.env.VAEL_GENESIS_AT ?? '')
/** pagina "Support": esiste solo se c'è un indirizzo https per le donazioni (lo sceglie Antonio) */
const SUPPORT_URL = /^https:\/\/[^\s"<>]+$/.test(process.env.VAEL_SUPPORT_URL ?? '') ? process.env.VAEL_SUPPORT_URL! : ''
const DATA_LICENSE = process.env.VAEL_DATA_LICENSE ?? 'CC BY 4.0'
const HERE = dirname(fileURLToPath(import.meta.url))
/** cartella con gli asset statici della biblioteca (css, js compilato) */
const ASSETS = resolve(process.env.VAEL_LIBRARY_ASSETS ?? join(HERE, '../../library-assets'))

// ------------------------------------------------------------------ html

const esc = (s: unknown) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const fmt = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d })

/** true se questo mondo ha avuto la sua genesi registrata (genesis.json con lo stesso seed): solo allora la pagina esiste */
let hasGenesis = false
/** la pagina World esiste solo per i mondi generati */
let hasWorldMap = false
/** il menu: cinque sezioni; dentro ogni sezione le sue pagine, in una seconda riga */
const SECTIONS: { name: string; pages: [string, string][] }[] = [
  { name: 'Today', pages: [['index.html', 'Today']] },
  { name: 'Creatures', pages: [['species.html', 'Species'], ['fossils.html', 'Fossils'], ['language.html', 'Calls'], ['culture.html', 'Culture']] },
  { name: 'World', pages: [['world.html', 'Map'], ['climate.html', 'Climate'], ['plants.html', 'Plants'], ['foodweb.html', 'Food web']] },
  { name: 'Story', pages: [['genesis.html', 'Genesis'], ['chronicle.html', 'Chronicle'], ['records.html', 'Records']] },
  { name: 'Science', pages: [['how.html', 'How it works'], ['faq.html', 'FAQ'], ['charts.html', 'Charts'], ['complexity.html', 'Complexity'], ['method.html', 'Method'], ['data.html', 'Data']] },
]
/** i canali pubblici: si seguono anche quando la diretta non è ancora in onda */
const CHANNELS: [string, string][] = [
  ['Twitch', 'https://www.twitch.tv/vael_world'],
  ['YouTube', 'https://www.youtube.com/@VAEL_WORLD'],
  ['Kick', 'https://kick.com/vael-world'],
  ['TikTok', 'https://www.tiktok.com/@vael_world'],
]
/** indirizzo pubblico del sito, per l'anteprima dei link condivisi */
const SITE_URL = (/^https:\/\/[^\s"<>]+$/.test(process.env.VAEL_SITE_URL ?? '') ? process.env.VAEL_SITE_URL! : 'https://vael-5dv.pages.dev').replace(/\/$/, '')
/** immagini e icone che la biblioteca copia così come sono */
const STATIC_ASSETS = ['library.css', 'library.js', 'hero.jpg', 'hero-tall.jpg', 'og.jpg', 'icon-32.png', 'icon-180.png', 'icon-192.png', 'icon-512.png']

/** una pagina esiste solo se ha qualcosa da mostrare */
function pageExists(f: string): boolean {
  if (f === 'genesis.html') return hasGenesis
  if (f === 'world.html' || f === 'climate.html') return hasWorldMap
  if (f === 'support.html') return !!SUPPORT_URL
  return true
}

/** menu principale e, sotto, le pagine della sezione in cui ci si trova */
export function navHtml(file: string): { main: string; sub: string } {
  let sub = ''
  const main = SECTIONS.map((s) => {
    const pages = s.pages.filter(([f]) => pageExists(f))
    if (!pages.length) return ''
    const here = pages.some(([f]) => f === file)
    if (here && pages.length > 1) sub = pages.map(([f, t]) => `<a href="${f}"${f === file ? ' aria-current="page"' : ''}>${t}</a>`).join('')
    return `<a href="${pages[0][0]}"${here ? ' aria-current="page"' : ''}>${s.name}</a>`
  }).join('')
  return { main, sub }
}

/** ogni quanto, al più tardi, arriva una fotografia nuova (la pubblicazione va ogni 2 ore) */
const REFRESH_H = Math.max(1, Number(process.env.VAEL_REFRESH_HOURS ?? 2) || 2)
const romeTime = (d: Date, withDate: boolean) =>
  d.toLocaleString('en-GB', withDate ? { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Rome' } : { timeStyle: 'short', timeZone: 'Europe/Rome' })
/** l'istante della fotografia: lo fissa main() una volta per tutte le pagine */
let snapAt = new Date()

/** La fotografia: quando è stata presa, che giorno del mondo era, quando arriva la prossima. Niente stime del presente. */
function snapshotBar(a: Archive): string {
  // la biblioteca si rigenera ogni ora circa e si pubblica una volta su due: 10 minuti di margine
  const next = new Date(snapAt.getTime() + REFRESH_H * 3600_000 + 10 * 60_000)
  return `<p class="snapshot" data-at="${snapAt.toISOString()}" data-stale-h="${REFRESH_H + 1}">Snapshot of <b>${esc(romeTime(snapAt, true))}</b> (Rome time), <b>day ${dayOf(a, a.lastWorldTick)}</b> of the world<span class="age"></span>. The world keeps living between snapshots: one world day lasts ${fmt(a.ticksPerDay / a.tps / 60)} minutes. Next snapshot by ${esc(romeTime(next, false))}.<span class="stale" hidden> This snapshot is older than it should be: the numbers below are behind the live world.</span></p>`
}

/** il pulsante della diretta: "Watch live" quando c'è l'indirizzo, altrimenti il canale da seguire */
function liveLink(cls: string): string {
  return STREAM_URL
    ? `<a class="${cls}" href="${esc(STREAM_URL)}" rel="noopener"><i class="dot"></i>Watch live</a>`
    : `<a class="${cls}" href="${esc(CHANNELS[0][1])}" rel="noopener">Follow the stream</a>`
}

const DESCRIPTION = 'A tiny world that lives and evolves on its own, 24/7. Every creature has a small brain and its own genes; nobody steers them. A library written from the real data.'

function page(file: string, title: string, a: Archive, body: string, updated: string, opts: { hero?: string } = {}): string {
  const nav = navHtml(file)
  const actions = (SUPPORT_URL ? `<a class="pill ghost" href="support.html"${file === 'support.html' ? ' aria-current="page"' : ''}>Support</a>` : '') + liveLink('pill')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · VAEL</title>
<meta name="description" content="${esc(DESCRIPTION)}">
<meta name="theme-color" content="#14112f">
<meta property="og:type" content="website">
<meta property="og:site_name" content="VAEL">
<meta property="og:title" content="${esc(title === 'Today' ? 'VAEL · a living world, evolving 24/7' : `${title} · VAEL`)}">
<meta property="og:description" content="${esc(DESCRIPTION)}">
<meta property="og:image" content="${esc(SITE_URL)}/assets/og.jpg">
<meta property="og:url" content="${esc(SITE_URL)}/${file === 'index.html' ? '' : file}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" sizes="32x32" href="assets/icon-32.png">
<link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="stylesheet" href="assets/library.css">
<script type="module" src="assets/library.js"></script>
</head>
<body${opts.hero ? ' class="home"' : ''}>
<header class="top">
  <div class="bar">
    <a class="brand" href="index.html"><img src="assets/icon-32.png" width="32" height="32" alt="">VAEL</a>
    <nav class="main" aria-label="Sections">${nav.main}</nav>
    <div class="actions">${actions}</div>
  </div>
  ${nav.sub ? `<nav class="sub" aria-label="Pages">${nav.sub}</nav>` : ''}
</header>
${opts.hero ?? ''}
<main>
${snapshotBar(a)}
${body}
</main>
<footer>
  <div class="foot">
    <p class="foot-brand"><img src="assets/icon-32.png" width="32" height="32" alt="">VAEL <span>a living world, evolving 24/7</span></p>
    <p class="foot-links">${CHANNELS.map(([n, u]) => `<a href="${esc(u)}" rel="noopener">${n}</a>`).join('')}${SUPPORT_URL ? '<a href="support.html">Support</a>' : ''}<a href="data.html">Data</a><a href="method.html">Method</a></p>
  </div>
  <p>Every number on these pages is read from the real state of the simulation: nothing is written by hand.
  World ${esc(a.mapName)}, seed ${a.seed}. Snapshot of ${esc(updated)}, day ${dayOf(a, a.lastWorldTick)} of the world.</p>
</footer>
</body>
</html>
`
}

function portrait(body: number[], id: number, size = 96, label = '', morph?: number[]): string {
  return `<canvas class="portrait" width="${size}" height="${size}" data-id="${id}" data-body="${esc(JSON.stringify(body))}"${morph ? ` data-morph="${esc(JSON.stringify(morph))}"` : ''} role="img" aria-label="${esc(label || 'portrait')}"></canvas>`
}

function glyph(d: number, cls = 'glyph'): string {
  return `<svg class="${cls} g${d}" viewBox="-2 -2 14 14" aria-hidden="true"><path d="${glyphPath(d)}"/></svg>`
}

// ------------------------------------------------------------------ grafici

interface LineSeries {
  name: string
  values: number[]
  slot: 1 | 2 | 3
}

/** Grafico a linee in SVG: un asse, griglia discreta, etichette dirette, dati per il tooltip. */
function lineChart(id: string, title: string, days: number[], series: LineSeries[], unit = '', digits = 0): string {
  const W = 640
  const H = 220
  const L = 58
  const R = series.length > 1 ? 70 : 16
  const T = 14
  const B = 32
  const all = series.flatMap((s) => s.values)
  if (!all.length) return `<figure class="chart"><figcaption>${esc(title)}</figcaption><p class="empty">No data yet.</p></figure>`
  let lo = Math.min(0, ...all)
  let hi = Math.max(...all)
  if (hi <= lo) hi = lo + 1
  // estremi "tondi"
  const step = niceStep((hi - lo) / 4)
  hi = Math.ceil(hi / step) * step
  lo = Math.floor(lo / step) * step
  const x0 = days[0]
  const x1 = days[days.length - 1] > x0 ? days[days.length - 1] : x0 + 1
  const sx = (d: number) => L + ((d - x0) / (x1 - x0)) * (W - L - R)
  const sy = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B)
  let grid = ''
  for (let v = lo; v <= hi + step / 2; v += step) {
    grid += `<line class="gl" x1="${L}" x2="${W - R}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}"/>`
    grid += `<text class="tick" x="${L - 6}" y="${(sy(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v, step < 1 ? (step < 0.01 ? 3 : 2) : 0)}</text>`
  }
  const dstep = niceStep((x1 - x0) / 5, true)
  for (let d = Math.ceil(x0 / dstep) * dstep; d <= x1; d += dstep)
    grid += `<text class="tick" x="${sx(d).toFixed(1)}" y="${H - 8}" text-anchor="middle">day ${fmt(d, dstep < 1 ? 1 : 0)}</text>`
  let lines = ''
  let labels = ''
  for (const s of series) {
    const pts = s.values.map((v, i) => `${sx(days[i]).toFixed(1)},${sy(v).toFixed(1)}`).join(' ')
    lines += `<polyline class="line s${s.slot}" points="${pts}"/>`
  }
  if (series.length > 1) {
    // etichette a destra: separate di almeno 14px, dentro l'area del grafico
    const tags = series.map((s) => ({ name: s.name, y: sy(s.values[s.values.length - 1]) + 4 })).sort((p, q) => p.y - q.y)
    for (let i = 1; i < tags.length; i++) tags[i].y = Math.max(tags[i].y, tags[i - 1].y + 14)
    const over = tags[tags.length - 1].y - (H - B + 4)
    if (over > 0) for (const t of tags) t.y -= over
    for (const t of tags) labels += `<text class="direct" x="${W - R + 6}" y="${t.y.toFixed(1)}">${esc(t.name)}</text>`
  }
  const legend =
    series.length > 1
      ? `<ul class="legend">${series.map((s) => `<li><span class="key s${s.slot}"></span>${esc(s.name)}</li>`).join('')}</ul>`
      : ''
  const data = esc(JSON.stringify({ days, unit, digits, series: series.map((s) => ({ n: s.name, v: s.values.map((v) => Math.round(v * 1000) / 1000), s: s.slot })) }))
  const last = series.map((s) => `${esc(s.name)}: ${fmt(s.values[s.values.length - 1], digits)}${esc(unit)}`).join(' · ')
  return `<figure class="chart" id="${id}">
<figcaption>${esc(title)}</figcaption>${legend}
<div class="plot"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}" data-chart="${data}" data-l="${L}" data-r="${R}" data-w="${W}" data-t="${T}" data-b="${B}" data-h="${H}">
${grid}<line class="axis" x1="${L}" x2="${W - R}" y1="${sy(lo).toFixed(1)}" y2="${sy(lo).toFixed(1)}"/>${lines}${labels}
<line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}"/>
</svg><div class="tip" hidden></div></div>
<p class="now">Latest — ${last}</p>
</figure>`
}

function niceStep(raw: number, days = false): number {
  if (raw <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const f = raw / p
  const n = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10
  const s = n * p
  return days ? Math.max(s, 0.5) : s
}

// ------------------------------------------------------------------ pagine

function speciesCard(a: Archive, s: SpeciesEntry, extinct: boolean): string {
  const life = ((s.extinctTick ?? a.lastWorldTick) - s.bornTick) / a.ticksPerDay
  return `<article class="card species${extinct ? ' extinct' : ''}">
${s.rep.length ? portrait(s.rep, s.id, 96, s.name, s.repMorph) : '<div class="portrait none"></div>'}
<div>
<h3>${esc(s.name)}${extinct ? ' <span class="dagger" title="extinct">†</span>' : ''}</h3>
<p>${extinct ? `lived ${fmt(Math.max(life, 0), 1)} days, from day ${dayOf(a, s.bornTick)} to day ${dayOf(a, s.extinctTick!)}` : `${s.lastCount} alive · appeared on day ${dayOf(a, s.bornTick)}`}</p>
<p class="muted">peak of ${s.peak} individuals · ${s.parent !== null ? `descended from ${esc(speciesName(a, s.parent))}` : 'one of the first species'}</p>
</div>
</article>`
}

function genealogy(a: Archive): string {
  const kids = new Map<number | null, SpeciesEntry[]>()
  const all = Object.values(a.species)
  const ids = new Set(all.map((s) => s.id))
  for (const s of all) {
    const p = s.parent !== null && ids.has(s.parent) ? s.parent : null
    if (!kids.has(p)) kids.set(p, [])
    kids.get(p)!.push(s)
  }
  const seen = new Set<number>()
  const branch = (p: number | null, depth: number): string => {
    const list = (kids.get(p) ?? []).sort((x, y) => x.bornTick - y.bornTick)
    if (!list.length || depth > 60) return ''
    return `<ul>${list
      .map((s) => {
        if (seen.has(s.id)) return ''
        seen.add(s.id)
        const alive = s.extinctTick === null
        return `<li class="${alive ? 'alive' : 'gone'}"><span class="node">${s.rep.length ? portrait(s.rep, s.id, 36, s.name, s.repMorph) : ''}<span>${esc(s.name)}${alive ? ` <b>${s.lastCount}</b>` : ' †'}</span><small>day ${dayOf(a, s.bornTick)}${alive ? '' : `–${dayOf(a, s.extinctTick!)}`}</small></span>${branch(s.id, depth + 1)}</li>`
      })
      .join('')}</ul>`
  }
  return `<div class="tree">${branch(null, 0)}</div>`
}

function chronicleList(a: Archive, items: ChronicleEntry[]): string {
  let html = ''
  let day = -1
  for (const e of items) {
    const d = dayOf(a, e.tick)
    if (d !== day) {
      if (day !== -1) html += '</ol>'
      html += `<h3 class="day">Day ${d}</h3><ol class="chron">`
      day = d
    }
    html += `<li class="k-${e.kind}">${esc(e.text)}</li>`
  }
  return html + (day !== -1 ? '</ol>' : '')
}

/** Lessico: per ogni nota, a cosa è associata più del caso. Solo associazioni statistiche, dette come tali. */
function lexiconRows(a: Archive, world: any): string {
  const lex = a.lexicon
  const tot = [0, 0, 0, 0]
  for (const r of lex) if (r) for (let k = 0; k < 4; k++) tot[k] += r[k]
  const callers = new Array(SCALE_DEGREES).fill(0)
  for (const c of world?.creatures ?? []) callers[c.song]++
  const pop = Math.max(1, world?.creatures?.length ?? 1)
  const names = ['', 'food', 'a Shade', 'a fruit']
  let rows = ''
  for (let d = 0; d < SCALE_DEGREES; d++) {
    const r = lex[d] ?? [0, 0, 0, 0]
    const U = r[0]
    let best = 0
    let bestLift = 1
    let bestZ = 0
    for (let k = 1; k < 4; k++) {
      const p = tot[0] ? tot[k] / tot[0] : 0
      if (!U || p <= 0 || p >= 1) continue
      const lift = r[k] / U / p
      const z = (r[k] - U * p) / Math.sqrt(U * p * (1 - p))
      if (lift > bestLift && z > bestZ) {
        best = k
        bestLift = lift
        bestZ = z
      }
    }
    let meaning = '<span class="muted">no clear association</span>'
    if (U < 200) meaning = '<span class="muted">too rare to tell</span>'
    else if (best && bestLift >= 1.3 && bestZ >= 3)
      meaning = `said near <b>${names[best]}</b> ${fmt(bestLift, 1)}× more than chance <span class="certainty ${bestZ >= 6 ? 'strong' : 'mid'}">${bestZ >= 6 ? 'strong association' : 'likely association'}</span>`
    rows += `<tr><td>${glyph(d)}</td><td>note ${d + 1}</td><td>${fmt(U)}</td><td>${fmt((callers[d] / pop) * 100)}%</td><td>${meaning}</td></tr>`
  }
  return rows
}

function recordList(a: Archive, list: RecordEntry[], unit: (v: number) => string): string {
  if (!list.length) return '<p class="empty">No records yet.</p>'
  return `<ol class="records">${list
    .slice(0, 6)
    .map((r) => `<li>${portrait(r.body, r.id, 56, r.name, r.morph)}<div><b>${esc(r.name)}</b><span>${unit(r.value)}</span><small>${esc(speciesName(a, r.species))}</small></div></li>`)
    .join('')}</ol>`
}

function houseTable(a: Archive): string {
  const hs = Object.values(a.houses ?? {})
    .sort((x, y) => y.peak - x.peak || x.id - y.id)
    .slice(0, 12)
  if (!hs.length) return '<p class="empty">No great houses yet.</p>'
  const day = (t: number) => `day ${Math.floor(t / a.ticksPerDay) + 1}`
  return `<table class="lex"><thead><tr><th>House</th><th>Founded</th><th>Largest</th><th>Lives</th><th>Generations</th><th>Status</th></tr></thead><tbody>${hs
    .map((h) => `<tr><td>${esc(h.name)}</td><td>${day(h.bornTick)}</td><td>${h.peak}</td><td>${h.total}</td><td>${h.generations}</td><td>${h.endTick === null ? 'thriving' : `faded on ${day(h.endTick)}`}</td></tr>`)
    .join('')}</tbody></table>`
}

// ------------------------------------------------------------------ cultura (8.2, 8.3, 8.6)

/** Pagina "Culture": superstizione, leader, dialetti per casata, luoghi con nome, muri, fiori. Tutto letto dal mondo. */
/** 8.3: l'albero dei canti: chi ha imparato da chi, dalle imitazioni registrate; solo le stirpi con almeno 3 cantori. */
export function songTree(a: Archive, world: any): string {
  const songs = a.songs ?? []
  if (!songs.length) return '<p class="empty">No song has passed from one creature to another yet.</p>'
  const seed: number = world.seed
  const alive = new Set<number>((world.creatures ?? []).map((c: any) => c.id as number))
  // l'ultimo maestro di ciascuno conta: un canto si può imparare più volte
  const teacherOf = new Map<number, { from: number; tick: number }>()
  for (const s of songs) teacherOf.set(s.id, { from: s.from, tick: s.tick })
  const kids = new Map<number, { id: number; tick: number }[]>()
  for (const [id, t] of teacherOf) {
    if (!kids.has(t.from)) kids.set(t.from, [])
    kids.get(t.from)!.push({ id, tick: t.tick })
  }
  // radici: maestri che non hanno imparato da nessuno (o il cui maestro è fuori dalla memoria)
  const roots = [...kids.keys()].filter((id) => !teacherOf.has(id))
  const sizeOf = (id: number, depth = 0): number => (depth > 40 ? 0 : (kids.get(id) ?? []).reduce((n, k) => n + 1 + sizeOf(k.id, depth + 1), 0))
  const depthOf = (id: number, depth = 0): number => (depth > 40 ? 0 : Math.max(0, ...(kids.get(id) ?? []).map((k) => 1 + depthOf(k.id, depth + 1))))
  // n = quanti hanno imparato nella stirpe; con chi l'ha iniziata, i cantori sono n + 1
  const all = roots.map((id) => ({ id, n: sizeOf(id), d: depthOf(id) })).sort((x, y) => y.n - x.n || y.d - x.d || x.id - y.id)
  // chi è stato imitato di più, direttamente
  let star = { id: -1, k: 0 }
  for (const [id, list] of kids) if (list.length > star.k || (list.length === star.k && id < star.id)) star = { id, k: list.length }
  const longest = all.reduce((m, r) => Math.max(m, r.d + 1), 0)
  const stats = `<div class="tiles"><div class="tile"><span>songs passed on</span><b>${fmt(songs.length)}</b></div><div class="tile"><span>longest chain</span><b>${longest} singers</b></div><div class="tile"><span>most imitated</span><b class="name">${esc(creatureName(star.id, seed))}</b><small>${star.k} learned from them</small></div></div>`
  const timeline = songDays(a, songs)
  const big = all.filter((r) => r.n >= 2).slice(0, 6)
  if (!big.length) return `${stats}${timeline}<p class="empty">Songs have passed between a few creatures, but no lineage has three singers yet.</p>`
  return `${stats}${timeline}<p>The largest lineages: who first sang, and who learned it after. Each line is one creature taking up another's song; a glowing dot is a singer still alive.</p><div class="tree"><div class="songtree">${big.map((r) => lineageSvg(a, r.id, kids, alive, seed)).join('')}</div></div>`
}

/** Una stirpe di canto come un piccolo albero: chi l'ha iniziata a sinistra, ogni generazione di allievi più a destra. */
function lineageSvg(a: Archive, root: number, kids: Map<number, { id: number; tick: number }[]>, alive: Set<number>, seed: number): string {
  const COL = 168
  const ROW = 40
  const nodes: { id: number; tick: number | null; depth: number; y: number; parent: number | null }[] = []
  const seen = new Set<number>()
  let leaf = 0
  // disposizione ordinata: le foglie una sotto l'altra, ogni maestro a metà dei suoi allievi
  const place = (id: number, tick: number | null, depth: number, parent: number | null): number => {
    seen.add(id)
    const idx = nodes.push({ id, tick, depth, y: 0, parent }) - 1
    const list = (kids.get(id) ?? []).filter((k) => !seen.has(k.id)).sort((x, y) => x.tick - y.tick)
    if (!list.length || depth >= 8) nodes[idx].y = leaf++
    else {
      const ys = list.map((k) => place(k.id, k.tick, depth + 1, idx))
      nodes[idx].y = (Math.min(...ys) + Math.max(...ys)) / 2
    }
    return nodes[idx].y
  }
  place(root, null, 0, null)
  const maxD = Math.max(...nodes.map((n) => n.depth))
  const W = 24 + (maxD + 1) * COL
  const H = 16 + leaf * ROW
  const X = (d: number) => 14 + d * COL
  const Y = (y: number) => 22 + y * ROW
  let lines = ''
  let dots = ''
  // la linea verso gli allievi parte dopo l'etichetta del maestro, così non la attraversa
  const labelEnd = (n: (typeof nodes)[number]) => {
    const name = creatureName(n.id, seed).length + (alive.has(n.id) ? 0 : 2)
    const sub = n.tick === null ? 12 : `day ${dayOf(a, n.tick)}`.length
    return X(n.depth) + 11 + Math.min(COL - 30, Math.max(name * 7.8, sub * 6.6)) + 6
  }
  for (const n of nodes) {
    const x = X(n.depth)
    const y = Y(n.y)
    if (n.parent !== null) {
      const p = nodes[n.parent]
      const px = labelEnd(p)
      const py = Y(p.y)
      const mx = (px + x) / 2
      lines += `<path class="sl" d="M${px} ${py}C${mx} ${py} ${mx} ${y} ${x - 7} ${y}"/>`
    }
    const live = alive.has(n.id)
    dots += `<g class="${live ? 'alive' : 'gone'}"><circle cx="${x}" cy="${y}" r="${live ? 6 : 4.5}"/><text x="${x + 11}" y="${y - 2}" class="sn">${esc(creatureName(n.id, seed))}${live ? '' : ' †'}</text><text x="${x + 11}" y="${y + 13}" class="sd">${n.tick === null ? 'first singer' : `day ${dayOf(a, n.tick)}`}</text></g>`
  }
  return `<figure class="lineage"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Song lineage started by ${esc(creatureName(root, seed))}: ${nodes.length} singers">${lines}${dots}</svg></figure>`
}

/** Quante volte al giorno un canto è passato da una creatura all'altra: la cultura che cresce o si spegne. */
function songDays(a: Archive, songs: { tick: number }[]): string {
  const last = dayOf(a, a.lastWorldTick)
  if (last < 2) return ''
  const per = new Array(last).fill(0)
  for (const s of songs) {
    const d = dayOf(a, s.tick) - 1
    if (d >= 0 && d < last) per[d]++
  }
  const mx = Math.max(1, ...per)
  const bw = 10
  const bars = per.map((v, i) => (v ? `<rect x="${i * bw + 1}" y="${50 - Math.round((v / mx) * 46) - 2}" width="${bw - 2}" height="${Math.round((v / mx) * 46) + 2}" rx="2"><title>day ${i + 1}: ${v}</title></rect>` : '')).join('')
  return `<figure class="chart songdays"><figcaption>Songs passed on, day by day</figcaption><svg viewBox="0 0 ${last * bw} 50" preserveAspectRatio="none" role="img" aria-label="Songs passed on per day of world time, up to ${mx} in a day">${bars}</svg><p class="now">Day 1 to day ${last}. The busiest day saw ${mx}.</p></figure>`
}

function culturePage(a: Archive, world: any): string {
  const seed: number = world.seed
  const day = (t: number) => `day ${Math.floor(t / a.ticksPerDay) + 1}`
  const cs: any[] = world.creatures ?? []
  // superstizione
  const cult = world.cult
  let sup = '<p class="empty">No lights from the sky have reached this world yet.</p>'
  if (cult && (cult.lights[0] + cult.lights[1]) > 0) {
    const [lf, ln] = cult.lights
    const nf = lf ? cult.near[0] / lf : 0
    const nn = ln ? cult.near[1] / ln : 0
    const idx = lf >= 3 && ln >= 3 && nf > 0 ? nn / nf : null
    sup = `<p>${lf} lights came with food, ${ln} came empty. Under a light with food the creatures spent <b>${fmt(nf)}</b> creature-ticks on average; under an empty light <b>${fmt(nn)}</b>.</p>
<p class="big">${idx === null ? 'Not enough lights yet to say.' : `Superstition index: <b>${fmt(idx, 2)}</b> ${idx > 0.8 ? '— they follow the sign, food or no food.' : idx > 0.4 ? '— they are learning to tell them apart.' : '— they have learned: empty lights are ignored.'}`}</p>
<p class="muted">Index = time spent under empty lights / time spent under lights with food (Skinner, 1948). 1 means the sign is followed for its own sake; 0 means only the food matters.</p>`
  }
  // leader per prestigio
  const leaders = cs.filter((c) => (c.prestige ?? 0) >= 1).sort((x, y) => y.prestige - x.prestige).slice(0, 6)
  const houseName = (id: number) => a.houses?.[id]?.name ?? `house ${id}`
  const lead = leaders.length
    ? `<table class="lex"><thead><tr><th>Name</th><th>House</th><th>Prestige</th><th>Learned their song from</th></tr></thead><tbody>${leaders
        .map((c) => `<tr><td>${esc(creatureName(c.id, seed))}</td><td>${esc(houseName(c.house))}</td><td>${fmt(c.prestige, 1)}</td><td>${c.songFrom >= 0 ? esc(creatureName(c.songFrom, seed)) : 'born with it'}</td></tr>`)
        .join('')}</tbody></table>`
    : '<p class="empty">No one is being imitated right now.</p>'
  // dialetti per casata
  const byHouse = new Map<number, number[]>()
  for (const c of cs) {
    let d = byHouse.get(c.house)
    if (!d) byHouse.set(c.house, (d = new Array(10).fill(0)))
    d[c.song]++
  }
  const rows = [...byHouse.entries()].filter(([, d]) => d.reduce((x, y) => x + y, 0) >= 5).sort((x, y) => y[1].reduce((p, q) => p + q, 0) - x[1].reduce((p, q) => p + q, 0))
  const dial = rows.length
    ? `<table class="lex"><thead><tr><th>House</th><th>Members</th><th>Their songs</th></tr></thead><tbody>${rows
        .map(([h, d]) => {
          const n = d.reduce((x, y) => x + y, 0)
          // barre in SVG: niente stili in linea, che la CSP della biblioteca blocca
          const bars = d
            .map((v, k) => {
              if (!v) return ''
              const h = Math.round((v / n) * 40) + 2
              return `<span class="bar" title="note ${k + 1}: ${v}">${glyph(k)}<svg width="10" height="42" viewBox="0 0 10 42" aria-hidden="true"><rect x="0" y="${42 - h}" width="10" height="${h}" rx="2"/></svg></span>`
            })
            .join('')
          return `<tr><td>${esc(houseName(h))}</td><td>${n}</td><td class="songs">${bars}</td></tr>`
        })
        .join('')}</tbody></table>`
    : '<p class="empty">No house is large enough to have a dialect yet.</p>'
  // luoghi, muri, fiori
  const places: any[] = world.places ?? []
  const pl = places.length
    ? `<ul class="places">${places.map((p) => `<li><b>${esc(p.name)}</b> — named on ${day(p.since)}${p.cult !== undefined ? ` · gathering place of the House of ${esc(houseName(p.cult))}` : ''}</li>`).join('')}</ul>`
    : '<p class="empty">No place has a name yet. A name comes where they gather and sing, with no food to find.</p>'
  const stones: any[] = (world.items ?? []).filter((it: any) => it.kind === 0 && it.carriedBy < 0)
  let wallStones = 0
  for (const s of stones) {
    let k = 0
    for (const o of stones) if (o !== s && (o.x - s.x) ** 2 + (o.y - s.y) ** 2 < 16 * 16) k++
    if (k >= 2) wallStones++
  }
  const mem = (world.memorials ?? []).length
  return `<h1>Culture</h1>
<p class="lead">What the creatures do that food and fear alone do not explain. Nothing here is scripted: these are measurements of habits that formed on their own.</p>
<section><h2>Superstition</h2>${sup}</section>
<section><h2>Leaders</h2><p>Prestige is how often others have taken up a creature's song lately. A leader is followed for the song, not for the children.</p>${lead}</section>
<section><h2>Dialects</h2><p>Each house sings its own mix of the ten notes.</p>${dial}</section>
<section><h2>Song lineages</h2><p>Who learned their song from whom. A song outlives its first singer when the lineage keeps growing.</p>${songTree(a, world)}</section>
<section><h2>Named places</h2>${pl}</section>
<section><h2>Walls and flowers</h2><p>${wallStones ? `<b>${wallStones}</b> stones stand in walls the Shades cannot cross.` : 'No wall stands yet.'} ${mem ? `<b>${mem}</b> flowers mark where someone died recently.` : ''}</p></section>`
}

/** P5b: un disegno della pianta dai suoi geni, come la vede lo stream (fili d'erba o fronde, tinta, bacche, spine). */
function plantGlyph(g: number[], water: boolean, size = 64): string {
  const hue = Math.round(g[PG.hue] * 360)
  const shape = g[PG.shape]
  const sz = 0.45 + 0.55 * g[PG.size]
  const fruit = g[PG.fruit]
  const def = g[PG.defense]
  const col = water ? `hsl(${170 + (hue % 60)},55%,45%)` : `hsl(${90 + hue * 0.25},50%,${38 + 14 * g[PG.nutrition]}%)`
  const blades = 3 + Math.round(4 * (1 - shape))
  const h = size * 0.42 * sz
  const w = (0.08 + 0.3 * shape) * size * sz
  let s = ''
  for (let i = 0; i < blades; i++) {
    const t = blades === 1 ? 0 : i / (blades - 1) - 0.5
    const x = size / 2 + t * size * 0.3 * sz
    const lean = t * 0.6
    s += `<path d="M${x.toFixed(1)} ${(size * 0.9).toFixed(1)} Q${(x + lean * h).toFixed(1)} ${(size * 0.9 - h * 0.55).toFixed(1)} ${(x + lean * h * 1.6).toFixed(1)} ${(size * 0.9 - h).toFixed(1)}" stroke="${col}" stroke-width="${w.toFixed(1)}" fill="none" stroke-linecap="round"/>`
  }
  if (def > 0.5) for (let i = 0; i < 4; i++) {
    const x = size * (0.3 + 0.13 * i)
    s += `<path d="M${x} ${size * 0.72} l${(i % 2 ? 3 : -3)} -7" stroke="hsl(40,20%,35%)" stroke-width="1.3" fill="none"/>`
  }
  if (fruit > 0.5) {
    const n = 2 + Math.round(3 * (fruit - 0.5) * 2)
    const bc = `hsl(${(330 + 60 * g[PG.sweet]) % 360},75%,${55 + 10 * g[PG.sweet]}%)`
    for (let i = 0; i < n; i++) {
      const x = size * (0.3 + (0.4 * i) / Math.max(1, n - 1))
      const y = size * 0.9 - h * (0.45 + 0.4 * ((i * 7) % 3) / 2)
      s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(size * 0.045 * (1 + fruit * 0.5)).toFixed(1)}" fill="${bc}"/>`
    }
  }
  return `<svg class="plant" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">${s}</svg>`
}

/** P5b: la pagina delle piante, letta dal salvataggio: quante, dove, quali tipi l'evoluzione ha formato. */
function plantsPage(a: Archive, world: any): string {
  const list: any[] = world.plants?.list ?? []
  if (!list.length) return `<h1>Plants</h1><p class="empty">This world has no living plants: its vegetation is drawn on a fixed grid.</p>`
  const land = list.filter((p) => p.w !== 1)
  const water = list.length - land.length
  // tipi: raggruppamento sulle distanze fra genomi, come il conteggio delle "specie" di piante nelle metriche
  const step = Math.max(1, Math.floor(list.length / 600))
  const reps: { g: Float64Array; n: number; water: number; sum: number[] }[] = []
  for (let i = 0; i < list.length; i += step) {
    const p = list[i]
    const g = Float64Array.from(p.g as number[])
    let k = reps.findIndex((r) => plantDistance(g, r.g) < 0.22)
    if (k < 0) {
      reps.push({ g, n: 0, water: 0, sum: new Array(g.length).fill(0) })
      k = reps.length - 1
    }
    const r = reps[k]
    r.n++
    if (p.w === 1) r.water++
    for (let j = 0; j < g.length; j++) r.sum[j] += g[j]
  }
  const sampled = reps.reduce((s, r) => s + r.n, 0)
  const kinds = reps.filter((r) => r.n / sampled >= 0.03).sort((x, y) => y.n - x.n)
  const describe = (m: number[], wet: boolean) => {
    const parts: string[] = []
    parts.push(m[PG.size] > 0.66 ? 'tall' : m[PG.size] < 0.33 ? 'low' : 'mid-sized')
    parts.push(wet ? 'water plant' : m[PG.fruit] > 0.5 ? 'berry shrub' : m[PG.shape] > 0.5 ? 'broad-leaved herb' : 'grass')
    if (m[PG.fruit] > 0.5) parts.push(m[PG.sweet] > 0.6 ? 'sweet berries' : m[PG.sweet] < 0.3 ? 'bitter berries' : 'plain berries')
    if (m[PG.defense] > 0.5) parts.push(m[PG.defense] > 0.75 ? 'heavily armed' : 'thorny')
    if (m[PG.nutrition] > 0.66) parts.push('rich to eat')
    if (m[PG.roots] > 0.66) parts.push('deep roots')
    if (m[PG.seedRange] > 0.66) parts.push('far-travelling seeds')
    if (m[PG.fecundity] > 0.66) parts.push('many seeds')
    return parts.join(', ')
  }
  const rows = kinds
    .map((r) => {
      const m = r.sum.map((v) => v / r.n)
      const wet = r.water / r.n > 0.5
      const share = r.n / sampled
      return `<tr><td>${plantGlyph(m, wet, 56)}</td><td>${esc(describe(m, wet))}</td><td>${fmt(share * 100, 0)}%</td><td>${fmt(m[PG.size], 2)}</td><td>${fmt(m[PG.fruit], 2)}</td><td>${fmt(m[PG.sweet], 2)}</td><td>${fmt(m[PG.defense], 2)}</td><td>${fmt(m[PG.nutrition], 2)}</td></tr>`
    })
    .join('')
  // distribuzioni: difese e dolcezza a terra
  const hist = (key: number, src: any[], bins = 10) => {
    const h = new Array(bins).fill(0)
    for (const p of src) h[Math.min(bins - 1, Math.floor(p.g[key] * bins))]++
    const mx = Math.max(1, ...h)
    // in SVG: niente stili in linea, che la CSP della biblioteca blocca
    return `<svg class="hist" viewBox="0 0 ${bins * 10} 52" preserveAspectRatio="none" role="img" aria-label="Distribution in ${bins} steps from 0 to 1">${h
      .map((v, i) => {
        const hh = Math.round((v / mx) * 48) + 2
        return `<rect x="${i * 10 + 1}" y="${52 - hh}" width="8" height="${hh}" rx="1.5"><title>${(i / bins).toFixed(1)}–${((i + 1) / bins).toFixed(1)}: ${v}</title></rect>`
      })
      .join('')}</svg>`
  }
  const mean = (key: number, src: any[]) => (src.length ? src.reduce((s, p) => s + p.g[key], 0) / src.length : 0)
  const days = a.series.map((p) => p.tick / a.ticksPerDay)
  const chart = lineChart('plants', 'Plants and plant kinds', days, [
    { name: 'plants ÷ 100', values: a.series.map((p) => (p.plants ?? 0) / 100), slot: 1 },
    { name: 'kinds', values: a.series.map((p) => p.plantSpecies ?? 0), slot: 2 },
  ], '', 1)
  return `<h1>Plants</h1>
<p class="lead">Every plant is an individual with its own genome: size, berries, sweetness, nutrition, defences, how far its seeds travel, how many it makes, roots, colour, shape. Nothing is planted by hand: each one grew from a seed, competes for light and ground, is eaten, and dies.</p>
<div class="tiles"><div class="tile"><span>living plants</span><b>${list.length}</b></div><div class="tile"><span>on land</span><b>${land.length}</b></div><div class="tile"><span>in water</span><b>${water}</b></div><div class="tile"><span>kinds</span><b>${kinds.length}</b></div></div>
<section><h2>Kinds</h2><p>Plants whose genomes stay close together, each at least 3% of a sample. The names are descriptions, not labels the plants carry.</p>
<table class="lex plants"><thead><tr><th></th><th>Kind</th><th>Share</th><th>Size</th><th>Berries</th><th>Sweet</th><th>Defence</th><th>Nutrition</th></tr></thead><tbody>${rows}</tbody></table></section>
<section><h2>What the eaters select for</h2><div class="cols">
<div><h3>Defences on land</h3>${hist(PG.defense, land)}<p class="muted">mean ${fmt(mean(PG.defense, land), 2)} — thorns and toxins cost the plant growth; grazing pays them back.</p></div>
<div><h3>Sweetness of berries</h3>${hist(PG.sweet, land.filter((p) => p.g[PG.fruit] > 0.5))}<p class="muted">mean ${fmt(mean(PG.sweet, land.filter((p) => p.g[PG.fruit] > 0.5)), 2)} — sweet berries feed those who can digest them and poison the rest.</p></div>
<div><h3>Seed range</h3>${hist(PG.seedRange, list)}<p class="muted">mean ${fmt(mean(PG.seedRange, list), 2)} — far seeds colonise, near seeds hold ground.</p></div>
</div></section>
<section><h2>Over time</h2><div class="charts">${chart}</div></section>`
}

function csv(series: SeriesPoint[], a: Archive): string {
  const cols: (keyof SeriesPoint)[] = ['tick', 'population', 'species', 'diversity', 'maxGeneration', 'signalMI', 'alarmMI', 'inviteMI', 'dialectMI', 'nests', 'births', 'deaths', 'bites', 'gifts', 'fruitsOpened', 'predations', 'meanFear', 'w']
  return ['day,' + cols.join(','), ...series.map((p) => `${(p.tick / a.ticksPerDay).toFixed(3)},` + cols.map((c) => p[c]).join(','))].join('\n') + '\n'
}

// ------------------------------------------------------------------ sostegno

/** La pagina delle donazioni: cosa pagano e, soprattutto, cosa non comprano. */
function supportPage(names: string[]): string {
  const list = names.length ? `<h2>Thank you</h2>\n<p class="muted">Thanked on air by the narrator, most recent first.</p>\n<p>${names.map((n) => esc(n)).join(' · ')}</p>` : ''
  return `<h1>Support</h1>
<p class="lead">VAEL is an indie project, built and kept alive by one person. It runs day and night on a second-hand HP office PC from 2016 that sits at home, with no company, no sponsor and no cloud behind it. Everything it produces is open: the data on these pages can be downloaded and reused.</p>
<section class="prose"><h2>What a donation pays for</h2>
<p>Electricity, the old machine and its spare parts, the domain, and the time spent keeping the world running and documented. Nothing else. The first goal is a machine that can show the world in full quality without running at its limit.</p>
<h2>What a donation does not buy</h2>
<p>No influence on the world. Nobody steers the creatures, and that includes those who support the project: no creature can be saved, fed or favoured for money, and the rules of life stay frozen. The world would be worth nothing as an experiment otherwise.</p>
<p>What supporters do get is a thank you: the narrator says their name on the live stream, and it stays on this page.</p>
<p><a class="button" href="${esc(SUPPORT_URL)}" rel="noopener">Support VAEL</a></p>
<h2>Other ways to help</h2>
<p>Watch, share a moment you liked, or use the <a href="data.html">data</a> for your own research or teaching and tell us what you found.</p>
${list}
</section>`
}

// ------------------------------------------------------------------ genesi

interface GenesisFile {
  startedAt: string
  seconds: number
  seed: number
  version: string
  rules: Record<string, unknown>
  first: { id: number; name: string; niche: number; house: number; body: number[]; morph?: number[] }[]
}
const NICHES = ['grass', 'water', 'berries']
const ordinal = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'))

/** La pagina della genesi: il primo minuto del mondo, com'è andato davvero. */
function genesisPage(g: GenesisFile, world: any, a: Archive, video: boolean): string {
  const when = new Date(g.startedAt)
  const date = when.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'medium', timeZone: 'Europe/Rome' }) + ' (Rome)'
  const living = new Map<number, number>()
  for (const c of world.creatures ?? []) living.set(c.house, (living.get(c.house) ?? 0) + 1)
  const aliveIds = new Set<number>((world.creatures ?? []).map((c: any) => c.id))
  const today = dayOf(a, a.lastWorldTick)
  const counts = [0, 0, 0]
  for (const f of g.first) counts[f.niche]++
  const cards = g.first
    .map((f, i) => {
      const n = living.get(f.house) ?? 0
      const line = aliveIds.has(f.id) ? 'still alive' : n ? `${fmt(n)} living descendant${n === 1 ? '' : 's'}` : 'line ended'
      return `<article class="card${n ? '' : ' extinct'}">${portrait(f.body, f.id, 96, f.name, f.morph)}<div><h3>${esc(f.name)}</h3><p>woke ${ordinal(i + 1)} · ${NICHES[f.niche]}</p><p class="muted">${line}</p></div></article>`
    })
    .join('')
  const rules = Object.entries(g.rules)
    .map(([k, v]) => `<tr><td><code>${esc(k)}</code></td><td>${esc(typeof v === 'string' ? v : JSON.stringify(v))}</td></tr>`)
    .join('')
  return `<h1>Genesis</h1>
<p class="lead">VAEL began on ${esc(date)}. This page records that first minute: who was there, and under which rules. It happened once and cannot be replayed.</p>
${video ? `<video class="genesis-video" src="assets/genesis.mp4" controls preload="metadata" playsinline></video>` : ''}
<div class="tiles">
<div class="tile"><span>first creatures</span><b>${g.first.length}</b></div>
<div class="tile"><span>for the grass</span><b>${counts[0]}</b></div>
<div class="tile"><span>for the water</span><b>${counts[1]}</b></div>
<div class="tile"><span>for the berries</span><b>${counts[2]}</b></div>
<div class="tile"><span>seed</span><b>${g.seed}</b></div>
<div class="tile"><span>day of the world today</span><b>${fmt(today)}</b></div>
</div>
<section class="prose"><h2>What happened</h2>
<p>For ${fmt(g.seconds)} seconds the world stood still at its very first instant. The land came out of the dark, the plants appeared, and the first creatures woke one at a time: first those made for the grass, then those for the water, then those for the berries. Nothing was simulated during the sequence. When it ended the world took its first step, and from that moment no rule of life has been changed.</p>
<h2>Where the first creatures came from</h2>
<p>Nobody drew them. Before the launch, populations lived and died in an offline laboratory under these same rules, for many generations. The genomes that proved able to feed, flee and breed were kept as founders; the first creatures are copies of them. Their bodies are generated from their genes by the same code that draws the live stream.</p>
</section>
<h2>The first creatures</h2>
<p class="muted">In the order they woke. Each one founded a house: every descendant along the first parent's line belongs to it.</p>
<div class="grid">${cards}</div>
<section><h2>The rules, frozen</h2>
<p class="muted">The exact switches the world was started with (software version ${esc(g.version)}). They are part of the experiment and stay as they are.</p>
<table class="rules"><tbody>${rules}</tbody></table>
</section>`
}

// ------------------------------------------------------------------ main

export async function buildLibrary(): Promise<{ out: string; pages: number }> {
  const world = JSON.parse(await readFile(join(DATA, 'world.json'), 'utf8').catch(() => 'null'))
  // F8: i mondi grandi salvano le piante compatte: qui tornano nella forma di sempre
  if (world?.plants?.pack) world.plants = { nextId: world.plants.nextId, list: expandPlantList(world.plants) }
  if (!world) throw new Error(`no world.json in ${DATA}`)
  const archivePath = join(DATA, 'library-archive.json')
  let a = await loadArchive(archivePath)
  if (a && a.seed !== world.seed) {
    // un mondo nuovo: l'archivio del vecchio si conserva a parte, intatto
    await rename(archivePath, join(DATA, `library-archive-${a.seed}.json`)).catch(() => {})
    a = null
  }
  a ??= emptyArchive(world.seed, world.mapName, CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
  await updateArchive(a, DATA, world, creatureName)
  await saveArchive(archivePath, a)

  snapAt = new Date()
  const updated = romeTime(snapAt, true) + ' (Rome)'
  const tmp = OUT + '.tmp'
  await rm(tmp, { recursive: true, force: true })
  await mkdir(join(tmp, 'assets'), { recursive: true })
  await mkdir(join(tmp, 'data'), { recursive: true })
  for (const f of STATIC_ASSETS) await copyFile(join(ASSETS, f), join(tmp, 'assets', f))

  const species = Object.values(a.species)
  const alive = species.filter((s) => s.extinctTick === null).sort((x, y) => y.lastCount - x.lastCount)
  const fossils = species.filter((s) => s.extinctTick !== null).sort((x, y) => y.extinctTick! - x.extinctTick!)
  const today = dayOf(a, a.lastWorldTick)
  const last = a.series[a.series.length - 1]
  const pages: Record<string, string> = {}

  if (SUPPORT_URL) {
    const raw = await readFile(join(DATA, 'supporters.jsonl'), 'utf8').catch(() => '')
    const names: string[] = []
    for (const l of raw.split('\n').reverse()) {
      try {
        const n = String(JSON.parse(l).name ?? '')
        if (n && n !== 'a friend' && !names.includes(n)) names.push(n)
      } catch {
        /* riga vuota o rotta */
      }
    }
    pages['support.html'] = page('support.html', 'Support', a, supportPage(names.slice(0, 500)), updated)
  }

  // la genesi di questo mondo, se è stata registrata
  const gen: GenesisFile | null = JSON.parse(await readFile(join(DATA, 'genesis.json'), 'utf8').catch(() => 'null'))
  hasGenesis = !!gen && gen.seed === world.seed && Array.isArray(gen.first)
  hasWorldMap = isGenerated(world)
  if (hasGenesis) {
    const video = await copyFile(join(DATA, 'genesis.mp4'), join(tmp, 'assets', 'genesis.mp4')).then(
      () => true,
      () => false,
    )
    pages['genesis.html'] = page('genesis.html', 'Genesis', a, genesisPage(gen!, world, a, video), updated)
  }

  const recent = a.chronicle.slice(-12).reverse()
  // prima della genesi: il mondo è fermo al tick 0, la home annuncia l'ora del via con un conto alla rovescia
  const before = Number.isFinite(GENESIS_AT) && world.tick === 0
  const countdown = before
    ? `<section class="hero">
<h2 class="day">The world begins soon</h2>
<p class="lead">Light reaches VAEL for the first time on <b>${esc(romeTime(new Date(GENESIS_AT), true))}</b> (Rome time), live on the stream. ${world.creatures.length} creatures wait in the dark. From that moment on nobody steers them.</p>
</section>
`
    : ''
  pages['index.html'] = page(
    'index.html',
    'Today',
    a,
    `${countdown}<section class="hero">
<h2 class="day">Today in the world</h2>
<p class="lead"><b>${world.creatures.length}</b> creatures of <b>${alive.length}</b> species live in this world. Nobody guides them: their bodies, brains and calls are the product of ${fmt(a.maxGeneration)} generations of evolution.</p>
</section>
<section class="ideas">
<div><b>Born from one number</b><p>The land, the lakes and the first creatures all come from a single seed. No two parts of the world are alike.</p></div>
<div><b>Nobody steers them</b><p>Each creature has a small brain and its own genes. They eat, call, nest, hunt and die on their own.</p></div>
<div><b>Rules that never change</b><p>The laws of life were written before the genesis. Only evolution changes things. <a href="how.html">How it works</a></p></div>
</section>
<p class="muted">VAEL is an indie project by one person, running day and night on a second-hand HP office PC at home.${SUPPORT_URL ? ' <a href="support.html">Help keep it alive</a>.' : ''}</p>
<section class="tiles">
<div class="tile"><span>born so far</span><b>${fmt(a.totals.births)}</b></div>
<div class="tile"><span>species that appeared</span><b>${fmt(species.length)}</b></div>
<div class="tile"><span>extinct</span><b>${fmt(fossils.length)}</b></div>
<div class="tile"><span>fruits cracked together</span><b>${fmt(a.totals.fruits)}</b></div>
<div class="tile"><span>gifts</span><b>${fmt(a.totals.gifts)}</b></div>
<div class="tile"><span>nests formed</span><b>${fmt(a.totals.nests)}</b></div>
</section>
<section>
<h2>Today's species</h2>
<div class="grid">${alive.slice(0, 6).map((s) => speciesCard(a, s, false)).join('')}</div>
<p><a href="species.html">All species and the family tree →</a></p>
</section>
<section>
<h2>Latest events</h2>
${chronicleList(a, [...recent].reverse())}
<p><a href="chronicle.html">The full chronicle →</a></p>
</section>`,
    updated,
    {
      hero: `<section class="cover">
<picture><source media="(max-width: 700px)" srcset="assets/hero-tall.jpg"><img src="assets/hero.jpg" width="1920" height="1080" alt="A painted night meadow by a river, with small glowing creatures in the grass"></picture>
<div class="cover-text">
<p class="kicker">${before ? `First light: ${esc(romeTime(new Date(GENESIS_AT), true))}, Rome time` : `Day ${today} of the world`}</p>
<h1>VAEL</h1>
<p class="tagline">A tiny world that lives and evolves on its own, 24/7.</p>
${before ? `<p class="clock" data-genesis-at="${new Date(GENESIS_AT).toISOString()}"></p>
` : ''}<p class="cta">${liveLink('button')}${SUPPORT_URL ? '<a class="button ghost" href="support.html">Support</a>' : ''}</p>
</div>
</section>`,
    },
  )

  pages['species.html'] = page(
    'species.html',
    'Species',
    a,
    `<h1>Living species</h1>
<p class="lead">A species is born when a group of bodies drifts far enough from the rest. Each portrait is drawn from the species' average genome, with the same code as the live stream.</p>
<div class="grid">${alive.map((s) => speciesCard(a, s, false)).join('') || '<p class="empty">No species alive.</p>'}</div>
<h2>Family tree</h2>
<p class="muted">Every species that ever existed. Crosses mark the extinct; the number is how many are alive today.</p>
${genealogy(a)}`,
    updated,
  )

  pages['fossils.html'] = page(
    'fossils.html',
    'Fossils',
    a,
    `<h1>Fossil museum</h1>
<p class="lead">Every species that goes extinct stays here: what it looked like, how long it lasted, how many there were at its peak.</p>
<div class="grid">${fossils.map((s) => speciesCard(a, s, true)).join('') || '<p class="empty">No extinctions yet.</p>'}</div>`,
    updated,
  )

  pages['chronicle.html'] = page(
    'chronicle.html',
    'Chronicle',
    a,
    `<h1>Chronicle of the world</h1>
<p class="lead">The notable events, written from what the simulation recorded: first times, new species, extinctions, records.</p>
${chronicleList(a, a.chronicle)}`,
    updated,
  )

  const days = a.series.map((p) => p.tick / a.ticksPerDay)
  const per = (k: keyof SeriesPoint) => a.series.map((p) => (p[k] as number) / p.w)
  pages['charts.html'] = page(
    'charts.html',
    'Charts',
    a,
    `<h1>Charts</h1>
<p class="lead">One point every ${Math.round(CONFIG.METRICS_EVERY_TICKS / CONFIG.TICKS_PER_SECOND)} seconds of world time; the distant past is summarised as averages. Hover for values.</p>
<div class="charts">
${lineChart('pop', 'Population', days, [{ name: 'creatures', values: a.series.map((p) => p.population), slot: 1 }])}
${lineChart('spec', 'Living species', days, [{ name: 'species', values: a.series.map((p) => p.species), slot: 1 }])}
${lineChart('div', 'Body diversity', days, [{ name: 'diversity', values: a.series.map((p) => p.diversity), slot: 1 }], '', 3)}
${lineChart('gen', 'Highest generation', days, [{ name: 'generation', values: a.series.map((p) => p.maxGeneration), slot: 1 }])}
${lineChart('mi', 'Meaning of calls (mutual information, bits)', days, [
  { name: 'food', values: a.series.map((p) => p.signalMI), slot: 1 },
  { name: 'Shade', values: a.series.map((p) => p.alarmMI), slot: 2 },
  { name: 'fruit', values: a.series.map((p) => p.inviteMI), slot: 3 },
], ' bits', 3)}
${lineChart('dial', 'Dialects (mutual information call↔region, bits)', days, [{ name: 'dialects', values: a.series.map((p) => p.dialectMI), slot: 1 }], ' bits', 3)}
${lineChart('soc', 'Social life per window', days, [
  { name: 'gifts', values: per('gifts'), slot: 1 },
  { name: 'bites', values: per('bites'), slot: 2 },
  { name: 'fruits', values: per('fruitsOpened'), slot: 3 },
], '', 1)}
${lineChart('pred', 'Shade catches per window', days, [{ name: 'catches', values: per('predations'), slot: 1 }], '', 1)}
</div>
<p class="muted">Full table: <a href="data/series.csv">series.csv</a>.</p>`,
    updated,
  )

  pages['language.html'] = page(
    'language.html',
    'Calls',
    a,
    `<h1>Calls and what they go with</h1>
<p class="lead">The creatures sing ten notes. Nobody gave them a meaning: if a note is said more often when a Shade is nearby, we measure it. Below, for each note: its sign (the same one that appears above singers on the stream), how often it is used, and what it goes with more than chance would predict.</p>
<table class="lex">
<thead><tr><th>sign</th><th>note</th><th>times said</th><th>used as their call</th><th>associated with</th></tr></thead>
<tbody>${lexiconRows(a, world)}</tbody>
</table>
<p class="muted">Association = how many times more than chance the note is said with food, a Shade or a fruit within a few steps. "Likely" and "strong" mean at least 3 and 6 standard deviations above what chance would give. It is a correlation, not proof that the creature "means" something.</p>`,
    updated,
  )

  pages['culture.html'] = page('culture.html', 'Culture', a, culturePage(a, world), updated)
  pages['plants.html'] = page('plants.html', 'Plants', a, plantsPage(a, world), updated)
  if (hasWorldMap) pages['world.html'] = page('world.html', 'World', a, worldPage(world, { speciesName: (id) => a.species[id]?.name ?? 'unnamed species', updated }), updated)
  if (hasWorldMap) pages['climate.html'] = page('climate.html', 'Climate', a, climatePage(a, world, lineChart), updated)
  pages['foodweb.html'] = page('foodweb.html', 'Food web', a, foodWebPage(a, world, lineChart), updated)
  pages['complexity.html'] = page('complexity.html', 'Complexity', a, complexityPage(a, world), updated)

  const days1 = (v: number) => `${fmt(v / a.ticksPerDay, 1)} days`
  pages['records.html'] = page(
    'records.html',
    'Records',
    a,
    `<h1>Records</h1>
<div class="cols">
<section><h2>Longest lives</h2>${recordList(a, a.records.oldest, days1)}</section>
<section><h2>Most children</h2>${recordList(a, a.records.children, (v) => `${v} children`)}</section>
<section><h2>Most generous</h2>${recordList(a, a.records.gifts, (v) => `${v} gifts`)}</section>
</div>
<section><h2>Great houses</h2>
<p class="lead">A house is every descendant of one founder, along the first parent's line.</p>
${houseTable(a)}
</section>`,
    updated,
  )

  pages['how.html'] = page(
    'how.html',
    'How it works',
    a,
    `<h1>How it works</h1>
<div class="prose">
<p>Everything you see a creature do comes from two things it was born with: a body plan and a small brain. Both are written in its genes, about 1,500 numbers. Nobody edits them. This page explains what the genes build and how they change.</p>
<h2>A body made of parts</h2>
<p>A body is a short building plan of up to 12 parts. Each part is one of nine kinds: trunk segment, leg, fin, antenna, plate, spine, pouch, eye or light. For every part the genes say whether it exists, what it is attached to, where along the edge it sits, how long and wide it is, and at what angle.</p>
<p>That is why no two lineages look alike. An eye that sits off to one side, a second pair of antennae, a row of spines: each is a number in the plan, inherited from the parents.</p>
<h2>Nothing is free</h2>
<ul>
<li><b>Eyes</b> see farther when there are more of them and when they are larger. An eye mounted at the front sees 5% farther. Eyes cost energy.</li>
<li><b>Antennae</b> smell and hear.</li>
<li><b>Legs and fins</b> push and steer, on land or in water.</li>
<li><b>Plates</b> soften a predator's bite, and make the body heavier and slower.</li>
<li><b>Spines</b> hurt whatever bites, and cost weight and energy.</li>
<li><b>A pouch</b> stores more energy for winter and drought, and adds weight.</li>
</ul>
<p>Every part adds mass and upkeep. A body that carries more than it needs starves first.</p>
<h2>A small brain</h2>
<p>The brain is a neural network of 14 to 32 neurons. It hears, sees and feels, and it decides where to go, what to eat, when to call, when to flee. Its wiring is inherited like the body. No behaviour is written by hand.</p>
<h2>Courtship and birth</h2>
<p>A creature with enough energy becomes fertile for about six seconds at a time. While fertile it looks for a partner nearby; the urge is half instinct and half the brain's own choice. Partners must eat in a similar way, which is what slowly pulls groups apart into separate species.</p>
<p>The young one gets a mix of both parents' genes. Each parent gives it 18% of its own energy, so raising young has a real price.</p>
<p>A creature that stays fertile and alone for about half a minute can bud a copy of itself instead. When very few are left the wait is shorter. It is the world's safeguard against a lineage ending for lack of company.</p>
<h2>Mutation is random, survival is not</h2>
<p>At every birth some numbers shift a little. More rarely a part switches on or off, changes kind, or is copied to the opposite side of the body, which is how pairs and symmetry appear.</p>
<p>The changes are blind. What stays is what works: whoever lives well leaves more young. A crooked eye can appear by chance; if half a species has it a hundred generations later, that is evolution.</p>
<h2>Species</h2>
<p>When a group has drifted far enough from the others in body and shape, the library gives it its own name. Species appear and go extinct on their own; so far ${fmt(species.length)} have appeared and ${fmt(fossils.length)} are gone.</p>
<h2>The hunters evolve too</h2>
<p>Shades hunt at night and Prowlers by day. Each carries seven genes of its own: speed, sight, bite, stamina, boldness, sociability and looks. They breed, starve, and can be killed. Their numbers are capped (six Shades, three Prowlers; half as many Shades again during a long night), and newcomers walk in from the edge when almost none are left. It is an arms race with a ceiling.</p>
<h2>Time and weather</h2>
<p>A day lasts 8 minutes. A season lasts three days, a year twelve. The world has drought, superbloom, long nights, dry lightning and fire. Lakes rise and fall, and under snow the grass stops growing and walking gets heavier.</p>
<h2>The rules</h2>
<p>All the rules were written before the genesis on 14 November 2026. Two of them, moving lakes and frost, were switched on three hours later, before the world had an audience. Nothing has been touched since. From here on, only evolution changes things.</p>
</div>`,
    updated,
  )

  pages['faq.html'] = page(
    'faq.html',
    'FAQ',
    a,
    `<h1>Questions people ask</h1>
<div class="prose">
<h2>Is the stream a video on loop?</h2>
<p>No. The world is being computed right now, and nothing repeats. Three ways to check: the day counter on the stream only goes up; the <a href="world.html">map of the whole world</a> on this site is redrawn from the live state and the dots keep moving; and the numbers on the <a href="index.html">first page</a> change every time the library is rewritten.</p>
<h2>Is this artificial intelligence?</h2>
<p>It is artificial life. Each creature has a very small neural network, 14 to 32 neurons, that it inherited and that evolves. Nobody trained it, and no language model takes part in the simulation or writes the story.</p>
<h2>Can anyone steer the creatures?</h2>
<p>No. They decide everything themselves. Donations never buy influence over the world.</p>
<h2>Did the rules ever change?</h2>
<p>All the rules were written before the genesis on 14 November 2026. Two of them, moving lakes and frost, were switched on three hours later, before the world had an audience. Nothing has been touched since.</p>
<h2>How long is a day?</h2>
<p>Eight minutes. A season lasts three days and a year twelve, so a year of theirs passes in about an hour and a half of ours.</p>
<h2>What are the dark shapes at night?</h2>
<p>Shades, the night hunters. By day there are Prowlers. Both have genes of their own and evolve alongside their prey.</p>
<h2>What do the little symbols mean?</h2>
<p>A heart is affection, a star is teamwork, an alarm is fear, a red mark is pain, and a note is a call. They are read from the creature's real state.</p>
<h2>What is the music?</h2>
<p>The creatures. Every note is one of them calling.</p>
<h2>Why do they all look different?</h2>
<p>Their bodies are built from inherited parts that mutate. <a href="how.html">How it works</a> explains it.</p>
<h2>What if they all die?</h2>
<p>It has not happened. A creature left alone can bud a copy of itself, which protects small groups. If the world ever empties, it will be written here.</p>
<h2>Who makes it, and where does it run?</h2>
<p>VAEL is an indie project by one person. It runs around the clock on a second-hand HP office PC from 2016, at home.${SUPPORT_URL ? ' If you like it, you can <a href="support.html">help keep it alive</a>.' : ''}</p>
<h2>Can I look at the data?</h2>
<p>Yes. <a href="data.html">Data</a> has the files, <a href="method.html">Method</a> says how things are measured, and <a href="charts.html">Charts</a> shows the history.</p>
</div>`,
    updated,
  )

  pages['method.html'] = page(
    'method.html',
    'Method',
    a,
    `<h1>Method</h1>
<div class="prose">
<p>VAEL is an artificial-life world that runs 24 hours a day on a small home server. The creatures have a genome (body and brain), senses, a body with physics, and a few verbs: move, eat, sleep, sing, pick up and drop, bite, give.</p>
<h2>What we don't do</h2>
<ul>
<li>No behaviour is hand-written: what to do with the body is decided by a neural brain that evolves.</li>
<li>No language model ever enters the simulation or edits genomes.</li>
<li>What you see on the stream and on these pages is read from the real state: emotions, calls, nests.</li>
</ul>
<h2>What we measure</h2>
<ul>
<li><b>Meaning of calls</b>: mutual information between the note sung and what is nearby (food, Shade, fruit), with Miller-Madow bias correction.</li>
<li><b>Dialects</b>: mutual information between a creature's usual call and its region of the world.</li>
<li><b>Diversity</b>: mean distance between bodies; <b>species</b> by a distance threshold from a representative.</li>
<li><b>Interventions</b>: lights switched on by the audience are logged (time and parameters) and are part of the experiment.</li>
</ul>
<h2>Reproducibility</h2>
<p>The simulation is deterministic: the same seed and the same intervention log give the same history. Seed of this world: <b>${a.seed}</b>.</p>
<h2>Limits</h2>
<p>A small world of a few hundred individuals; statistical associations, not intentions; grouping into species is our convention.</p>
</div>`,
    updated,
  )

  pages['data.html'] = page(
    'data.html',
    'Data',
    a,
    `<h1>Data</h1>
<p class="lead">Everything you see here can be downloaded. Data licence: ${esc(DATA_LICENSE)}.</p>
<ul class="downloads">
<li><a href="data/series.csv">series.csv</a> — metrics over time (one row per point; column w = merged windows)</li>
<li><a href="data/species.json">species.json</a> — every species, living and extinct, with a representative genome</li>
<li><a href="data/chronicle.json">chronicle.json</a> — the notable events</li>
<li><a href="data/lexicon.json">lexicon.json</a> — per note: uses, with food, with a Shade, with a fruit</li>
<li><a href="data/archive.json">archive.json</a> — the library's complete archive</li>
</ul>`,
    updated,
  )

  for (const [f, html] of Object.entries(pages)) await writeFile(join(tmp, f), html)
  await writeFile(join(tmp, 'data/series.csv'), csv(a.series, a))
  await writeFile(join(tmp, 'data/species.json'), JSON.stringify(species))
  await writeFile(join(tmp, 'data/chronicle.json'), JSON.stringify(a.chronicle))
  await writeFile(join(tmp, 'data/lexicon.json'), JSON.stringify(a.lexicon))
  await writeFile(join(tmp, 'data/archive.json'), JSON.stringify(a))
  await writeFile(join(tmp, 'robots.txt'), 'User-agent: *\nAllow: /\n')
  // scambio quasi atomico: chi visita non vede mai un sito a metà
  await rm(OUT + '.old', { recursive: true, force: true })
  await rename(OUT, OUT + '.old').catch(() => {})
  await rename(tmp, OUT)
  await rm(OUT + '.old', { recursive: true, force: true })
  return { out: OUT, pages: Object.keys(pages).length }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  buildLibrary()
    .then((r) => console.log(`library: ${r.pages} pages in ${r.out}`))
    .catch((e) => {
      console.error('library not generated:', e)
      process.exit(1)
    })
}
