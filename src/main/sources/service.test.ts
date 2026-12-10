import { eq } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseConnection } from '../db/client'
import { createSongsRepository } from '../db/repositories/songs'
import { apiCache, songFieldValues } from '../db/schema'
import { openTestDatabase } from '../db/testDatabase'
import { createMemoryApiCache } from './cache'
import {
  EXTERNAL_SOURCE_NAMES as SHARED_SOURCE_NAMES,
  SOURCE_FAILURE_CODES
} from '@shared/domain/songSheet'
import { SOURCE_ERROR_CODES, SourceError } from './errors'
import { EXTERNAL_SOURCE_NAMES } from './provenance'
import type { GetSongBpmClient } from './getSongBpm'
import type { LrclibClient } from './lrclib'
import type { MusicBrainzClient } from './musicbrainz'
import {
  createSongSources,
  createSongSourcesService,
  toSongFieldValueInsert,
  type SongSourcesServiceDeps
} from './service'
import { createFakeFetch, fixture, jsonResponse, type Route } from './testing'
import type { WikipediaClient } from './wikipedia'

const FETCHED_AT = '2026-12-07T10:00:00.000Z'

const getSongBpm: GetSongBpmClient = {
  findSong: () =>
    Promise.resolve({
      value: {
        songId: 'o2r0L',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        key: { tonic: 'Bb', mode: 'major' },
        tempo: { bpm: 72 },
        timeSignature: null
      },
      provenance: {
        sourceName: 'GetSongBPM',
        sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L',
        fetchedAt: FETCHED_AT
      }
    })
}

const lrclib: LrclibClient = {
  getLyrics: () =>
    Promise.resolve({
      value: { plain: 'Letra', synced: null, instrumental: false },
      provenance: {
        sourceName: 'LRCLIB',
        sourceUrl: 'https://lrclib.net/api/get/1',
        fetchedAt: FETCHED_AT
      }
    })
}

const wikipedia: WikipediaClient = {
  getSongContext: ({ locale }) =>
    Promise.resolve({
      value: {
        text: 'Resumen.',
        articleTitle: 'Bohemian Rhapsody',
        description: null,
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
      },
      provenance: {
        sourceName: 'Wikipedia',
        sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody',
        fetchedAt: FETCHED_AT
      },
      locale
    })
}

const musicBrainz: MusicBrainzClient = { searchRecordings: () => Promise.resolve([]) }

function service(overrides: Partial<SongSourcesServiceDeps> = {}) {
  return createSongSourcesService({
    musicBrainz,
    getSongBpm,
    lrclib,
    wikipedia,
    getLocale: () => 'es',
    ...overrides
  })
}

const query = { title: 'Bohemian Rhapsody', artist: 'Queen' }

