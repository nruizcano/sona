import { describe, expect, it } from 'vitest'
import { createMemoryApiCache } from './cache'
import { createLrclibClient } from './lrclib'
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

function setup(
  routes: Route[] = [route('/api/get', () => jsonResponse(fixture('lrclib-get.json')))]
) {
  const clock = createVirtualClock()
  const fake = createFakeFetch(routes, clock.now)
  const cache = createMemoryApiCache({ now: clock.date })
  const client = createLrclibClient({
    fetch: fake.fetch,
    userAgent: TEST_USER_AGENT,
    cache,
    now: clock.date,
    limiter: immediateLimiter()
  })
  return { client, cache, clock, ...fake }
}

describe('createLrclibClient', () => {
  it('pide /api/get con título, artista, álbum y duración en segundos', async () => {
    const { client, requests } = setup()
    await client.getLyrics({
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: 'A Night at the Opera',
      durationMs: 354_947
    })
    const url = requests[0]?.url
    expect(url?.href.split('?')[0]).toBe('https://lrclib.net/api/get')
    expect(Object.fromEntries(url?.searchParams ?? [])).toEqual({
      track_name: 'Bohemian Rhapsody',
      artist_name: 'Queen',
      album_name: 'A Night at the Opera',
      duration: '355'
    })
    expect(requests[0]?.headers.get('user-agent')).toBe(TEST_USER_AGENT)
  })

  it('omite el álbum y la duración si no se conocen o no son válidos', async () => {
    const { client, requests } = setup()
    await client.getLyrics({ title: 'X', artist: 'Y', album: null, durationMs: 0 })
    expect([...(requests[0]?.url.searchParams.keys() ?? [])]).toEqual(['track_name', 'artist_name'])
  })

  it('devuelve la letra (normal y sincronizada) con su procedencia', async () => {
    const { client, clock } = setup()
    await expect(
      client.getLyrics({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    ).resolves.toEqual({
      value: {
        plain: 'Primera línea de ejemplo\nSegunda línea de ejemplo',
        synced: '[00:00.15] Primera línea de ejemplo\n[00:04.20] Segunda línea de ejemplo',
        instrumental: false
      },
      provenance: {
        sourceName: 'LRCLIB',
        sourceUrl: 'https://lrclib.net/api/get/19079',
        fetchedAt: clock.date().toISOString()
      }
    })
  })

  it('canción instrumental: sin letra', async () => {
    const { client } = setup([
      route('/api/get', () =>
        jsonResponse({
          id: 5,
          trackName: 'T',
          artistName: 'A',
          instrumental: true,
          plainLyrics: null,
          syncedLyrics: null
        })
      )
    ])
    const result = await client.getLyrics({ title: 'T', artist: 'A' })
    expect(result.value).toEqual({ plain: null, synced: null, instrumental: true })
  })

  it('404 (TrackNotFound) → NOT_FOUND y no se guarda', async () => {
    const { client, cache } = setup([
      route('/api/get', () => jsonResponse(fixture('lrclib-get-404.json'), 404))
    ])
    await expect(client.getLyrics({ title: 'zz', artist: 'zz' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      source: 'LRCLIB'
    })
    expect(cache.entries.size).toBe(0)
  })

  it('registro sin letra y no instrumental → NOT_FOUND', async () => {
    const { client } = setup([
      route('/api/get', () =>
        jsonResponse({
          id: 5,
          trackName: 'T',
          artistName: 'A',
          instrumental: false,
          plainLyrics: '',
          syncedLyrics: null
        })
      )
    ])
    await expect(client.getLyrics({ title: 'T', artist: 'A' })).rejects.toMatchObject({
      code: 'NOT_FOUND'
    })
  })

  it('caché: acierto sin red; caducada a los 30 días', async () => {
    const { client, requests, clock } = setup()
    await client.getLyrics({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    await client.getLyrics({ title: ' bohemian rhapsody', artist: 'queen ' })
    expect(requests).toHaveLength(1)
    clock.advance(30 * 24 * 60 * 60 * 1000)
    await client.getLyrics({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    expect(requests).toHaveLength(2)
  })

  it('la caché no guarda campos que Sona no usa (lyricsfile)', async () => {
    const { client, cache } = setup()
    await client.getLyrics({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    const [entry] = [...cache.entries.values()]
    expect(entry?.response).not.toHaveProperty('lyricsfile')
  })
})
