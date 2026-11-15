import { describe, expect, it } from 'vitest'
import { factCheck } from '../src/server/narration.js'

describe('controllo dei fatti del narratore', () => {
  const species = { text: 'A new species is born: the Shuyeth zibon.', facts: { newSpecies: 'Shuyeth zibon', parentSpecies: 'Leimoun thonem' } }
  it('rifiuta la frase vista in onda: una specie presentata come creatura', () => {
    expect(factCheck('The gentle valley now welcomes a tiny new creature called the Shuyeth zibon.', species.text, species.facts)).not.toBeNull()
  })
  it('accetta una riformulazione fedele', () => {
    expect(factCheck('A brand new species, the Shuyeth zibon, has appeared in the valley.', species.text, species.facts)).toBeNull()
  })
  it('rifiuta nomi inventati', () => {
    const f = { text: 'Poulon and Meika cracked a fruit together.', facts: { who: ['Poulon', 'Meika'] } }
    expect(factCheck('Poulon and Meika cracked a fruit while Zarvok watched.', f.text, f.facts)).toMatch(/Zarvok/)
  })
  it('rifiuta morti o predatori che il fatto non contiene', () => {
    const f = { text: 'Poulon and Meika cracked a fruit together.', facts: { who: ['Poulon', 'Meika'] } }
    expect(factCheck('Poulon and Meika shared a fruit before the Prowler attacked.', f.text, f.facts)).not.toBeNull()
    expect(factCheck('Poulon and Meika cracked a fruit, and then Meika died.', f.text, f.facts)).not.toBeNull()
  })
  it('rifiuta "specie" quando il fatto parla di una creatura', () => {
    const f = { text: 'Poulon shared food with Meika.', facts: { who: ['Poulon', 'Meika'] } }
    expect(factCheck('Poulon, kindest of its species, shared food with Meika.', f.text, f.facts)).not.toBeNull()
  })
})

import { publicName } from '../src/server/narration.js'
describe('nomi del pubblico in onda', () => {
  it('lascia passare i nomi normali', () => {
    for (const n of ['Claudio', 'Grapes', 'Sussex fan', 'Nazionale', 'Peacock', 'Antonio_92', 'Zoë']) expect(publicName(n)).toBe(n)
  })
  it('blocca insulti, anche camuffati', () => {
    for (const n of ['fuuuck you', 'F.U.C.K', 'sh1t', 'stronzo', 'porco dio', 'nazi', 'b1tch']) expect(publicName(n)).toBe('a friend')
  })
  it('toglie link, simboli e lunghezza eccessiva', () => {
    expect(publicName('visit www.spam.com')).toBe('a friend')
    expect(publicName('<b>Luca</b>')).toBe('bLucab')
    expect(publicName('a'.repeat(40)).length).toBeLessThanOrEqual(20)
    expect(publicName('')).toBe('a friend')
  })
})

describe('controllo dei fatti: cultura e leggende (8.6c)', () => {
  const birth = { text: 'Poulon is born to Meika.', facts: { child: 'Poulon', mother: 'Meika' } }
  it('rifiuta muri, capi e luoghi che i fatti non hanno', () => {
    expect(factCheck('Poulon is born to Meika behind the new wall.', birth.text, birth.facts)).toMatch(/wall/)
    expect(factCheck('Poulon is born to Meika, the leader of the valley.', birth.text, birth.facts)).toMatch(/leader/)
    expect(factCheck('Poulon is born to Meika at the gathering place.', birth.text, birth.facts)).toMatch(/place/)
  })
  it('rifiuta un ricordo che i fatti non presentano come tale', () => {
    expect(factCheck('Long ago, Poulon was born to Meika.', birth.text, birth.facts)).toMatch(/legend|long ago/)
  })
  it('accetta la leggenda costruita dal narratore (fatto vero, segnato come ricordo)', () => {
    const legend = { text: 'They still tell of it. 3 hours ago: Poulon is born to Meika.', facts: { ...birth.facts, remembered: true, hoursAgo: 3 } }
    expect(factCheck('They still remember: three hours ago Poulon was born to Meika.', legend.text, legend.facts)).toBeNull()
  })
})
