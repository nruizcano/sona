import { describe, expect, it } from 'vitest'
import { createMemoryApiCache } from './cache'
import { SourceError } from './errors'
import { createWikipediaClient, editionOrder, pickSongPage } from './wikipedia'
import {
  TEST_USER_AGENT,
  createFakeFetch,
  createVirtualClock,
  fixture,
  immediateLimiter,
  jsonResponse,
  type Route
} from './testing'

/** Ruta de una edición concreta de Wikipedia. */
function wiki(edition: 'es' | 'en', path: string, respond: () => Response): Route {
  return (url) =>
    url.hostname === `${edition}.wikipedia.org` && url.pathname.startsWith(path)
      ? respond()
      : undefined
}

const esSearch = wiki('es', '/w/rest.php/v1/search/page', () =>
  jsonResponse(fixture('wikipedia-es-search.json'))
)
const esSummary = wiki('es', '/api/rest_v1/page/summary/Bohemian_Rhapsody', () =>
  jsonResponse(fixture('wikipedia-es-summary.json'))
)
const enSearch = wiki('en', '/w/rest.php/v1/search/page', () =>
  jsonResponse(fixture('wikipedia-en-search.json'))
)
const enSummary = wiki('en', '/api/rest_v1/page/summary/Bohemian_Rhapsody', () =>
  jsonResponse(fixture('wikipedia-en-summary.json'))
)
/** Búsqueda sin la página de la canción (solo la del grupo). */
const esSearchOnlyBand = wiki('es', '/w/rest.php/v1/search/page', () =>
  jsonResponse({
    pages: [{ id: 29856, key: 'Queen', title: 'Queen', description: 'banda de rock británica' }]
  })
)

function setup(routes: Route[]) {
  const clock = createVirtualClock()
  const fake = createFakeFetch(routes, clock.now)
  const cache = createMemoryApiCache({ now: clock.date })
  const client = createWikipediaClient({
    fetch: fake.fetch,
    userAgent: TEST_USER_AGENT,
    cache,
    now: clock.date,
    limiter: immediateLimiter()
  })
  return { client, cache, clock, ...fake }
}

const lookup = { title: 'Bohemian Rhapsody', artist: 'Queen' }

