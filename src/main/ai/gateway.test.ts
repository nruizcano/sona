import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { APIConnectionError, APIError, type ClientOptions } from '@anthropic-ai/sdk'
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming
} from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as z from 'zod'
import type { Locale } from '@shared/i18n/locales'
import type { DatabaseConnection } from '../db/client'
import { createAiUsageRepository } from '../db/repositories/aiUsage'
import { createSongsRepository } from '../db/repositories/songs'
import { aiUsage } from '../db/schema'
import { openTestDatabase } from '../db/testDatabase'
import { AppError } from '../ipc/errors'
import { SecretStoreError } from '../secrets/store'
import { createMemorySettingsStore, type SettingsStore } from '../settings/store'
import { createMemoryApiCache } from '../sources/cache'
import type { FetchLike } from '../sources/http'
import { TEST_USER_AGENT } from '../sources/testing'
import { AI_ACTIONS, SERVER_FALLBACK_BETA, WEB_SEARCH_TOOL_TYPE } from './actions'
import { createFxService, type FxService } from './fx'
import { AiResponseError, createAiGateway, type AiGateway, type AiMessagesClient } from './gateway'
import { ANTHROPIC_API_BASE_URL } from './keyTester'
import { AI_MODELS } from './models'
import { PRICING_VERSION } from './pricing'
import { createSpendService, type SpendService } from './spend'
import { AI_SPEND_SETTING_KEYS } from './spendSettings'

const API_KEY = 'sk-ant-api03-clave-de-prueba-SECRETA'
const NOW = new Date('2026-12-07T10:00:00.000Z')
const MILLION = 1_000_000
const ECB_XML = readFileSync(
  join(import.meta.dirname, '__fixtures__', 'eurofxref-daily.xml'),
  'utf8'
)

const ChordsSchema = z.object({ chords: z.array(z.string()) })

// --- Dobles ----------------------------------------------------------------------

type Usage = BetaMessage['usage']

function message(overrides: {
  content?: unknown[]
  stop_reason?: string | null
  model?: string
  usage?: Partial<Usage>
}): BetaMessage {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: overrides.model ?? AI_MODELS.sonnet,
    content: overrides.content ?? [{ type: 'text', text: '{"chords":["C","G"]}', citations: null }],
    stop_reason: overrides.stop_reason === undefined ? 'end_turn' : overrides.stop_reason,
    stop_sequence: null,
    stop_details: null,
    usage: {
      input_tokens: 2_000,
      output_tokens: 1_000,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation: null,
      server_tool_use: null,
      iterations: null,
      ...overrides.usage
    }
  } as unknown as BetaMessage
}

function apiError(status: number, type: string, text: string, errorCode?: string) {
  return APIError.generate(
    status,
    {
      type: 'error',
      error: { type, message: text, ...(errorCode ? { details: { error_code: errorCode } } : {}) }
    },
    undefined,
    new Headers({ 'request-id': 'req_1' })
  )
}

interface FakeClient {
  create: ReturnType<typeof vi.fn<(body: MessageCreateParamsNonStreaming) => Promise<BetaMessage>>>
  options: ClientOptions[]
}

function fakeClient(respond: () => Promise<BetaMessage> | BetaMessage = () => message({})) {
  const fake: FakeClient = {
    create: vi.fn(() => Promise.resolve(respond())),
    options: []
  }
  const factory = (options: ClientOptions): AiMessagesClient => {
    fake.options.push(options)
    return { beta: { messages: { create: fake.create } } }
  }
  return { fake, factory }
}

// --- Montaje ---------------------------------------------------------------------

let connection: DatabaseConnection
let store: SettingsStore
let locale: Locale
let fxFetch: ReturnType<typeof vi.fn<FetchLike>>
let fx: FxService
let spend: SpendService
let logger: {
  warn: ReturnType<typeof vi.fn<(message: string) => void>>
  error: ReturnType<typeof vi.fn<(message: string, ...extra: unknown[]) => void>>
}
let secret: string | undefined | Error

