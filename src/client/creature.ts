import { GENE_INDEX as G } from '../sim/genome.js'
import type { Look } from '../shared/protocol.js'
import { buildSpriteGen } from './creature-gen.js'

/**
 * Disegno procedurale di una creatura dal suo genoma, nello stile VAEL:
 * corpo tondo morbido con gradiente, occhi grandi, zampette, pinne/ali
 * traslucide, antenne con punta luminosa, macchie bioluminescenti.
 * Ogni creatura viene disegnata UNA volta in uno sprite (sveglia e addormentata);
 * le zampe sono a parte, così si muovono davvero quando cammina.
 */
export interface Sprite {
  awake: HTMLCanvasElement
  asleep: HTMLCanvasElement
  /** metà lato dello sprite, in pixel sprite */
  half: number
  /** raggio del corpo in pixel sprite */
  radius: number
  /** pixel sprite per unità mondo */
  scale: number
  hue: number
  glow: number
  /** una zampa (capsula), e dove attaccarla rispetto al centro dello sprite */
  leg: HTMLCanvasElement | null
  legs: { x: number; y: number }[]
  /** pinne: per farle remare in acqua */
  fins: number
  /** bocca: disegnata a parte, cambia con le emozioni (pixel sprite, origine al centro) */
  mouth: { x: number; y: number; r: number; lw: number }
  /** P6c: una zampa per modulo (lunghezze diverse) e la fase del passo di ciascuna */
  legSprites?: HTMLCanvasElement[]
  legPhase?: number[]
  /** C2: occhi (pixel sprite, origine al centro) e tinta dell'iride: iride e pupilla si disegnano a parte e seguono lo sguardo */
  eyes: { x: number; y: number; r: number }[]
  iris: number
  /** sveglio ma senza iride né pupilla: la scena ci disegna sopra lo sguardo */
  awakeBlank: HTMLCanvasElement
  /** A10: pinne dei corpi generativi, disegnate a parte (dietro il corpo) per remare in acqua; origine = attacco, in pixel sprite */
  finParts?: { img: HTMLCanvasElement; x: number; y: number; phase: number }[]
}

