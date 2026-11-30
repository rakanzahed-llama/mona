import { describe, expect, it } from 'vitest'
import { scrub, scrubRoute } from './scrub'

describe('scrubbing error reports', () => {
  it('removes amounts in any common form', () => {
    expect(scrub('Cannot spend $1,234.56 from Dining out', 500)).toBe('Cannot spend [amount] from Dining out')
    expect(scrub('limit 450.00 exceeded', 500)).toBe('limit [amount] exceeded')
    expect(scrub('AED 3,000 and 600 USD and €12', 500)).toBe('[amount] and [amount] and [amount]')
  })

  it('removes emails, tokens, keys and long numbers', () => {
    expect(scrub('user ana.r+1@example.co.uk failed', 500)).toBe('user [email] failed')
    expect(scrub('Bearer eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl', 500)).toBe('Bearer [token]')
    expect(scrub('key sb_secret_abcdefghijklmnop', 500)).toBe('key [key]')
    expect(scrub('card 4111 1111 1111 1111, phone +971-50-123-4567', 500)).toBe('card [number], phone +[number]')
  })

  it('keeps what helps find the bug', () => {
    const s = 'TypeError: x is undefined\n    at Money (https://mona.app/assets/money-Dkcclwnn.js?v=3:12:34)'
    expect(scrub(s, 500)).toBe('TypeError: x is undefined\n    at Money (https://mona.app/assets/money-Dkcclwnn.js:12:34)')
  })

  it('caps the length', () => {
    expect(scrub('a'.repeat(600), 500)).toHaveLength(500)
  })

  it('routes lose query strings and record ids', () => {
    expect(scrubRoute('/learn/glossary?q=alimony#equity')).toBe('/learn/glossary')
    expect(scrubRoute('/x/0f8fad5b-d9cb-469f-a165-70867728950e/edit')).toBe('/x/:id/edit')
  })
})