function gateway(client = fakeClient()): AiGateway {
  return createAiGateway({
    secrets: {
      getSecret: () => (secret instanceof Error ? Promise.reject(secret) : Promise.resolve(secret))
    },
    repository: createAiUsageRepository(connection.db, { now: () => NOW }),
    spend,
    fx,
    getLocale: () => locale,
    createClient: client.factory,
    logger
  })
}

function rows() {
  return connection.db.select().from(aiUsage).all()
}

/** Gasto previo del mes. */
function spent(costUsd: number) {
  createAiUsageRepository(connection.db, { now: () => NOW }).insert({
    feature: 'normalize',
    songId: null,
    model: AI_MODELS.haiku,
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

/** Error esperado de la pasarela (AppError con su código). */
async function expectAppError(promise: Promise<unknown>, code: string) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason
  )
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
  return error as AppError
}

beforeEach(() => {
  connection = openTestDatabase()
  store = createMemorySettingsStore()
  locale = 'es'
  secret = API_KEY
  logger = {
    warn: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string, ...extra: unknown[]) => void>()
  }
  fxFetch = vi.fn<FetchLike>(() => Promise.resolve(new Response(ECB_XML, { status: 200 })))
  fx = createFxService({
    store,
    cache: createMemoryApiCache({ now: () => NOW }),
    fetch: fxFetch,
    userAgent: TEST_USER_AGENT,
    now: () => NOW,
    logger
  })
  spend = createSpendService({
    repository: createAiUsageRepository(connection.db, { now: () => NOW }),
    store,
    fx,
    getLocale: () => locale,
    now: () => NOW,
    logger
  })
})
afterEach(() => {
  connection.close()
})

// --- Tests -----------------------------------------------------------------------

describe('AiGateway.run: clave (ADR 0006 D1 paso 1)', () => {
  it('sin clave → NO_API_KEY sin tocar la red', async () => {
    secret = undefined
    const client = fakeClient()
    await expectAppError(
      gateway(client).run({ feature: 'song.structure', prompt: 'p', schema: ChordsSchema }),
      'NO_API_KEY'
    )
    expect(client.fake.options).toHaveLength(0)
    expect(client.fake.create).not.toHaveBeenCalled()
    expect(rows()).toHaveLength(0)
  })

  it('clave guardada que no se puede descifrar → INVALID_API_KEY', async () => {
    secret = new SecretStoreError('DECRYPTION_FAILED', 'anthropicApiKey', 'x')
    await expectAppError(gateway().run({ feature: 'normalize', prompt: 'p' }), 'INVALID_API_KEY')
  })

  it('cliente con la clave, baseURL fijo y sin log del SDK', async () => {
    const client = fakeClient()
    await gateway(client).run({ feature: 'song.structure', prompt: 'p', schema: ChordsSchema })
    expect(client.fake.options).toEqual([
      expect.objectContaining({ apiKey: API_KEY, baseURL: ANTHROPIC_API_BASE_URL, logLevel: 'off' })
    ])
  })
})

