/**
 * Biblioteca, pagine del mondo aperto (F9): "World" (la mappa del mondo generato, le regioni, il clima di adesso)
 * e "Complexity" (la scala delle tappe, misurata dai dati). Tutto in inglese: è la parte pubblica.
 * Ogni numero viene dal salvataggio del mondo o dall'archivio: niente è scritto a mano, e dove un dato manca si dice.
 */
import { CONFIG } from '../sim/config.js'
import { GENE_INDEX as G } from '../sim/genome.js'
import { mapFromName } from '../sim/worldgen.js'
import type { Archive, SeriesPoint } from './archive.js'

const fmt = (n: number, d = 0) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d })
const pct = (v: number) => `${fmt(v * 100, 0)}%`
const mean = (a: ArrayLike<number>) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]
  return a.length ? s / a.length : 0
}

/** vero se il mondo salvato è uno di quelli generati dal seme (regioni, clima) */
export function isGenerated(world: any): boolean {
  return typeof world?.mapName === 'string' && world.mapName.startsWith('gen-')
}

function polyArea(p: number[]): number {
  let a = 0
  for (let i = 0, n = p.length / 2; i < n; i++) {
    const j = (i + 1) % n
    a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]
  }
  return Math.abs(a) / 2
}

/** una mappa in SVG: un campo per cella (colore da `tone`), i laghi, e volendo un puntino per creatura */
function fieldMap(world: any, cols: number, rows: number, cell: number, value: (i: number) => number, tone: (v: number) => string, dots: boolean, label: string, tip?: (c: any) => string): string {
  const W = world.width
  const H = world.height
  const k = 720 / W
  let s = `<svg class="worldmap" viewBox="0 0 720 ${Math.round(H * k)}" role="img" aria-label="${label}"><g class="cells">`
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      s += `<rect x="${(i * cell * k).toFixed(1)}" y="${(j * cell * k).toFixed(1)}" width="${(cell * k + 0.6).toFixed(1)}" height="${(cell * k + 0.6).toFixed(1)}" fill="${tone(value(j * cols + i))}"/>`
    }
  s += '</g><g class="lakes">'
  for (const p of world.water as number[][]) {
    let d = ''
    for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${(p[i] * k).toFixed(1)} ${(p[i + 1] * k).toFixed(1)}`
    s += `<path d="${d}Z"/>`
  }
  s += '</g>'
  if (dots)
    for (const c of world.creatures as any[]) {
      const meat = c.genome?.body?.[G.meat] ?? 0
      const diet = c.genome?.body?.[G.diet] ?? 0
      // colore secondo come vive: carne, acqua, terra
      const fill = meat > 0.5 ? '#ff6b6b' : diet > 0.65 ? '#9fe3ff' : '#ffe9a8'
      // 15/11: passando il mouse su un puntino si legge chi è (un alone trasparente allarga il bersaglio)
      const t = tip ? `<title>${tip(c)}</title>` : ''
      s += `<circle cx="${(c.x * k).toFixed(1)}" cy="${(c.y * k).toFixed(1)}" r="1.6" fill="${fill}"${tip ? ' stroke="transparent" stroke-width="5"' : ''}>${t}</circle>`
    }
  return s + '</svg>'
}

/** Pagina "World": solo per i mondi generati. */
export function worldPage(world: any, opts: { speciesName?: (id: number) => string; updated?: string } = {}): string {
  const gen = mapFromName(world.mapName)
  if (!gen) return `<h1>World</h1><p class="empty">This world is a single painted valley: there is no map of regions to show.</p>`
  const r = gen.regions
  const screens = Math.round((world.width / 1600) * (world.height / 900))
  const waterShare = (world.water as number[][]).reduce((s, p) => s + polyArea(p), 0) / (world.width * world.height)
  const n = (world.creatures as any[]).length
  // i colori del prato di notte: terra povera viola scuro, terra fertile verde chiaro di luna
  const mix = (a: number[], b: number[], v: number) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * Math.min(1, Math.max(0, v)))).join(',')})`
  const green = (v: number) => mix([40, 32, 78], [88, 168, 128], v)
  const blue = (v: number) => mix([36, 30, 74], [96, 150, 240], v)
  const grey = (v: number) => mix([30, 26, 66], [226, 220, 255], v)
  let html = `<h1>World</h1>
<p class="lead">The world is generated from a single number, its seed. It is <b>${screens}</b> screens wide in total, and no two parts are alike: some regions are fertile and wet, others poor and dry. Nobody places the creatures: they spread, settle or leave on their own.</p>
<div class="tiles"><div class="tile"><span>size</span><b>${fmt(world.width)} × ${fmt(world.height)}</b></div><div class="tile"><span>water</span><b>${pct(waterShare)}</b></div><div class="tile"><span>lakes</span><b>${(world.water as number[][]).length}</b></div><div class="tile"><span>creatures per screen</span><b>${fmt(n / Math.max(1, screens), 0)}</b></div></div>
<section><h2>Where life is now</h2>
${fieldMap(world, r.cols, r.rows, r.cell, (i) => r.fertile[i], green, true, 'Map of the world with one dot per creature', (c) => {
    const sp = opts.speciesName?.(c.species) ?? 'unnamed species'
    const how = (c.genome?.body?.[G.meat] ?? 0) > 0.5 ? 'eats mostly meat' : (c.genome?.body?.[G.diet] ?? 0) > 0.65 ? 'lives on water plants' : 'lives on land plants'
    return `${sp} · generation ${c.generation} · ${how}${c.sleeping ? ' · asleep' : ''}`
  })}
<p class="muted">Green is fertile ground, dark is poor ground, blue is water. Each dot is one living creature: pale yellow lives on land plants, light blue on water plants, red mostly on meat. Move the pointer over a dot to see who it is.</p>
<p class="muted">This is the whole world on day ${Math.floor(world.tick / 7200) + 1}${opts.updated ? `, as it stood at ${opts.updated}` : ''}. The live stream shows a small window of this same world, so the map is also the proof that the stream is not a video on loop: come back later and the dots will have moved, and some will be gone.</p></section>`
  const cl = world.climate
  if (cl?.soil && cl?.clouds) {
    const cells = r.cols * r.rows
    const raining = (cl.clouds as number[]).filter((c) => c > 0.55).length / cells
    const snowy = cl.snow ? (cl.snow as number[]).filter((s) => s > 0.3).length / cells : 0
    html += `<section><h2>Weather, place by place</h2>
<p>There is no single weather for the whole world. Clouds form over wet regions, drift with the wind and rain where they are thick. Rain soaks the ground, plants grow with the water in the soil, lightning can start a fire on dry land, and in winter the cold regions go under snow.</p>
<div class="tiles"><div class="tile"><span>raining now</span><b>${pct(raining)}</b></div><div class="tile"><span>mean soil moisture</span><b>${pct(mean(cl.soil))}</b></div><div class="tile"><span>under deep snow</span><b>${pct(snowy)}</b></div></div>
<div class="maps2"><div><h3>Water in the soil</h3>${fieldMap(world, r.cols, r.rows, r.cell, (i) => cl.soil[i], blue, false, 'Map of soil moisture')}</div>
<div><h3>Clouds</h3>${fieldMap(world, r.cols, r.rows, r.cell, (i) => cl.clouds[i], grey, false, 'Map of cloud cover')}</div></div>
<p class="muted">Both maps are the state of the world at the moment this page was written. The weather is part of the simulation and follows from the seed: nobody chooses it.</p></section>`
  } else html += `<section><h2>Weather</h2><p class="empty">This world runs without regional weather.</p></section>`
  if (world.lakes?.level) {
    const lv = world.lakes.level as number[]
    html += `<section><h2>Lakes that breathe</h2><p>Every lake grows when the ground around it is soaked and shrinks in dry spells. Right now the smallest lake is at <b>${pct(Math.min(...lv))}</b> of its starting width and the largest at <b>${pct(Math.max(...lv))}</b>.</p></section>`
  }
  return html
}