const pupils = new Map<string, HTMLCanvasElement>()
/** iride + pupilla + riflesso, in cache per raggio e tinta */
function pupil(er: number, iris: number): HTMLCanvasElement {
  const key = `${Math.round(er * 4)}|${Math.round(iris / 12)}`
  let cv = pupils.get(key)
  if (cv) return cv
  cv = document.createElement('canvas')
  const sz = Math.ceil(er * 1.6) + 2
  cv.width = cv.height = sz
  const g = cv.getContext('2d')!
  g.translate(sz / 2, sz / 2)
  g.fillStyle = `hsl(${iris},58%,46%)`
  g.beginPath()
  g.arc(0, 0, er * 0.62, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#1d1f3d'
  g.beginPath()
  g.arc(er * 0.02, er * 0.02, er * 0.36, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.beginPath()
  g.arc(er * 0.2, er * 0.33 * -1, er * 0.2, 0, Math.PI * 2)
  g.fill()
  pupils.set(key, cv)
  return cv
}

/** Disegna iride e pupilla sugli occhi dello sprite, spostate verso (gx, gy) ∈ [-1,1]² (coordinate dello sprite, origine al centro). */
export function drawGaze(ctx: CanvasRenderingContext2D, sp: Sprite, gx: number, gy: number): void {
  for (const e of sp.eyes) {
    const img = pupil(e.r, sp.iris)
    const off = e.r * 0.32
    ctx.drawImage(img, e.x + gx * off - img.width / 2, e.y + gy * off - img.height / 2)
  }
}

/** Sprite "sveglio" con lo sguardo di riposo già impresso (per biblioteca, schede e sprite derivati). */
export function withRestingGaze(blank: HTMLCanvasElement, sp: Omit<Sprite, 'awake'>): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = blank.width
  cv.height = blank.height
  const g = cv.getContext('2d')!
  g.translate(sp.half, sp.half)
  // le pinne stanno dietro il corpo
  for (const f of sp.finParts ?? []) g.drawImage(f.img, f.x - f.img.width / 2, f.y - f.img.height / 2)
  g.drawImage(blank, -sp.half, -sp.half)
  drawGaze(g, sp as Sprite, 0.55, 0.15)
  return cv
}

export const SPRITE_SCALE = 3

/** P6: una parte esiste sopra 0.5 (geni mancanti nei vecchi salvataggi = assente). ?parts=1 le mostra tutte (anteprima). */
const DEMO_PARTS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('parts') === '1'
const part = (v: number | undefined) => (DEMO_PARTS ? 0.9 : v !== undefined && v > 0.5 ? (v - 0.5) * 2 : 0)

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

export function buildSprite(look: Look): Sprite {
  // P6c: corpo generativo, disegnato dal programma di sviluppo
  if (look.morph && look.morph.length) return buildSpriteGen(look)
  const b = look.body
  const s = SPRITE_SCALE
  const R = (7 + b[G.size] * 9) * s
  const half = Math.ceil(R * 2.6)
  const hue = b[G.hue] * 360
  // colore secondario: genetico, ma tirato verso il teal per chi mangia in acqua e verso l'ambra per chi mangia a terra
  const hueGen = hue + (b[G.hueShift] - 0.5) * 140
  const dietT = b[G.diet] > 0.5 ? 185 : 35
  const dietW = Math.abs(b[G.diet] - 0.5) * 1.1
  const dh = ((((dietT - hueGen) % 360) + 540) % 360) - 180
  const hue2 = hueGen + dh * Math.min(0.55, dietW)
  // iride: dal timbro della voce (ogni stirpe ha il suo sguardo)
  const iris = b[G.timbre] * 360
  const glow = b[G.glow]
  const legCount = Math.min(8, Math.floor(b[G.legs] * 9))
  const armor = part(b[G.armor])
  const pouch = part(b[G.pouch])
  const camo = part(b[G.camo])
  const spines = part(b[G.spines])
  const roundness0 = b[G.roundness]
  const rx0 = R * (1.32 - 0.32 * roundness0)
  const ry0 = R * (0.86 + 0.12 * roundness0)
  const legs: { x: number; y: number }[] = []
  const span = rx0 * 1.2
  for (let i = 0; i < legCount; i++) {
    const t = legCount === 1 ? 0.5 : i / (legCount - 1)
    legs.push({ x: -span / 2 + t * span, y: R * 0.15 + ry0 * 0.55 })
  }
  let leg: HTMLCanvasElement | null = null
  if (legCount > 0) {
    leg = document.createElement('canvas')
    const w = Math.ceil(R * 0.3)
    const h = Math.ceil(R * 0.5)
    leg.width = w
    leg.height = h
    const lc = leg.getContext('2d')!
    lc.fillStyle = `hsla(${hue2},72%,64%,1)`
    roundRect(lc, 0, 0, w, h, w / 2)
    lc.fill()
    lc.fillStyle = 'rgba(40,20,80,0.18)'
    roundRect(lc, 0, h * 0.55, w, h * 0.45, w / 2)
    lc.fill()
  }
  const fins0 = b[G.fins] < 0.25 ? 0 : (b[G.fins] - 0.25) / 0.75
  const mouth = { x: rx0 * 0.42, y: R * 0.15 + ry0 * 0.28, r: R * 0.13, lw: Math.max(1.2, R * 0.06) }
  const eyesOut: { x: number; y: number; r: number }[] = []
  const awakeBlank = draw(false)
  const base = { awakeBlank, asleep: draw(true), half, radius: R, scale: s, hue, glow, leg, legs, fins: fins0, mouth, eyes: eyesOut, iris }
  const sprite: Sprite = { awake: withRestingGaze(awakeBlank, base), ...base }
  return sprite

  function draw(asleep: boolean): HTMLCanvasElement {
    const cv = document.createElement('canvas')
    cv.width = cv.height = half * 2
    const ctx = cv.getContext('2d')!
    ctx.translate(half, half + R * 0.15)
    const rnd = hash(look.id)

    const roundness = b[G.roundness]
    const rx = R * (1.32 - 0.32 * roundness)
    const ry = R * (0.86 + 0.12 * roundness)
    const legs = Math.min(8, Math.floor(b[G.legs] * 9))
    const fins = b[G.fins] < 0.25 ? 0 : (b[G.fins] - 0.25) / 0.75
    const antennae = b[G.antennae] > 0.5
    const eyes = 1 + Math.min(2, Math.floor(b[G.eyes] * 3))
    const eyeSize = b[G.eyeSize]

    // mimetismo: colori più spenti e terrosi, luci più deboli
    const sat = 68 - camo * 40
    const main = (l: number, a = 1) => `hsla(${hue},${sat}%,${l - camo * 10}%,${a})`
    const sec = (l: number, a = 1) => `hsla(${hue2},${sat + 4}%,${l - camo * 10}%,${a})`
    const glowCol = (a: number) => `hsla(${(hue + 50) % 360},100%,82%,${a * (1 - camo * 0.7)})`

    // --- pinne/ali dietro il corpo
    if (fins > 0) {
      const fs = R * (0.55 + fins * 0.75)
      const petal = (x: number, y: number, rot: number, len: number) => {
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rot)
        const g = ctx.createLinearGradient(0, 0, len, 0)
        g.addColorStop(0, sec(78, 0.85))
        g.addColorStop(1, sec(88, 0.35))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.ellipse(len * 0.5, 0, len * 0.5, len * 0.22, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.strokeStyle = glowCol(0.35 + glow * 0.4)
        ctx.lineWidth = Math.max(1, R * 0.04)
        ctx.beginPath()
        ctx.moveTo(len * 0.1, 0)
        ctx.lineTo(len * 0.85, 0)
        ctx.stroke()
        ctx.restore()
      }
      petal(-rx * 0.15, -ry * 0.7, -Math.PI * 0.62, fs)
      petal(-rx * 0.45, -ry * 0.55, -Math.PI * 0.78, fs * 0.85)
      if (roundness < 0.55) {
        // coda da pesce
        petal(-rx * 0.85, 0, Math.PI * 0.86, fs * 0.8)
        petal(-rx * 0.85, 0, -Math.PI * 0.86, fs * 0.8)
      }
    }

    // (zampette: disegnate a parte e animate a ogni frame, vedi Sprite.leg)

    // --- antenne
    if (antennae) {
      ctx.strokeStyle = main(62)
      ctx.lineWidth = Math.max(1.5, R * 0.07)
      ctx.lineCap = 'round'
      for (const side of [-1, 1]) {
        const bx = rx * 0.2 + side * R * 0.22
        const tx = rx * 0.25 + side * R * 0.5
        const ty = -ry - R * 0.95
        ctx.beginPath()
        ctx.moveTo(bx, -ry * 0.85)
        ctx.quadraticCurveTo(bx + side * R * 0.05, ty + R * 0.4, tx, ty)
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

    // --- corpo (la sacca allarga il ventre)
    const body = new Path2D()
    body.ellipse(0, pouch * ry * 0.08, rx * (1 + pouch * 0.08), ry * (1 + pouch * 0.16), 0, 0, Math.PI * 2)
    const g = ctx.createLinearGradient(-rx, -ry, rx, ry)
    g.addColorStop(0, main(80))
    g.addColorStop(1, sec(66))
    ctx.fillStyle = g
    ctx.fill(body)

    ctx.save()
    ctx.clip(body)
    // macchie o strisce luminose
    ctx.fillStyle = glowCol(0.35 + glow * 0.55)
    if (b[G.pattern] < 0.5) {
      const n = 3 + Math.floor(rnd() * 4)
      for (let i = 0; i < n; i++) {
        const x = -rx * 0.7 + rnd() * rx * 1.1
        const y = -ry * 0.75 + rnd() * ry * 0.9
        const r = R * (0.09 + rnd() * 0.12)
        ctx.beginPath()
        ctx.ellipse(x, y, r * 1.3, r, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const x = -rx * 0.55 + i * rx * 0.32
        roundRect(ctx, x, -ry, R * 0.14, ry * 1.2, R * 0.07)
        ctx.fill()
      }
    }
    // mimetismo: chiazze scure irregolari come foglie e terra
    if (camo > 0) {
      ctx.fillStyle = `hsla(${(hue + 160) % 360},25%,30%,${0.18 + camo * 0.22})`
      const n = 5 + Math.floor(rnd() * 4)
      for (let i = 0; i < n; i++) {
        const x = -rx * 0.9 + rnd() * rx * 1.8
        const y = -ry * 0.9 + rnd() * ry * 1.8
        const r = R * (0.12 + rnd() * 0.2)
        ctx.beginPath()
        ctx.ellipse(x, y, r * (0.8 + rnd() * 0.8), r, rnd() * Math.PI, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // sacca: ventre chiaro e gonfio
    if (pouch > 0) {
      const pg = ctx.createRadialGradient(0, ry * 0.55, 0, 0, ry * 0.55, rx * 0.7)
      pg.addColorStop(0, `hsla(${hue2},40%,92%,${0.35 + pouch * 0.4})`)
      pg.addColorStop(1, `hsla(${hue2},40%,92%,0)`)
      ctx.fillStyle = pg
      ctx.beginPath()
      ctx.ellipse(0, ry * 0.5, rx * 0.72, ry * 0.62, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    // luce morbida in alto a sinistra
    const hl = ctx.createRadialGradient(-rx * 0.35, -ry * 0.55, 0, -rx * 0.35, -ry * 0.55, rx)
    hl.addColorStop(0, 'rgba(255,255,255,0.38)')
    hl.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = hl
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2)
    // ombra morbida in basso
    const sh = ctx.createLinearGradient(0, 0, 0, ry)
    sh.addColorStop(0, 'rgba(40,20,80,0)')
    sh.addColorStop(1, 'rgba(40,20,80,0.22)')
    ctx.fillStyle = sh
    ctx.fillRect(-rx, 0, rx * 2, ry)
    ctx.restore()

    // --- aculei: punte chiare lungo il dorso (sotto le placche, se ci sono)
    if (spines > 0) {
      const n = 4 + Math.round(spines * 4)
      ctx.fillStyle = `hsla(${hue2},30%,${88 - camo * 15}%,0.95)`
      ctx.strokeStyle = `hsla(${hue2},35%,45%,0.8)`
      ctx.lineWidth = Math.max(0.8, R * 0.03)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n
        const px = -rx * 0.8 + t * rx * 1.4
        const py = -ry * Math.sqrt(Math.max(0, 1 - (px / rx) ** 2)) * 0.96
        const h = R * (0.28 + spines * 0.3)
        const w = R * 0.11
        ctx.beginPath()
        ctx.moveTo(px - w, py + R * 0.04)
        ctx.lineTo(px + (px / rx) * h * 0.35, py - h)
        ctx.lineTo(px + w, py + R * 0.04)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    }
    // --- corazza: placche sul dorso, dal collo alla coda
    if (armor > 0) {
      const plates = 3 + Math.round(armor * 2)
      for (let i = 0; i < plates; i++) {
        const t = (i + 0.5) / plates
        const px = -rx * 0.75 + t * rx * 1.3
        const w = (rx * 1.3) / plates
        const py = -ry * Math.sqrt(Math.max(0, 1 - (px / rx) ** 2)) * 0.98
        const h = R * (0.22 + armor * 0.16)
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

    // --- occhi
    const er = R * (eyes === 1 ? 0.42 + eyeSize * 0.2 : 0.25 + eyeSize * 0.13)
    const eyeY = -ry * 0.12
    const startX = rx * 0.38 - ((eyes - 1) * er * 1.55) / 2
    for (let i = 0; i < eyes; i++) {
      const ex = startX + i * er * 1.55
      const ey = eyeY - (eyes === 3 && i === 1 ? er * 0.35 : 0)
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

    // --- guancia (la bocca si disegna a parte: cambia con le emozioni)
    ctx.fillStyle = 'rgba(255,150,180,0.35)'
    ctx.beginPath()
    ctx.ellipse(rx * 0.62, ry * 0.32, R * 0.16, R * 0.09, 0, 0, Math.PI * 2)
    ctx.fill()
    return cv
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

/** Alone luminoso generico, disegnato in modalità additiva. */
export function makeHalo(size: number, rgb: string): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const ctx = cv.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  g.addColorStop(0, `rgba(${rgb},0.75)`)
  g.addColorStop(0.35, `rgba(${rgb},0.25)`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  return cv
}
