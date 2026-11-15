/**
 * Regia: dashboard privata. Legge /api/admin/status ogni 10 s con il token (tenuto in sessionStorage),
 * esegue le poche azioni sicure. Nessun dato sensibile è mostrato oltre a ciò che il server espone.
 */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
let token = ''
try {
  token = sessionStorage.getItem('vael-token') ?? ''
} catch {
  /* storage non disponibile: si chiede il token a ogni apertura */
}
let timer = 0

async function api(path: string, body?: unknown): Promise<any> {
  const r = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(data.error ?? `HTTP ${r.status}`), { status: r.status })
  return data
}

function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}
const n = (v: number, d = 0) => (v ?? 0).toLocaleString('it-IT', { maximumFractionDigits: d, minimumFractionDigits: d })
const dur = (s: number) => (s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : s < 172800 ? `${n(s / 3600, 1)} h` : `${n(s / 86400, 1)} giorni`)

function tile(label: string, value: string, note = '', warn = false): HTMLElement {
  const t = el('div', 'tile' + (warn ? ' warn' : ''))
  t.append(el('span', '', label), el('b', '', value))
  if (note) t.append(el('small', '', note))
  return t
}

/** Piccolo grafico a una serie, con valore sotto il cursore nella didascalia. */
function spark(title: string, unit: string, xs: number[], ys: number[], digits = 0): HTMLElement {
  const fig = el('figure', 'card chart')
  const cap = el('figcaption', '', title)
  const val = el('span', '', ys.length ? `${n(ys[ys.length - 1], digits)} ${unit}` : '—')
  cap.append(val)
  fig.append(cap)
  if (ys.length < 2) return fig
  const W = 340
  const H = 110
  const L = 38
  const B = 18
  let lo = Math.min(...ys)
  let hi = Math.max(...ys)
  if (hi - lo < 1e-9) (hi += 1), (lo = Math.max(0, lo - 1))
  const sx = (i: number) => L + (i / (ys.length - 1)) * (W - L - 4)
  const sy = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 6 - B)
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`)
  svg.setAttribute('role', 'img')
  svg.setAttribute('aria-label', title)
  for (const v of [lo, hi]) {
    const g = document.createElementNS(NS, 'line')
    g.setAttribute('class', 'gl')
    g.setAttribute('x1', String(L))
    g.setAttribute('x2', String(W - 4))
    g.setAttribute('y1', String(sy(v)))
    g.setAttribute('y2', String(sy(v)))
    const t = document.createElementNS(NS, 'text')
    t.setAttribute('class', 'tick')
    t.setAttribute('x', String(L - 4))
    t.setAttribute('y', String(sy(v) + 4))
    t.setAttribute('text-anchor', 'end')
    t.textContent = n(v, digits)
    svg.append(g, t)
  }
  const ago = document.createElementNS(NS, 'text')
  ago.setAttribute('class', 'tick')
  ago.setAttribute('x', String(L))
  ago.setAttribute('y', String(H - 3))
  ago.textContent = `${dur(Math.round((xs[xs.length - 1] - xs[0]) / 1000))} fa`
  const nowT = document.createElementNS(NS, 'text')
  nowT.setAttribute('class', 'tick')
  nowT.setAttribute('x', String(W - 4))
  nowT.setAttribute('y', String(H - 3))
  nowT.setAttribute('text-anchor', 'end')
  nowT.textContent = 'ora'
  const line = document.createElementNS(NS, 'polyline')
  line.setAttribute('class', 'line')
  line.setAttribute('points', ys.map((v, i) => `${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join(' '))
  svg.append(ago, nowT, line)
  svg.addEventListener('pointermove', (e) => {
    const b = svg.getBoundingClientRect()
    const i = Math.max(0, Math.min(ys.length - 1, Math.round((((e.clientX - b.left) / b.width) * W - L) / (W - L - 4) * (ys.length - 1))))
    val.textContent = `${n(ys[i], digits)} ${unit} · ${new Date(xs[i]).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`
  })
  svg.addEventListener('pointerleave', () => (val.textContent = `${n(ys[ys.length - 1], digits)} ${unit}`))
  fig.append(svg)
  return fig
}

const STAGIONI: Record<string, string> = { spring: 'primavera', summer: 'estate', autumn: 'autunno', winter: 'inverno' }
const METEO: Record<string, string> = { mild: 'mite', rain: 'piovoso', dry: 'secco' }
const EVENTI: Record<string, string> = { drought: 'siccità', superbloom: 'superfioritura', longnight: 'notte lunga' }

