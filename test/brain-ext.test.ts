import { describe, expect, it } from 'vitest'
import { Rng } from '../src/sim/rng.js'
import { CORE_BASE, EXT_BASE, buildExt, cloneExt, crossExt, extLearn, extSize, extThink, mutateExt, type ExtGenome } from '../src/sim/brain-ext.js'

const shape = { senses: 50, core: 32, outs: 12 }
const counter = (from = 1) => {
  let k = from
  return () => k++
}
function grown(seed: number, births: number): ExtGenome {
  const rng = new Rng(seed)
  const id = counter()
  const g: ExtGenome = []
  for (let i = 0; i < births; i++) mutateExt(rng, g, shape, id, { addNeuron: 0.5, delNeuron: 0.05, addConn: 0.5, delConn: 0.1, rate: 0.2, sigma: 0.25, plastic: 0.4 })
  return g
}

describe('cervello aperto: estensione', () => {
  it("un'estensione vuota non aggiunge niente", () => {
    const s = buildExt([])
    const extra = new Float64Array(12)
    extThink(s, new Float64Array(50), new Float64Array(32), extra)
    expect(Array.from(extra).every((v) => v === 0)).toBe(true)
  })

  it('un neurone legge un senso e scrive su un uscita', () => {
    const g: ExtGenome = [{ id: 1, bias: 0, tau: 0, in: [{ src: 3, w: 2, eta: 0 }], out: [{ o: 5, w: 0.5 }] }]
    const s = buildExt(g)
    const senses = new Float64Array(50)
    senses[3] = 1
    const extra = new Float64Array(12)
    extThink(s, senses, new Float64Array(32), extra)
    expect(extra[5]).toBeCloseTo(0.5 * Math.tanh(2), 12)
  })

  it('un neurone che legge sé stesso tiene memoria dopo che lo stimolo è finito', () => {
    const g: ExtGenome = [{ id: 7, bias: 0, tau: 0, in: [{ src: 0, w: 3, eta: 0 }, { src: EXT_BASE + 7, w: 3, eta: 0 }], out: [{ o: 0, w: 1 }] }]
    const s = buildExt(g)
    const senses = new Float64Array(50)
    const core = new Float64Array(32)
    const extra = new Float64Array(12)
    senses[0] = 1
    extThink(s, senses, core, extra)
    senses[0] = 0
    for (let i = 0; i < 50; i++) {
      extra.fill(0)
      extThink(s, senses, core, extra)
    }
    expect(extra[0]).toBeGreaterThan(0.9) // lo stato resta acceso: è un bistabile
  })

  it("l'inerzia rallenta la risposta", () => {
    const mk = (tau: number) => buildExt([{ id: 1, bias: 0, tau, in: [{ src: CORE_BASE + 2, w: 5, eta: 0 }], out: [{ o: 1, w: 1 }] }])
    const core = new Float64Array(32)
    core[2] = 1
    const fast = new Float64Array(12)
    const slow = new Float64Array(12)
    extThink(mk(0), new Float64Array(50), core, fast)
    extThink(mk(0.9), new Float64Array(50), core, slow)
    expect(fast[1]).toBeGreaterThan(0.99)
    expect(slow[1]).toBeLessThan(0.2)
  })

  it('una connessione plastica si rinforza col premio e si indebolisce con la pena, entro un limite', () => {
    const g: ExtGenome = [{ id: 1, bias: 0, tau: 0, in: [{ src: 0, w: 0.5, eta: 0.1 }, { src: 1, w: 0.5, eta: 0 }], out: [] }]
    const senses = new Float64Array(50)
    senses[0] = 1
    senses[1] = 1
    const run = (reward: number, times: number) => {
      const s = buildExt(g)
      for (let i = 0; i < times; i++) {
        extThink(s, senses, new Float64Array(32), new Float64Array(12))
        extLearn(s, reward)
      }
      return s
    }
    const up = run(1, 30)
    const down = run(-1, 30)
    expect(up.w[0]).toBeGreaterThan(0.5)
    expect(down.w[0]).toBeLessThan(0.5)
    expect(up.w[1]).toBe(0.5) // quella fissa non si muove
    const far = run(1, 5000)
    expect(far.w[0]).toBeLessThanOrEqual(0.5 + 2)
  })

  it('impara in vita a distinguere due stimoli; il figlio eredita la capacità, non il ricordo', () => {
    // un neurone legge due sensi con lo stesso peso e connessioni plastiche, e spinge un'uscita ("avvicinati")
    const g: ExtGenome = [{ id: 1, bias: 0, tau: 0, in: [{ src: 0, w: 0.3, eta: 0.05 }, { src: 1, w: 0.3, eta: 0.05 }], out: [{ o: 0, w: 1 }] }]
    const A = new Float64Array(50)
    A[0] = 1
    const B = new Float64Array(50)
    B[1] = 1
    const core = new Float64Array(32)
    const answer = (s: ReturnType<typeof buildExt>, senses: Float64Array) => {
      const extra = new Float64Array(12)
      extThink(s, senses, core, extra)
      return extra[0]
    }
    const parent = buildExt(g)
    // alla nascita i due stimoli valgono uguale
    expect(answer(buildExt(g), A)).toBeCloseTo(answer(buildExt(g), B), 10)
    // una vita: lo stimolo A porta cibo (premio), lo stimolo B fa male (pena)
    for (let day = 0; day < 200; day++) {
      answer(parent, A)
      extLearn(parent, 1)
      answer(parent, B)
      extLearn(parent, -1)
    }
    const toA = answer(parent, A)
    const toB = answer(parent, B)
    expect(toA).toBeGreaterThan(0.5) // si avvicina ad A
    expect(toB).toBeLessThan(0.05) // B non lo attira più (il peso scende fino a spegnersi)
    // il figlio nasce dai geni: stessa forma e stessa plasticità, ma senza quello che il genitore ha imparato
    const child = buildExt(cloneExt(g))
    expect(answer(child, A)).toBeCloseTo(answer(buildExt(g), A), 10)
    expect(Array.from(child.eta)).toEqual(Array.from(parent.eta))
    // e impara a sua volta, anche la lezione opposta: la capacità è ereditata, il contenuto no
    for (let day = 0; day < 200; day++) {
      answer(child, A)
      extLearn(child, -1)
      answer(child, B)
      extLearn(child, 1)
    }
    expect(answer(child, B)).toBeGreaterThan(0.5)
    expect(answer(child, A)).toBeLessThan(0.05)
  })

  it('la mutazione è riproducibile e fa crescere il cervello senza un massimo', () => {
    const a = grown(11, 400)
    const b = grown(11, 400)
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
    const z = extSize(a)
    expect(z.neurons).toBeGreaterThan(40)
    expect(z.conns).toBeGreaterThan(z.neurons)
    // ordinato per id, senza doppioni
    for (let i = 1; i < a.length; i++) expect(a[i].id).toBeGreaterThan(a[i - 1].id)
    // nessuna connessione verso un neurone che non c'è più
    const ids = new Set(a.map((n) => EXT_BASE + n.id))
    for (const n of a) for (const c of n.in) if (c.src >= EXT_BASE) expect(ids.has(c.src)).toBe(true)
  })

  it("l'incrocio tiene i neuroni comuni, non inventa id e non lascia connessioni orfane", () => {
    const base = grown(5, 120)
    const rng = new Rng(99)
    const id = counter(100000)
    const a = mutateExt(rng, cloneExt(base), shape, id, { addNeuron: 1, delNeuron: 0, addConn: 1, delConn: 0, rate: 0.3, sigma: 0.2, plastic: 0.3 })
    const b = mutateExt(rng, cloneExt(base), shape, id, { addNeuron: 1, delNeuron: 0, addConn: 1, delConn: 0, rate: 0.3, sigma: 0.2, plastic: 0.3 })
    const child = crossExt(rng, a, b)
    const common = new Set(base.map((n) => n.id))
    const childIds = new Set(child.map((n) => n.id))
    for (const k of common) expect(childIds.has(k)).toBe(true)
    const parents = new Set([...a, ...b].map((n) => n.id))
    for (const k of childIds) expect(parents.has(k)).toBe(true)
    const alive = new Set(child.map((n) => EXT_BASE + n.id))
    for (const n of child) for (const c of n.in) if (c.src >= EXT_BASE) expect(alive.has(c.src)).toBe(true)
    for (let i = 1; i < child.length; i++) expect(child[i].id).toBeGreaterThan(child[i - 1].id)
  })

  it('salvare e ricaricare non cambia il comportamento', () => {
    const g = grown(3, 200)
    const g2: ExtGenome = JSON.parse(JSON.stringify(g))
    const rng = new Rng(1)
    const s1 = buildExt(g)
    const s2 = buildExt(g2)
    const senses = new Float64Array(50)
    const core = new Float64Array(32)
    for (let t = 0; t < 40; t++) {
      for (let i = 0; i < 50; i++) senses[i] = rng.next() * 2 - 1
      for (let i = 0; i < 32; i++) core[i] = rng.next() * 2 - 1
      const e1 = new Float64Array(12)
      const e2 = new Float64Array(12)
      extThink(s1, senses, core, e1)
      extThink(s2, senses, core, e2)
      extLearn(s1, 0.3)
      extLearn(s2, 0.3)
      expect(Array.from(e1)).toEqual(Array.from(e2))
    }
  })
})
