import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiGateway } from '../../ai/gateway'
import type { DatabaseConnection } from '../../db/client'
import { AppError } from '../errors'
import type { SongSheet } from '@shared/domain/songSheet'
import { createSongSheetRepository } from '../../db/repositories/songSheet'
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
import { createSongSheetService } from '../../songs/sheetService'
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

/** Fuentes de la ficha que fallan si se usan: los tests de la ficha pasan las suyas. */
const noFacts: Pick<SongSourcesService, 'fetchSongFacts'> = {
  fetchSongFacts: () => Promise.reject(new Error('consulta no prevista en el test'))
}

/** Coste de una ficha (doble del servicio del gasto). */
const getSongCost = () => Promise.resolve({ totalUsd: 0.12, totalEur: 0.11, calls: 2 })

function handlers(
  sources: Sources = noSources,
  facts: Pick<SongSourcesService, 'fetchSongFacts'> = noFacts,
  onSheetChanged: (sheet: SongSheet) => void = () => undefined,
  ai: AiGateway = { run: () => Promise.reject(new Error('IA no prevista en el test')) }
) {
  const repository = createSongsRepository(connection.db, { now: () => NOW })
  const sheet = createSongSheetService({
    repository: createSongSheetRepository(connection.db, { now: () => NOW }),
    sources: facts,
    onSheetChanged,
    getLocale: () => 'es',
    ai,
    getNoteNaming: () => 'solfege',
    now: () => NOW
  })
  return failingHandlers(
    createSongsHandlers({ repository, sources, sheet, spend: { getSongCost } })
  )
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

describe('handlers de la IA de la ficha (SONA-38)', () => {
  async function createByHand(all: ReturnType<typeof handlers>) {
    const song = await dispatch(
      'songs:createCover',
      [{ title: 'Yesterday', artist: 'The Beatles' }],
      all,
      strict
    )
    if (!song.ok) throw new Error('songs:createCover ha fallado')
    return song.value
  }
  async function createFromRecording(all: ReturnType<typeof handlers>) {
    const result = await dispatch('songs:createCoverFromRecording', [RECORDING_INPUT], all, strict)
    if (!result.ok) throw new Error('songs:createCoverFromRecording ha fallado')
    return result.value
  }

  it.each([
    ['songs:generateChords', 'song.chords'],
    ['songs:generateContext', 'song.context'],
    ['songs:fillWithAi', 'song.fill'],
    ['songs:findFactsWithAi', 'song.facts']
  ] as const)(
    '%s pide %s con la confirmación y conserva el error tipado de la pasarela',
    async (channel, feature) => {
      const details = { typicalUsd: 0.1, worstCaseUsd: 0.2, typicalEur: 0.09, worstCaseEur: 0.18 }
      const run = vi.fn(() =>
        Promise.reject(new AppError('CONFIRMATION_REQUIRED', 'cara', details))
      )
      const all = handlers(noSources, noFacts, () => undefined, { run })
      // Los datos que faltan solo se piden en un cover de la búsqueda (SONA-52).
      const { id: songId } =
        channel === 'songs:findFactsWithAi'
          ? await createFromRecording(all)
          : await createByHand(all)
      const result = await dispatch(channel, [{ songId, confirmedExpensive: false }], all, strict)
      expect(result).toMatchObject({ ok: false, error: { code: 'CONFIRMATION_REQUIRED', details } })
      expect(run).toHaveBeenCalledWith(
        expect.objectContaining({ feature, songId, confirmedExpensive: false })
      )
    }
  )

  it('songs:getAiCost devuelve el coste de la ficha', async () => {
    const result = await dispatch('songs:getAiCost', [{ id: MISSING_ID }], handlers(), strict)
    expect(result).toEqual({ ok: true, value: { totalUsd: 0.12, totalEur: 0.11, calls: 2 } })
  })
})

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

  it('songs:createOriginal guarda la composición y songs:getSheet la devuelve', async () => {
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
    const read = await dispatch('songs:getSheet', [{ id: created.value.id }], all, strict)
    expect(read).toMatchObject({
      ok: true,
      value: {
        song: { id: created.value.id, kind: 'original', title: 'Vals', artist: null },
        fields: {
          key: [{ value: { tonic: 'F#', mode: 'minor' }, provenance: { kind: 'user' } }],
          tempo: [{ value: { bpm: 90 }, isSelected: true }]
        },
        sourceFetch: { status: 'notApplicable' }
      }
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

  it('songs:getSheet rechaza un id que no es un UUID', async () => {
    const result = await dispatch(
      'songs:getSheet',
      [{ id: '1; drop table songs' }],
      handlers(),
      strict
    )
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
      // La oficial va antes que el directo que llega primero (SONA-51).
      expect(result.value.recordings[1]).toMatchObject({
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
      const read = await dispatch('songs:getSheet', [{ id: result.value.id }], all, strict)
      expect(read.ok && read.value.song).toMatchObject({ id: result.value.id, mbid: MBID })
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

describe('ficha de canción (SONA-35)', () => {
  const FETCHED_AT = '2026-12-07T09:59:00.000Z'
  const BPM_URL = 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L'

  /** Fuentes simuladas: GetSongBPM da una tonalidad; LRCLIB y Wikipedia fallan. */
  function fakeFacts(tonic = 'Bb') {
    return {
      fetchSongFacts: vi.fn<SongSourcesService['fetchSongFacts']>((_query, options) => {
        const values = [
          {
            field: 'key' as const,
            value: { tonic, mode: 'major' as const },
            provenance: {
              sourceName: 'GetSongBPM' as const,
              sourceUrl: BPM_URL,
              fetchedAt: FETCHED_AT
            },
            locale: null,
            citations: null
          }
        ]
        const failures = [
          { source: 'LRCLIB' as const, code: 'NOT_FOUND' as const },
          { source: 'Wikipedia' as const, code: 'NETWORK_ERROR' as const }
        ]
        options?.onSourceSettled?.({ source: 'GetSongBPM', values, failure: null })
        for (const failure of failures) {
          options?.onSourceSettled?.({ source: failure.source, values: [], failure })
        }
        return Promise.resolve({ values, failures })
      })
    }
  }

  async function createCover(all: ReturnType<typeof handlers>): Promise<string> {
    const created = await dispatch('songs:createCoverFromRecording', [RECORDING_INPUT], all, strict)
    if (!created.ok) throw new Error('no se ha creado')
    return created.value.id
  }

  it('songs:getSheet devuelve la ficha guardada, nunca consultada, sin red', async () => {
    const all = handlers()
    const id = await createCover(all)
    const result = await dispatch('songs:getSheet', [{ id }], all, strict)
    expect(result).toMatchObject({
      ok: true,
      value: {
        song: { id, album: 'A Night at the Opera', year: 1975, durationMs: 354_000, mbid: MBID },
        fields: { key: [], lyrics: [] },
        arrangements: [],
        sourceFetch: { status: 'never' }
      }
    })
  })

  it('songs:getSheet y songs:fetchSheetFacts devuelven NOT_FOUND si la canción no existe', async () => {
    const all = handlers()
    for (const channel of ['songs:getSheet', 'songs:fetchSheetFacts'] as const) {
      expect(await dispatch(channel, [{ id: MISSING_ID }], all, strict)).toEqual({
        ok: false,
        error: { code: 'NOT_FOUND', message: 'Canción no encontrada' }
      })
    }
  })

  it('songs:fetchSheetFacts guarda los valores con su procedencia, los fallos por fuente y avisa', async () => {
    const events: SongSheet[] = []
    const facts = fakeFacts()
    const all = handlers(noSources, facts, (sheet) => events.push(sheet))
    const id = await createCover(all)

    const result = await dispatch('songs:fetchSheetFacts', [{ id }], all, strict)
    if (!result.ok) throw new Error('songs:fetchSheetFacts ha fallado')
    expect(facts.fetchSongFacts).toHaveBeenCalledWith(
      {
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        album: 'A Night at the Opera',
        durationMs: 354_000
      },
      expect.anything()
    )
    expect(result.value.fields.key).toEqual([
      expect.objectContaining({
        value: { tonic: 'Bb', mode: 'major' },
        provenance: { kind: 'source', sourceName: 'GetSongBPM', sourceUrl: BPM_URL },
        isSelected: true,
        obtainedAt: FETCHED_AT
      })
    ])
    expect(result.value.sourceFetch).toEqual({
      status: 'done',
      completedAt: NOW.toISOString(),
      failures: [
        { source: 'LRCLIB', code: 'NOT_FOUND', retryAfterMs: null },
        { source: 'Wikipedia', code: 'NETWORK_ERROR', retryAfterMs: null }
      ]
    })
    expect(events.at(-1)).toEqual(result.value)
    // La librería ve la tonalidad elegida.
    const library = await dispatch('songs:list', [], all, strict)
    expect(library.ok && library.value.songs[0]?.key).toEqual({ tonic: 'Bb', mode: 'major' })
  })

  it('songs:selectFieldValue elige otra tonalidad cuando las fuentes no coinciden (H-031 CA2)', async () => {
    const all = handlers(noSources, fakeFacts('Bb'))
    const id = await createCover(all)
    await dispatch('songs:fetchSheetFacts', [{ id }], all, strict)
    // Otra fuente da otra tonalidad: ambas guardadas, una elegida.
    const other = handlers(noSources, {
      fetchSongFacts: (_query, options) => {
        const values = [
          {
            field: 'key' as const,
            value: { tonic: 'Eb', mode: 'major' as const },
            provenance: {
              sourceName: 'MusicBrainz' as const,
              sourceUrl: `https://musicbrainz.org/recording/${MBID}`,
              fetchedAt: FETCHED_AT
            },
            locale: null,
            citations: null
          }
        ]
        options?.onSourceSettled?.({ source: 'MusicBrainz', values, failure: null })
        return Promise.resolve({ values, failures: [] })
      }
    })
    const fetched = await dispatch('songs:fetchSheetFacts', [{ id }], other, strict)
    if (!fetched.ok) throw new Error('songs:fetchSheetFacts ha fallado')
    const keys = fetched.value.fields.key
    expect(keys.map((v) => [v.value.tonic, v.isSelected])).toEqual([
      ['Bb', true],
      ['Eb', false]
    ])

    const valueId = keys[1]?.id ?? ''
    const selected = await dispatch(
      'songs:selectFieldValue',
      [{ songId: id, valueId }],
      all,
      strict
    )
    expect(
      selected.ok && selected.value.fields.key.map((v) => [v.value.tonic, v.isSelected])
    ).toEqual([
      ['Eb', true],
      ['Bb', false]
    ])
    expect(connection.db.select().from(songs).get()).toMatchObject({ keyTonic: 'Eb' })

    expect(
      await dispatch('songs:selectFieldValue', [{ songId: id, valueId: MISSING_ID }], all, strict)
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Valor no encontrado' } })
  })

  it('rechaza entradas no válidas sin llamar a las fuentes', async () => {
    const facts = fakeFacts()
    const all = handlers(noSources, facts)
    for (const [channel, input] of [
      ['songs:getSheet', { id: 'abc' }],
      ['songs:fetchSheetFacts', { id: MISSING_ID, refresh: true }],
      ['songs:selectFieldValue', { songId: MISSING_ID }]
    ] as const) {
      const result = await dispatch(channel, [input], all, strict)
      expect(result.ok === false && result.error.code).toBe('INVALID_INPUT')
    }
    expect(facts.fetchSongFacts).not.toHaveBeenCalled()
  })
})

describe('corregir la ficha (SONA-36, H-032)', () => {
  async function setup() {
    const events: SongSheet[] = []
    const all = handlers(noSources, noFacts, (sheet) => events.push(sheet))
    const created = await dispatch('songs:createCoverFromRecording', [RECORDING_INPUT], all, strict)
    if (!created.ok) throw new Error('no se ha creado')
    return { all, events, id: created.value.id }
  }

  it('songs:editFieldValue guarda «Editado por mí», lo elige, actualiza la librería y avisa', async () => {
    const { all, events, id } = await setup()
    const result = await dispatch(
      'songs:editFieldValue',
      [{ songId: id, field: 'key', value: { tonic: 'Bb', mode: 'major' } }],
      all,
      strict
    )
    if (!result.ok) throw new Error('songs:editFieldValue ha fallado')
    expect(result.value.fields.key).toEqual([
      expect.objectContaining({
        value: { tonic: 'Bb', mode: 'major' },
        provenance: { kind: 'user' },
        isSelected: true,
        verifiedAt: null
      })
    ])
    expect(result.value.song.updatedAt).toBe(NOW.toISOString())
    expect(events).toEqual([result.value])
    const library = await dispatch('songs:list', [], all, strict)
    expect(library.ok && library.value.songs[0]?.key).toEqual({ tonic: 'Bb', mode: 'major' })

    // Editar otra vez: sigue habiendo un solo valor de la autora.
    const again = await dispatch(
      'songs:editFieldValue',
      [{ songId: id, field: 'key', value: { tonic: 'C', mode: 'minor' } }],
      all,
      strict
    )
    expect(again.ok && again.value.fields.key.map((v) => v.value)).toEqual([
      { tonic: 'C', mode: 'minor' }
    ])
    expect(events).toHaveLength(2)
  })

  it('songs:editFieldValue rechaza datos desconocidos y valores que no son del dato, sin guardar', async () => {
    const { all, events, id } = await setup()
    for (const [input, path] of [
      [{ songId: id, field: 'mood', value: { bpm: 70 } }, 'field'],
      [{ songId: id, field: 'structure', value: { text: 'secreta' } }, 'field'],
      [{ songId: id, field: 'chords', value: { text: 'secreta' } }, 'value'],
      [{ songId: id, field: 'lyrics', value: { text: 'secreta' } }, 'value'],
      [{ songId: id, field: 'lyrics', value: { instrumental: false, text: '\n ' } }, 'value'],
      [{ songId: id, field: 'lyrics', value: { instrumental: true, text: 'secreta' } }, 'value'],
      [{ songId: id, field: 'tempo', value: { tonic: 'C', mode: 'major' } }, 'value'],
      [{ songId: id, field: 'tempo', value: { bpm: 1000 } }, 'value'],
      [{ songId: id, field: 'key', value: { tonic: 'G#', mode: 'major' } }, 'value'],
      [{ songId: id, field: 'context.about', value: { text: '  ' } }, 'value']
    ] as const) {
      const result = await dispatch('songs:editFieldValue', [input], all, strict)
      expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
      expect(
        result.ok === false &&
          result.error.code === 'INVALID_INPUT' &&
          // El problema va en `field` o dentro de `value` (p. ej. `value.bpm`).
          result.error.details.issues.some(
            (issue) => issue.path === path || issue.path.startsWith(`${path}.`)
          )
      ).toBe(true)
      expect(JSON.stringify(result)).not.toContain('secreta')
    }
    const sheet = await dispatch('songs:getSheet', [{ id }], all, strict)
    expect(sheet.ok && sheet.value.fields).toMatchObject({
      key: [],
      tempo: [],
      lyrics: [],
      'context.about': []
    })
    expect(events).toEqual([])
  })

  it('songs:editFieldValue guarda la letra pegada (SONA-37): CRLF a LF, tabuladores a espacios, recortada y sin idioma', async () => {
    const { all, events, id } = await setup()
    const result = await dispatch(
      'songs:editFieldValue',
      [
        {
          songId: id,
          field: 'lyrics',
          value: {
            instrumental: false,
            text: '\r\n  Primera línea\r\nSegunda\tparte\rTercera\t\r\n\r\n'
          }
        }
      ],
      all,
      strict
    )
    if (!result.ok) throw new Error('songs:editFieldValue ha fallado')
    expect(result.value.fields.lyrics).toEqual([
      expect.objectContaining({
        value: {
          plain: 'Primera línea\nSegunda parte\nTercera',
          synced: null,
          instrumental: false
        },
        provenance: { kind: 'user' },
        locale: null,
        isSelected: true
      })
    ])
    expect(events).toEqual([result.value])

    const instrumental = await dispatch(
      'songs:editFieldValue',
      [{ songId: id, field: 'lyrics', value: { instrumental: true } }],
      all,
      strict
    )
    expect(instrumental.ok && instrumental.value.fields.lyrics.map((v) => v.value)).toEqual([
      { plain: null, synced: null, instrumental: true }
    ])

    const removed = await dispatch(
      'songs:removeFieldEdit',
      [{ songId: id, field: 'lyrics' }],
      all,
      strict
    )
    expect(removed.ok && removed.value.fields.lyrics).toEqual([])
    expect(events).toHaveLength(3)
  })

  it('songs:editFieldValue y songs:removeFieldEdit devuelven NOT_FOUND si la canción no existe', async () => {
    const { all } = await setup()
    expect(
      await dispatch(
        'songs:editFieldValue',
        [{ songId: MISSING_ID, field: 'tempo', value: { bpm: 70 } }],
        all,
        strict
      )
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Canción no encontrada' } })
    expect(
      await dispatch('songs:removeFieldEdit', [{ songId: MISSING_ID, field: 'tempo' }], all, strict)
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Canción no encontrada' } })
  })

  it('songs:removeFieldEdit quita la edición y el dato queda vacío si no hay más valores', async () => {
    const { all, events, id } = await setup()
    await dispatch(
      'songs:editFieldValue',
      [{ songId: id, field: 'tempo', value: { bpm: 70 } }],
      all,
      strict
    )
    const result = await dispatch(
      'songs:removeFieldEdit',
      [{ songId: id, field: 'tempo' }],
      all,
      strict
    )
    expect(result.ok && result.value.fields.tempo).toEqual([])
    expect(events).toHaveLength(2)
    expect(connection.db.select().from(songs).get()?.tempoBpm).toBeNull()
  })

  it('songs:setFieldValueVerified verifica sin cambiar; rechaza los valores de la autora', async () => {
    const events: SongSheet[] = []
    const all = handlers(noSources, noFacts, (sheet) => events.push(sheet))
    const created = await dispatch(
      'songs:createOriginal',
      [
        {
          title: 'Nana',
          key: { tonic: 'Eb', mode: 'major' },
          timeSignature: { beats: 6, beatType: 8 },
          tempo: { bpm: 72 }
        }
      ],
      all,
      strict
    )
    if (!created.ok) throw new Error('no se ha creado')
    const id = created.value.id
    const sheet = await dispatch('songs:getSheet', [{ id }], all, strict)
    const valueId = (sheet.ok && sheet.value.fields.tempo[0]?.id) || ''
    expect(
      await dispatch(
        'songs:setFieldValueVerified',
        [{ songId: id, valueId, verified: true }],
        all,
        strict
      )
    ).toEqual({
      ok: false,
      error: {
        code: 'INVALID_INPUT',
        message: 'Un valor de la autora no se verifica',
        details: { issues: [{ path: 'valueId', code: 'user_value' }] }
      }
    })
    expect(
      await dispatch(
        'songs:setFieldValueVerified',
        [{ songId: id, valueId: MISSING_ID, verified: true }],
        all,
        strict
      )
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Valor no encontrado' } })
    expect(events).toEqual([])
  })

  it('songs:setFieldValueVerified marca un valor de una fuente como verificado y avisa (CA3)', async () => {
    const events: SongSheet[] = []
    const facts = {
      fetchSongFacts: vi.fn<SongSourcesService['fetchSongFacts']>((_query, options) => {
        const values = [
          {
            field: 'tempo' as const,
            value: { bpm: 144 },
            provenance: {
              sourceName: 'GetSongBPM' as const,
              sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L',
              fetchedAt: '2026-12-07T09:59:00.000Z'
            },
            locale: null,
            citations: null
          }
        ]
        options?.onSourceSettled?.({ source: 'GetSongBPM', values, failure: null })
        return Promise.resolve({ values, failures: [] })
      })
    }
    const all = handlers(noSources, facts, (sheet) => events.push(sheet))
    const created = await dispatch('songs:createCoverFromRecording', [RECORDING_INPUT], all, strict)
    if (!created.ok) throw new Error('no se ha creado')
    const id = created.value.id
    const fetched = await dispatch('songs:fetchSheetFacts', [{ id }], all, strict)
    const tempo = fetched.ok ? fetched.value.fields.tempo[0] : undefined
    events.length = 0

    const result = await dispatch(
      'songs:setFieldValueVerified',
      [{ songId: id, valueId: tempo?.id ?? '', verified: true }],
      all,
      strict
    )
    expect(result.ok && result.value.fields.tempo).toEqual([
      { ...tempo, verifiedAt: NOW.toISOString() }
    ])
    expect(events).toHaveLength(1)

    // Volver a consultar (mismo valor) conserva la verificación.
    const refetched = await dispatch('songs:fetchSheetFacts', [{ id }], all, strict)
    expect(refetched.ok && refetched.value.fields.tempo[0]?.verifiedAt).toBe(NOW.toISOString())
  })

  it('songs:delete borra la canción; si no existe, NOT_FOUND (SONA-50)', async () => {
    const { all, id } = await setup()
    expect(await dispatch('songs:delete', [{ id }], all, strict)).toEqual({ ok: true, value: null })
    const missing = { ok: false, error: { code: 'NOT_FOUND', message: 'Canción no encontrada' } }
    expect(await dispatch('songs:getSheet', [{ id }], all, strict)).toEqual(missing)
    expect(await dispatch('songs:delete', [{ id }], all, strict)).toEqual(missing)
  })

  it('songs:updateHeader corrige la cabecera; artista que no encaja → INVALID_INPUT en artist', async () => {
    const { all, events, id } = await setup()
    const result = await dispatch(
      'songs:updateHeader',
      [{ id, title: '  Bohemian Rhapsody ', artist: 'Queen ', album: null, year: 1976 }],
      all,
      strict
    )
    expect(result.ok && result.value.song).toMatchObject({
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: null,
      year: 1976,
      mbid: MBID,
      durationMs: 354_000
    })
    expect(events).toHaveLength(1)

    const mismatch = await dispatch(
      'songs:updateHeader',
      [{ id, title: 'Mi canción secreta', artist: null, album: null, year: null }],
      all,
      strict
    )
    expect(mismatch).toEqual({
      ok: false,
      error: {
        code: 'INVALID_INPUT',
        message: 'El artista no encaja con el tipo de canción',
        details: { issues: [{ path: 'artist', code: 'artist_kind_mismatch' }] }
      }
    })
    const invalid = await dispatch(
      'songs:updateHeader',
      [{ id, title: 'Mi canción secreta', artist: 'Queen', album: '', year: null }],
      all,
      strict
    )
    expect(invalid).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify([mismatch, invalid])).not.toContain('secreta')
    expect(
      await dispatch(
        'songs:updateHeader',
        [{ id: MISSING_ID, title: 'X', artist: 'Y', album: null, year: null }],
        all,
        strict
      )
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND', message: 'Canción no encontrada' } })
    expect(connection.db.select().from(songs).get()?.title).toBe('Bohemian Rhapsody')
    expect(events).toHaveLength(1)
  })
})
