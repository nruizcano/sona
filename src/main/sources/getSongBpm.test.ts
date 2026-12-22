import { describe, expect, it, vi } from 'vitest'
import { createMemoryApiCache } from './cache'
import {
  createGetSongBpmClient,
  parseGetSongBpmKey,
  parseGetSongBpmTempo,
  parseGetSongBpmTimeSignature,
  type GetSongBpmClientDeps
} from './getSongBpm'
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

const API_KEY = 'gsb-SECRETO-0123456789'

const okRoutes: Route[] = [
  route('/search/', () => jsonResponse(fixture('getsongbpm-search.json'))),
  route('/song/', () => jsonResponse(fixture('getsongbpm-song.json')))
]

function setup(routes: Route[] = okRoutes, deps: Partial<GetSongBpmClientDeps> = {}) {
  const clock = createVirtualClock()
  const fake = createFakeFetch(routes, clock.now)
  const cache = createMemoryApiCache({ now: clock.date })
  const getApiKey = vi.fn<() => Promise<string | undefined>>(() => Promise.resolve(API_KEY))
  const client = createGetSongBpmClient({
    fetch: fake.fetch,
    userAgent: TEST_USER_AGENT,
    cache,
    getApiKey,
    now: clock.date,
    limiter: immediateLimiter(),
    ...deps
  })
  return { client, cache, clock, getApiKey, ...fake }
}

const lookup = { title: 'Bohemian Rhapsody', artist: 'Queen' }

