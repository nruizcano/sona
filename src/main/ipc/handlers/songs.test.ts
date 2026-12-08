import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DatabaseConnection } from '../../db/client'
import { createSongsRepository } from '../../db/repositories/songs'
import { arrangements, songs } from '../../db/schema'
import { openTestDatabase } from '../../db/testDatabase'
import { createMemoryApiCache } from '../../sources/cache'
import { SourceError, type SourceErrorCode } from '../../sources/errors'
import { createMusicBrainzClient, type MusicBrainzRecording } from '../../sources/musicbrainz'
import type { Sourced } from '../../sources/provenance'
import type { SongSourcesService } from '../../sources/service'
import {
  TEST_USER_AGENT,
  createFakeFetch,
  fixture,
  immediateLimiter,
  jsonResponse,
  route
} from '../../sources/testing'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createSongsHandlers } from './songs'

const NOW = new Date('2026-12-07T10:00:00.000Z')
const MISSING_ID = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
const strict = { validateOutput: true } as const

let connection: DatabaseConnection
beforeEach(() => {
  connection = openTestDatabase()
})
afterEach(() => {
  connection.close()
})

type Sources = Pick<SongSourcesService, 'searchRecordings'>

/** Fuentes que fallan si se usan: los tests que buscan pasan las suyas. */
const noSources: Sources = {
  searchRecordings: () => Promise.reject(new Error('búsqueda no prevista en el test'))
}

function handlers(sources: Sources = noSources) {
  const repository = createSongsRepository(connection.db, { now: () => NOW })
  return failingHandlers(createSongsHandlers({ repository, sources }))
}

const MBID = 'b1a9c0e9-d987-4042-ae91-78d6a3267d69'
const OTHER_MBID = '3a8c1e2f-0000-4000-8000-000000000001'

function recording(overrides: Partial<MusicBrainzRecording> = {}): Sourced<MusicBrainzRecording> {
  const value: MusicBrainzRecording = {
    mbid: MBID,
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    album: 'A Night at the Opera',
    year: 1975,
    durationMs: 354_000,
    disambiguation: null,
    score: 100,
    ...overrides
  }
  return {
    value,
    provenance: {
      sourceName: 'MusicBrainz',
      sourceUrl: `https://musicbrainz.org/recording/${value.mbid}`,
      fetchedAt: NOW.toISOString()
    }
  }
}

function fakeSources(results: Sourced<MusicBrainzRecording>[]) {
  return { searchRecordings: vi.fn<Sources['searchRecordings']>(() => Promise.resolve(results)) }
}

const RECORDING_INPUT = {
  mbid: MBID,
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: 'A Night at the Opera',
  year: 1975,
  durationMs: 354_000
}

