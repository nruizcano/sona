import { describe, expect, it, vi } from 'vitest'
import { AI_MODELS } from './models'
import {
  MODEL_PRICING,
  PRICING_VERSION,
  ZERO_TOKENS,
  knownPricingModel,
  mostExpensiveKnownModel,
  pricingFor,
  tokenCostUsd,
  webSearchCostUsd
} from './pricing'

const MILLION = 1_000_000

describe('tabla de precios (ADR 0006 D2)', () => {
  it('tiene fecha y los tres modelos de la ADR 0001 D6', () => {
    expect(PRICING_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(Object.keys(MODEL_PRICING).sort()).toEqual(
      [AI_MODELS.haiku, AI_MODELS.opus, AI_MODELS.sonnet].sort()
    )
  })

  it('coincide con la tabla de la ADR 0006 (USD por MTok)', () => {
    expect(MODEL_PRICING[AI_MODELS.sonnet]).toMatchObject({
      input: 2,
      output: 10,
      cacheWrite5m: 2.5,
      cacheRead: 0.1
    })
    expect(MODEL_PRICING[AI_MODELS.haiku]).toMatchObject({
      input: 0.1,
      output: 0.5,
      cacheWrite5m: 0.125,
      cacheRead: 0.01
    })
    expect(MODEL_PRICING[AI_MODELS.opus]).toMatchObject({
      input: 4,
      output: 20,
      cacheWrite5m: 5,
      cacheRead: 0.2
    })
  })

  it('las escrituras de caché siguen los multiplicadores estándar (5 min 1,25×, 1 h 2×)', () => {
    for (const pricing of Object.values(MODEL_PRICING)) {
      expect(pricing.cacheWrite5m).toBeCloseTo(pricing.input * 1.25, 10)
      expect(pricing.cacheWrite1h).toBeCloseTo(pricing.input * 2, 10)
    }
  })
})

describe('tokenCostUsd', () => {
  it('Sonnet 5.5: entrada, salida, caché y lectura', () => {
    const cost = tokenCostUsd(AI_MODELS.sonnet, {
      inputTokens: MILLION,
      outputTokens: MILLION,
      cacheWrite5mTokens: MILLION,
      cacheWrite1hTokens: MILLION,
      cacheReadTokens: MILLION
    })
    expect(cost).toBeCloseTo(2 + 10 + 2.5 + 4 + 0.1, 10)
  })

  it('Haiku 5.5: tramo corto hasta 100 k tokens de prompt y largo por encima', () => {
    const short = tokenCostUsd(AI_MODELS.haiku, {
      ...ZERO_TOKENS,
      inputTokens: 100_000,
      outputTokens: 1_000
    })
    expect(short).toBeCloseTo((100_000 * 0.1 + 1_000 * 0.5) / MILLION, 12)

    // Cuentan también las lecturas y escrituras de caché para el umbral.
    const long = tokenCostUsd(AI_MODELS.haiku, {
      ...ZERO_TOKENS,
      inputTokens: 60_000,
      cacheReadTokens: 50_000,
      outputTokens: 1_000
    })
    expect(long).toBeCloseTo((60_000 * 0.5 + 50_000 * 0.05 + 1_000 * 2.5) / MILLION, 12)
  })

  it('admite el id con sufijo de fecha', () => {
    expect(knownPricingModel('claude-sonnet-5-5-20261201')).toBe(AI_MODELS.sonnet)
    expect(knownPricingModel('claude-sonnet-5')).toBeUndefined()
  })

  it('un modelo desconocido usa el precio del más caro conocido y avisa en el log', () => {
    const logger = { warn: vi.fn() }
    expect(mostExpensiveKnownModel()).toBe(AI_MODELS.opus)
    expect(pricingFor('claude-desconocido-9', logger)).toBe(MODEL_PRICING[AI_MODELS.opus])
    expect(logger.warn).toHaveBeenCalledOnce()
    expect(logger.warn.mock.calls[0]?.[0]).toContain('claude-desconocido-9')
    const cost = tokenCostUsd('claude-desconocido-9', { ...ZERO_TOKENS, outputTokens: MILLION })
    expect(cost).toBe(20)
  })

  it('búsqueda web: 10 USD por 1.000 búsquedas', () => {
    expect(webSearchCostUsd(3)).toBeCloseTo(0.03, 12)
    expect(webSearchCostUsd(1000)).toBeCloseTo(10, 10)
    expect(webSearchCostUsd(-1)).toBe(0)
  })
})