function render(s: any): void {
  const h = s.health
  const state = $('state')
  state.hidden = false
  state.className = 'state ' + (h.ok ? 'good' : 'critical')
  state.textContent = h.ok ? 'tutto regolare' : 'da controllare'
  $('updated').textContent = `aggiornato ${new Date().toLocaleTimeString('it-IT')} · versione ${s.version} · seed ${s.seed}`

  // la genesi: il mondo fermo al tick 0 che aspetta il via, o la sequenza in corso
  const g = s.genesis
  $('genesis-card').hidden = !g
  if (g) {
    const waiting = g.phase === 'waiting'
    ;($('genesis-start') as HTMLButtonElement).hidden = !waiting
    $('genesis-text').textContent = waiting
      ? `Il mondo è pronto e fermo al tick 0. Quando dai il via parte la sequenza d'apertura (${n(g.total)} secondi), poi il mondo comincia a vivere. Succede una volta sola: prima controlla che lo stream sia in onda e che la registrazione sia partita.`
      : `Sequenza d'apertura in corso: ${n(g.t)} di ${n(g.total)} secondi. Alla fine il mondo fa il suo primo tick.`
    state.className = 'state good'
    state.textContent = waiting ? 'in attesa della genesi' : 'genesi in corso'
  }

  const day = Math.floor(h.tick / s.dayTicks) + 1
  $('tiles').replaceChildren(
    tile('giorno del mondo', n(day), `tick ${n(h.tick)}`),
    tile('creature', n(h.population), `${h.species} specie`),
    tile('durata del tick', `${n(h.tickMs, 2)} ms`, 'budget 67 ms', h.tickMs > 30),
    tile('ritardo', `${n(h.lagS, 1)} s`, '', h.lagS > 1),
    tile('memoria (RSS)', `${n(h.rssMb)} MB`, `soglia ${n(s.maxRssMb)} MB`, h.rssMb > s.maxRssMb * 0.7),
    tile('heap', `${n(h.heapMb)} MB`),
    tile('ultimo salvataggio', h.lastSaveS === null ? 'mai' : `${dur(h.lastSaveS)} fa`, h.lastSaveS === null || h.lastSaveS > 900 ? 'troppo tempo fa' : '', h.lastSaveS === null || h.lastSaveS > 900),
    tile('renderer collegati', n(h.clients), h.clients === 0 ? 'nessuno stream attivo' : '', h.clients === 0),
    // C6: battito dello stream: ogni renderer dice da quanti secondi tace e a quanti fps disegna
    ...(Object.keys(h.renderers ?? {}).length
      ? Object.entries(h.renderers as Record<string, { ageS: number; fps: number }>).map(([k, b]) =>
          tile(`stream ${k}`, `${n(b.fps)} fps`, b.ageS > 90 ? `muto da ${dur(b.ageS)}` : `battito ${b.ageS} s fa`, b.ageS > 90 || b.fps < 25),
        )
      : [tile('stream', 'nessun battito', 'il renderer non si è mai annunciato', true)]),
    tile('acceso da', dur(h.uptimeS)),
    tile('righe di log perse', n(h.logDropped), '', h.logDropped > 0),
    tile('interventi rimasti', n(s.interventionsLeftThisHour), "in quest'ora"),
    ...(s.climate
      ? [
          tile('stagione', STAGIONI[s.climate.season] ?? s.climate.season, `meteo ${METEO[s.climate.weather] ?? s.climate.weather} · prossima fra ${dur(s.climate.nextSeasonS)}`),
          tile('casata più grande', s.houses?.[0] ? s.houses[0].name : '—', s.houses?.[0] ? `${s.houses[0].count} vive · ${s.houses[0].gen} generazioni` : ''),
          tile('evento raro', s.climate.event ? EVENTI[s.climate.event] ?? s.climate.event : 'nessuno', '', !!s.climate.event),
        ]
      : []),
  )

  const hs = s.history as any[]
  const xs = hs.map((p) => p.at)
  $('charts').replaceChildren(
    spark('Memoria (RSS), 24 h', 'MB', xs, hs.map((p) => p.rss)),
    spark('Durata del tick', 'ms', xs, hs.map((p) => p.tickMs), 2),
    spark('Popolazione', 'creature', xs, hs.map((p) => p.pop)),
    spark('Renderer collegati', '', xs, hs.map((p) => p.clients)),
  )

  const m = s.metrics ?? {}
  const keys: [string, string, number][] = [
    ['diversità', 'diversity', 3],
    ['generazione massima', 'maxGeneration', 0],
    ['nascite / morti (finestra)', '', 0],
    ['significato richiami (bit)', 'signalMI', 3],
    ['allarme Ombra (bit)', 'alarmMI', 3],
    ['invito frutto (bit)', 'inviteMI', 3],
    ['dialetti (bit)', 'dialectMI', 3],
    ['nidi', 'nests', 0],
    ['portano oggetti', 'carrying', 0],
    ['morsi / doni', '', 0],
    ['frutti aperti', 'fruitsOpened', 0],
    ['catture delle Ombre', 'predations', 0],
  ]
  const dl = $('metrics')
  dl.replaceChildren()
  for (const [label, k, d] of keys) {
    let v = k ? n(m[k], d) : ''
    if (label.startsWith('nascite')) v = `${n(m.births)} / ${n(m.deaths)}`
    if (label.startsWith('morsi')) v = `${n(m.bites)} / ${n(m.gifts)}`
    dl.append(el('dt', '', label), el('dd', '', v))
  }

  const sp = $('species')
  sp.replaceChildren(
    ...(s.species as any[])
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((x) => {
        const li = el('li', '', x.name)
        li.append(el('span', '', n(x.count)))
        return li
      }),
  )
  const iv = $('interventions')
  iv.replaceChildren(
    ...((s.interventions as any[]).length
      ? (s.interventions as any[])
          .slice(-10)
          .reverse()
          .map((x) => {
            const li = el('li', '', `${x.kind === 'food_rain' ? 'luce con cibo' : 'luce'} · ${x.by}`)
            li.append(el('span', '', new Date(x.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })))
            return li
          })
      : [el('li', 'muted', 'nessuno dal riavvio')]),
  )
  $('backups').replaceChildren(...((s.backups as string[]).length ? (s.backups as string[]).map((b) => el('li', '', b)) : [el('li', 'muted', 'nessun backup ancora')]))
}

