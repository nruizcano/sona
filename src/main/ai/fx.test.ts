import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createMemorySettingsStore } from '../settings/store'
import { createMemoryApiCache } from '../sources/cache'
import type { FetchLike } from '../sources/http'
import { TEST_USER_AGENT, createVirtualClock } from '../sources/testing'
import {
  DEFAULT_USD_PER_EUR,
  ECB_DAILY_URL,
  FX_CACHE_TTL_MS,
  FX_RETRY_AFTER_FAILURE_MS,
  FX_SETTING_KEYS,
  createFxService,
  eurToUsd,
  parseEcbDailyXml,
  usdToEur
} from './fx'
import { AI_SPEND_SETTING_KEYS } from './spendSettings'

/**
 * XML diario del BCE **construido** con el formato público de
 * `eurofxref-daily.xml` (no grabado): tipo de la ADR 0006 (1 EUR = 1,0801 USD
 * el 04/12/2026).
 */
const ECB_XML = readFileSync(
  join(import.meta.dirname, '__fixtures__', 'eurofxref-daily.xml'),
  'utf8'
)

function setup(options: { respond?: () => Response | Promise<Response> } = {}) {
  const clock = createVirtualClock()
  const store = createMemorySettingsStore()
  const cache = createMemoryApiCache({ now: clock.date })
  const respond = options.respond ?? (() => new Response(ECB_XML, { status: 200 }))
  const fetch = vi.fn<FetchLike>(() => Promise.resolve(respond()))
  const logger = { warn: vi.fn() }
  const fx = createFxService({
    store,
    cache,
    fetch,
    userAgent: TEST_USER_AGENT,
    now: clock.date,
    logger
  })
  return { clock, store, cache, fetch, logger, fx }
}

describe('parseEcbDailyXml', () => {
  it('lee el tipo USD y su fecha', () => {
    expect(parseEcbDailyXml(ECB_XML)).toEqual({ usdPerEur: 1.0801, date: '2026-12-04' })
  })

  it('admite comillas dobles', () => {
    const xml = '<Cube time="2026-12-04"><Cube currency="USD" rate="1.1"/></Cube>'
    expect(parseEcbDailyXml(xml)).toEqual({ usdPerEur: 1.1, date: '2026-12-04' })
  })

  it('sin USD, con un tipo absurdo o sin fecha → undefined', () => {
    expect(parseEcbDailyXml(ECB_XML.replace("currency='USD'", "currency='XXX'"))).toBeUndefined()
    expect(parseEcbDailyXml(ECB_XML.replace("rate='1.0801'", "rate='108.01'"))).toBeUndefined()
    expect(parseEcbDailyXml(ECB_XML.replace("time='2026-12-04'", ''))).toBeUndefined()
    expect(parseEcbDailyXml('<html>error</html>')).toBeUndefined()
  })
})