describe('AiGateway.run: llamada y contabilidad', () => {
  it('salida estructurada: valida con zod, registra el uso con su locale y avisa del gasto', async () => {
    const song = createSongsRepository(connection.db).createCover({ title: 'A', artist: 'B' })
    const listener = vi.fn()
    spend.onSpendChanged(listener)
    locale = 'en-GB'
    const client = fakeClient()

    const result = await gateway(client).run({
      feature: 'song.structure',
      songId: song.id,
      system: (lang) => `System in English. Output language: ${lang}`,
      prompt: 'Chords, please',
      schema: ChordsSchema
    })

    const cost = (2_000 * 2 + 1_000 * 10) / MILLION
    expect(result).toMatchObject({
      value: { chords: ['C', 'G'] },
      model: AI_MODELS.sonnet,
      fallbackUsed: false,
      locale: 'en-GB'
    })
    expect(result.costUsd).toBeCloseTo(cost, 12)
    expect(rows()).toEqual([
      expect.objectContaining({
        id: result.usageId,
        feature: 'song.structure',
        songId: song.id,
        model: AI_MODELS.sonnet,
        inputTokens: 2_000,
        outputTokens: 1_000,
        status: 'ok',
        locale: 'en-GB',
        pricingVersion: PRICING_VERSION,
        costUsd: expect.closeTo(cost, 12) as number
      })
    ])
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith(
        expect.objectContaining({ monthUsd: expect.closeTo(cost, 12) as number })
      )
    })
    await expect(spend.getSongCost(song.id)).resolves.toMatchObject({ calls: 1 })

    const params = client.fake.create.mock.calls[0]?.[0]
    expect(params).toMatchObject({
      model: AI_MODELS.sonnet,
      max_tokens: AI_ACTIONS['song.structure'].maxTokens,
      system: 'System in English. Output language: en-GB',
      output_config: {
        effort: AI_ACTIONS['song.structure'].effort,
        format: {
          type: 'json_schema',
          schema: expect.objectContaining({ type: 'object' }) as object
        }
      },
      // Fallback del servidor con Sonnet 5.5.
      betas: [SERVER_FALLBACK_BETA],
      fallbacks: 'default'
    })
    // Parámetros que dan 400 en Sonnet 5.5.
    for (const forbidden of ['thinking', 'temperature', 'top_p', 'top_k', 'tool_choice']) {
      expect(params).not.toHaveProperty(forbidden)
    }
    // Solo JSON Schema: sin la función `parse` del helper.
    expect(params?.output_config?.format).not.toHaveProperty('parse')
  })

  it('texto libre', async () => {
    const client = fakeClient(() =>
      message({
        content: [
          { type: 'text', text: 'Hola, ', citations: null },
          { type: 'text', text: 'mundo', citations: null }
        ]
      })
    )
    const result = await gateway(client).run({ feature: 'normalize', prompt: 'p' })
    expect(result.value).toBe('Hola, mundo')
    // Haiku: sin fallback ni betas; esfuerzo bajo para extracción.
    const params = client.fake.create.mock.calls[0]?.[0]
    expect(params).toMatchObject({ model: AI_MODELS.haiku, output_config: { effort: 'low' } })
    expect(params).not.toHaveProperty('betas')
    expect(params).not.toHaveProperty('fallbacks')
    expect(params?.output_config).not.toHaveProperty('format')
  })

  it('caché de prompts: cache_control de 5 min en el bloque común solo si la acción lo declara (D6)', async () => {
    const client = fakeClient(() =>
      message({
        usage: {
          input_tokens: 100,
          output_tokens: 1_000,
          cache_creation_input_tokens: 3_000,
          cache_creation: { ephemeral_5m_input_tokens: 3_000, ephemeral_1h_input_tokens: 0 },
          cache_read_input_tokens: 5_000
        }
      })
    )
    const run = gateway(client)
    await run.run({
      feature: 'song.structure',
      sharedPrefix: 'DATOS',
      prompt: 'p',
      schema: ChordsSchema
    })
    await run.run({ feature: 'normalize', sharedPrefix: 'DATOS', prompt: 'p' })

    const [cached, plain] = client.fake.create.mock.calls.map((call) => call[0])
    expect(cached?.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'DATOS', cache_control: { type: 'ephemeral' } },
          { type: 'text', text: 'p' }
        ]
      }
    ])
    expect(plain?.messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'text', text: 'DATOS' },
          { type: 'text', text: 'p' }
        ]
      }
    ])
    expect(rows()[0]).toMatchObject({
      cacheWrite5mTokens: 3_000,
      cacheWrite1hTokens: 0,
      cacheReadTokens: 5_000,
      costUsd: expect.closeTo(
        (100 * 2 + 1_000 * 10 + 3_000 * 2.5 + 5_000 * 0.1) / MILLION,
        12
      ) as number
    })
  })

  it('fallback: guarda el modelo que respondió y el coste de cada modelo', async () => {
    const client = fakeClient(() =>
      message({
        model: AI_MODELS.opus,
        usage: {
          iterations: [
            {
              type: 'message',
              model: AI_MODELS.sonnet,
              input_tokens: 1_000,
              output_tokens: 10,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              cache_creation: null
            },
            {
              type: 'fallback_message',
              model: AI_MODELS.opus,
              input_tokens: 1_000,
              output_tokens: 500,
              cache_creation_input_tokens: 0,
              cache_read_input_tokens: 0,
              cache_creation: null
            }
          ]
        }
      })
    )
    const result = await gateway(client).run({
      feature: 'song.structure',
      prompt: 'p',
      schema: ChordsSchema
    })
    const cost = (1_000 * 2 + 10 * 10 + 1_000 * 4 + 500 * 20) / MILLION
    expect(result).toMatchObject({ model: AI_MODELS.opus, fallbackUsed: true })
    expect(result.costUsd).toBeCloseTo(cost, 12)
    expect(rows()[0]).toMatchObject({
      model: AI_MODELS.opus,
      inputTokens: 2_000,
      outputTokens: 510,
      costUsd: expect.closeTo(cost, 12) as number
    })
  })
})

