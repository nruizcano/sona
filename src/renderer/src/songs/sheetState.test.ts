import { describe, expect, it } from 'vitest'
import { COVER_SHEET, done, failure, fetching, sheetValue, sheetWith } from '../test/songSheet'
import {
  describeSheetChange,
  httpsUrl,
  isOffline,
  lyricsText,
  sectionHasData,
  sourceStatus
} from './sheetState'

describe('sourceStatus', () => {
  it('sin consulta o en una composición, ni pendiente ni fallo', () => {
    expect(sourceStatus({ status: 'never' }, 'LRCLIB')).toEqual({ pending: false, failure: null })
    expect(sourceStatus({ status: 'notApplicable' }, 'LRCLIB')).toEqual({
      pending: false,
      failure: null
    })
  })

  it('pendiente mientras está en pendingSources; el fallo, de failures', () => {
    const fetch = fetching(['LRCLIB'], [failure('Wikipedia', 'NOT_FOUND')])
    expect(sourceStatus(fetch, 'LRCLIB')).toEqual({ pending: true, failure: null })
    expect(sourceStatus(fetch, 'Wikipedia')).toEqual({
      pending: false,
      failure: failure('Wikipedia', 'NOT_FOUND')
    })
    expect(sourceStatus(done([failure('GetSongBPM', 'NO_API_KEY')]), 'GetSongBPM').failure).toEqual(
      failure('GetSongBPM', 'NO_API_KEY')
    )
  })
})

describe('isOffline', () => {
  it('solo si todas las fuentes que fallan lo hacen por la red', () => {
    expect(isOffline(done())).toBe(false)
    expect(isOffline(done([failure('LRCLIB', 'NETWORK_ERROR')]))).toBe(true)
    expect(
      isOffline(done([failure('LRCLIB', 'NETWORK_ERROR'), failure('GetSongBPM', 'NO_API_KEY')]))
    ).toBe(false)
    expect(isOffline({ status: 'never' })).toBe(false)
  })
})

describe('describeSheetChange', () => {
  const lyrics = [sheetValue({ plain: 'Yesterday', synced: null, instrumental: false })]
  const key = [sheetValue({ tonic: 'F', mode: 'major' })]
  const started = sheetWith(COVER_SHEET, { sourceFetch: fetching(['GetSongBPM', 'LRCLIB']) })

  it('anuncia las secciones que pasan a tener datos', () => {
    const next = sheetWith(started, {
      fields: { lyrics },
      sourceFetch: fetching(['GetSongBPM'])
    })
    expect(describeSheetChange(started, next)).toEqual({
      arrived: ['lyrics'],
      finished: false,
      failures: 0
    })
    expect(sectionHasData(next, 'lyrics')).toBe(true)
    expect(sectionHasData(next, 'musicalData')).toBe(false)
  })

  it('anuncia el final con el número de fallos', () => {
    const next = sheetWith(started, {
      fields: { key },
      sourceFetch: done([failure('LRCLIB', 'NOT_FOUND')])
    })
    expect(describeSheetChange(started, next)).toEqual({
      arrived: ['musicalData'],
      finished: true,
      failures: 1
    })
  })

  it('no anuncia lo que no cambia nada visible (p. ej. otra fuente pendiente menos)', () => {
    expect(
      describeSheetChange(started, sheetWith(started, { sourceFetch: fetching(['LRCLIB']) }))
    ).toBeNull()
    // Un segundo valor en una sección que ya tenía datos tampoco.
    const withKey = sheetWith(started, { fields: { key } })
    expect(
      describeSheetChange(
        withKey,
        sheetWith(withKey, { fields: { key: [...key, sheetValue({ tonic: 'D', mode: 'minor' })] } })
      )
    ).toBeNull()
  })
})

describe('lyricsText', () => {
  it('prefiere la letra sin marcas', () => {
    expect(lyricsText({ plain: 'Uno\nDos', synced: '[00:01.00] Otra', instrumental: false })).toBe(
      'Uno\nDos'
    )
  })

  it('si solo hay la sincronizada, quita marcas de tiempo y metadatos', () => {
    expect(
      lyricsText({
        plain: null,
        synced: '[ar: The Beatles]\n[00:01.50] Yesterday\n[00:05.10][01:05.10] All my troubles\n',
        instrumental: false
      })
    ).toBe('Yesterday\nAll my troubles')
  })

  it('instrumental sin texto: null', () => {
    expect(lyricsText({ plain: null, synced: null, instrumental: true })).toBeNull()
  })
})

describe('httpsUrl', () => {
  it('solo deja pasar https', () => {
    expect(httpsUrl('https://es.wikipedia.org/wiki/Yesterday')).toBe(
      'https://es.wikipedia.org/wiki/Yesterday'
    )
    expect(httpsUrl('http://example.com')).toBeNull()
    expect(httpsUrl(null)).toBeNull()
  })
})
