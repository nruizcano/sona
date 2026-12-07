import { describe, expect, it } from 'vitest'
import { getFormatters } from '../i18n/format'
import { formatLastEdited } from './lastEdited'

const NOW = new Date('2026-12-07T12:00:00.000Z')

describe('formatLastEdited (H-010 CA4)', () => {
  it.each([
    ['es', '2026-12-07T09:00:00.000Z', 'hace 3 horas'],
    ['es', '2026-12-06T12:00:00.000Z', 'ayer'],
    ['es', '2026-12-01T12:00:00.000Z', 'hace 6 días'],
    ['es', '2026-11-20T12:00:00.000Z', '20 nov 2026'],
    ['en-GB', '2026-12-06T12:00:00.000Z', 'yesterday'],
    ['en-GB', '2026-11-20T12:00:00.000Z', '20 Nov 2026']
  ] as const)('%s: %s → %s', (locale, iso, expected) => {
    expect(formatLastEdited(iso, getFormatters(locale), NOW)).toBe(expected)
  })

  it('una fecha futura se dice como "ahora"', () => {
    expect(formatLastEdited('2026-12-07T12:05:00.000Z', getFormatters('es'), NOW)).toBe('ahora')
    expect(formatLastEdited(NOW.toISOString(), getFormatters('en-GB'), NOW)).toBe('now')
  })
})
