import { describe, expect, it } from 'vitest'
import { notificationText, type NotificationKind } from './notifications'

const KINDS: NotificationKind[] = ['bill_due', 'support_check', 'arrangement_check', 'bank_review', 'weekly_checkin', 'test']

describe('notifications', () => {
  it('never show amounts, currency or details', () => {
    for (const discreet of [false, true])
      for (const k of KINDS) {
        const { title, body } = notificationText(k, discreet)
        expect(`${title} ${body}`, k).not.toMatch(/\d|[$€£¥]|AED|USD|support|partner|rent/i)
      }
  })

  it('in discreet mode, use the neutral name and say nothing about money', () => {
    for (const k of KINDS) {
      const { title, body } = notificationText(k, true)
      expect(title).toBe('Notes')
      expect(`${title} ${body}`).not.toMatch(/mona|bill|payment|bank|money|arrangement/i)
    }
  })
})
