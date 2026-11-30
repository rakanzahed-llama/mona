import { describe, expect, it } from 'vitest'
import { SECTIONS, inviteLink, tokenFromHash } from './helpers'

describe('trusted helper invites', () => {
  const token = 'a'.repeat(64)
  it('puts the token after # so it never reaches a server', () => {
    const link = inviteLink('https://mona.app', token)
    expect(link).toBe(`https://mona.app/helper#t=${token}`)
    expect(new URL(link).search).toBe('')
    expect(tokenFromHash(new URL(link).hash)).toBe(token)
  })

  it('ignores anything that isn’t a token', () => {
    expect(tokenFromHash('')).toBeNull()
    expect(tokenFromHash('#t=<script>')).toBeNull()
    expect(tokenFromHash('#t=abc')).toBeNull()
  })

  it('has the six sections the database allows', () => {
    expect(SECTIONS.map(([k]) => k)).toEqual(['support', 'arrangements', 'child_costs', 'budget', 'accounts', 'documents'])
  })
})
