/**
 * Rigioco degli interventi dopo un riavvio.
 * Il registro `interventions.jsonl` (scritto con fsync) contiene ogni intervento con il tick a cui è
 * stato applicato. Ripartendo da un salvataggio al tick T, quelli con tick >= T si riapplicano allo
 * stesso tick: la simulazione è deterministica, quindi il mondo ripreso è identico a quello perso
 * e nessun voto, luce o donazione del pubblico va perduto.
 */
import { readFile } from 'node:fs/promises'
import type { Intervention } from '../sim/world.js'

export interface Replay {
  tick: number
  iv: Intervention
}

/** Righe del registro (file corrente e, se c'è, il più recente ruotato) dal tick `from` in poi, in ordine. */
export async function pickReplays(path: string, from: number): Promise<Replay[]> {
  const out: Replay[] = []
  for (const file of [path + '.1', path]) {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch {
      continue
    }
    for (const line of text.split('\n')) {
      if (!line.trim()) continue
      let r: any
      try {
        r = JSON.parse(line)
      } catch {
        continue // riga tagliata dalla corrente mancata
      }
      if (typeof r.tick !== 'number' || r.tick < from || typeof r.kind !== 'string') continue
      const { tick, at: _at, ...iv } = r
      out.push({ tick, iv: iv as Intervention })
    }
  }
  return out.sort((a, b) => a.tick - b.tick)
}
