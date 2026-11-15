import { describe, expect, it } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { pickReplays } from '../src/server/replay.js'

describe('rigioco degli interventi dopo un riavvio', () => {
  it('ripartire dal salvataggio e rigiocare il registro dà lo stesso mondo', async () => {
    const live = new World(31337)
    live.genesis(MEADOW)
    for (let i = 0; i < 200; i++) live.step()
    const saved = JSON.stringify(live.toJSON())
    // dopo il salvataggio: interventi registrati come fa il server (tick prima dello step)
    const lines: string[] = []
    for (let i = 0; i < 400; i++) {
      if (i === 50 || i === 220) {
        const iv = { kind: 'food_rain' as const, x: 300 + i, y: 250, by: 'test' }
        live.intervene(iv)
        lines.push(JSON.stringify({ tick: live.tick, ...iv, at: new Date().toISOString() }))
      }
      live.step()
    }
    // il blackout: rimane il salvataggio e il registro (con una riga tagliata e una donazione senza tick)
    const dir = mkdtempSync(join(tmpdir(), 'vael-replay-'))
    const log = join(dir, 'interventions.jsonl')
    writeFileSync(log, [JSON.stringify({ donation: true, amount: 3 }), ...lines, '{"tick":9'].join('\n'))
    const back = World.fromJSON(JSON.parse(saved))
    const replays = await pickReplays(log, back.tick)
    expect(replays.length).toBe(2)
    for (let i = 0; i < 400; i++) {
      while (replays.length && replays[0].tick <= back.tick) {
        const r = replays.shift()!
        if (r.tick === back.tick) back.intervene(r.iv)
      }
      back.step()
    }
    expect(back.tick).toBe(live.tick)
    expect(JSON.stringify(back.toJSON())).toBe(JSON.stringify(live.toJSON()))
  })
})
