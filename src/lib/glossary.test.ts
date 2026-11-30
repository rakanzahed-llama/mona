import { describe, expect, it } from 'vitest'
import { GLOSSARY, searchGlossary } from './glossary'
import { findLesson } from './lessons'

describe('money words glossary', () => {
  it('has the words people ask about, A to Z, each with its own address', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(50)
    const terms = GLOSSARY.map((g) => g.term)
    expect(terms).toEqual([...terms].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })))
    const ids = GLOSSARY.map((g) => g.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/)
    for (const id of ['liability', 'equity', 'compound-interest', 'apr', 'asset', 'net-worth', 'arrears']) expect(ids).toContain(id)
  })

  it('stays short, plain and calm', () => {
    for (const g of GLOSSARY) {
      expect(g.meaning.split(/\s+/).length, g.term).toBeLessThanOrEqual(45)
      expect(JSON.stringify(g), `${g.term} has no exclamation marks`).not.toMatch(/!/)
    }
  })

  it('links only to Learn articles that exist', () => {
    for (const g of GLOSSARY) if (g.lesson) expect(findLesson(g.lesson), `${g.term} -> ${g.lesson}`).not.toBeNull()
  })

  it('worked examples add up', () => {
    // 5% compounded: 1,000 -> 1,050 -> 1,102.50.
    expect(Math.round(1000 * 1.05 * 1.05 * 100) / 100).toBe(1102.5)
    // 12% a year added monthly is about 12.68% a year.
    expect(Math.round((1.01 ** 12 - 1) * 10000) / 100).toBe(12.68)
    // Sarah: 10,700 - 3,500 = 7,200.
    expect(GLOSSARY.find((g) => g.id === 'net-worth')?.example).toContain('$7,200')
  })

  it('finds words by name, by other names and by meaning', () => {
    expect(searchGlossary('')).toHaveLength(GLOSSARY.length)
    expect(searchGlossary('equity')[0]?.id).toBe('equity')
    expect(searchGlossary('Compound')[0]?.id).toBe('compound-interest')
    expect(searchGlossary('alimony').map((g) => g.id)).toContain('spousal-support')
    expect(searchGlossary('take-home pay')[0]?.id).toBe('net-income')
    expect(searchGlossary('401(k)').map((g) => g.id)).toContain('pension')
    expect(searchGlossary('zzzz')).toEqual([])
  })
})