describe('createFxService (ADR 0006 D8)', () => {
  it('consulta el BCE con un GET anónimo y el User-Agent de Sona, sin parámetros', async () => {
    const { fx, fetch, store } = setup()
    await expect(fx.getRate()).resolves.toEqual({
      usdPerEur: 1.0801,
      source: 'ECB',
      date: '2026-12-04'
    })
    expect(fetch).toHaveBeenCalledOnce()
    const [url, init] = fetch.mock.calls[0] ?? []
    expect(url).toBe(ECB_DAILY_URL)
    expect(new URL(url as string).search).toBe('')
    expect(init?.method).toBe('GET')
    expect(new Headers(init?.headers).get('User-Agent')).toBe(TEST_USER_AGENT)
    // Guarda el último tipo para cuando no haya conexión.
    expect(store.get(FX_SETTING_KEYS.ecbUsdPerEur)).toBe('1.0801')
    expect(store.get(FX_SETTING_KEYS.ecbDate)).toBe('2026-12-04')
  })

  it('como mucho una consulta al día (caché de 24 h en api_cache)', async () => {
    const { fx, fetch, clock, cache } = setup()
    await fx.getRate()
    clock.advance(FX_CACHE_TTL_MS - 1_000)
    await fx.getRate()
    expect(fetch).toHaveBeenCalledOnce()
    expect([...cache.entries.values()][0]?.provider).toBe('ECB')
    clock.advance(2_000)
    await fx.getRate()
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('une las peticiones simultáneas', async () => {
    const { fx, fetch } = setup()
    await Promise.all([fx.getRate(), fx.getRate(), fx.getRate()])
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('el tipo manual tiene prioridad y no consulta la red', async () => {
    const { fx, fetch, store } = setup()
    store.set({
      [AI_SPEND_SETTING_KEYS.manualUsdPerEur]: '1.2',
      [AI_SPEND_SETTING_KEYS.manualSetAt]: '2026-12-01T09:00:00.000Z'
    })
    await expect(fx.getRate()).resolves.toEqual({
      usdPerEur: 1.2,
      source: 'manual',
      date: '2026-12-01T09:00:00.000Z'
    })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('el tipo manual con una fecha rota se usa igual, sin fecha', () => {
    const { fx, store } = setup()
    store.set({
      [AI_SPEND_SETTING_KEYS.manualUsdPerEur]: '1.2',
      [AI_SPEND_SETTING_KEYS.manualSetAt]: 'ayer'
    })
    expect(fx.peekRate()).toEqual({ usdPerEur: 1.2, source: 'manual', date: null })
  })

  it('sin conexión y sin tipo guardado: 1,08 por defecto', async () => {
    const { fx, logger } = setup({
      respond: () => Promise.reject(new TypeError('fetch failed'))
    })
    await expect(fx.getRate()).resolves.toEqual({
      usdPerEur: DEFAULT_USD_PER_EUR,
      source: 'default',
      date: null
    })
    expect(logger.warn).toHaveBeenCalled()
  })

  it('si el BCE falla, usa el último tipo guardado con su fecha', async () => {
    const { fx, store } = setup({ respond: () => new Response('error', { status: 503 }) })
    store.set({ [FX_SETTING_KEYS.ecbUsdPerEur]: '1.07', [FX_SETTING_KEYS.ecbDate]: '2026-11-28' })
    await expect(fx.getRate()).resolves.toEqual({
      usdPerEur: 1.07,
      source: 'ECB',
      date: '2026-11-28'
    })
  })

  it('una respuesta sin tipo válido cuenta como fallo', async () => {
    const { fx } = setup({ respond: () => new Response('<html/>', { status: 200 }) })
    await expect(fx.getRate()).resolves.toMatchObject({ source: 'default' })
  })

  it('tras un fallo no reintenta en una hora', async () => {
    let fail = true
    const { fx, fetch, clock } = setup({
      respond: () =>
        fail ? new Response('', { status: 500 }) : new Response(ECB_XML, { status: 200 })
    })
    await fx.getRate()
    fail = false
    clock.advance(FX_RETRY_AFTER_FAILURE_MS - 1_000)
    await expect(fx.getRate()).resolves.toMatchObject({ source: 'default' })
    expect(fetch).toHaveBeenCalledOnce()
    clock.advance(2_000)
    await expect(fx.getRate()).resolves.toMatchObject({ source: 'ECB', usdPerEur: 1.0801 })
  })

  it('peekRate no usa la red', () => {
    const { fx, fetch, store } = setup()
    expect(fx.peekRate()).toMatchObject({ source: 'default' })
    store.set({ [FX_SETTING_KEYS.ecbUsdPerEur]: '1.09', [FX_SETTING_KEYS.ecbDate]: '2026-12-03' })
    expect(fx.peekRate()).toEqual({ usdPerEur: 1.09, source: 'ECB', date: '2026-12-03' })
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('conversión', () => {
  it('1 € = usdPerEur USD', () => {
    expect(eurToUsd(10, { usdPerEur: 1.08 })).toBeCloseTo(10.8, 12)
    expect(usdToEur(10.8, { usdPerEur: 1.08 })).toBeCloseTo(10, 12)
  })
})