describe('AiGateway.run: acción cara (ADR 0006 D1 paso 3 y D4)', () => {
  const searchUsage = {
    input_tokens: 30_000,
    output_tokens: 2_000,
    server_tool_use: { web_search_requests: 2, web_fetch_requests: 0 }
  }

  it('con búsqueda web, sin confirmar → CONFIRMATION_REQUIRED con la estimación, sin llamar', async () => {
    const client = fakeClient()
    const error = await expectAppError(
      gateway(client).run({ feature: 'song.context', prompt: 'p' }),
      'CONFIRMATION_REQUIRED'
    )
    const estimate = spend.estimateUsd({
      feature: 'song.context',
      promptChars: 1
    })
    // Con el tipo del BCE del XML simulado (1 € = 1,0801 USD).
    expect(error.details).toEqual({
      typicalUsd: expect.closeTo(estimate.typicalUsd, 12) as number,
      worstCaseUsd: expect.closeTo(estimate.worstCaseUsd, 12) as number,
      typicalEur: expect.closeTo(estimate.typicalUsd / 1.0801, 12) as number,
      worstCaseEur: expect.closeTo(estimate.worstCaseUsd / 1.0801, 12) as number
    })
    expect(client.fake.create).not.toHaveBeenCalled()
  })

  it('confirmada: llama con la búsqueda web limitada y cuenta las búsquedas', async () => {
    const client = fakeClient(() =>
      message({
        content: [{ type: 'text', text: 'Contexto', citations: null }],
        usage: searchUsage
      })
    )
    const result = await gateway(client).run({
      feature: 'song.context',
      prompt: 'p',
      confirmedExpensive: true
    })
    expect(client.fake.create.mock.calls[0]?.[0].tools).toEqual([
      { type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 3, allowed_callers: ['direct'] }
    ])
    expect(result.costUsd).toBeCloseTo((30_000 * 2 + 2_000 * 10) / MILLION + 0.02, 12)
    expect(rows()[0]).toMatchObject({ webSearchRequests: 2 })
  })

  it('con los avisos desactivados no pide confirmación', async () => {
    await spend.setSettings({ warnExpensive: false })
    const client = fakeClient(() => message({ content: [], usage: searchUsage }))
    await expect(
      gateway(client).run({ feature: 'song.context', prompt: 'p' })
    ).resolves.toBeDefined()
  })

  it('Opus bajo demanda siempre es cara', async () => {
    await expectAppError(
      gateway().run({ feature: 'suggestion', model: AI_MODELS.opus, prompt: 'p' }),
      'CONFIRMATION_REQUIRED'
    )
  })

  it('una acción barata no pide confirmación', async () => {
    await expect(gateway().run({ feature: 'normalize', prompt: 'p' })).resolves.toBeDefined()
  })
})

