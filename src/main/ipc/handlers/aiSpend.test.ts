import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { AiSpend } from '@shared/ai/spend'
import type { IpcChannel } from '@shared/ipc/channels'
import { PRICING_VERSION } from '../../ai/pricing'
import { createSpendService, type SpendService } from '../../ai/spend'
import type { FxRate, FxService } from '../../ai/fx'
import type { DatabaseConnection } from '../../db/client'
import { createAiUsageRepository } from '../../db/repositories/aiUsage'
import { openTestDatabase } from '../../db/testDatabase'
import { createMemorySettingsStore, type SettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createAiSpendHandlers } from './aiSpend'

const RATE: FxRate = { usdPerEur: 1.25, source: 'ECB', date: '2026-12-04' }
const NOW = new Date('2026-12-07T10:00:00.000Z')

let connection: DatabaseConnection
let store: SettingsStore
let spend: SpendService
type LogFn = (message: string, ...extra: unknown[]) => void
let logger: { warn: Mock<LogFn>; error: Mock<LogFn> }

function spent(costUsd: number, feature: 'song.chords' | 'song.context' = 'song.chords') {
  createAiUsageRepository(connection.db, { now: () => NOW }).insert({
    feature,
    songId: null,
    model: 'claude-sonnet-5-5',
    inputTokens: 0,
    outputTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheReadTokens: 0,
    webSearchRequests: 0,
    costUsd,
    pricingVersion: PRICING_VERSION,
    status: 'ok',
    locale: 'es'
  })
}

/** Despacha como en la app, validando entrada y salida con el contrato. */
function call(channel: IpcChannel, ...args: unknown[]) {
  const handlers = failingHandlers(createAiSpendHandlers({ spend }))
  return dispatch(channel, args, handlers, { validateOutput: true, logger })
}

beforeEach(() => {
  connection = openTestDatabase()
  store = createMemorySettingsStore()
  logger = { warn: vi.fn<LogFn>(), error: vi.fn<LogFn>() }
  const fx: FxService = { getRate: () => Promise.resolve(RATE), peekRate: () => RATE }
  spend = createSpendService({
    repository: createAiUsageRepository(connection.db, { now: () => NOW }),
    store,
    fx,
    getLocale: () => 'es',
    now: () => NOW
  })
})
afterEach(() => {
  connection.close()
})

describe('ai:getSpend (H-073 CA1)', () => {
  it('gasto del mes en USD y EUR, por función y con el tipo de cambio', async () => {
    spent(0.5)
    spent(0.75, 'song.context')
    const result = await call('ai:getSpend')
    expect(result).toEqual({
      ok: true,
      value: {
        monthUsd: 1.25,
        monthEur: 1,
        monthStart: '2026-12-01T00:00:00.000Z',
        limitEur: null,
        limitUsd: null,
        limitReached: false,
        byFeature: { 'song.chords': 0.5, 'song.context': 0.75 },
        expensiveThresholdUsd: 0.05,
        expensiveThresholdEur: 0.04,
        pricingVersion: PRICING_VERSION,
        fx: RATE,
        estimatedBalanceUsd: null,
        estimatedBalanceEur: null
      }
    })
    expect(logger.error).not.toHaveBeenCalled()
  })

  it('con el límite alcanzado lo indica (CA4)', async () => {
    await spend.setSettings({ monthlyLimitEur: 2 })
    spent(2.5)
    await expect(call('ai:getSpend')).resolves.toMatchObject({
      ok: true,
      value: { limitEur: 2, limitUsd: 2.5, limitReached: true }
    })
  })

  it('el umbral de acción cara también en euros (ADR 0006 D8)', async () => {
    await spend.setSettings({ expensiveThresholdUsd: 0.1 })
    await expect(call('ai:getSpend')).resolves.toMatchObject({
      ok: true,
      value: { expensiveThresholdUsd: 0.1, expensiveThresholdEur: 0.08 }
    })
  })

  it('no admite argumentos', async () => {
    await expect(call('ai:getSpend', {})).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' }
    })
  })
})