describe('handlers de songs (SONA-24 y SONA-25)', () => {
  it('songs:createCover recorta los textos, guarda y devuelve la ficha mínima', async () => {
    const result = await dispatch(
      'songs:createCover',
      [{ title: '  Clair de lune ', artist: ' Claude Debussy' }],
      handlers(),
      strict
    )
    expect(result).toMatchObject({
      ok: true,
      value: { kind: 'cover', title: 'Clair de lune', artist: 'Claude Debussy', key: null }
    })
    expect(connection.db.select().from(songs).get()).toMatchObject({
      title: 'Clair de lune',
      titleNorm: 'clair de lune'
    })
  })

  it('songs:createOriginal guarda la composición y songs:get la devuelve', async () => {
    const all = handlers()
    const created = await dispatch(
      'songs:createOriginal',
      [
        {
          title: 'Vals',
          key: { tonic: 'F#', mode: 'minor' },
          timeSignature: { beats: 3, beatType: 4 },
          tempo: { bpm: 90 }
        }
      ],
      all,
      strict
    )
    if (!created.ok) throw new Error('songs:createOriginal ha fallado')
    expect(created.value).toMatchObject({
      kind: 'original',
      artist: null,
      key: { tonic: 'F#', mode: 'minor' },
      timeSignature: { beats: 3, beatType: 4 },
      tempo: { bpm: 90 }
    })
    const read = await dispatch('songs:get', [{ id: created.value.id }], all, strict)
    expect(read).toEqual({ ok: true, value: created.value })
  })

  it('songs:get devuelve NOT_FOUND si la canción no existe', async () => {
    const result = await dispatch('songs:get', [{ id: MISSING_ID }], handlers(), strict)
    expect(result).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'Canción no encontrada' }
    })
  })

  it.each([
    ['songs:createCover', { title: 'Mi canción secreta', artist: '   ' }],
    ['songs:createCover', { title: 'Mi canción secreta', artist: 'Band', mbid: 'x' }],
    [
      'songs:createOriginal',
      {
        title: 'Mi canción secreta',
        key: { tonic: 'G#', mode: 'major' },
        timeSignature: { beats: 4, beatType: 4 },
        tempo: { bpm: 90 }
      }
    ],
    [
      'songs:createOriginal',
      {
        title: 'Mi canción secreta',
        key: { tonic: 'C', mode: 'major' },
        timeSignature: { beats: 4, beatType: 4 },
        tempo: { bpm: 1000 }
      }
    ]
  ] as const)('%s rechaza %j sin guardar nada ni devolver los datos', async (channel, input) => {
    const result = await dispatch(channel, [input], handlers(), strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify(result)).not.toContain('secreta')
    expect(connection.db.select().from(songs).all()).toEqual([])
  })

  it('songs:get rechaza un id que no es un UUID', async () => {
    const result = await dispatch('songs:get', [{ id: '1; drop table songs' }], handlers(), strict)
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT', details: { issues: [{ path: 'id' }] } }
    })
    expect(JSON.stringify(result)).not.toContain('drop')
  })

  it('songs:list devuelve la librería vacía y luego las canciones con sus arreglos', async () => {
    const all = handlers()
    expect(await dispatch('songs:list', [], all, strict)).toEqual({
      ok: true,
      value: { songs: [] }
    })
    const created = await dispatch(
      'songs:createCover',
      [{ title: 'Clair de lune', artist: 'Claude Debussy' }],
      all,
      strict
    )
    if (!created.ok) throw new Error('songs:createCover ha fallado')
    const arrangementId = '20000000-0000-4000-8000-000000000001'
    connection.db
      .insert(arrangements)
      .values({
        id: arrangementId,
        songId: created.value.id,
        name: 'Sencillo',
        origin: 'imported',
        document: { schemaVersion: 1, measures: [] },
        schemaVersion: 1,
        updatedAt: '2026-12-08T00:00:00.000Z'
      })
      .run()
    expect(await dispatch('songs:list', [], all, strict)).toEqual({
      ok: true,
      value: {
        songs: [
          {
            id: created.value.id,
            kind: 'cover',
            title: 'Clair de lune',
            artist: 'Claude Debussy',
            key: null,
            arrangementCount: 1,
            lastEditedAt: '2026-12-08T00:00:00.000Z',
            arrangements: [
              {
                id: arrangementId,
                name: 'Sencillo',
                origin: 'imported',
                key: null,
                updatedAt: '2026-12-08T00:00:00.000Z'
              }
            ]
          }
        ]
      }
    })
  })

  it('songs:list rechaza cualquier argumento', async () => {
    const result = await dispatch('songs:list', [{ filter: 'secreto' }], handlers(), strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify(result)).not.toContain('secreto')
  })

  describe('songs:searchRecordings (SONA-28, H-020)', () => {
    it('busca por título y artista y devuelve los datos de cada grabación (CA1)', async () => {
      const sources = fakeSources([
        recording(),
        recording({
          mbid: OTHER_MBID,
          album: null,
          year: null,
          durationMs: null,
          disambiguation: 'live'
        })
      ])
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: ' Bohemian Rhapsody ', artist: 'Queen' }],
        handlers(sources),
        strict
      )
      expect(sources.searchRecordings).toHaveBeenCalledExactlyOnceWith({
        title: 'Bohemian Rhapsody',
        artist: 'Queen'
      })
      expect(result).toEqual({
        ok: true,
        value: {
          recordings: [
            { ...RECORDING_INPUT, disambiguation: null, existingSongId: null },
            {
              mbid: OTHER_MBID,
              title: 'Bohemian Rhapsody',
              artist: 'Queen',
              album: null,
              year: null,
              durationMs: null,
              disambiguation: 'live',
              existingSongId: null
            }
          ]
        }
      })
    })

    it('sin artista no lo envía; sin resultados devuelve una lista vacía (CA4)', async () => {
      const sources = fakeSources([])
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Nada' }],
        handlers(sources),
        strict
      )
      expect(sources.searchRecordings).toHaveBeenCalledExactlyOnceWith({ title: 'Nada' })
      expect(result).toEqual({ ok: true, value: { recordings: [] } })
    })

    it('marca las grabaciones que ya están en la librería con su id (CA3)', async () => {
      const all = handlers(fakeSources([recording(), recording({ mbid: OTHER_MBID })]))
      const created = await dispatch(
        'songs:createCoverFromRecording',
        [RECORDING_INPUT],
        all,
        strict
      )
      if (!created.ok) throw new Error('songs:createCoverFromRecording ha fallado')
      const result = await dispatch('songs:searchRecordings', [{ title: 'Bohemian' }], all, strict)
      if (!result.ok) throw new Error('songs:searchRecordings ha fallado')
      expect(
        result.value.recordings.map(({ mbid, existingSongId }) => [mbid, existingSongId])
      ).toEqual([
        [MBID, created.value.id],
        [OTHER_MBID, null]
      ])
    })

    it('descarta las grabaciones que no se podrían crear y limpia los datos opcionales no válidos', async () => {
      const sources = fakeSources([
        recording({ mbid: '10000000-0000-4000-8000-000000000001', artist: '' }),
        recording({ mbid: '10000000-0000-4000-8000-000000000002', title: 'x'.repeat(201) }),
        recording({ mbid: '10000000-0000-4000-8000-000000000003', title: 'Dos\nlíneas' }),
        recording({ mbid: 'NO-ES-UN-MBID' }),
        recording({
          mbid: '10000000-0000-4000-8000-000000000004',
          title: ' Con espacios ',
          album: 'x'.repeat(201),
          year: 75,
          durationMs: 100 * 60 * 60 * 1000,
          disambiguation: '   '
        }),
        // Repetida: se queda la primera.
        recording({ mbid: '10000000-0000-4000-8000-000000000004', title: 'Repetida' })
      ])
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Algo' }],
        handlers(sources),
        strict
      )
      expect(result).toEqual({
        ok: true,
        value: {
          recordings: [
            {
              mbid: '10000000-0000-4000-8000-000000000004',
              title: 'Con espacios',
              artist: 'Queen',
              album: null,
              year: null,
              durationMs: null,
              disambiguation: null,
              existingSongId: null
            }
          ]
        }
      })
    })

    it.each<[SourceErrorCode, string]>([
      ['NETWORK_ERROR', 'NETWORK_ERROR'],
      ['RATE_LIMITED', 'RATE_LIMITED'],
      ['SERVICE_UNAVAILABLE', 'SERVICE_UNAVAILABLE'],
      ['INVALID_RESPONSE', 'SERVICE_UNAVAILABLE'],
      ['NOT_FOUND', 'SERVICE_UNAVAILABLE']
    ])('un fallo %s de MusicBrainz se devuelve como %s, sin lo buscado', async (code, expected) => {
      const sources: Sources = {
        searchRecordings: () =>
          Promise.reject(new SourceError(code, 'MusicBrainz', 'Mi canción secreta'))
      }
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Mi canción secreta' }],
        handlers(sources),
        strict
      )
      expect(result).toEqual({
        ok: false,
        error: { code: expected, message: 'Fallo al buscar en MusicBrainz' }
      })
      expect(JSON.stringify(result)).not.toContain('secreta')
    })

    it('un error inesperado es INTERNAL', async () => {
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Algo' }],
        handlers(),
        strict
      )
      expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } })
    })

    it('rechaza una entrada no válida sin llamar a MusicBrainz', async () => {
      const sources = fakeSources([])
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Mi canción secreta', artist: '' }],
        handlers(sources),
        strict
      )
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
      expect(JSON.stringify(result)).not.toContain('secreta')
      expect(sources.searchRecordings).not.toHaveBeenCalled()
    })

    it('con el cliente real de MusicBrainz (respuesta grabada, sin red)', async () => {
      const fake = createFakeFetch([
        route('/ws/2/recording', () => jsonResponse(fixture('musicbrainz-recording-search.json')))
      ])
      const musicBrainz = createMusicBrainzClient({
        fetch: fake.fetch,
        userAgent: TEST_USER_AGENT,
        cache: createMemoryApiCache({ now: () => NOW }),
        now: () => NOW,
        limiter: immediateLimiter()
      })
      const result = await dispatch(
        'songs:searchRecordings',
        [{ title: 'Bohemian Rhapsody', artist: 'Queen' }],
        handlers(musicBrainz),
        strict
      )
      if (!result.ok) throw new Error('songs:searchRecordings ha fallado')
      expect(result.value.recordings).toHaveLength(3)
      expect(result.value.recordings[0]).toMatchObject({
        mbid: 'cc3e8691-321f-49af-98a1-d4a11f363e1d',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        year: 1991,
        durationMs: 145_800,
        disambiguation: 'live',
        existingSongId: null
      })
      // Una sola petición, con el User-Agent genérico de Sona.
      expect(fake.requests).toHaveLength(1)
      expect(fake.requests[0]?.headers.get('user-agent')).toBe(TEST_USER_AGENT)
    })
  })

  describe('songs:createCoverFromRecording (SONA-28, H-020)', () => {
    it('crea el cover con su MBID y devuelve la ficha mínima (CA2)', async () => {
      const all = handlers()
      const result = await dispatch(
        'songs:createCoverFromRecording',
        [RECORDING_INPUT],
        all,
        strict
      )
      expect(result).toMatchObject({
        ok: true,
        value: { kind: 'cover', title: 'Bohemian Rhapsody', artist: 'Queen', key: null }
      })
      expect(connection.db.select().from(songs).get()).toMatchObject({
        mbid: MBID,
        album: 'A Night at the Opera',
        year: 1975,
        durationMs: 354_000
      })
      if (!result.ok) return
      expect(await dispatch('songs:get', [{ id: result.value.id }], all, strict)).toEqual(result)
    })

    it('si el MBID ya está en la librería devuelve SONG_ALREADY_EXISTS con su id (CA3)', async () => {
      const all = handlers()
      const first = await dispatch('songs:createCoverFromRecording', [RECORDING_INPUT], all, strict)
      if (!first.ok) throw new Error('songs:createCoverFromRecording ha fallado')
      const second = await dispatch(
        'songs:createCoverFromRecording',
        [RECORDING_INPUT],
        all,
        strict
      )
      expect(second).toEqual({
        ok: false,
        error: {
          code: 'SONG_ALREADY_EXISTS',
          message: 'La canción ya está en la librería',
          details: { songId: first.value.id }
        }
      })
      expect(connection.db.select().from(songs).all()).toHaveLength(1)
    })

    it.each([
      { ...RECORDING_INPUT, mbid: 'secreta' },
      { ...RECORDING_INPUT, title: 'Mi canción secreta', year: 75 },
      { ...RECORDING_INPUT, title: 'Mi canción secreta', disambiguation: null },
      { title: 'Mi canción secreta', artist: 'Queen' }
    ])('rechaza %j sin guardar nada ni devolver los datos', async (input) => {
      const result = await dispatch('songs:createCoverFromRecording', [input], handlers(), strict)
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
      expect(JSON.stringify(result)).not.toContain('secreta')
      expect(connection.db.select().from(songs).all()).toEqual([])
    })
  })
})
