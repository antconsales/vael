import { describe, expect, it } from 'vitest'
import { Climate } from '../src/sim/climate.js'
import { generateMap } from '../src/sim/worldgen.js'

const DAY = 480 // secondi di mondo in un giorno
/** estate e ora del giorno come le vedrebbe il mondo: un anno di 12 giorni */
const season = (t: number) => 0.5 - 0.5 * Math.cos((t / (DAY * 12)) * Math.PI * 2)
const noon = (t: number) => 0.5 - 0.5 * Math.cos((t / DAY) * Math.PI * 2)
function run(c: Climate, seconds: number) {
  let strikes = 0
  const rainSum = new Float64Array(c.clouds.length)
  for (let s = 0; s < seconds; s++) {
    strikes += c.step(season(c.t), noon(c.t)).length
    for (let i = 0; i < rainSum.length; i++) if (c.rain[i] > 0) rainSum[i]++
  }
  return { strikes, rainSum }
}
const mean = (a: ArrayLike<number>) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i]
  return s / a.length
}

describe('F6: clima per regioni', () => {
  const map = generateMap(5, 6, 4)

  it('stesso seme, stesso clima; semi diversi, clima diverso', () => {
    const a = new Climate(map.regions, 5)
    const b = new Climate(map.regions, 5)
    const c = new Climate(map.regions, 6)
    run(a, DAY * 3)
    run(b, DAY * 3)
    run(c, DAY * 3)
    expect(Array.from(a.clouds)).toEqual(Array.from(b.clouds))
    expect(Array.from(a.soil)).toEqual(Array.from(b.soil))
    expect(Array.from(a.clouds)).not.toEqual(Array.from(c.clouds))
  })

  it('salvato e ricaricato prosegue identico', () => {
    const a = new Climate(map.regions, 5)
    run(a, DAY * 2)
    const b = Climate.fromJSON(JSON.parse(JSON.stringify(a.toJSON())), map.regions, 5)
    run(a, DAY)
    run(b, DAY)
    expect(Array.from(a.clouds)).toEqual(Array.from(b.clouds))
    expect(Array.from(a.soil)).toEqual(Array.from(b.soil))
  })

  it("il bilancio dell'acqua regge un mese: né deserto né diluvio", () => {
    const c = new Climate(map.regions, 5)
    const { rainSum } = run(c, DAY * 30)
    const clouds = mean(c.clouds)
    const soil = mean(c.soil)
    expect(clouds).toBeGreaterThan(0.08)
    expect(clouds).toBeLessThan(0.75)
    expect(soil).toBeGreaterThan(0.12)
    expect(soil).toBeLessThan(0.9)
    // piove, ma non sempre e non ovunque: fra il 3 e il 45% del tempo in media
    const share = mean(rainSum) / (DAY * 30)
    expect(share).toBeGreaterThan(0.03)
    expect(share).toBeLessThan(0.45)
  })

  it('le regioni umide ricevono più pioggia di quelle secche', () => {
    const c = new Climate(map.regions, 5)
    const { rainSum } = run(c, DAY * 30)
    const wet: number[] = []
    const dry: number[] = []
    map.regions.wet.forEach((w, i) => (w > 0.7 ? wet : w < 0.3 ? dry : []).push(rainSum[i]))
    expect(wet.length).toBeGreaterThan(10)
    expect(dry.length).toBeGreaterThan(10)
    expect(mean(wet)).toBeGreaterThan(mean(dry) * 1.2)
  })

  it('il vento sposta le nuvole sottovento', () => {
    // due climi uguali, uno con una macchia di nuvole in più al centro: la differenza fra i due è la macchia trasportata
    const a = new Climate(map.regions, 5)
    const b = new Climate(map.regions, 5)
    const bx = Math.floor(a.cols / 2)
    const by = Math.floor(a.rows / 2)
    a.clouds[by * a.cols + bx] += 0.3
    const w = a.windAt(0)
    for (let s = 0; s < 90; s++) {
      a.step(0, 0)
      b.step(0, 0)
    }
    let cx = 0
    let cy = 0
    let tot = 0
    for (let k = 0; k < a.clouds.length; k++) {
      const v = Math.max(0, a.clouds[k] - b.clouds[k])
      cx += (k % a.cols) * v
      cy += Math.floor(k / a.cols) * v
      tot += v
    }
    expect(tot).toBeGreaterThan(0)
    // lo spostamento ha la direzione del vento (che gira piano: in un minuto e mezzo cambia poco)
    expect((cx / tot - bx) * Math.cos(w.angle) + (cy / tot - by) * Math.sin(w.angle)).toBeGreaterThan(0.2)
  })

  it('i fulmini sono rari: fra pochi al mese e pochi al giorno su 24 schermi', () => {
    const c = new Climate(map.regions, 5)
    const { strikes } = run(c, DAY * 30)
    expect(strikes).toBeGreaterThan(2)
    expect(strikes).toBeLessThan(90)
  })

  it('il vento gira e cambia forza, sempre nei limiti', () => {
    const c = new Climate(map.regions, 5)
    const angles = new Set<number>()
    for (let t = 0; t < DAY * 20; t += 600) {
      const w = c.windAt(t)
      expect(w.speed).toBeGreaterThanOrEqual(0.25)
      expect(w.speed).toBeLessThanOrEqual(1)
      angles.add(Math.round((((w.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)))
    }
    expect(angles.size).toBeGreaterThanOrEqual(4)
  })
})
