import { describe, expect, it } from 'vitest'
import { World, dietYield } from '../src/sim/world.js'
import { CONFIG } from '../src/sim/config.js'
import { cleanNarration } from '../src/server/narration.js'

function world(seed: number, ticks: number): World {
  const w = new World(seed)
  w.genesis()
  for (let i = 0; i < ticks; i++) w.step()
  return w
}

describe('clima', () => {
  it('le stagioni girano in ordine e il cibo segue la stagione', () => {
    const w = world(3, 1)
    const S = CONFIG.DAY_TICKS * CONFIG.SEASON_DAYS
    expect([0, S, 2 * S, 3 * S, 4 * S].map((t) => w.season(t))).toEqual([0, 1, 2, 3, 0])
  })

  it('salvare durante un evento raro e con meteo votato non cambia il futuro', () => {
    for (const kind of ['drought', 'superbloom', 'longnight'] as const) {
      const a = world(21, 200)
      a.intervene({ kind: 'weather', weather: 'rain', x: 0, y: 0, by: 'test' })
      a.climateEvent = { kind, from: a.tick, until: a.tick + 600 }
      for (let i = 0; i < 150; i++) a.step()
      const b = World.fromJSON(JSON.parse(JSON.stringify(a.toJSON())))
      expect(b.weather).toBe('rain')
      expect(b.climateEvent).toEqual(a.climateEvent)
      for (let i = 0; i < 600; i++) {
        a.step()
        b.step()
      }
      expect(b.fingerprint()).toBe(a.fingerprint())
      expect(a.climateEvent).toBeNull()
    }
  })

  it('la notte lunga fa buio anche di giorno, poi passa', () => {
    const w = world(4, 10)
    const t = w.tick - (w.tick % CONFIG.DAY_TICKS) + CONFIG.DAY_TICKS // mezzogiorno pieno: inizio del giorno
    expect(w.darkness(t)).toBeLessThan(0.1)
    w.climateEvent = { kind: 'longnight', from: t - 1000, until: t + 1000 }
    expect(w.darkness(t)).toBeGreaterThan(0.8)
    w.climateEvent = null
    expect(w.darkness(t)).toBeLessThan(0.1)
  })

  it('il voto del meteo registrato riproduce la stessa storia', () => {
    const go = () => {
      const w = new World(9)
      w.genesis()
      for (let i = 0; i < 900; i++) {
        if (i % 300 === 0) w.intervene({ kind: 'weather', weather: (['rain', 'dry', 'mild'] as const)[(i / 300) % 3], x: 0, y: 0, by: 'test' })
        w.step()
      }
      return w.fingerprint()
    }
    expect(go()).toBe(go())
  })

  it('un meteo non valido diventa mite', () => {
    const w = world(5, 1)
    w.intervene({ kind: 'weather', weather: 'storm' as any, x: 0, y: 0, by: 'test' })
    expect(w.weather).toBe('mild')
  })
})

describe('nicchie', () => {
  it('la resa della dieta premia gli specialisti (convessa)', () => {
    const mid = (dietYield(0.5, true) + dietYield(0.5, false)) / 2
    const spec = (dietYield(1, true) + dietYield(1, false)) / 2
    expect(spec).toBeGreaterThan(mid)
    expect(dietYield(1, true)).toBeGreaterThan(dietYield(0, true))
    expect(dietYield(0, false)).toBeGreaterThan(dietYield(1, false))
  })
})

describe('narrazione', () => {
  it('ripulisce il testo e rifiuta link, menzioni e markup', () => {
    expect(cleanNarration('  Spring\narrives\t gently  ')).toBe('Spring arrives gently')
    expect(cleanNarration('visit https://x.y')).toBe('')
    expect(cleanNarration('hi @someone')).toBe('')
    expect(cleanNarration('<b>bold</b>')).toBe('')
    expect(cleanNarration('www.example.com')).toBe('')
    const long = cleanNarration('word '.repeat(80))
    expect(long.length).toBeLessThanOrEqual(180)
    expect(long.endsWith('…')).toBe(true)
  })
})
