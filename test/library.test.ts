import { describe, expect, it } from 'vitest'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { World } from '../src/sim/world.js'
import { MEADOW } from '../src/sim/map.js'
import { CONFIG } from '../src/sim/config.js'
import { creatureName } from '../src/sim/names.js'
import { emptyArchive, updateArchive } from '../src/library/archive.js'
import { safePath } from '../src/library/serve.js'
import { complexityPage, isGenerated, worldPage } from '../src/library/world-pages.js'
import { generateMap } from '../src/sim/worldgen.js'
import { EXP, setExperiments } from '../src/sim/experiments.js'

/** Un piccolo mondo che scrive metriche ed eventi come il server. */
async function fakeData(ticks: number) {
  const dir = await mkdtemp(join(tmpdir(), 'vael-lib-'))
  const w = new World(11)
  w.genesis(MEADOW)
  const metrics: string[] = []
  const events: string[] = []
  for (let i = 0; i < ticks; i++) {
    w.step()
    for (const e of w.drainEvents().events) if (e.t !== 'signal' && e.t !== 'bite') events.push(JSON.stringify({ tick: w.tick, ...e }))
    if (w.tick % CONFIG.METRICS_EVERY_TICKS === 0) metrics.push(JSON.stringify(w.collectMetrics()))
  }
  await writeFile(join(dir, 'metrics.jsonl'), metrics.join('\n') + '\n')
  await writeFile(join(dir, 'events.jsonl'), events.join('\n') + '\n')
  const world = JSON.parse(JSON.stringify(w.toJSON()))
  return { dir, world, metrics: metrics.length }
}

describe('biblioteca', () => {
  it("l'archivio si aggiorna senza duplicare nulla se rieseguito", async () => {
    const { dir, world, metrics } = await fakeData(6000)
    const a = emptyArchive(world.seed, world.mapName, CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
    await updateArchive(a, dir, world, creatureName)
    const snap = JSON.stringify({ s: a.series.length, c: a.chronicle.length, t: a.totals, l: a.lexicon })
    expect(a.series.length).toBe(metrics)
    expect(Object.keys(a.species).length).toBeGreaterThan(0)
    expect(a.lexicon.length).toBe(10)
    await updateArchive(a, dir, world, creatureName)
    expect(JSON.stringify({ s: a.series.length, c: a.chronicle.length, t: a.totals, l: a.lexicon })).toBe(snap)
  })

  it('la serie storica ha un tetto e conserva i totali', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'vael-lib-'))
    const lines: string[] = []
    for (let i = 1; i <= 5000; i++) lines.push(JSON.stringify({ tick: i * 450, population: 100, species: 3, diversity: 0.3, maxGeneration: i, births: 2, deaths: 1 }))
    await writeFile(join(dir, 'metrics.jsonl'), lines.join('\n') + '\n')
    const a = emptyArchive(1, 'x', CONFIG.DAY_TICKS, 15)
    await updateArchive(a, dir, null, creatureName)
    expect(a.series.length).toBeLessThanOrEqual(2000)
    expect(a.series.reduce((k, p) => k + p.births, 0)).toBe(10000)
    expect(a.series.reduce((k, p) => k + p.w, 0)).toBe(5000)
    expect(a.series[a.series.length - 1].tick).toBe(5000 * 450)
  })

  it('il link alla diretta compare solo con un indirizzo pubblico https', async () => {
    const { publicStreamUrl } = await import('../src/library/build.js')
    expect(publicStreamUrl('https://www.youtube.com/@vael/live')).toBe('https://www.youtube.com/@vael/live')
    expect(publicStreamUrl('http://192.168.0.10:8088/?view=portrait')).toBe('')
    expect(publicStreamUrl('https://192.168.0.10:8088/')).toBe('')
    expect(publicStreamUrl('https://localhost/')).toBe('')
    expect(publicStreamUrl('https://vael.lan/')).toBe('')
    expect(publicStreamUrl('javascript:alert(1)')).toBe('')
    expect(publicStreamUrl('')).toBe('')
  })

  it('il server della biblioteca non esce mai dalla sua cartella', () => {
    const root = resolve('/srv/lib')
    expect(safePath(root, '/index.html')).toBe(join(root, 'index.html'))
    expect(safePath(root, '/')).toBe(join(root, 'index.html'))
    expect(safePath(root, '/../etc/passwd')).toBeNull()
    expect(safePath(root, '/%2e%2e/%2e%2e/etc/passwd')).toBeNull()
    expect(safePath(root, '/data/../../x')).toBeNull()
    expect(safePath(root, '/a%00.html')).toBeNull()
    expect(safePath(root, '/%E0%A4%A')).toBeNull()
    expect(safePath(root, '/data/series.csv')!.startsWith(root + sep)).toBe(true)
  })
})