describe('AiGateway.run: límite mensual en euros (ADR 0006 D1 paso 2 y D8)', () => {
  /**
   * Gasto previo tal que gasto + peor caso = `totalUsd`. Con un límite de 1 €:
   * BCE (1,0801) deja pasar 1,08005 USD; el valor por defecto (1,08), no.
   */
  function spendUpTo(totalUsd: number) {
    const worst = spend.estimateUsd({ feature: 'normalize', promptChars: 1 }).worstCaseUsd
    spent(totalUsd - worst)
  }

  it('con el tipo del BCE (XML simulado)', async () => {
    await spend.setSettings({ monthlyLimitEur: 1 })
    spendUpTo(1.08005)
    await expect(gateway().run({ feature: 'normalize', prompt: 'p' })).resolves.toBeDefined()
    expect(fxFetch).toHaveBeenCalledOnce()
  })

  it('con el valor por defecto 1,08 si el BCE no responde → BUDGET_EXCEEDED antes de llamar', async () => {
    fxFetch.mockRejectedValue(new TypeError('fetch failed'))
    await spend.setSettings({ monthlyLimitEur: 1 })
    spendUpTo(1.08005)
    const client = fakeClient()
    const error = await expectAppError(
      gateway(client).run({ feature: 'normalize', prompt: 'p' }),
      'BUDGET_EXCEEDED'
    )
    const details = error.details as {
      monthUsd: number
      monthEur: number
      limitUsd: number
      estimateUsd: number
      estimateEur: number
    }
    expect(details).toEqual({
      // Gasto del mes + peor caso = 1,08005 USD > 1 € × 1,08.
      monthUsd: expect.closeTo(1.08005 - details.estimateUsd, 12) as number,
      monthEur: expect.closeTo(details.monthUsd / 1.08, 12) as number,
      limitEur: 1,
      limitUsd: 1.08,
      estimateUsd: expect.any(Number) as number,
      estimateEur: expect.closeTo(details.estimateUsd / 1.08, 12) as number
    })
    expect(client.fake.options).toHaveLength(0)
    expect(client.fake.create).not.toHaveBeenCalled()
  })

  it('con el tipo manual (tiene prioridad)', async () => {
    await spend.setSettings({ monthlyLimitEur: 1, manualUsdPerEur: 0.9 })
    spendUpTo(0.95)
    await expectAppError(gateway().run({ feature: 'normalize', prompt: 'p' }), 'BUDGET_EXCEEDED')
    expect(fxFetch).not.toHaveBeenCalled()
    await spend.setSettings({ manualUsdPerEur: 1.2 })
    await expect(gateway().run({ feature: 'normalize', prompt: 'p' })).resolves.toBeDefined()
  })

  it('sin límite no consulta el tipo de cambio', async () => {
    spent(1_000)
    await expect(gateway().run({ feature: 'normalize', prompt: 'p' })).resolves.toBeDefined()
    expect(fxFetch).not.toHaveBeenCalled()
  })

  it('el límite se comprueba antes que la confirmación', async () => {
    store.set({ [AI_SPEND_SETTING_KEYS.monthlyLimitEur]: '0.01' })
    await expectAppError(gateway().run({ feature: 'song.context', prompt: 'p' }), 'BUDGET_EXCEEDED')
  })

  it('cuenta el peor caso de las llamadas en curso', async () => {
    const worst = spend.estimateUsd({ feature: 'normalize', promptChars: 1 }).worstCaseUsd
    // Cabe una llamada pero no dos (1 € = 1,0801 USD).
    store.set({ [AI_SPEND_SETTING_KEYS.monthlyLimitEur]: String((worst * 1.5) / 1.0801) })
    let release: (value: BetaMessage) => void = () => undefined
    const pending = new Promise<BetaMessage>((resolve) => {
      release = resolve
    })
    const run = gateway(fakeClient(() => pending))
    const first = run.run({ feature: 'normalize', prompt: 'p' })
    await vi.waitFor(() => {
      expect(fxFetch).toHaveBeenCalled()
    })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await expectAppError(run.run({ feature: 'normalize', prompt: 'p' }), 'BUDGET_EXCEEDED')
    release(
      message({
        content: [{ type: 'text', text: 'ok', citations: null }],
        usage: { input_tokens: 1, output_tokens: 1 }
      })
    )
    await expect(first).resolves.toMatchObject({ value: 'ok' })
  })
})