/** il grafico a linee della biblioteca (sta in build.ts): passato come argomento per non creare un giro di import */
export type ChartFn = (id: string, title: string, days: number[], series: { name: string; values: number[]; slot: 1 | 2 | 3 }[], unit?: string, digits?: number) => string

/** quanti giorni di mondo copre un punto della serie (le finestre fuse valgono di più) */
function windowDays(a: Archive, p: SeriesPoint): number {
  return (p.w * CONFIG.METRICS_EVERY_TICKS) / a.ticksPerDay
}

/** Pagina "Climate": il tempo del mondo nel tempo. Solo per i mondi con il clima per regioni. */
export function climatePage(a: Archive, world: any, chart: ChartFn): string {
  const pts = a.series.filter((p) => p.rainShare !== undefined)
  const cl = world.climate
  if (!cl?.clouds || !pts.length)
    return `<h1>Climate</h1><p class="empty">${cl?.clouds ? 'No climate readings yet: they start with the first hour of the world.' : 'This world runs without regional weather.'}</p>`
  const days = pts.map((p) => p.tick / a.ticksPerDay)
  const fires = a.series.reduce((s, p) => s + (p.fires ?? 0), 0)
  const strikes = a.series.reduce((s, p) => s + (p.strikes ?? 0), 0)
  const burned = a.series.reduce((s, p) => s + (p.burned ?? 0), 0)
  const now = pts[pts.length - 1]
  const perDay = (k: 'fires' | 'strikes') => pts.map((p) => (p[k] ?? 0) / Math.max(1e-9, windowDays(a, p)))
  return `<h1>Climate</h1>
<p class="lead">Nobody chooses the weather of VAEL. Clouds form over wet land, the wind carries them, and where they are thick it rains. Rain soaks the soil and plants grow with the water they find. In dry spells storms bring lightning without rain, and lightning on dry brush starts fires. Winter brings snow to the cold regions. All of it follows from the seed and from what happened before.</p>
<div class="tiles"><div class="tile"><span>raining now</span><b>${pct(now.rainShare ?? 0)}</b></div><div class="tile"><span>water in the soil</span><b>${pct(now.soilMean ?? 0)}</b></div><div class="tile"><span>under snow</span><b>${pct(now.snowShare ?? 0)}</b></div><div class="tile"><span>fires so far</span><b>${fmt(fires)}</b></div><div class="tile"><span>lightning strikes so far</span><b>${fmt(strikes)}</b></div></div>
<div class="charts">
${chart('rain', 'Rain and soil (share of the world)', days, [
  { name: 'raining', values: pts.map((p) => (p.rainShare ?? 0) * 100), slot: 1 },
  { name: 'soil water', values: pts.map((p) => (p.soilMean ?? 0) * 100), slot: 2 },
], '%', 0)}
${pts.some((p) => (p.snowShare ?? 0) > 0) ? chart('snow', 'Snow cover (share of the world)', days, [{ name: 'snow', values: pts.map((p) => (p.snowShare ?? 0) * 100), slot: 1 }], '%', 0) : '<p class="empty">No snow has fallen yet. It comes with winter, in the cold regions.</p>'}
${chart('fire', 'Lightning and fires per day of world time', days, [
  { name: 'lightning', values: perDay('strikes'), slot: 1 },
  { name: 'fires', values: perDay('fires'), slot: 2 },
], '', 1)}
</div>
<p class="muted">Fires have burned ${fmt(burned)} patches of land in total. Ash makes the soil rich again: burned land grows back greener. The map of today's clouds and soil is on the <a href="world.html">World</a> page. One day of world time lasts ${fmt(a.ticksPerDay / a.tps / 60, 0)} minutes of real time.</p>`
}

