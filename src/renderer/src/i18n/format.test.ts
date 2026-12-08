import { describe, expect, it } from 'vitest'
import { createFormatters, getFormatters } from './format'

const nbsp = ' '
const es = createFormatters('es')
const en = createFormatters('en-GB')

describe('createFormatters (ADR 0012 D7)', () => {
  it.each([
    ['eur', 0.15, `0,15${nbsp}€`, '€0.15'],
    ['eur', 1234.5, `1234,50${nbsp}€`, '€1,234.50'],
    ['usd', 0.15, `0,15${nbsp}USD`, `USD${nbsp}0.15`],
    ['number', 1234, '1234', '1,234'],
    ['number', 12345, '12.345', '12,345'],
    ['percent', 0.8, `80${nbsp}%`, '80%']
  ] as const)('%s(%d)', (name, value, expectedEs, expectedEn) => {
    expect(es[name](value)).toBe(expectedEs)
    expect(en[name](value)).toBe(expectedEn)
  })

  it('fechas', () => {
    // Mediodía UTC: el mismo día en cualquier zona horaria habitual.
    const iso = '2026-12-04T12:00:00Z'
    expect(es.date(iso)).toBe('4 dic 2026')
    expect(en.date(iso)).toBe('4 Dec 2026')
    expect(es.dateNumeric(iso)).toBe('04/12/2026')
    expect(en.dateNumeric(iso)).toBe('04/12/2026')
    // La hora depende de la zona horaria del equipo: solo se comprueba su forma.
    expect(es.dateTime(iso)).toMatch(/^4 dic 2026, \d{1,2}:\d{2}$/)
    expect(en.dateTime(iso)).toMatch(/^4 Dec 2026, \d{2}:\d{2}$/)
  })

  it('tiempo relativo', () => {
    const now = new Date('2026-12-05T12:00:00Z')
    expect(es.relative('2026-12-04T12:00:00Z', now)).toBe('ayer')
    expect(en.relative('2026-12-04T12:00:00Z', now)).toBe('yesterday')
    expect(en.relative('2026-12-05T11:00:00Z', now)).toBe('1 hour ago')
    expect(es.relative('2026-12-05T12:00:00Z', now)).toBe('ahora')
  })

  it('duración, listas y tamaño de fichero', () => {
    expect(es.duration(185_000)).toBe('0:03:05')
    expect(en.duration(185_000)).toBe('0:03:05')
    expect(es.trackLength(185_000)).toBe('3:05')
    expect(en.trackLength(354_400)).toBe('5:54')
    expect(es.trackLength(45_000)).toBe('0:45')
    expect(es.trackLength(3_723_000)).toBe('1:02:03')
    expect(es.trackLengthLong(185_000)).toBe('3 minutos y 5 segundos')
    expect(en.trackLengthLong(185_000)).toBe('3 minutes, 5 seconds')
    expect(es.trackLengthLong(0)).toBe('0 segundos')
    expect(es.list(['MusicBrainz', 'LRCLIB', 'Wikipedia'])).toBe('MusicBrainz, LRCLIB y Wikipedia')
    expect(en.list(['MusicBrainz', 'LRCLIB', 'Wikipedia'])).toBe(
      'MusicBrainz, LRCLIB and Wikipedia'
    )
    expect(es.fileSize(1_500_000)).toBe('1,5 MB')
    expect(en.fileSize(1_500_000)).toBe('1.5 MB')
    expect(en.fileSize(2_000)).toBe('2 kB')
  })

  it('ordena con el idioma (sin distinguir tildes ni mayúsculas)', () => {
    const words = ['zorro', 'Álbum', 'ñu', 'abeto', 'nube']
    expect([...words].sort(es.compare)).toEqual(['abeto', 'Álbum', 'nube', 'ñu', 'zorro'])
  })

  it('getFormatters reutiliza los de cada idioma', () => {
    expect(getFormatters('es')).toBe(getFormatters('es'))
    expect(getFormatters('es')).not.toBe(getFormatters('en-GB'))
  })
})