describe('AiGateway.run: respuestas que no sirven', () => {
  it.each([
    ['refusal', 'refusal'],
    ['max_tokens', 'max_tokens'],
    ['model_context_window_exceeded', 'context_window_exceeded'],
    ['tool_use', 'unexpected_stop']
  ] as const)(
    'stop_reason %s → AiResponseError(%s), registrada con su coste',
    async (stop, reason) => {
      const client = fakeClient(() => message({ stop_reason: stop }))
      const error: unknown = await gateway(client)
        .run({ feature: 'song.structure', prompt: 'p', schema: ChordsSchema })
        .catch((reason: unknown) => reason)
      expect(error).toBeInstanceOf(AiResponseError)
      expect((error as AiResponseError).reason).toBe(reason)
      const [row] = rows()
      expect(row).toMatchObject({ status: 'error', costUsd: expect.closeTo(0.014, 12) as number })
      expect((error as AiResponseError).usageId).toBe(row?.id)
    }
  )

  it('turno pausado: lo continúa tal cual y lo registra como una sola llamada', async () => {
    const paused = [{ type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: {} }]
    const responses = [
      message({ stop_reason: 'pause_turn', content: paused }),
      message({ content: [{ type: 'text', text: 'Fin', citations: null }] })
    ]
    const client = fakeClient(() => responses.shift() as BetaMessage)
    const onStart = vi.fn()
    const result = await gateway(client).run({
      feature: 'song.context',
      prompt: 'p',
      confirmedExpensive: true,
      onStart
    })
    expect(onStart).toHaveBeenCalledOnce()
    const [first, second] = client.fake.create.mock.calls.map(([body]) => body)
    expect(second?.tools).toEqual(first?.tools)
    expect(second?.messages.at(-1)).toEqual({ role: 'assistant', content: paused })
    expect(result).toMatchObject({ value: 'Fin', costUsd: expect.closeTo(0.028, 12) as number })
    expect(result.content).toHaveLength(2)
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toMatchObject({ status: 'ok', inputTokens: 4_000, outputTokens: 2_000 })
  })

  it('turno que no deja de pausarse → incomplete, con el coste de las tres peticiones', async () => {
    const client = fakeClient(() => message({ stop_reason: 'pause_turn' }))
    const error: unknown = await gateway(client)
      .run({ feature: 'song.context', prompt: 'p', confirmedExpensive: true })
      .catch((reason: unknown) => reason)
    expect((error as AiResponseError).reason).toBe('incomplete')
    expect(client.fake.create).toHaveBeenCalledTimes(3)
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toMatchObject({ costUsd: expect.closeTo(0.042, 12) as number })
  })

  it('error de la API al continuar: se registra lo que ya se había cobrado', async () => {
    let calls = 0
    const client = fakeClient(() => {
      calls += 1
      if (calls === 1) return message({ stop_reason: 'pause_turn' })
      throw apiError(529, 'overloaded_error', 'x')
    })
    await expectAppError(
      gateway(client).run({ feature: 'song.context', prompt: 'p', confirmedExpensive: true }),
      'SERVICE_UNAVAILABLE'
    )
    expect(rows()).toEqual([
      expect.objectContaining({ status: 'error', costUsd: expect.closeTo(0.014, 12) as number })
    ])
  })

  it('onStart no se llama si la llamada no llega a hacerse', async () => {
    const onStart = vi.fn()
    await expectAppError(
      gateway().run({ feature: 'song.context', prompt: 'p', onStart }),
      'CONFIRMATION_REQUIRED'
    )
    expect(onStart).not.toHaveBeenCalled()
  })

  it.each([
    ['no es JSON', 'Aquí tienes: C, G'],
    ['no cumple el esquema', '{"chords":[1,2]}']
  ])('salida estructurada que %s → invalid_output', async (_case, text) => {
    const client = fakeClient(() => message({ content: [{ type: 'text', text, citations: null }] }))
    const error: unknown = await gateway(client)
      .run({ feature: 'song.structure', prompt: 'p', schema: ChordsSchema })
      .catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(AiResponseError)
    expect((error as AiResponseError).reason).toBe('invalid_output')
    expect(rows()[0]).toMatchObject({ status: 'error' })
    // El log no lleva el contenido de la respuesta.
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain(text)
  })
})

