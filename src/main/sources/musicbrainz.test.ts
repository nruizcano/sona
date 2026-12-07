import { describe, expect, it } from 'vitest'
import { createMemoryApiCache } from './cache'
import {
  buildRecordingQuery,
  createMusicBrainzClient,
  escapeLucenePhrase,
  type MusicBrainzClientDeps
} from './musicbrainz'
import { createRateLimiter } from './rateLimiter'
import {
  TEST_USER_AGENT,
  createFakeFetch,
  createVirtualClock,
  fixture,
  immediateLimiter,
  jsonResponse,
  route,
  type Route
} from './testing'

const searchFixture = fixture('musicbrainz-recording-search.json')

function setup(
  routes: Route[] = [route('/ws/2/recording', () => jsonResponse(searchFixture))],
  deps: Partial<MusicBrainzClientDeps> = {}
) {
  const clock = createVirtualClock()
  const fake = createFakeFetch(routes, clock.now)
  const cache = createMemoryApiCache({ now: clock.date })
  const client = createMusicBrainzClient({
    fetch: fake.fetch,
    userAgent: TEST_USER_AGENT,
    cache,
    now: clock.date,
    limiter: immediateLimiter(),
    ...deps
  })
  return { client, cache, clock, ...fake }
}

describe('buildRecordingQuery', () => {
  it('busca por grabación y artista con frases de Lucene', () => {
    expect(buildRecordingQuery(' Bohemian Rhapsody ', 'Queen')).toBe(
      'recording:"Bohemian Rhapsody" AND artist:"Queen"'
    )
    expect(buildRecordingQuery('Yesterday')).toBe('recording:"Yesterday"')
    expect(buildRecordingQuery('Yesterday', '  ')).toBe('recording:"Yesterday"')
  })

  it('escapa comillas y barras invertidas', () => {
    expect(escapeLucenePhrase('Say "Hi" \\o/')).toBe('Say \\"Hi\\" \\\\o/')
  })
})

