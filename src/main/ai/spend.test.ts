import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Locale } from '@shared/i18n/locales'
import type { DatabaseConnection } from '../db/client'
import { createAiUsageRepository, type AiUsageRecord } from '../db/repositories/aiUsage'
import { createSongsRepository } from '../db/repositories/songs'
import { openTestDatabase } from '../db/testDatabase'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import type { FxRate, FxService } from './fx'
import { PRICING_VERSION } from './pricing'
import { createSpendService, utcMonthRange, type SpendService } from './spend'

const RATE: FxRate = { usdPerEur: 1.25, source: 'ECB', date: '2026-12-04' }

let connection: DatabaseConnection
let clock: Date
let store: SettingsStore
let locale: Locale
let getRate: ReturnType<typeof vi.fn<() => Promise<FxRate>>>
let fx: FxService
let service: SpendService

function insert(at: string, overrides: Partial<AiUsageRecord> = {}): string {
  const repository = createAiUsageRepository(connection.db, { now: () => new Date(at) })
  return repository.insert({
    feature: 'song.chords',
    songId: null,
    model: 'claude-sonnet-5-5',
    inputTokens: 0,
    outputTokens: 0,
    cacheWrite5mTokens: 0,
    cacheWrite1hTokens: 0,
    cacheReadTokens: 0,
    webSearchRequests: 0,
    costUsd: 0,
    pricingVersion: PRICING_VERSION,
    status: 'ok',
    locale: 'es',
    ...overrides
  })
}

beforeEach(() => {
  connection = openTestDatabase()
  clock = new Date('2026-12-07T10:00:00.000Z')
  store = createMemorySettingsStore()
  locale = 'es'
  getRate = vi.fn(() => Promise.resolve(RATE))
  fx = { getRate, peekRate: () => RATE }
  service = createSpendService({
    repository: createAiUsageRepository(connection.db, { now: () => clock }),
    store,
    fx,
    getLocale: () => locale,
    now: () => clock
  })
})
afterEach(() => {
  connection.close()
})

describe('utcMonthRange', () => {
  it('mes natural en UTC, también en diciembre', () => {
    expect(utcMonthRange(new Date('2026-12-31T23:59:59.999Z'))).toEqual({
      start: '2026-12-01T00:00:00.000Z',
      end: '2027-01-01T00:00:00.000Z'
    })
    expect(utcMonthRange(new Date('2027-02-01T00:00:00.000Z')).start).toBe(
      '2027-02-01T00:00:00.000Z'
    )
  })
})

describe('getSpend (ADR 0006 D10)', () => {
  it('suma el mes natural UTC, convierte a euros y desglosa por feature', async () => {
    // 30 nov 23:30 UTC (ya 1 dic en España): es de noviembre.
    insert('2026-11-30T23:30:00.000Z', { costUsd: 4 })
    insert('2026-12-01T00:00:00.000Z', { costUsd: 0.5 })
    insert('2026-12-06T12:00:00.000Z', { feature: 'song.context', costUsd: 0.75 })
    insert('2026-12-06T12:00:00.000Z', { feature: 'song.context', costUsd: 0, status: 'error' })

    const spend = await service.getSpend()
    expect(spend).toEqual({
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
    })
    expect(service.getMonthUsd()).toBe(1.25)
  })

  it('límite en euros con su equivalente en USD', async () => {
    await service.setSettings({ monthlyLimitEur: 4 })
    await expect(service.getSpend()).resolves.toMatchObject({
      limitEur: 4,
      limitUsd: 5,
      limitReached: false
    })
  })

  it('límite alcanzado cuando el gasto del mes llega al límite (H-073 CA4)', async () => {
    await service.setSettings({ monthlyLimitEur: 4 })
    insert('2026-12-02T00:00:00.000Z', { costUsd: 4.5 })
    await expect(service.getSpend()).resolves.toMatchObject({ limitReached: false })
    insert('2026-12-03T00:00:00.000Z', { costUsd: 0.5 })
    await expect(service.getSpend()).resolves.toMatchObject({ limitReached: true })
  })

  it('saldo estimado (D9) = cargado − gastado desde que se indicó', async () => {
    insert('2026-12-01T00:00:00.000Z', { costUsd: 1 })
    await service.setSettings({ creditLoadedUsd: 10 })
    clock = new Date('2026-12-08T00:00:00.000Z')
    insert('2026-12-07T11:00:00.000Z', { costUsd: 2.5 })
    await expect(service.getSpend()).resolves.toMatchObject({
      estimatedBalanceUsd: 7.5,
      estimatedBalanceEur: 6
    })
  })
})