describe('ai:getSettings y ai:setSettings (H-073 CA2 y CA3)', () => {
  it('por defecto: sin límite y con avisos', async () => {
    await expect(call('ai:getSettings')).resolves.toEqual({
      ok: true,
      value: {
        monthlyLimitEur: null,
        warnExpensive: true,
        expensiveThresholdUsd: 0.05,
        creditLoadedUsd: null,
        creditLoadedAt: null,
        manualUsdPerEur: null,
        manualSetAt: null
      }
    })
  })

  it('guarda solo lo que recibe, devuelve los ajustes completos y avisa del cambio', async () => {
    const listener = vi.fn<(spend: AiSpend) => void>()
    spend.onSpendChanged(listener)
    await expect(
      call('ai:setSettings', { monthlyLimitEur: 5, warnExpensive: false, creditLoadedUsd: 10 })
    ).resolves.toEqual({
      ok: true,
      value: {
        monthlyLimitEur: 5,
        warnExpensive: false,
        expensiveThresholdUsd: 0.05,
        creditLoadedUsd: 10,
        creditLoadedAt: NOW.toISOString(),
        manualUsdPerEur: null,
        manualSetAt: null
      }
    })
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ limitEur: 5, estimatedBalanceUsd: 10 })
    )

    // `null` quita el límite (vuelve a "sin límite").
    await expect(call('ai:setSettings', { monthlyLimitEur: null })).resolves.toMatchObject({
      ok: true,
      value: { monthlyLimitEur: null, warnExpensive: false, creditLoadedUsd: 10 }
    })
  })

  it('un parche no válido es INVALID_INPUT, sin guardar nada ni copiar los valores', async () => {
    const result = await call('ai:setSettings', { monthlyLimitEur: -3, warnExpensive: false })
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(JSON.stringify(result)).not.toContain('-3')
    expect(spend.getSettings()).toMatchObject({ monthlyLimitEur: null, warnExpensive: true })
  })

  it('las fechas las pone main: no se pueden enviar', async () => {
    await expect(
      call('ai:setSettings', { creditLoadedUsd: 5, creditLoadedAt: '2020-01-01T00:00:00.000Z' })
    ).resolves.toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(spend.getSettings().creditLoadedUsd).toBeNull()
  })
})

describe('ai:estimate (H-073 CA3)', () => {
  it('acción con búsqueda web: cara, en USD y EUR, con los avisos activos', async () => {
    const result = await call('ai:estimate', { feature: 'song.context' })
    if (!result.ok) throw new Error('debería ir bien')
    const value = result.value as Record<string, unknown>
    expect(Object.keys(value).sort()).toEqual(
      [
        'calibrated',
        'expensive',
        'typicalEur',
        'typicalUsd',
        'warnExpensive',
        'worstCaseEur',
        'worstCaseUsd'
      ].sort()
    )
    expect(value).toMatchObject({ expensive: true, warnExpensive: true, calibrated: false })
    expect(value['typicalEur']).toBeCloseTo((value['typicalUsd'] as number) / 1.25, 12)
    expect(value['worstCaseEur']).toBeCloseTo((value['worstCaseUsd'] as number) / 1.25, 12)
  })

  it('con los avisos desactivados lo dice (la interfaz no pregunta)', async () => {
    await spend.setSettings({ warnExpensive: false })
    await expect(call('ai:estimate', { feature: 'song.context' })).resolves.toMatchObject({
      ok: true,
      value: { expensive: true, warnExpensive: false }
    })
  })

  it('acción barata con el prompt indicado; Opus bajo demanda siempre es cara', async () => {
    await expect(
      call('ai:estimate', { feature: 'normalize', promptChars: 1_000 })
    ).resolves.toMatchObject({ ok: true, value: { expensive: false } })
    await expect(
      call('ai:estimate', { feature: 'normalize', model: 'claude-opus-5-5' })
    ).resolves.toMatchObject({ ok: true, value: { expensive: true } })
  })

  it('una función o un modelo desconocidos son INVALID_INPUT', async () => {
    await expect(call('ai:estimate', { feature: 'song.lyrics' })).resolves.toMatchObject({
      ok: false,
      error: { code: 'INVALID_INPUT' }
    })
    await expect(
      call('ai:estimate', { feature: 'normalize', model: 'claude-opus-4-1' })
    ).resolves.toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
  })
})
