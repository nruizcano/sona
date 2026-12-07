import { describe, expect, it } from 'vitest'
import { SOURCE_NAMES } from '../db/schema'
import { EXTERNAL_SOURCE_NAMES, sanitizeSourceUrl } from './provenance'

describe('EXTERNAL_SOURCE_NAMES', () => {
  it('son valores de song_field_values.source_name (ADR 0002)', () => {
    for (const name of EXTERNAL_SOURCE_NAMES) expect(SOURCE_NAMES).toContain(name)
  })
})

describe('sanitizeSourceUrl', () => {
  it('quita parámetros que pueden llevar una clave y las credenciales', () => {
    expect(
      sanitizeSourceUrl('https://user:pass@api.getsong.co/song/?id=o2r0L&api_key=SECRETO&API_KEY=x')
    ).toBe('https://api.getsong.co/song/?id=o2r0L')
  })

  it('conserva las URL públicas tal cual', () => {
    expect(sanitizeSourceUrl('https://es.wikipedia.org/wiki/Bohemian_Rhapsody')).toBe(
      'https://es.wikipedia.org/wiki/Bohemian_Rhapsody'
    )
  })

  it('rechaza lo que no es https', () => {
    expect(sanitizeSourceUrl('http://getsongbpm.com/song/x')).toBeUndefined()
    expect(sanitizeSourceUrl('javascript:alert(1)')).toBeUndefined()
    expect(sanitizeSourceUrl('no es una url')).toBeUndefined()
  })
})