describe('createGetSongBpmClient', () => {
  it('busca con type=both y pide la canción elegida', async () => {
    const { client, requests } = setup()
    await client.findSong(lookup)
    expect(requests.map((request) => request.url.href.split('?')[0])).toEqual([
      'https://api.getsong.co/search/',
      'https://api.getsong.co/song/'
    ])
    expect(requests[0]?.url.searchParams.get('type')).toBe('both')
    expect(requests[0]?.url.searchParams.get('lookup')).toBe('song:Bohemian Rhapsody artist:Queen')
    expect(requests[1]?.url.searchParams.get('id')).toBe('o2r0L')
    expect(requests.every((request) => request.headers.get('user-agent') === TEST_USER_AGENT)).toBe(
      true
    )
  })

  it('devuelve tonalidad, tempo y compás con su procedencia (página de GetSongBPM)', async () => {
    const { client, clock } = setup()
    await expect(client.findSong(lookup)).resolves.toEqual({
      value: {
        songId: 'o2r0L',
        title: 'Bohemian Rhapsody',
        artist: 'Queen',
        key: { tonic: 'Bb', mode: 'major' },
        tempo: { bpm: 72 },
        timeSignature: { beats: 4, beatType: 4 }
      },
      provenance: {
        sourceName: 'GetSongBPM',
        sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L',
        fetchedAt: clock.date().toISOString()
      }
    })
  })

  it('elige el resultado con el mismo título y artista', async () => {
    const { client, requests } = setup()
    await client.findSong({ title: 'bohemian rhapsody', artist: 'Panic! at the Disco' })
    expect(requests[1]?.url.searchParams.get('id')).toBe('x9Pq2')
  })

  describe('clave de la API', () => {
    it('sin clave → NO_API_KEY sin llamar a la red', async () => {
      const { client, requests } = setup(okRoutes, { getApiKey: () => Promise.resolve(undefined) })
      await expect(client.findSong(lookup)).rejects.toMatchObject({
        code: 'NO_API_KEY',
        source: 'GetSongBPM'
      })
      expect(requests).toHaveLength(0)
    })

    it('clave guardada que no se puede descifrar → NO_API_KEY sin llamar a la red', async () => {
      const { client, requests } = setup(okRoutes, {
        getApiKey: () => Promise.reject(new Error('DECRYPTION_FAILED'))
      })
      await expect(client.findSong(lookup)).rejects.toMatchObject({ code: 'NO_API_KEY' })
      expect(requests).toHaveLength(0)
    })

    it('va en la cabecera X-API-KEY y nunca en la URL', async () => {
      const { client, requests } = setup()
      await client.findSong(lookup)
      for (const request of requests) {
        expect(request.headers.get('x-api-key')).toBe(API_KEY)
        expect(request.url.href).not.toContain(API_KEY)
        expect(request.url.searchParams.has('api_key')).toBe(false)
      }
    })

    it('no aparece en las claves ni en las respuestas guardadas en caché, ni en la procedencia', async () => {
      const { client, cache } = setup()
      const result = await client.findSong(lookup)
      expect(cache.entries.size).toBe(2)
      for (const [key, entry] of cache.entries) {
        expect(key).not.toContain(API_KEY)
        expect(JSON.stringify(entry)).not.toContain(API_KEY)
      }
      expect(JSON.stringify(result)).not.toContain(API_KEY)
    })

    it('HTTP 401 → INVALID_API_KEY, y el error no contiene la clave', async () => {
      const { client } = setup([
        route('/search/', () => jsonResponse(fixture('getsongbpm-invalid-key.json'), 401))
      ])
      const error: unknown = await client.findSong(lookup).catch((caught: unknown) => caught)
      expect(error).toMatchObject({ code: 'INVALID_API_KEY' })
      expect(JSON.stringify(error)).not.toContain(API_KEY)
      expect(String(error)).not.toContain(API_KEY)
    })

    it('error de clave en el cuerpo con HTTP 200 → INVALID_API_KEY y no se guarda', async () => {
      const { client, cache } = setup([
        route('/search/', () => jsonResponse(fixture('getsongbpm-invalid-key.json')))
      ])
      await expect(client.findSong(lookup)).rejects.toMatchObject({ code: 'INVALID_API_KEY' })
      expect(cache.entries.size).toBe(0)
    })
  })

  it('sin resultados → NOT_FOUND y no se guarda en caché', async () => {
    const { client, cache } = setup([
      route('/search/', () => jsonResponse(fixture('getsongbpm-search-no-result.json')))
    ])
    await expect(client.findSong(lookup)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      setup([route('/search/', () => jsonResponse({ search: [] }))]).client.findSong(lookup)
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect(cache.entries.size).toBe(0)
  })

  it('HTTP 429 → RATE_LIMITED con la espera pedida', async () => {
    const { client } = setup([
      route('/search/', () => jsonResponse({}, 429, { 'Retry-After': '60' }))
    ])
    await expect(client.findSong(lookup)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterMs: 60_000
    })
  })

  it('respuesta con otra forma → INVALID_RESPONSE', async () => {
    const { client } = setup([route('/search/', () => jsonResponse({ search: [{ nombre: 'x' }] }))])
    await expect(client.findSong(lookup)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('caché: con los datos guardados no hace falta red ni clave', async () => {
    const { client, cache, clock } = setup()
    const first = await client.findSong(lookup)
    const offline = createGetSongBpmClient({
      fetch: () => Promise.reject(new Error('sin red')),
      userAgent: TEST_USER_AGENT,
      cache,
      getApiKey: () => Promise.resolve(undefined),
      now: clock.date,
      limiter: immediateLimiter()
    })
    await expect(
      offline.findSong({ title: 'BOHEMIAN RHAPSODY', artist: 'queen' })
    ).resolves.toEqual(first)
  })

  it('un dato que no se entiende queda a null sin invalidar los demás', async () => {
    const song = {
      song: {
        id: 'a1',
        title: 'Rara',
        uri: 'http://inseguro/song',
        tempo: '0',
        time_sig: '4/5',
        key_of: 'H'
      }
    }
    const { client } = setup([
      route('/search/', () => jsonResponse({ search: [{ id: 'a1', title: 'Rara' }] })),
      route('/song/', () => jsonResponse(song))
    ])
    const result = await client.findSong({ title: 'Rara', artist: 'Nadie' })
    expect(result.value).toMatchObject({
      key: null,
      tempo: null,
      timeSignature: null,
      artist: null
    })
    // URL no https: se usa la web de GetSongBPM como atribución.
    expect(result.provenance.sourceUrl).toBe('https://getsongbpm.com/')
  })
})

describe('parseGetSongBpmKey', () => {
  it.each([
    ['Em', { tonic: 'E', mode: 'minor' }],
    ['C', { tonic: 'C', mode: 'major' }],
    ['C#m', { tonic: 'C#', mode: 'minor' }],
    ['C♯m', { tonic: 'C#', mode: 'minor' }],
    ['B♭', { tonic: 'Bb', mode: 'major' }],
    ['Db major', { tonic: 'Db', mode: 'major' }],
    ['F# minor', { tonic: 'F#', mode: 'minor' }],
    ['C#/Db', { tonic: 'Db', mode: 'major' }],
    // Escritura real de la fuente (siempre ♯) → armadura más sencilla.
    ['A♯', { tonic: 'Bb', mode: 'major' }],
    ['G♯', { tonic: 'Ab', mode: 'major' }],
    ['D♯', { tonic: 'Eb', mode: 'major' }],
    ['A♯m', { tonic: 'Bb', mode: 'minor' }],
    ['G♯m', { tonic: 'G#', mode: 'minor' }],
    // Empate a 6 alteraciones: se respeta la fuente.
    ['F♯', { tonic: 'F#', mode: 'major' }],
    ['D♯m', { tonic: 'D#', mode: 'minor' }]
  ])('%s', (raw, expected) => {
    expect(parseGetSongBpmKey(raw)).toEqual(expected)
  })

  it.each([null, undefined, '', 'H', 'Cdorian', '2m', 'm'])('%s → null', (raw) => {
    expect(parseGetSongBpmKey(raw)).toBeNull()
  })
})

describe('parseGetSongBpmTempo', () => {
  it('texto o número dentro del rango de la ficha', () => {
    expect(parseGetSongBpmTempo('220')).toEqual({ bpm: 220 })
    expect(parseGetSongBpmTempo(92.5)).toEqual({ bpm: 92.5 })
    expect(parseGetSongBpmTempo('0')).toBeNull()
    expect(parseGetSongBpmTempo('rápido')).toBeNull()
    expect(parseGetSongBpmTempo(null)).toBeNull()
  })
})

describe('parseGetSongBpmTimeSignature', () => {
  it('«n/d» con un denominador válido', () => {
    expect(parseGetSongBpmTimeSignature('4/4')).toEqual({ beats: 4, beatType: 4 })
    expect(parseGetSongBpmTimeSignature(' 6 / 8 ')).toEqual({ beats: 6, beatType: 8 })
    expect(parseGetSongBpmTimeSignature('4/5')).toBeNull()
    expect(parseGetSongBpmTimeSignature('cuatro')).toBeNull()
    expect(parseGetSongBpmTimeSignature(undefined)).toBeNull()
  })
})
