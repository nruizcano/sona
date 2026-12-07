import { describe, expect, it, vi } from 'vitest'
import { AI_MODELS } from './models'
import { summarizeUsage, type UsageSource } from './usage'

const MILLION = 1_000_000

function usage(overrides: Partial<UsageSource['usage']> = {}): UsageSource['usage'] {
  return {
    input_tokens: 0,
    output_tokens: 0,
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation: null,
    server_tool_use: null,
    iterations: null,
    ...overrides
  }
}

describe('summarizeUsage (ADR 0006 D1 paso 5)', () => {
  it('sin iteraciones: usa el usage de primer nivel con el modelo de la respuesta', () => {
    const summary = summarizeUsage(
      { model: AI_MODELS.sonnet, usage: usage({ input_tokens: 3_000, output_tokens: 1_200 }) },
      AI_MODELS.sonnet
    )
    expect(summary.servedModel).toBe(AI_MODELS.sonnet)
    expect(summary.fallbackUsed).toBe(false)
    expect(summary.totals).toEqual({
      inputTokens: 3_000,
      outputTokens: 1_200,
      cacheWrite5mTokens: 0,
      cacheWrite1hTokens: 0,
      cacheReadTokens: 0
    })
    expect(summary.costUsd).toBeCloseTo((3_000 * 2 + 1_200 * 10) / MILLION, 12)
  })

  it('caché: usa el desglose 5 min / 1 h si viene', () => {
    const summary = summarizeUsage(
      {
        model: AI_MODELS.sonnet,
        usage: usage({
          input_tokens: 100,
          output_tokens: 100,
          cache_creation_input_tokens: 3_000,
          cache_creation: { ephemeral_5m_input_tokens: 2_000, ephemeral_1h_input_tokens: 1_000 },
          cache_read_input_tokens: 10_000
        })
      },
      AI_MODELS.sonnet
    )
    expect(summary.totals).toMatchObject({
      cacheWrite5mTokens: 2_000,
      cacheWrite1hTokens: 1_000,
      cacheReadTokens: 10_000
    })
    expect(summary.costUsd).toBeCloseTo(
      (100 * 2 + 100 * 10 + 2_000 * 2.5 + 1_000 * 4 + 10_000 * 0.1) / MILLION,
      12
    )
  })

  it('caché sin desglose: las escrituras cuentan como de 5 min', () => {
    const summary = summarizeUsage(
      { model: AI_MODELS.sonnet, usage: usage({ cache_creation_input_tokens: 4_000 }) },
      AI_MODELS.sonnet
    )
    expect(summary.totals.cacheWrite5mTokens).toBe(4_000)
    expect(summary.totals.cacheWrite1hTokens).toBe(0)
  })

  it('búsqueda web: suma 0,01 USD por búsqueda', () => {
    const summary = summarizeUsage(
      {
        model: AI_MODELS.sonnet,
        usage: usage({
          input_tokens: 30_000,
          output_tokens: 2_000,
          server_tool_use: { web_search_requests: 3, web_fetch_requests: 0 }
        })
      },
      AI_MODELS.sonnet
    )
    expect(summary.webSearchRequests).toBe(3)
    expect(summary.costUsd).toBeCloseTo((30_000 * 2 + 2_000 * 10) / MILLION + 0.03, 12)
  })

  it('fallback: calcula el coste por modelo realmente usado', () => {
    const summary = summarizeUsage(
      {
        model: AI_MODELS.opus,
        usage: usage({
          // El primer nivel no se usa cuando hay iteraciones.
          input_tokens: 999_999,
          output_tokens: 999_999,
          iterations: [
            {
              type: 'message',
              model: AI_MODELS.sonnet,
              input_tokens: 2_000,
              output_tokens: 50,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              cache_creation: null
            },
            {
              type: 'fallback_message',
              model: AI_MODELS.opus,
              input_tokens: 2_000,
              output_tokens: 1_000,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              cache_creation: null
            }
          ]
        })
      },
      AI_MODELS.sonnet
    )
    expect(summary.fallbackUsed).toBe(true)
    expect(summary.servedModel).toBe(AI_MODELS.opus)
    expect(summary.byModel).toEqual([
      expect.objectContaining({ model: AI_MODELS.sonnet, inputTokens: 2_000, outputTokens: 50 }),
      expect.objectContaining({ model: AI_MODELS.opus, inputTokens: 2_000, outputTokens: 1_000 })
    ])
    expect(summary.totals).toMatchObject({ inputTokens: 4_000, outputTokens: 1_050 })
    expect(summary.costUsd).toBeCloseTo(
      (2_000 * 2 + 50 * 10) / MILLION + (2_000 * 4 + 1_000 * 20) / MILLION,
      12
    )
  })

  it('iteraciones de un bucle de herramientas: una iteración sin modelo es del modelo pedido', () => {
    const summary = summarizeUsage(
      {
        model: AI_MODELS.sonnet,
        usage: usage({
          server_tool_use: { web_search_requests: 2, web_fetch_requests: 0 },
          iterations: [
            {
              type: 'message',
              model: null,
              input_tokens: 1_000,
              output_tokens: 100,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              cache_creation: null
            },
            {
              type: 'message',
              model: AI_MODELS.sonnet,
              input_tokens: 20_000,
              output_tokens: 1_500,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 1_000,
              cache_creation: null
            }
          ]
        })
      },
      AI_MODELS.sonnet
    )
    expect(summary.fallbackUsed).toBe(false)
    expect(summary.byModel).toHaveLength(1)
    expect(summary.totals).toMatchObject({
      inputTokens: 21_000,
      outputTokens: 1_600,
      cacheReadTokens: 1_000
    })
    expect(summary.costUsd).toBeCloseTo(
      (21_000 * 2 + 1_600 * 10 + 1_000 * 0.1) / MILLION + 0.02,
      12
    )
  })

  it('modelo desconocido: precio del más caro y aviso', () => {
    const logger = { warn: vi.fn() }
    const summary = summarizeUsage(
      { model: 'claude-nuevo-6', usage: usage({ output_tokens: MILLION }) },
      AI_MODELS.sonnet,
      logger
    )
    expect(summary.costUsd).toBe(20)
    expect(logger.warn).toHaveBeenCalled()
  })

  it('ignora valores negativos o ausentes', () => {
    const summary = summarizeUsage(
      {
        model: AI_MODELS.sonnet,
        usage: usage({ input_tokens: -5, cache_read_input_tokens: null })
      },
      AI_MODELS.sonnet
    )
    expect(summary.costUsd).toBe(0)
  })
})