describe('AiGateway.run: errores del proveedor (ADR 0006 D1)', () => {
  it.each([
    [
      '402 billing_error',
      () => apiError(402, 'billing_error', 'Payment required'),
      'CREDIT_EXHAUSTED'
    ],
    [
      '400 credit balance',
      () =>
        apiError(
          400,
          'invalid_request_error',
          'Your credit balance is too low to access the Anthropic API.'
        ),
      'CREDIT_EXHAUSTED'
    ],
    [
      '400 límite de la consola',
      () =>
        apiError(
          400,
          'invalid_request_error',
          'You have reached your specified workspace API usage limits.'
        ),
      'PROVIDER_LIMIT'
    ],
    [
      '429 enforced_spend_limit_reached',
      () => apiError(429, 'rate_limit_error', 'Limit', 'enforced_spend_limit_reached'),
      'PROVIDER_LIMIT'
    ],
    ['401', () => apiError(401, 'authentication_error', 'invalid x-api-key'), 'INVALID_API_KEY'],
    ['429', () => apiError(429, 'rate_limit_error', 'Too many requests'), 'RATE_LIMITED'],
    ['529', () => apiError(529, 'overloaded_error', 'Overloaded'), 'SERVICE_UNAVAILABLE']
  ])('%s → %s, registrada con status error y coste 0', async (_name, makeError, code) => {
    const client = fakeClient(() => Promise.reject(makeError()))
    const error = await expectAppError(
      gateway(client).run({ feature: 'normalize', prompt: 'p' }),
      code
    )
    expect(rows()).toEqual([
      expect.objectContaining({ status: 'error', costUsd: 0, model: AI_MODELS.haiku, locale: 'es' })
    ])
    // La clave no aparece ni en el error ni en el log.
    expect(error.message).not.toContain(API_KEY)
    expect(JSON.stringify([logger.warn.mock.calls, logger.error.mock.calls])).not.toContain(API_KEY)
  })

  it('sin conexión → NETWORK_ERROR, sin registro (no ha llegado a la API)', async () => {
    const client = fakeClient(() =>
      Promise.reject(new APIConnectionError({ message: 'fetch failed' }))
    )
    await expectAppError(
      gateway(client).run({ feature: 'normalize', prompt: 'p' }),
      'NETWORK_ERROR'
    )
    expect(rows()).toHaveLength(0)
  })

  it('cancelada → CANCELLED', async () => {
    const controller = new AbortController()
    controller.abort()
    const client = fakeClient(() => Promise.reject(new Error('aborted')))
    await expectAppError(
      gateway(client).run({ feature: 'normalize', prompt: 'p', signal: controller.signal }),
      'CANCELLED'
    )
  })

  it('un error que no es de la API sube tal cual (dispatch lo convierte en INTERNAL)', async () => {
    const bug = new TypeError('bug')
    const client = fakeClient(() => Promise.reject(bug))
    await expect(gateway(client).run({ feature: 'normalize', prompt: 'p' })).rejects.toBe(bug)
  })
})