describe('albero dei canti (8.3)', () => {
  it('disegna le stirpi con almeno tre cantori e ignora le altre', async () => {
    const { songTree } = await import('../src/library/build.js')
    const a = emptyArchive(11, 'meadow', CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
    // 1 insegna a 2 e 3; 2 insegna a 4: stirpe di 3; 9 insegna solo a 8: troppo piccola
    a.songs = [
      { id: 2, from: 1, tick: 100 },
      { id: 3, from: 1, tick: 200 },
      { id: 4, from: 2, tick: 300 },
      { id: 8, from: 9, tick: 400 },
    ]
    const html = songTree(a, { seed: 11, creatures: [{ id: 1 }, { id: 2 }, { id: 4 }] })
    expect(html).toContain('class="tree"')
    expect(html).toContain(creatureName(1, 11))
    expect(html).toContain(creatureName(4, 11))
    expect(html).not.toContain(creatureName(9, 11))
    // chi non è più vivo porta la croce
    expect(html).toContain(`${creatureName(3, 11)} †`)
    expect(html).not.toContain(`${creatureName(2, 11)} †`)
  })
  it('senza passaggi di canto dice che non c\'è ancora nulla', async () => {
    const { songTree } = await import('../src/library/build.js')
    const a = emptyArchive(11, 'meadow', CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
    expect(songTree(a, { seed: 11, creatures: [] })).toContain('class="empty"')
  })

  it('pagine World e Complexity: si generano da un mondo generato con il clima', () => {
    const before = { ...EXP }
    try {
      setExperiments({ ...before, ecology: true, plants: true, sun: 1, crowdK: 4, meat: true, climate: true, lakes: true })
      const w = new World(3)
      w.genesis(generateMap(3, 2, 1))
      for (let i = 0; i < 300; i++) w.step()
      const world = JSON.parse(JSON.stringify(w.toJSON(true)))
      expect(isGenerated(world)).toBe(true)
      const a = emptyArchive(world.seed, world.mapName, CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
      const wp = worldPage(world)
      expect(wp).toContain('<svg class="worldmap"')
      expect(wp).toContain('Weather, place by place')
      expect(wp).toContain('Lakes that breathe')
      const cp = complexityPage(a, world)
      expect(cp).toContain('Complexity')
      expect((cp.match(/class="st /g) ?? []).length).toBe(7)
      // il prato dipinto non ha una mappa di regioni
      expect(worldPage({ mapName: 'meadow' })).toContain('single painted valley')
    } finally {
      setExperiments(before)
    }
  }, 60_000)

  it('pagine Climate e Food web: dati dalle metriche, incendi e fulmini contati una volta sola', async () => {
    const before = { ...EXP }
    try {
      setExperiments({ ...before, ecology: true, plants: true, sun: 1, crowdK: 4, meat: true, climate: true })
      const w = new World(5)
      w.genesis(generateMap(3, 2, 5))
      const dir = await mkdtemp(join(tmpdir(), 'vael-lib-'))
      const metrics: string[] = []
      const events: string[] = []
      for (let i = 0; i < CONFIG.METRICS_EVERY_TICKS * 3; i++) {
        w.step()
        if (w.tick % CONFIG.METRICS_EVERY_TICKS === 0) metrics.push(JSON.stringify(w.collectMetrics()))
      }
      // eventi finti: uno dentro la prima finestra, uno dopo l'ultima (va nel punto successivo)
      events.push(JSON.stringify({ tick: 5, t: 'fire', x: 1, y: 1, cells: 6 }))
      events.push(JSON.stringify({ tick: 6, t: 'strike', x: 1, y: 1 }))
      events.push(JSON.stringify({ tick: w.tick + 3, t: 'fire', x: 1, y: 1, cells: 1 }))
      await writeFile(join(dir, 'metrics.jsonl'), metrics.join('\n') + '\n')
      await writeFile(join(dir, 'events.jsonl'), events.join('\n') + '\n')
      const world = JSON.parse(JSON.stringify(w.toJSON(true)))
      const a = emptyArchive(world.seed, world.mapName, CONFIG.DAY_TICKS, CONFIG.TICKS_PER_SECOND)
      await updateArchive(a, dir, world, creatureName)
      expect(a.series[0].niche).toHaveLength(3)
      expect(a.series[0].rainShare).toBeGreaterThanOrEqual(0)
      expect(a.series[0].fires).toBe(1)
      expect(a.series[0].strikes).toBe(1)
      expect(a.carry?.fires).toBe(1)
      // rieseguire non conta due volte
      await updateArchive(a, dir, world, creatureName)
      expect(a.series[0].fires).toBe(1)
      // solo l'incendio grande va in cronaca
      expect(a.chronicle.filter((c) => c.kind === 'fire')).toHaveLength(1)
      const { climatePage, foodWebPage } = await import('../src/library/world-pages.js')
      const chart = (id: string) => `<figure id="${id}"></figure>`
      const cp = climatePage(a, world, chart)
      expect(cp).toContain('id="rain"')
      expect(cp).toContain('id="fire"')
      const fp = foodWebPage(a, world, chart)
      expect(fp).toContain('class="foodweb"')
      expect(fp).toContain('id="niche"')
      expect(climatePage(a, { creatures: [] }, chart)).toContain('without regional weather')
    } finally {
      setExperiments(before)
    }
  }, 60_000)
})

describe('menu della biblioteca', () => {
  it('raggruppa le pagine in sezioni e mostra le pagine della sezione corrente', async () => {
    const { navHtml } = await import('../src/library/build.js')
    const home = navHtml('index.html')
    expect(home.main).toContain('>Creatures<')
    expect(home.main).toContain('aria-current="page">Today<')
    expect(home.sub).toBe('')
    const fossils = navHtml('fossils.html')
    expect(fossils.main).toContain('href="species.html" aria-current="page">Creatures<')
    expect(fossils.sub).toContain('href="fossils.html" aria-current="page">Fossils<')
    // senza genesi registrata e senza mappa generata quelle pagine non compaiono
    expect(navHtml('chronicle.html').sub).not.toContain('genesis.html')
    expect(navHtml('plants.html').main).toContain('href="plants.html"')
  })
})
