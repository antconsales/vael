/**
 * P6c — disegno procedurale di un corpo generativo: il programma di sviluppo (moduli) decide quanti
 * segmenti ha il tronco, dove sono attaccate zampe, pinne, antenne, occhi, placche, aculei, sacche e luci,
 * e quanto sono lunghi e grossi. Lo stile resta quello di VAEL: morbido, pastello, occhi grandi.
 * Ogni creatura viene disegnata una volta in uno sprite; le zampe a parte, una per una, per animarle.
 */
import { GENE_INDEX as G } from '../sim/genome.js'
import { MT, decodeMorph, type Module } from '../sim/morph.js'
import type { Look } from '../shared/protocol.js'
import { withRestingGaze, type Sprite } from './creature.js'

const SPRITE_SCALE = 3

function hash(n: number): () => number {
  let h = (Math.imul(n ^ 0x2c1b3c6d, 0x297a2d39) ^ 0x5bd1e995) >>> 0
  return () => {
    h ^= h << 13
    h >>>= 0
    h ^= h >>> 17
    h ^= h << 5
    h >>>= 0
    return h / 4294967296
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function buildSpriteGen(look: Look): Sprite {
  const b = look.body
  const M = decodeMorph(look.morph!)
  const s = SPRITE_SCALE
  const R = (7 + b[G.size] * 9) * s
  const hue = b[G.hue] * 360
  const hueGen = hue + (b[G.hueShift] - 0.5) * 140
  const dietT = b[G.diet] > 0.5 ? 185 : 35
  const dietW = Math.abs(b[G.diet] - 0.5) * 1.1
  const dh = ((((dietT - hueGen) % 360) + 540) % 360) - 180
  const hue2 = hueGen + dh * Math.min(0.55, dietW)
  const iris = b[G.timbre] * 360
  const camo = b[G.camo] !== undefined && b[G.camo] > 0.5 ? (b[G.camo] - 0.5) * 2 : 0
  const sat = 68 - camo * 40
  const main = (l: number, a = 1) => `hsla(${hue},${sat}%,${l - camo * 10}%,${a})`
  const sec = (l: number, a = 1) => `hsla(${hue2},${sat + 4}%,${l - camo * 10}%,${a})`
  const glowCol = (a: number) => `hsla(${(hue + 50) % 360},100%,82%,${a * (1 - camo * 0.7)})`

  // tronco: catena di segmenti, il primo è la testa/corpo, gli altri vanno all'indietro e si restringono
  const roundness = b[G.roundness]
  const rx0 = R * (1.32 - 0.32 * roundness)
  const ry0 = R * (0.86 + 0.12 * roundness)
  const segs: { x: number; rx: number; ry: number }[] = []
  for (let k = 0; k < M.segments; k++) {
    const f = Math.pow(0.82, k)
    const x = k === 0 ? 0 : segs[k - 1].x - segs[k - 1].rx * 0.95 - rx0 * f * 0.75
    segs.push({ x, rx: rx0 * f, ry: ry0 * f })
  }
  const tailX = segs[segs.length - 1].x - segs[segs.length - 1].rx
  const half = Math.ceil(Math.max(R * 2.6, (rx0 - tailX) * 0.75 + R * 1.4))

  // bordo superiore del tronco nel punto x (il ventre è speculare): ogni parte si attacca DENTRO il corpo, mai nel vuoto
  const topY0 = (x: number) => {
    for (const sg of segs) if (x >= sg.x - sg.rx && x <= sg.x + sg.rx) return -sg.ry * Math.sqrt(Math.max(0, 1 - ((x - sg.x) / sg.rx) ** 2))
    return -ry0 * 0.3
  }
  // gli attacchi stanno lontani dalle punte (coda e muso), dove il tronco è troppo stretto per reggere una parte
  const clampAx = (x: number) => Math.min(rx0 - R * 0.35, Math.max(tailX + R * 0.35, x))
  // zampe: ognuna una capsula con la sua lunghezza, attaccata lungo il ventre nel punto anchor
  const legSprites: HTMLCanvasElement[] = []
  const legs: { x: number; y: number }[] = []
  const legPhase: number[] = []
  for (const m of M.legs) {
    const len = R * (0.35 + 0.65 * m.length)
    const w = R * (0.14 + 0.26 * m.width)
    const c = document.createElement('canvas')
    c.width = Math.ceil(w)
    c.height = Math.ceil(len)
    const lc = c.getContext('2d')!
    lc.fillStyle = sec(64)
    roundRect(lc, 0, 0, w, len, w / 2)
    lc.fill()
    lc.fillStyle = 'rgba(40,20,80,0.18)'
    roundRect(lc, 0, len * 0.55, w, len * 0.45, w / 2)
    lc.fill()
    legSprites.push(c)
    // l'attacco: lungo il tronco, dalla coda alla testa, all'altezza del ventre in quel punto (dentro il corpo)
    const ax = clampAx(tailX + m.anchor * (rx0 - tailX))
    legs.push({ x: ax, y: R * 0.15 - topY0(ax) * 0.6 })
    legPhase.push(m.phase * Math.PI * 2)
  }
  // una zampa "tipo" per compatibilità con il disegno di sempre (se non ci sono zampe, nessuna)
  const leg = legSprites[0] ?? null
  const mouth = { x: rx0 * 0.42, y: R * 0.15 + ry0 * 0.28, r: R * 0.13, lw: Math.max(1.2, R * 0.06) }
  // A10: pinne come parti a sé (dietro il corpo), così in acqua remano e a riposo ondeggiano appena
  const finParts: { img: HTMLCanvasElement; x: number; y: number; phase: number }[] = []
  for (const m of M.fins) {
    const len = R * (0.5 + 0.9 * m.length)
    const wid = len * (0.14 + 0.2 * m.width)
    const ax = clampAx(tailX + m.anchor * (rx0 - tailX))
    const ty = topY0(ax)
    const c = document.createElement('canvas')
    const S = Math.ceil(2 * (len * 1.1 + wid) + R * 0.6)
    c.width = c.height = S
    const fc = c.getContext('2d')!
    fc.translate(S / 2, S / 2)
    let y0 = 0
    if (m.anchor > 0.75) {
      y0 = ty * 0.6
      petal(fc, 0, 0, -Math.PI * (0.55 + 0.25 * m.angle), len, wid)
      petal(fc, -R * 0.2, -ty * 0.2, -Math.PI * (0.75 + 0.2 * m.angle), len * 0.85, wid)
    } else if (m.anchor < 0.2) {
      petal(fc, 0, 0, Math.PI * (0.8 + 0.15 * m.angle), len * 0.8, wid)
      petal(fc, 0, 0, -Math.PI * (0.8 + 0.15 * m.angle), len * 0.8, wid)
    } else {
      y0 = ty * 0.8
      petal(fc, 0, 0, -Math.PI * (0.4 + 0.4 * m.angle), len, wid)
    }
    finParts.push({ img: c, x: ax, y: y0 + R * 0.15, phase: m.phase * Math.PI * 2 })
  }
  const eyesOut: { x: number; y: number; r: number }[] = []
  const awakeBlank = draw(false)
  const base = { awakeBlank, asleep: draw(true), half, radius: R, scale: s, hue, glow: M.glow, leg, legs, fins: M.finAmount, mouth, legSprites, legPhase, eyes: eyesOut, iris, finParts: finParts.length ? finParts : undefined }
  const sprite: Sprite = { awake: withRestingGaze(awakeBlank, base), ...base }
  return sprite

  function petal(ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, len: number, wid: number): void {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(rot)
    const g = ctx.createLinearGradient(0, 0, len, 0)
    g.addColorStop(0, sec(78, 0.85))
    g.addColorStop(1, sec(88, 0.35))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.ellipse(len * 0.5, 0, len * 0.5, wid, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = glowCol(0.35 + M.glow * 0.4)
    ctx.lineWidth = Math.max(1, R * 0.04)
    ctx.beginPath()
    ctx.moveTo(len * 0.1, 0)
    ctx.lineTo(len * 0.85, 0)
    ctx.stroke()
    ctx.restore()
  }

  function draw(asleep: boolean): HTMLCanvasElement {
    const cv = document.createElement('canvas')
    cv.width = cv.height = half * 2
    const ctx = cv.getContext('2d')!
    ctx.translate(half, half + R * 0.15)
    const rnd = hash(look.id)
    const topY = (x: number) => {
      // bordo superiore del tronco nel punto x
      for (const sg of segs) if (x >= sg.x - sg.rx && x <= sg.x + sg.rx) return -sg.ry * Math.sqrt(Math.max(0, 1 - ((x - sg.x) / sg.rx) ** 2))
      return -ry0
    }
    const anchorX = (a: number) => tailX + a * (rx0 - tailX)

    // (le pinne sono parti a sé: finParts, disegnate dalla scena dietro il corpo)

    // --- antenne
    for (const m of M.modules.filter((q) => q.type === MT.antenna)) {
      const ax = Math.min(rx0 - R * 0.45, anchorX(Math.max(0.55, m.anchor)))
      const len = R * (0.7 + 0.9 * m.length)
      ctx.strokeStyle = main(62)
      ctx.lineWidth = Math.max(1.5, R * (0.05 + 0.05 * m.width))
      ctx.lineCap = 'round'
      for (const side of [-1, 1]) {
        const bx = Math.min(rx0 - R * 0.25, ax + side * R * 0.22)
        const tx = ax + side * R * (0.3 + 0.3 * m.angle)
        const ty = topY(ax) - len
        ctx.beginPath()
        // la base parte da dentro il tronco, nel punto x della base stessa
        ctx.moveTo(bx, topY(bx) * 0.6)
        ctx.quadraticCurveTo(bx + side * R * 0.05, ty + len * 0.4, tx, ty)
        ctx.stroke()
        const halo = ctx.createRadialGradient(tx, ty, 0, tx, ty, R * 0.5)
        halo.addColorStop(0, 'rgba(255,236,160,0.9)')
        halo.addColorStop(1, 'rgba(255,236,160,0)')
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(tx, ty, R * 0.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#fff1b8'
        ctx.beginPath()
        ctx.arc(tx, ty, R * 0.17, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // --- tronco: segmenti dalla coda alla testa
    const body = new Path2D()
    for (const sg of segs) body.ellipse(sg.x, 0, sg.rx, sg.ry, 0, 0, Math.PI * 2)
    const g = ctx.createLinearGradient(tailX, -ry0, rx0, ry0)
    g.addColorStop(0, main(80))
    g.addColorStop(1, sec(66))
    ctx.fillStyle = g
    ctx.fill(body)
    ctx.save()
    ctx.clip(body)
    ctx.fillStyle = glowCol(0.35 + M.glow * 0.55)
    if (b[G.pattern] < 0.5) {
      const n = 3 + Math.floor(rnd() * 4)
      for (let i = 0; i < n; i++) {
        const x = tailX + rnd() * (rx0 - tailX)
        const y = -ry0 * 0.75 + rnd() * ry0 * 0.9
        const r = R * (0.09 + rnd() * 0.12)
        ctx.beginPath()
        ctx.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      for (let i = 0; i < 2 + M.segments; i++) {
        const x = tailX + ((i + 0.5) / (2 + M.segments)) * (rx0 - tailX)
        roundRect(ctx, x, -ry0, R * 0.14, ry0 * 1.2, R * 0.07)
        ctx.fill()
      }
    }
    if (camo > 0) {
      ctx.fillStyle = `hsla(${(hue + 160) % 360},25%,30%,${0.18 + camo * 0.22})`
      for (let i = 0; i < 6; i++) {
        const x = tailX + rnd() * (rx0 - tailX)
        const y = -ry0 * 0.9 + rnd() * ry0 * 1.8
        const r = R * (0.12 + rnd() * 0.2)
        ctx.beginPath()
        ctx.ellipse(x, y, r * (0.8 + rnd() * 0.8), r, rnd() * Math.PI, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // sacca: ventre chiaro nel punto di attacco
    for (const m of M.modules.filter((q) => q.type === MT.pouch)) {
      const ax = anchorX(m.anchor)
      const pg = ctx.createRadialGradient(ax, ry0 * 0.55, 0, ax, ry0 * 0.55, rx0 * (0.4 + 0.4 * m.width))
      pg.addColorStop(0, `hsla(${hue2},40%,92%,0.6)`)
      pg.addColorStop(1, `hsla(${hue2},40%,92%,0)`)
      ctx.fillStyle = pg
      ctx.beginPath()
      ctx.ellipse(ax, ry0 * 0.5, rx0 * 0.5, ry0 * 0.6, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    const hl = ctx.createRadialGradient(-rx0 * 0.35, -ry0 * 0.55, 0, -rx0 * 0.35, -ry0 * 0.55, rx0)
    hl.addColorStop(0, 'rgba(255,255,255,0.38)')
    hl.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = hl
    ctx.fillRect(tailX, -ry0, rx0 - tailX, ry0 * 2)
    const sh = ctx.createLinearGradient(0, 0, 0, ry0)
    sh.addColorStop(0, 'rgba(40,20,80,0)')
    sh.addColorStop(1, 'rgba(40,20,80,0.22)')
    ctx.fillStyle = sh
    ctx.fillRect(tailX, 0, rx0 - tailX, ry0)
    ctx.restore()

    // --- aculei e placche sul dorso, nel punto di attacco
    for (const m of M.modules.filter((q) => q.type === MT.spine)) {
      const ax = anchorX(m.anchor)
      const n = 3 + Math.round(m.width * 3)
      ctx.fillStyle = `hsla(${hue2},30%,${88 - camo * 15}%,0.95)`
      ctx.strokeStyle = `hsla(${hue2},35%,45%,0.8)`
      ctx.lineWidth = Math.max(0.8, R * 0.03)
      for (let i = 0; i < n; i++) {
        const px = ax + (i - (n - 1) / 2) * R * 0.22
        const py = topY(px) * 0.96
        const h = R * (0.25 + 0.4 * m.length)
        ctx.beginPath()
        ctx.moveTo(px - R * 0.09, py + R * 0.04)
        ctx.lineTo(px + (m.angle - 0.5) * h * 0.6, py - h)
        ctx.lineTo(px + R * 0.09, py + R * 0.04)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    }
    for (const m of M.modules.filter((q) => q.type === MT.plate)) {
      const ax = anchorX(m.anchor)
      const plates = 2 + Math.round(m.length * 3)
      const w = R * (0.3 + 0.3 * m.width)
      for (let i = 0; i < plates; i++) {
        const px = ax + (i - (plates - 1) / 2) * w * 0.95
        const py = topY(px) * 0.98
        const h = R * (0.18 + 0.2 * m.width)
        const pgr = ctx.createLinearGradient(px, py - h, px, py + h * 0.4)
        pgr.addColorStop(0, `hsla(${hue2},30%,${58 - camo * 10}%,0.95)`)
        pgr.addColorStop(1, `hsla(${hue2},35%,${36 - camo * 8}%,0.95)`)
        ctx.fillStyle = pgr
        roundRect(ctx, px - w * 0.42, py - h, w * 0.84, h * 1.35, w * 0.25)
        ctx.fill()
        ctx.fillStyle = 'rgba(255,255,255,0.22)'
        roundRect(ctx, px - w * 0.3, py - h * 0.92, w * 0.6, h * 0.3, w * 0.15)
        ctx.fill()
      }
    }
    // --- luci
    for (const m of M.modules.filter((q) => q.type === MT.light)) {
      const ax = anchorX(m.anchor)
      const y = topY(ax) * (0.2 + 0.6 * m.angle)
      const r = R * (0.08 + 0.12 * m.width)
      const gl = ctx.createRadialGradient(ax, y, 0, ax, y, r * 3)
      gl.addColorStop(0, glowCol(0.9))
      gl.addColorStop(1, glowCol(0))
      ctx.fillStyle = gl
      ctx.beginPath()
      ctx.arc(ax, y, r * 3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = glowCol(1)
      ctx.beginPath()
      ctx.arc(ax, y, r, 0, Math.PI * 2)
      ctx.fill()
    }

    // --- occhi: dove dice l'attacco (davanti = verso il muso), grandi quanto dice la larghezza
    const eyes = M.eyes.length ? M.eyes : [{ anchor: 0.15, width: 0.4, angle: 0.5 } as Module]
    for (let i = 0; i < eyes.length; i++) {
      const m = eyes[i]
      const er = R * (0.18 + 0.3 * m.width) * (eyes.length === 1 ? 1.3 : 1)
      const ex = rx0 * (0.55 - 0.9 * Math.min(0.5, m.anchor)) - i * er * 0.3
      const ey = -ry0 * (0.05 + 0.35 * m.angle)
      if (asleep) {
        ctx.strokeStyle = '#2a2547'
        ctx.lineWidth = Math.max(1.5, er * 0.22)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.arc(ex, ey, er * 0.6, Math.PI * 0.15, Math.PI * 0.85)
        ctx.stroke()
        continue
      }
      // C2: qui solo il bianco; iride e pupilla si disegnano a parte e seguono lo sguardo (drawGaze)
      ctx.fillStyle = '#fbfaff'
      ctx.beginPath()
      ctx.arc(ex, ey, er, 0, Math.PI * 2)
      ctx.fill()
      eyesOut.push({ x: ex, y: ey + R * 0.15, r: er })
    }
    // --- guancia
    ctx.fillStyle = 'rgba(255,150,180,0.35)'
    ctx.beginPath()
    ctx.ellipse(rx0 * 0.62, ry0 * 0.32, R * 0.16, R * 0.09, 0, 0, Math.PI * 2)
    ctx.fill()
    return cv
  }
}