describe('setSettings', () => {
  it('valida, guarda y avisa de que el gasto ha cambiado', async () => {
    const listener = vi.fn()
    service.onSpendChanged(listener)
    const settings = await service.setSettings({ monthlyLimitEur: 3, warnExpensive: false })
    expect(settings).toMatchObject({ monthlyLimitEur: 3, warnExpensive: false })
    expect(service.getSettings()).toEqual(settings)
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ limitEur: 3 }))
  })

  it('un parche no válido lanza y no guarda', async () => {
    await expect(service.setSettings({ monthlyLimitEur: -2 })).rejects.toThrow()
    expect(service.getSettings().monthlyLimitEur).toBeNull()
  })
})

describe('estimate (ADR 0006 D3 y D4)', () => {
  it('da la típica y el peor caso en USD y EUR, y si es cara', async () => {
    const estimate = await service.estimate({ feature: 'song.context' })
    expect(estimate.expensive).toBe(true)
    expect(estimate.worstCaseUsd).toBeGreaterThan(estimate.typicalUsd)
    expect(estimate.typicalEur).toBeCloseTo(estimate.typicalUsd / 1.25, 12)
    expect(estimate.worstCaseEur).toBeCloseTo(estimate.worstCaseUsd / 1.25, 12)
    expect(estimate.warnExpensive).toBe(true)
  })

  it('recalibra con la mediana de la feature en el idioma actual (≥ 5 registros)', () => {
    for (const cost of [0.01, 0.02, 0.03, 0.04, 0.05]) {
      insert('2026-12-02T00:00:00.000Z', { feature: 'song.structure', costUsd: cost })
    }
    for (const cost of [1, 1, 1, 1, 1]) {
      insert('2026-12-03T00:00:00.000Z', {
        feature: 'song.structure',
        costUsd: cost,
        locale: 'en-GB'
      })
    }
    expect(service.estimateUsd({ feature: 'song.structure' })).toMatchObject({
      typicalUsd: 0.03,
      calibrated: true
    })
    locale = 'en-GB'
    expect(service.estimateUsd({ feature: 'song.structure' }).typicalUsd).toBe(1)
  })

  it('sin bastantes registros del idioma, usa los de la feature', () => {
    for (const cost of [0.01, 0.02, 0.03]) {
      insert('2026-12-02T00:00:00.000Z', { feature: 'normalize', costUsd: cost })
    }
    for (const cost of [0.2, 0.2]) {
      insert('2026-12-02T00:00:00.000Z', { feature: 'normalize', costUsd: cost, locale: 'en-GB' })
    }
    expect(service.estimateUsd({ feature: 'normalize' })).toMatchObject({
      typicalUsd: 0.03,
      calibrated: true
    })
  })

  it('el umbral de acción cara sale de los ajustes', async () => {
    await service.setSettings({ expensiveThresholdUsd: 0 })
    expect(service.estimateUsd({ feature: 'normalize' }).expensive).toBe(true)
  })
})

describe('getSongCost (songs:getAiCost)', () => {
  it('suma el coste de la canción en USD y EUR', async () => {
    const song = createSongsRepository(connection.db).createCover({ title: 'A', artist: 'B' })
    insert('2026-12-02T00:00:00.000Z', { songId: song.id, costUsd: 0.1 })
    insert('2026-12-03T00:00:00.000Z', { songId: song.id, costUsd: 0.15 })
    await expect(service.getSongCost(song.id)).resolves.toEqual({
      totalUsd: 0.25,
      totalEur: 0.2,
      calls: 2
    })
  })
})

describe('onSpendChanged', () => {
  it('envía el gasto a los suscriptores y permite darse de baja', async () => {
    const listener = vi.fn()
    const unsubscribe = service.onSpendChanged(listener)
    insert('2026-12-02T00:00:00.000Z', { costUsd: 0.5 })
    await service.notifySpendChanged()
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ monthUsd: 0.5, monthEur: 0.4 }))
    unsubscribe()
    await service.notifySpendChanged()
    expect(listener).toHaveBeenCalledOnce()
  })

  it('sin suscriptores no calcula nada; un suscriptor que falla no afecta a los demás', async () => {
    await service.notifySpendChanged()
    expect(getRate).not.toHaveBeenCalled()

    const logger = { warn: vi.fn(), error: vi.fn() }
    const quiet = createSpendService({
      repository: createAiUsageRepository(connection.db),
      store,
      fx,
      getLocale: () => locale,
      now: () => clock,
      logger
    })
    const good = vi.fn()
    quiet.onSpendChanged(() => {
      throw new Error('roto')
    })
    quiet.onSpendChanged(good)
    await quiet.notifySpendChanged()
    expect(good).toHaveBeenCalledOnce()
    expect(logger.error).toHaveBeenCalledOnce()
  })
})
