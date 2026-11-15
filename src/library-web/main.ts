/**
 * Biblioteca: ritratti delle creature (stesso disegno dello stream) e tooltip dei grafici.
 * Caricato come file esterno: la CSP del sito vieta script inline.
 */
import { buildSprite } from '../client/creature.js'

function drawPortraits(): void {
  for (const cv of document.querySelectorAll<HTMLCanvasElement>('canvas.portrait[data-body]')) {
    let body: number[]
    try {
      body = JSON.parse(cv.dataset.body ?? '[]')
    } catch {
      continue
    }
    if (!body.length) continue
    let morph: number[] | undefined
    try {
      morph = cv.dataset.morph ? JSON.parse(cv.dataset.morph) : undefined
    } catch {
      morph = undefined
    }
    const sp = buildSprite({ id: Number(cv.dataset.id ?? 0), body, name: '', species: 0, generation: 0, morph })
    const g = cv.getContext('2d')!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const size = cv.width
    cv.width = cv.height = size * dpr
    cv.style.width = cv.style.height = `${size}px`
    g.scale(dpr, dpr)
    // il corpo occupa ~60% del riquadro, centrato un po' in alto per lasciare posto alle zampe
    const k = (size * 0.3) / sp.radius
    g.translate(size / 2, size * 0.47)
    g.scale(k, k)
    if (sp.leg)
      for (let i = 0; i < sp.legs.length; i++) {
        const img = sp.legSprites?.[i] ?? sp.leg
        const L = sp.legs[i]
        g.drawImage(img, L.x - img.width / 2, L.y, img.width, img.height)
      }
    g.drawImage(sp.awake, -sp.half, -sp.half)
  }
}

interface ChartData {
  days: number[]
  unit: string
  digits: number
  series: { n: string; v: number[]; s: number }[]
}

function wireCharts(): void {
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg[data-chart]')) {
    const data = JSON.parse(svg.dataset.chart!) as ChartData
    const plot = svg.parentElement!
    const tip = plot.querySelector<HTMLDivElement>('.tip')!
    const cross = svg.querySelector<SVGLineElement>('.cross')!
    const L = Number(svg.dataset.l)
    const R = Number(svg.dataset.r)
    const W = Number(svg.dataset.w)
    const n = data.days.length
    if (n < 2) continue
    const x0 = data.days[0]
    const x1 = data.days[n - 1]
    const fmt = (v: number) => v.toLocaleString('en-GB', { maximumFractionDigits: data.digits, minimumFractionDigits: data.digits })
    const show = (clientX: number) => {
      const box = svg.getBoundingClientRect()
      const vx = ((clientX - box.left) / box.width) * W
      const day = x0 + ((vx - L) / (W - L - R)) * (x1 - x0)
      // punto più vicino (i giorni sono ordinati)
      let lo = 0
      let hi = n - 1
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (data.days[mid] < day) lo = mid
        else hi = mid
      }
      const i = Math.abs(data.days[lo] - day) < Math.abs(data.days[hi] - day) ? lo : hi
      const x = L + ((data.days[i] - x0) / (x1 - x0 || 1)) * (W - L - R)
      cross.setAttribute('x1', String(x))
      cross.setAttribute('x2', String(x))
      cross.classList.add('on')
      tip.replaceChildren()
      const head = document.createElement('b')
      head.textContent = `day ${data.days[i].toLocaleString('en-GB', { maximumFractionDigits: 1 })}`
      tip.append(head)
      for (const s of data.series) {
        const row = document.createElement('span')
        const key = document.createElement('i')
        key.className = `key s${s.s}`
        row.append(key, `${s.n}: ${fmt(s.v[i])}${data.unit}`)
        tip.append(row)
      }
      tip.hidden = false
      const px = (x / W) * box.width
      tip.classList.toggle('left', px > box.width * 0.6)
      tip.style.left = `${px}px`
    }
    const hide = () => {
      tip.hidden = true
      cross.classList.remove('on')
    }
    svg.addEventListener('pointermove', (e) => show(e.clientX))
    svg.addEventListener('pointerleave', hide)
    // tastiera: il grafico è focalizzabile, le frecce scorrono i punti
    svg.tabIndex = 0
    let ki = n - 1
    svg.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      ki = Math.max(0, Math.min(n - 1, ki + (e.key === 'ArrowRight' ? 1 : -1)))
      const box = svg.getBoundingClientRect()
      show(box.left + ((L + ((data.days[ki] - x0) / (x1 - x0 || 1)) * (W - L - R)) / W) * box.width)
      e.preventDefault()
    })
    svg.addEventListener('blur', hide)
  }
}

/** Età della fotografia, dall'orologio di chi legge. Se è più vecchia del previsto lo dice. */
function snapshotAge(): void {
  const el = document.querySelector<HTMLElement>('.snapshot[data-at]')
  if (!el) return
  const at = Date.parse(el.dataset.at ?? '')
  if (!Number.isFinite(at)) return
  const tick = () => {
    const min = Math.max(0, Math.round((Date.now() - at) / 60000))
    const age = el.querySelector('.age')
    if (age) age.textContent = min < 1 ? ', just now' : min < 90 ? `, ${min} min ago` : `, ${(min / 60).toFixed(1)} hours ago`
    const stale = el.querySelector<HTMLElement>('.stale')
    const late = min > Number(el.dataset.staleH ?? 3) * 60
    if (stale) stale.hidden = !late
    el.classList.toggle('late', late)
  }
  tick()
  setInterval(tick, 60000)
}

/** Prima della genesi: il conto alla rovescia verso il via, dall'orologio di chi legge. */
function genesisClock(): void {
  const el = document.querySelector<HTMLElement>('.clock[data-genesis-at]')
  if (!el) return
  const at = Date.parse(el.dataset.genesisAt ?? '')
  if (!Number.isFinite(at)) return
  const tick = () => {
    const s = Math.ceil((at - Date.now()) / 1000)
    if (s <= 0) {
      el.textContent = 'The genesis has begun.'
      return
    }
    const d = Math.floor(s / 86400)
    const h = Math.floor((s % 86400) / 3600)
    const m = Math.floor((s % 3600) / 60)
    const p = (n: number) => String(n).padStart(2, '0')
    el.textContent = (d > 0 ? `${d}d ` : '') + `${p(h)}:${p(m)}:${p(s % 60)}`
  }
  tick()
  setInterval(tick, 1000)
}

drawPortraits()
wireCharts()
snapshotAge()
genesisClock()
// sul telefono la navigazione scorre di lato: la pagina aperta resta in vista
document.querySelector('nav a[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