describe('createWikipediaClient', () => {
  it('interfaz en español: es.wikipedia, con URL, licencia CC BY-SA 4.0 e idioma', async () => {
    const { client, requests, clock } = setup([esSearch, esSummary])
    const context = await client.getSongContext({ ...lookup, locale: 'es' })
    expect(context).toEqual({
      value: {
        text: 'Texto de ejemplo del resumen (el fixture no copia el artículo).',
        articleTitle: 'Bohemian Rhapsody',
        description: 'canción de Queen de 1975',
        license: 'CC BY-SA 4.0',
        licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
      },
      provenance: {
        sourceName: 'Wikipedia',
        sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody',
        fetchedAt: clock.date().toISOString()
      },
      locale: 'es'
    })
    expect(requests[0]?.url.searchParams.get('q')).toBe('Bohemian Rhapsody Queen')
    expect(requests.every((request) => request.headers.get('user-agent') === TEST_USER_AGENT)).toBe(
      true
    )
  })

  it('interfaz en inglés británico: en.wikipedia primero', async () => {
    const { client, requests } = setup([enSearch, enSummary, esSearch, esSummary])
    const context = await client.getSongContext({ ...lookup, locale: 'en-GB' })
    expect(context.locale).toBe('en-GB')
    expect(context.provenance.sourceUrl).toBe('https://en.wikipedia.org/wiki/Bohemian_Rhapsody')
    expect(requests.every((request) => request.url.hostname === 'en.wikipedia.org')).toBe(true)
  })

  it('respaldo: si no hay página en el idioma de la interfaz, usa el otro', async () => {
    const { client, requests } = setup([esSearchOnlyBand, enSearch, enSummary])
    const context = await client.getSongContext({ ...lookup, locale: 'es' })
    expect(context.locale).toBe('en-GB')
    expect(context.value.description).toBe('1975 single by Queen')
    expect(requests.map((request) => request.url.hostname)).toEqual([
      'es.wikipedia.org',
      'en.wikipedia.org',
      'en.wikipedia.org'
    ])
  })

  it('respaldo también si el resumen da 404', async () => {
    const summary404 = wiki('es', '/api/rest_v1/page/summary/', () =>
      jsonResponse(fixture('wikipedia-summary-404.json'), 404)
    )
    const { client } = setup([esSearch, summary404, enSearch, enSummary])
    await expect(client.getSongContext({ ...lookup, locale: 'es' })).resolves.toMatchObject({
      locale: 'en-GB'
    })
  })

  it('desambiguación → no vale: se prueba la otra edición', async () => {
    const disambiguation = wiki('es', '/api/rest_v1/page/summary/', () =>
      jsonResponse({
        type: 'disambiguation',
        title: 'Bohemian Rhapsody',
        extract: 'Puede referirse a…'
      })
    )
    const { client } = setup([esSearch, disambiguation, enSearch, enSummary])
    await expect(client.getSongContext({ ...lookup, locale: 'es' })).resolves.toMatchObject({
      locale: 'en-GB'
    })
  })

  it('sin página en ninguna edición → NOT_FOUND', async () => {
    const enOnlyBand = wiki('en', '/w/rest.php/v1/search/page', () => jsonResponse({ pages: [] }))
    const { client } = setup([esSearchOnlyBand, enOnlyBand])
    await expect(client.getSongContext({ ...lookup, locale: 'es' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      source: 'Wikipedia'
    })
  })

  it('si una edición falla por la red y la otra no tiene página, el error es el de red', async () => {
    const offline: Route = (url) => {
      if (url.hostname === 'es.wikipedia.org') throw new TypeError('fetch failed')
      return undefined
    }
    const enEmpty = wiki('en', '/w/rest.php/v1/search/page', () => jsonResponse({ pages: [] }))
    const { client } = setup([offline, enEmpty])
    const error: unknown = await client
      .getSongContext({ ...lookup, locale: 'es' })
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(SourceError)
    expect(error).toMatchObject({ code: 'NETWORK_ERROR' })
  })

  it('caché por edición: la segunda consulta no va a la red', async () => {
    const { client, requests } = setup([esSearch, esSummary])
    await client.getSongContext({ ...lookup, locale: 'es' })
    await client.getSongContext({ title: 'bohemian rhapsody', artist: 'QUEEN', locale: 'es' })
    expect(requests).toHaveLength(2)
  })

  it('URL de la página de otro dominio: se construye la de Wikipedia', async () => {
    const odd = wiki('es', '/api/rest_v1/page/summary/', () =>
      jsonResponse({
        type: 'standard',
        title: 'Bohemian Rhapsody',
        extract: 'Texto.',
        content_urls: { desktop: { page: 'https://malicioso.example/wiki/x' } }
      })
    )
    const { client } = setup([esSearch, odd])
    const context = await client.getSongContext({ ...lookup, locale: 'es' })
    expect(context.provenance.sourceUrl).toBe('https://es.wikipedia.org/wiki/Bohemian_Rhapsody')
  })
})

describe('editionOrder', () => {
  it('primero el idioma de la interfaz', () => {
    expect(editionOrder('es')).toEqual(['es', 'en-GB'])
    expect(editionOrder('en-GB')).toEqual(['en-GB', 'es'])
  })
})

describe('pickSongPage', () => {
  const page = (title: string, description: string | null = null) => ({
    key: title.replaceAll(' ', '_'),
    title,
    description
  })

  it('no elige la película, el álbum ni el grupo', () => {
    const pages = [
      page('Bohemian Rhapsody (película)', 'película de 2018 dirigida por Bryan Singer'),
      page('Queen', 'banda de rock británica'),
      page('Bohemian Rhapsody', 'canción de Queen de 1975')
    ]
    expect(pickSongPage(pages, lookup)?.title).toBe('Bohemian Rhapsody')
  })

  it('acepta la aclaración de canción («Hello (Adele song)»)', () => {
    const pages = [
      page('Hello', 'greeting'),
      page('Hello (Adele song)', '2015 single by Adele'),
      page('Hello (Lionel Richie song)', '1984 single by Lionel Richie')
    ]
    expect(pickSongPage(pages, { title: 'Hello', artist: 'Adele' })?.title).toBe(
      'Hello (Adele song)'
    )
  })

  it('ignora tildes y mayúsculas del título', () => {
    expect(
      pickSongPage([page('Café Tacvba', 'canción de prueba')], {
        title: 'cafe tacvba',
        artist: 'X'
      })?.title
    ).toBe('Café Tacvba')
  })

  it('sin pistas de que sea una canción, no elige nada', () => {
    expect(pickSongPage([page('Bohemian Rhapsody', null)], lookup)).toBeUndefined()
  })
})
