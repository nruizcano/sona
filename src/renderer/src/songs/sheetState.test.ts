import { describe, expect, it } from 'vitest'
import type { SongSheet } from '@shared/domain/songSheet'
import { EMPTY_SHEET_ENTRY, type SheetEntry } from '../stores/songSheetStore'
import { COVER_SHEET, done, failure, fetching, sheetValue, sheetWith } from '../test/songSheet'
import { describeAiChanges } from './sheetAiState'
import {
  describeSheetChange,
  httpsUrl,
  isOffline,
  lyricsText,
  readableTitle,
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

describe('describeAiChanges', () => {
  const startedAt = '2026-12-22T10:00:00.000Z'
  const idle = sheetWith(COVER_SHEET, { sourceFetch: done() })
  const running = sheetWith(idle, { aiGenerations: [{ kind: 'fill', startedAt }] })
  const entry = (sheet: SongSheet, changes: Partial<SheetEntry> = {}): SheetEntry => ({
    ...EMPTY_SHEET_ENTRY,
    view: { status: 'ready', sheet },
    ...changes
  })

  it('empieza cuando la llamada sale de verdad, no al pulsar', () => {
    const asking = entry(idle, { requestingAi: ['fill'] })
    expect(describeAiChanges(entry(idle), asking)).toEqual([])
    expect(describeAiChanges(asking, entry(running, { requestingAi: ['fill'] }))).toEqual([
      { kind: 'fill', status: 'started' }
    ])
  })

  it('termina con el resultado de la promesa, no con el evento que llega antes', () => {
    const before = entry(running, { requestingAi: ['fill'] })
    const event = entry(idle, { requestingAi: ['fill'] })
    expect(describeAiChanges(before, event)).toEqual([])
    expect(
      describeAiChanges(event, entry(idle, { aiResults: { fill: { status: 'done' } } }))
    ).toEqual([{ kind: 'fill', status: 'done' }])
    expect(
      describeAiChanges(
        event,
        entry(idle, { aiResults: { fill: { status: 'failed', error: null } } })
      )
    ).toEqual([{ kind: 'fill', status: 'failed', error: null }])
  })

  it('si esta ventana no la pidió, solo se sabe que ha terminado', () => {
    expect(describeAiChanges(entry(running), entry(idle))).toEqual([
      { kind: 'fill', status: 'ended' }
    ])
  })

  it('lo que llega de la IA no se anuncia también como datos de las fuentes', () => {
    const key = [sheetValue({ tonic: 'F', mode: 'major' })]
    expect(describeSheetChange(running, sheetWith(idle, { fields: { key } }))).toBeNull()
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

describe('readableTitle', () => {
  it('descodifica los códigos de URL y deja igual lo demás', () => {
    expect(readableTitle('Rock %27n%27 Roll Star')).toBe("Rock 'n' Roll Star")
    expect(readableTitle('Mediterr%C3%A1neo')).toBe('Mediterráneo')
    expect(readableTitle('100 % real')).toBe('100 % real')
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