async function refresh(): Promise<void> {
  try {
    render(await api('/api/admin/status'))
  } catch (e: any) {
    if (e.status === 401 || e.status === 403) return logout(e.status === 403 ? 'Accesso consentito solo dalla rete di casa.' : 'Token non valido.')
    // C6: in attesa (standby) il server risponde 503 e /api/health lo dice: non è un guasto di rete
    const standby = e.status === 503 && (await fetch('/api/health').then((r) => r.json()).catch(() => null))?.standby === true
    $('state').className = 'state critical'
    $('state').textContent = standby ? 'in attesa: nessun mondo caricato (serve GENESIS o un salvataggio)' : 'server non raggiungibile'
  }
}

function show(logged: boolean): void {
  $('login').hidden = logged
  $('dash').hidden = !logged
  $('logout').hidden = !logged
  $('state').hidden = !logged
}

function logout(msg = ''): void {
  token = ''
  try {
    sessionStorage.removeItem('vael-token')
  } catch {
    /* niente */
  }
  clearInterval(timer)
  show(false)
  const err = $('login-error')
  err.hidden = !msg
  err.textContent = msg
}

function start(): void {
  show(true)
  void refresh()
  clearInterval(timer)
  timer = window.setInterval(() => void refresh(), 10_000)
}

$('login').addEventListener('submit', (e) => {
  e.preventDefault()
  token = $<HTMLInputElement>('token').value.trim()
  $<HTMLInputElement>('token').value = ''
  try {
    sessionStorage.setItem('vael-token', token)
  } catch {
    /* niente */
  }
  start()
})
$('logout').addEventListener('click', () => logout())

const LABELS: Record<string, string> = {
  start_genesis: 'dare il via alla genesi (una volta sola, non si può annullare)',
  light: 'accendere una luce dal cielo',
  food_rain: 'accendere una luce con cibo',
  save: 'salvare adesso',
  backup: 'fare un backup adesso',
  reload_renderers: 'ricaricare tutti i renderer (lo stream si interrompe per qualche secondo)',
}
for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-action]')) {
  b.addEventListener('click', async () => {
    const action = b.dataset.action!
    if (!confirm(`Confermi: ${LABELS[action]}?`)) return
    b.disabled = true
    const out = $('action-result')
    try {
      const r = await api('/api/admin/action', { action })
      out.textContent = `Fatto: ${LABELS[action]}.` + (r.leftThisHour !== undefined ? ` Interventi rimasti in quest'ora: ${r.leftThisHour}.` : '')
      void refresh()
    } catch (e: any) {
      out.textContent = `Non riuscito: ${e.message}`
    } finally {
      b.disabled = false
    }
  })
}

// sostenitori: il grazie del narratore
$('thank-send').addEventListener('click', async () => {
  const input = $('thank-name') as HTMLInputElement
  const name = input.value.trim()
  const out = $('thank-result')
  if (!name) return
  try {
    const r = await api('/api/admin/action', { action: 'thank', name })
    out.textContent = `In coda: il narratore ringrazierà "${r.name}" (${r.queued} in attesa).`
    input.value = ''
  } catch (e: any) {
    out.textContent = `Non riuscito: ${e.message}`
  }
})

if (token) start()
else show(false)