/** Pagina "Food web": chi mangia chi, e come cambia. */
export function foodWebPage(a: Archive, world: any, chart: ChartFn): string {
  const cs: any[] = world.creatures ?? []
  const n = cs.length
  let grazer = 0
  let fruit = 0
  let water = 0
  let carn = 0
  let omni = 0
  for (const c of cs) {
    const b = c.genome?.body ?? []
    const d = b[G.diet] ?? 0
    if (d < 0.35) {
      if ((b[G.sweet] ?? 0) >= 0.5) fruit++
      else grazer++
    } else if (d > 0.65) water++
    const m = b[G.meat] ?? 0
    if (m > 0.6) carn++
    else if (m > 0.15) omni++
  }
  const hunters = ((world.predators ?? []) as any[]).filter((p) => !p.hidden).length + ((world.prowlers ?? []) as any[]).filter((p) => !p.hidden).length
  const share = (k: number) => (n ? pct(k / n) : '—')
  // lo schema: tre livelli, larghezza delle frecce proporzionale a quante creature vivono così
  const box = (x: number, y: number, w: number, label: string, sub: string, cls: string) =>
    `<g class="fw ${cls}"><rect x="${x}" y="${y}" width="${w}" height="44" rx="8"/><text x="${x + w / 2}" y="${y + 19}" text-anchor="middle" class="fw-l">${label}</text><text x="${x + w / 2}" y="${y + 35}" text-anchor="middle" class="fw-s">${sub}</text></g>`
  const arrow = (x1: number, y1: number, x2: number, y2: number, k: number) =>
    k > 0 ? `<line class="fw-a" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="${(1 + 7 * Math.min(1, k)).toFixed(1)}"/>` : ''
  const f = (k: number) => (n ? k / n : 0)
  const svg = `<svg class="foodweb" viewBox="0 0 720 300" role="img" aria-label="Food web: plants feed three ways of living, meat eaters feed on creatures and carcasses, hunters from outside feed on creatures">
${arrow(120, 64, 120, 128, f(grazer))}${arrow(360, 64, 360, 128, f(fruit))}${arrow(600, 64, 600, 128, f(water))}
${arrow(120, 172, 330, 236, f(carn + omni))}${arrow(360, 172, 360, 236, f(carn + omni))}${arrow(600, 172, 390, 236, f(carn + omni))}
${box(40, 20, 160, 'Grass', 'land plants', 'plant')}${box(280, 20, 160, 'Berries', 'shrubs', 'plant')}${box(520, 20, 160, 'Algae', 'water plants', 'plant')}
${box(40, 128, 160, 'Grazers', share(grazer), 'eater')}${box(280, 128, 160, 'Berry eaters', share(fruit), 'eater')}${box(520, 128, 160, 'Swimmers', share(water), 'eater')}
${box(250, 236, 220, 'Meat eaters', `${share(carn)} mostly meat · ${share(omni)} both`, 'meat')}
${hunters ? box(540, 236, 150, 'Hunters', `${hunters} from outside`, 'hunter') + arrow(540, 258, 470, 258, 0.3) : ''}
</svg>`
  const pts = a.series.filter((p) => p.niche)
  const days = pts.map((p) => p.tick / a.ticksPerDay)
  const meatPts = a.series.filter((p) => p.carnShare !== undefined)
  const mdays = meatPts.map((p) => p.tick / a.ticksPerDay)
  const perDay = (k: 'kills' | 'scavenged') => meatPts.map((p) => (p[k] ?? 0) / Math.max(1e-9, windowDays(a, p)))
  return `<h1>Food web</h1>
<p class="lead">Plants turn light and water into food. The creatures eat them in different ways, and each way needs a different body: grazers on open grass, berry eaters among the shrubs, swimmers on the algae of the lakes. Nobody assigned these roles: they appear when a lineage happens to be good at one of them. Some creatures come to eat meat too, from carcasses or by biting. The arrows are as thick as the share of creatures living that way right now.</p>
<div class="tiles"><div class="tile"><span>living creatures</span><b>${fmt(n)}</b></div><div class="tile"><span>ways of living above 10%</span><b>${[grazer, fruit, water].filter((k) => n && k / n >= 0.1).length} of 3</b></div><div class="tile"><span>mostly meat</span><b>${share(carn)}</b></div><div class="tile"><span>hunters from outside</span><b>${fmt(hunters)}</b></div></div>
${svg}
<div class="charts">
${pts.length ? chart('niche', 'Ways of living (share of the living)', days, [
  { name: 'grass', values: pts.map((p) => p.niche![0] * 100), slot: 1 },
  { name: 'berries', values: pts.map((p) => p.niche![1] * 100), slot: 2 },
  { name: 'water', values: pts.map((p) => p.niche![2] * 100), slot: 3 },
], '%', 0) : '<p class="empty">No readings of the ways of living yet.</p>'}
${meatPts.length ? chart('carn', 'Mostly meat eaters (share of the living)', mdays, [{ name: 'meat eaters', values: meatPts.map((p) => (p.carnShare ?? 0) * 100), slot: 1 }], '%', 1) : ''}
${meatPts.length ? chart('meat', 'Meat eaten per day of world time', mdays, [
  { name: 'kills', values: perDay('kills'), slot: 1 },
  { name: 'scavenged', values: perDay('scavenged'), slot: 2 },
], '', 1) : ''}
</div>
<p class="muted">A creature counts for a way of living by its genes: the diet gene (land or water) and the taste for sweet food. Many creatures sit in between and count for none. "Mostly meat" means the meat gene is above 0.6. Hunters from outside (Shades and Prowlers) are kept to a few by a fixed rule written before the world began.</p>`
}