describe('createMusicBrainzClient', () => {
  it('pide la búsqueda en JSON con el User-Agent de Sona', async () => {
    const { client, requests } = setup()
    await client.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen', limit: 3 })
    expect(requests).toHaveLength(1)
    const request = requests[0]
    expect(request?.url.href.split('?')[0]).toBe('https://musicbrainz.org/ws/2/recording')
    expect(request?.url.searchParams.get('query')).toBe(
      'recording:"Bohemian Rhapsody" AND artist:"Queen"'
    )
    expect(request?.url.searchParams.get('fmt')).toBe('json')
    expect(request?.url.searchParams.get('limit')).toBe('3')
    expect(request?.headers.get('user-agent')).toBe(TEST_USER_AGENT)
  })

  it('devuelve título, artista, álbum, año, duración y MBID con su procedencia', async () => {
    const { client, clock } = setup()
    const results = await client.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    expect(results).toHaveLength(3)
    expect(results[0]).toEqual({
      value: {
        mbid: 'cc3e8691-321f-49af-98a1-d4a11f363e1d',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        album: 'Merry Christmas',
        year: 1991,
        durationMs: 145800,
        disambiguation: 'live',
        score: 100
      },
      provenance: {
        sourceName: 'MusicBrainz',
        sourceUrl: 'https://musicbrainz.org/recording/cc3e8691-321f-49af-98a1-d4a11f363e1d',
        fetchedAt: clock.date().toISOString()
      }
    })
    // Sin fecha de primera publicación ni aclaración.
    expect(results[2]?.value).toMatchObject({
      album: 'Golden Ballads',
      year: null,
      disambiguation: null
    })
  })

  it('elige el álbum oficial de estudio antes que un recopilatorio o un directo', async () => {
    const response = {
      recordings: [
        {
          id: '43e7dfa7-6c41-4693-9e51-804998836597',
          score: 100,
          title: 'Bohemian Rhapsody',
          'artist-credit': [
            { name: 'Queen', joinphrase: ' & ' },
            { name: 'Orquesta', joinphrase: '' }
          ],
          'first-release-date': '1975-10-31',
          releases: [
            {
              id: '00000000-0000-0000-0000-000000000001',
              title: 'Live Killers',
              status: 'Official',
              date: '1979',
              'release-group': { 'primary-type': 'Album', 'secondary-types': ['Live'] }
            },
            {
              id: '00000000-0000-0000-0000-000000000002',
              title: 'Bootleg',
              status: 'Bootleg',
              date: '1970',
              'release-group': { 'primary-type': 'Album' }
            },
            {
              id: '00000000-0000-0000-0000-000000000003',
              title: 'A Night at the Opera',
              status: 'Official',
              date: '1975-11-21',
              'release-group': { 'primary-type': 'Album', 'secondary-types': [] }
            }
          ]
        }
      ]
    }
    const { client } = setup([route('/ws/2/recording', () => jsonResponse(response))])
    const [result] = await client.searchRecordings({ title: 'Bohemian Rhapsody' })
    expect(result?.value).toMatchObject({
      album: 'A Night at the Opera',
      year: 1975,
      artist: 'Queen & Orquesta',
      durationMs: null
    })
  })

  it('sin resultados devuelve una lista vacía', async () => {
    const { client } = setup([
      route('/ws/2/recording', () =>
        jsonResponse({ created: 'x', count: 0, offset: 0, recordings: [] })
      )
    ])
    await expect(client.searchRecordings({ title: 'zzz' })).resolves.toEqual([])
  })

  it('caché: la misma búsqueda (con otras mayúsculas) no vuelve a la red y conserva la fecha', async () => {
    const { client, requests, clock } = setup()
    const first = await client.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    clock.advance(24 * 60 * 60 * 1000)
    const second = await client.searchRecordings({ title: 'bohemian  rhapsody', artist: 'QUEEN' })
    expect(requests).toHaveLength(1)
    expect(second).toEqual(first)
  })

  it('caché caducada (30 días): vuelve a pedir', async () => {
    const { client, requests, clock } = setup()
    await client.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    clock.advance(30 * 24 * 60 * 60 * 1000)
    const again = await client.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    expect(requests).toHaveLength(2)
    expect(again[0]?.provenance.fetchedAt).toBe(clock.date().toISOString())
  })

  it('HTTP 503 (límite por IP de MusicBrainz) → RATE_LIMITED', async () => {
    const { client } = setup([route('/ws/2/recording', () => jsonResponse({ error: 'rate' }, 503))])
    await expect(client.searchRecordings({ title: 'x' })).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      source: 'MusicBrainz'
    })
  })

  it('respuesta con otra forma → INVALID_RESPONSE', async () => {
    const { client } = setup([
      route('/ws/2/recording', () =>
        jsonResponse({ recordings: [{ id: 'no-es-un-mbid', title: 'x', score: 1 }] })
      )
    ])
    await expect(client.searchRecordings({ title: 'x' })).rejects.toMatchObject({
      code: 'INVALID_RESPONSE'
    })
  })

  it('cumple 1 petición/s: búsquedas simultáneas salen separadas al menos 1 s', async () => {
    const clock = createVirtualClock()
    const fake = createFakeFetch(
      [route('/ws/2/recording', () => jsonResponse(searchFixture))],
      clock.now
    )
    const client = createMusicBrainzClient({
      fetch: fake.fetch,
      userAgent: TEST_USER_AGENT,
      cache: createMemoryApiCache({ now: clock.date }),
      now: clock.date,
      limiter: createRateLimiter({ minIntervalMs: 1000, now: clock.now, sleep: clock.sleep })
    })
    await Promise.all([
      client.searchRecordings({ title: 'Uno' }),
      client.searchRecordings({ title: 'Dos' }),
      client.searchRecordings({ title: 'Tres' })
    ])
    const times = fake.requests.map((request) => request.at)
    expect(times).toHaveLength(3)
    for (let index = 1; index < times.length; index += 1) {
      expect((times[index] ?? 0) - (times[index - 1] ?? 0)).toBeGreaterThanOrEqual(1000)
    }
  })

  it('los aciertos de caché no consumen turno de la cola', async () => {
    const clock = createVirtualClock()
    const fake = createFakeFetch(
      [route('/ws/2/recording', () => jsonResponse(searchFixture))],
      clock.now
    )
    const client = createMusicBrainzClient({
      fetch: fake.fetch,
      userAgent: TEST_USER_AGENT,
      cache: createMemoryApiCache({ now: clock.date }),
      now: clock.date,
      limiter: createRateLimiter({ minIntervalMs: 1000, now: clock.now, sleep: clock.sleep })
    })
    await client.searchRecordings({ title: 'Uno' })
    const before = clock.now()
    await client.searchRecordings({ title: 'Uno' })
    expect(clock.now()).toBe(before)
  })
})