describe('createSongSourcesService.fetchSongFacts', () => {
  it('combina las fuentes: cada valor con su campo, procedencia, idioma y cita', async () => {
    const result = await service().fetchSongFacts(query)
    expect(result.failures).toEqual([])
    expect(result.values.map((value) => [value.field, value.provenance.sourceName])).toEqual([
      ['key', 'GetSongBPM'],
      ['tempo', 'GetSongBPM'],
      ['lyrics', 'LRCLIB'],
      ['context.about', 'Wikipedia']
    ])
    const context = result.values.find((value) => value.field === 'context.about')
    expect(context).toMatchObject({
      locale: 'es',
      citations: [
        { url: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody', title: 'Bohemian Rhapsody' }
      ]
    })
    for (const value of result.values) {
      expect(value.provenance.fetchedAt).toBe(FETCHED_AT)
      if (value.field !== 'context.about') expect(value.locale).toBeNull()
    }
  })

  it('una fuente que falla no bloquea a las demás (resultado parcial)', async () => {
    const result = await service({
      getSongBpm: {
        findSong: () => Promise.reject(new SourceError('NO_API_KEY', 'GetSongBPM', 'Sin clave'))
      },
      wikipedia: {
        getSongContext: () =>
          Promise.reject(
            new SourceError('RATE_LIMITED', 'Wikipedia', 'Límite', { retryAfterMs: 5000 })
          )
      }
    }).fetchSongFacts(query)
    expect(result.values.map((value) => value.field)).toEqual(['lyrics'])
    expect(result.failures).toEqual([
      { source: 'GetSongBPM', code: 'NO_API_KEY' },
      { source: 'Wikipedia', code: 'RATE_LIMITED', retryAfterMs: 5000 }
    ])
  })

  it('un error inesperado de un cliente se informa como INVALID_RESPONSE, sin su mensaje', async () => {
    const result = await service({
      lrclib: { getLyrics: () => Promise.reject(new Error('detalle interno con datos')) }
    }).fetchSongFacts(query)
    expect(result.failures).toEqual([{ source: 'LRCLIB', code: 'INVALID_RESPONSE' }])
    expect(JSON.stringify(result)).not.toContain('detalle interno')
  })

  it('pide Wikipedia en el idioma efectivo de main', async () => {
    const result = await service({ getLocale: () => 'en-GB' }).fetchSongFacts(query)
    expect(result.values.find((value) => value.field === 'context.about')?.locale).toBe('en-GB')
  })
})

describe('fetchSongFacts: carga progresiva (SONA-35)', () => {
  it('avisa de cada fuente en cuanto responde, sin esperar a las demás', async () => {
    let releaseBpm: (value: Awaited<ReturnType<GetSongBpmClient['findSong']>>) => void = () =>
      undefined
    const slowBpm = new Promise<Awaited<ReturnType<GetSongBpmClient['findSong']>>>((resolve) => {
      releaseBpm = resolve
    })
    const settled: string[] = []
    const pending = service({
      getSongBpm: { findSong: () => slowBpm },
      wikipedia: {
        getSongContext: () =>
          Promise.reject(new SourceError('NETWORK_ERROR', 'Wikipedia', 'Sin conexión'))
      }
    }).fetchSongFacts(query, {
      onSourceSettled: ({ source, values, failure }) => {
        settled.push(`${source}:${values.length}:${failure?.code ?? 'ok'}`)
      }
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    // GetSongBPM sigue sin responder, pero LRCLIB y Wikipedia ya han avisado.
    expect(settled.sort()).toEqual(['LRCLIB:1:ok', 'Wikipedia:0:NETWORK_ERROR'])
    releaseBpm(await getSongBpm.findSong({ title: 'x', artist: 'y' }))
    const result = await pending
    expect(settled).toContain('GetSongBPM:2:ok')
    // El resultado conserva el orden fijo de las fuentes.
    expect(result.values.map((value) => value.field)).toEqual(['key', 'tempo', 'lyrics'])
    expect(result.failures).toEqual([{ source: 'Wikipedia', code: 'NETWORK_ERROR' }])
  })

  it('si el aviso lanza (p. ej. la BD), fetchSongFacts termina con ese error', async () => {
    await expect(
      service().fetchSongFacts(query, {
        onSourceSettled: () => {
          throw new Error('SQLITE_FULL')
        }
      })
    ).rejects.toThrow('SQLITE_FULL')
  })

  it('las fuentes y los códigos de fallo coinciden con los de la ficha compartida', () => {
    expect([...EXTERNAL_SOURCE_NAMES]).toEqual([...SHARED_SOURCE_NAMES])
    expect([...SOURCE_ERROR_CODES]).toEqual([...SOURCE_FAILURE_CODES])
  })
})

describe('toSongFieldValueInsert (song_field_values)', () => {
  let connection: DatabaseConnection

  beforeEach(() => {
    connection = openTestDatabase()
  })
  afterEach(() => {
    connection.close()
  })

  it('los valores se guardan tal cual con su procedencia', async () => {
    const song = createSongsRepository(connection.db).createCover(query)
    const { values } = await service().fetchSongFacts(query)
    for (const value of values) {
      connection.db.insert(songFieldValues).values(toSongFieldValueInsert(song.id, value)).run()
    }
    const rows = connection.db
      .select()
      .from(songFieldValues)
      .where(eq(songFieldValues.songId, song.id))
      .all()
    expect(rows).toHaveLength(4)
    const key = rows.find((row) => row.field === 'key')
    expect(key).toMatchObject({
      value: { tonic: 'Bb', mode: 'major' },
      provenanceKind: 'source',
      sourceName: 'GetSongBPM',
      sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L',
      fetchedAt: FETCHED_AT,
      isSelected: false,
      locale: null
    })
    const context = rows.find((row) => row.field === 'context.about')
    expect(context).toMatchObject({
      sourceName: 'Wikipedia',
      locale: 'es',
      citations: [
        { url: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody', title: 'Bohemian Rhapsody' }
      ],
      value: { license: 'CC BY-SA 4.0' }
    })
  })
})

describe('createSongSources (montaje)', () => {
  let connection: DatabaseConnection

  beforeEach(() => {
    connection = openTestDatabase()
  })
  afterEach(() => {
    connection.close()
  })

  it('usa el User-Agent con la versión de la app, la caché en api_cache y la clave del almacén', async () => {
    const routes: Route[] = [
      (url) =>
        url.hostname === 'api.getsong.co' && url.pathname === '/search/'
          ? jsonResponse(fixture('getsongbpm-search.json'))
          : undefined,
      (url) =>
        url.hostname === 'api.getsong.co' && url.pathname === '/song/'
          ? jsonResponse(fixture('getsongbpm-song.json'))
          : undefined,
      (url) =>
        url.hostname === 'lrclib.net' ? jsonResponse(fixture('lrclib-get.json')) : undefined,
      (url) =>
        url.hostname === 'es.wikipedia.org' && url.pathname.startsWith('/w/rest.php')
          ? jsonResponse(fixture('wikipedia-es-search.json'))
          : undefined,
      (url) =>
        url.hostname === 'es.wikipedia.org'
          ? jsonResponse(fixture('wikipedia-es-summary.json'))
          : undefined
    ]
    const fake = createFakeFetch(routes)
    const sources = createSongSources({
      db: connection.db,
      appVersion: '9.8.7',
      secrets: { getSecret: () => Promise.resolve('clave-de-prueba-XYZ') },
      getLocale: () => 'es',
      fetch: fake.fetch
    })
    const result = await sources.fetchSongFacts(query)
    expect(result.failures).toEqual([])
    // Tonalidad, tempo y compás (GetSongBPM), letra (LRCLIB) y contexto (Wikipedia).
    expect(result.values).toHaveLength(5)
    for (const request of fake.requests) {
      expect(request.headers.get('user-agent')).toBe(
        'Sona/9.8.7 (https://github.com/nruizcano/sona)'
      )
    }
    const cached = connection.db.select().from(apiCache).all()
    expect(cached.map((row) => row.provider).sort()).toEqual([
      'GetSongBPM',
      'GetSongBPM',
      'LRCLIB',
      'Wikipedia',
      'Wikipedia'
    ])
    expect(JSON.stringify(cached)).not.toContain('clave-de-prueba-XYZ')
  })

  it('caché en memoria inyectable (sin BD de verdad para los clientes)', () => {
    const sources = createSongSources({
      db: connection.db,
      appVersion: '1.0.0',
      secrets: { getSecret: () => Promise.resolve(undefined) },
      getLocale: () => 'es',
      fetch: createFakeFetch([]).fetch,
      cache: createMemoryApiCache()
    })
    expect(sources).toHaveProperty('fetchSongFacts')
  })
})
