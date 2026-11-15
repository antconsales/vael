// F5: disegna una mappa generata come SVG, per guardarla. Uso: npx tsx scripts/worldgen-svg.ts <seme> <colonne> <righe> <file.svg>
import { writeFileSync } from 'node:fs'
import { generateMap, SCREEN_W, SCREEN_H } from '../src/sim/worldgen.js'
const [seed = '1', cols = '6', rows = '4', out = 'world.svg'] = process.argv.slice(2)
const m = generateMap(Number(seed), Number(cols), Number(rows))
const g = m.regions
const parts: string[] = []
for (let j = 0; j < g.rows; j++)
  for (let i = 0; i < g.cols; i++) {
    const k = j * g.cols + i
    const f = g.fertile[k]
    const w = g.wet[k]
    const r = Math.round(28 + 50 * (1 - f) + 10 * g.warm[k])
    const gr = Math.round(34 + 46 * f)
    const b = Math.round(48 + 40 * w)
    parts.push(`<rect x="${i * g.cell}" y="${j * g.cell}" width="${g.cell}" height="${g.cell}" fill="rgb(${r},${gr},${b})"/>`)
  }
const pts = (p: number[]) => p.reduce((s, v, i) => s + (i % 2 ? ',' + v + ' ' : v), '')
for (const p of m.patches) if (!p.water) parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="#7fd08a" fill-opacity="0.28"/>`)
for (const p of m.water) parts.push(`<polygon points="${pts(p)}" fill="#3aa0c8" stroke="#8fd8f0" stroke-width="6"/>`)
for (const p of m.patches) if (p.water) parts.push(`<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="#e8a0d0" fill-opacity="0.45"/>`)
for (const p of m.rocks) parts.push(`<polygon points="${pts(p)}" fill="#6b5a86" stroke="#9c8ab8" stroke-width="5"/>`)
for (let i = 1; i < Number(cols); i++) parts.push(`<line x1="${i * SCREEN_W}" y1="0" x2="${i * SCREEN_W}" y2="${m.height}" stroke="#fff" stroke-opacity="0.15" stroke-width="4"/>`)
for (let j = 1; j < Number(rows); j++) parts.push(`<line x1="0" y1="${j * SCREEN_H}" x2="${m.width}" y2="${j * SCREEN_H}" stroke="#fff" stroke-opacity="0.15" stroke-width="4"/>`)
writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${m.width} ${m.height}" width="1600">${parts.join('')}</svg>`)
console.log(m.name, 'laghi', m.water.length, 'rocce', m.rocks.length, 'radure', m.patches.length)