interface Step {
  name: string
  question: string
  measure: string
  value: string
  reached: boolean | null
  note: string
}

/** Pagina "Complexity": la scala delle tappe, ognuna con la sua misura, la soglia e quello che la misura non dimostra. */
export function complexityPage(a: Archive, world: any): string {
  const cs: any[] = world.creatures ?? []
  const last = a.series.slice(-48)
  const avg = (k: 'signalMI' | 'alarmMI' | 'inviteMI' | 'dialectMI') => mean(last.map((p) => p[k] ?? 0))
  const steps: Step[] = []

  // 1. riflesso: reagire al mondo. Lo misuriamo con chi sopravvive abbastanza da fare figli
  const gens = a.maxGeneration
  steps.push({
    name: 'Reflex',
    question: 'Do the creatures respond to the world well enough to stay alive and reproduce?',
    measure: 'generations since the beginning',
    value: fmt(gens),
    reached: gens >= 10,
    note: 'Reached at 10 generations. It shows that behaviour is good enough to survive, not that anything is understood.',
  })

  // 2. segnale che porta informazione
  const mi = Math.max(avg('signalMI'), avg('alarmMI'), avg('inviteMI'))
  steps.push({
    name: 'Signals that carry information',
    question: 'Does a call say something about what is happening (food, danger, an invitation)?',
    measure: 'information shared between a call and its situation, in bits (best of three, last readings)',
    value: last.length ? fmt(mi, 3) : 'no data yet',
    reached: last.length ? mi >= 0.05 : null,
    note: 'Reached at 0.05 bits. A call can be informative without anyone intending to inform.',
  })

  // 3. apprendimento in vita: associazioni imparate lontane dal valore di nascita, e pesi cambiati nel cervello aperto
  let learned = 0
  let withAssoc = 0
  for (const c of cs) {
    const as: number[] = c.assoc ?? []
    if (!as.length) continue
    withAssoc++
    if (as.some((v) => Math.abs(v - 0.5) > 0.2)) learned++
  }
  let drift = 0
  let plastic = 0
  for (const c of cs) {
    const ext: any[] = c.genome?.ext ?? []
    const w: number[] | undefined = c.xs?.w
    if (!ext.length || !w) continue
    let k = 0
    for (const nrn of ext)
      for (const conn of nrn.in ?? []) {
        if (conn.eta !== 0 && k < w.length) {
          drift += Math.abs(w[k] - conn.w)
          plastic++
        }
        k++
      }
  }
  const learnShare = withAssoc ? learned / withAssoc : 0
  steps.push({
    name: 'Learning within one life',
    question: 'Does a creature change what it does because of what happened to it, not only because of its genes?',
    measure: 'share of living creatures holding a learned link between a call and food or harm' + (plastic ? '; mean change of the plastic connections in the growing brain' : ''),
    value: withAssoc ? pct(learnShare) + (plastic ? ` · ${fmt(drift / plastic, 3)}` : '') : 'no data yet',
    reached: withAssoc ? learnShare >= 0.2 : null,
    note: 'Reached when one creature in five holds a learned link. What is learned dies with the creature: only the ability to learn is inherited.',
  })

  // 4. cultura: imitazione, dialetti, luoghi con un nome
  const dia = avg('dialectMI')
  const imit = cs.filter((c) => (c.songFrom ?? -1) >= 0).length
  const places = (world.places ?? []).length
  steps.push({
    name: 'Culture',
    question: 'Do habits pass between creatures that are not parent and child, and do groups differ because of it?',
    measure: 'creatures singing a song copied from another; information in the dialects (bits); places with a name',
    value: `${fmt(imit)} · ${last.length ? fmt(dia, 3) : 'n/a'} · ${fmt(places)}`,
    reached: cs.length ? imit / cs.length >= 0.1 && (dia >= 0.05 || places > 0) : null,
    note: 'Reached when one creature in ten sings a copied song and either dialects carry information or a place has a name. Copying is not the same as teaching.',
  })

  // 5. catena alimentare che nasce da sola
  const meats = cs.map((c) => c.genome?.body?.[G.meat] ?? 0)
  const carn = meats.filter((m) => m > 0.5).length
  const omni = meats.filter((m) => m > 0.15 && m <= 0.5).length
  const hasMeat = meats.some((m) => m > 0.15)
  steps.push({
    name: 'A food web of its own',
    question: 'Without anyone adding predators, do some creatures come to live on others?',
    measure: 'share of living creatures that are mostly meat eaters · share that eat both',
    value: cs.length ? `${pct(carn / cs.length)} · ${pct(omni / cs.length)}` : 'no data yet',
    reached: cs.length ? (hasMeat ? carn / cs.length >= 0.05 : false) : null,
    note: 'Reached when one creature in twenty lives mostly on meat. Many meat eaters feed on carcasses rather than hunt.',
  })

  // 6. cervelli che crescono
  const sizes = cs.map((c) => (c.genome?.ext ?? []).length as number)
  const grown = sizes.filter((n) => n > 0).length
  steps.push({
    name: 'Brains that grow',
    question: 'Given the freedom to add neurons at a cost, does evolution use it?',
    measure: 'share of creatures with extra neurons · largest number of extra neurons in one brain',
    value: cs.length ? `${pct(grown / cs.length)} · ${fmt(Math.max(0, ...sizes))}` : 'no data yet',
    reached: cs.length ? grown / cs.length >= 0.25 && Math.max(0, ...sizes) >= 8 : null,
    note: 'Reached when a quarter of the creatures carry extra neurons and one brain has at least eight. A bigger brain is not a smarter one: it only costs more.',
  })

  // 7. segnale simbolico: non lo sappiamo ancora misurare, e lo diciamo
  steps.push({
    name: 'Symbols',
    question: 'Does a call stand for something that is not there, such as a place or a creature out of sight?',
    measure: 'not measured yet',
    value: '—',
    reached: null,
    note: 'We do not have an honest measure for this. It stays on the list as the open question of the project.',
  })

  const mark = (s: Step) => (s.reached === null ? '<span class="st st-na">not measured</span>' : s.reached ? '<span class="st st-yes">reached</span>' : '<span class="st st-no">not yet</span>')
  const done = steps.filter((s) => s.reached).length
  return `<h1>Complexity</h1>
<p class="lead">The research question of VAEL is simple to ask and hard to answer: <b>left alone, how far does an evolving world climb?</b> This page is the ladder we use. Every step has a measure taken from the world's own data, a threshold fixed in advance, and a note on what the measure does not prove.</p>
<div class="tiles"><div class="tile"><span>steps reached</span><b>${done} of ${steps.length}</b></div><div class="tile"><span>living creatures</span><b>${fmt(cs.length)}</b></div><div class="tile"><span>generations</span><b>${fmt(gens)}</b></div></div>
<table class="lex ladder"><thead><tr><th>Step</th><th>Question</th><th>What we measure</th><th>Now</th><th></th></tr></thead><tbody>
${steps.map((s) => `<tr><td><b>${s.name}</b></td><td>${s.question}</td><td>${s.measure}</td><td>${s.value}</td><td>${mark(s)}</td></tr>\n<tr class="note"><td></td><td colspan="4" class="muted">${s.note}</td></tr>`).join('\n')}
</tbody></table>
<p class="muted">The thresholds are conventions, written down before looking at the results so that they cannot be bent afterwards. A step can be lost again: the page is rewritten every hour from the living world. Nothing here is steered: no language model touches the simulation or the genomes.</p>`
}
