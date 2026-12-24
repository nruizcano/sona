/**
 * Pasarela única de IA (ADR 0006 D1, ADR 0001 D6). **Toda** llamada que genere
 * contenido con Claude pasa por `AiGateway.run`; ninguna otra parte del código
 * llama a la API. La única excepción es la prueba de la clave
 * (`keyTester.ts`): lista modelos, no gasta tokens, prueba una clave que aún no
 * está guardada y no debe bloquearse por el límite ni pedir confirmación.
 *
 * Pasos de `run` (D1):
 * 1. Clave guardada (`anthropicApiKey`); sin clave → `NO_API_KEY` sin tocar la red.
 * 2. Estimación previa (D3). Con límite mensual: si gasto del mes + llamadas en
 *    curso + peor caso > límite (EUR → USD con el tipo de D8) → `BUDGET_EXCEEDED`.
 * 3. Acción cara (D4) con avisos activos y sin `confirmedExpensive` →
 *    `CONFIRMATION_REQUIRED` con la estimación (en USD y EUR).
 * 4. Llamada con límites duros: `max_tokens` y esfuerzo por acción, búsqueda web
 *    con `max_uses` (y lectura de páginas con `max_uses` y `max_content_tokens`), caché de *prompts* en el bloque común si la acción lo
 *    declara (D6), salida estructurada (`output_config.format`) y, con Sonnet
 *    5.5, *fallback* del servidor ante rechazos.
 * 5. Registro del `usage` real en `ai_usage` con su coste por modelo y su
 *    `locale` (ADR 0012 D9/D10), también si la respuesta no sirve (los tokens se
 *    cobran). Si la API rechaza la llamada (sin saldo, límite…), una fila con
 *    `status = 'error'` y coste 0.
 * 6. Aviso de "gasto cambiado" (`SpendService.onSpendChanged`, que
 *    `src/main/index.ts` conecta al evento IPC `ai:spendChanged`).
 *
 * **Turno pausado** (`pause_turn`, solo con búsqueda web): se reenvía lo recibido
 * tal cual hasta `MAX_TURN_CONTINUATIONS` veces. Es una sola llamada para quien la
 * pide: una fila en `ai_usage` con la suma, y `content` con todos los bloques.
 *
 * **Búsqueda web y salida estructurada no se combinan**: con
 * `output_config.format` la respuesta no trae citas (y la documentación no
 * asegura que Sonnet 5.5 lo acepte). Las acciones con búsqueda piden texto con
 * secciones (`taggedResponse.ts`).
 *
 * Validación de la respuesta: se comprueba `stop_reason` antes de leer
 * `content` y la salida estructurada se valida con zod aquí (además de pedirla
 * con el JSON Schema que genera el helper del SDK).
 *
 * Seguridad: la clave no sale de esta función (ni a logs ni a errores);
 * `baseURL` fijo; el log nunca lleva prompts ni respuestas, solo la `feature`,
 * el modelo, el motivo y el coste.
 */
import Anthropic, { APIError, APIUserAbortError, type ClientOptions } from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import type {
  BetaContentBlock,
  BetaJSONOutputFormat,
  BetaMessage,
  BetaTextBlockParam,
  MessageCreateParamsNonStreaming
} from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type * as z from 'zod'
import type { Locale } from '@shared/i18n/locales'
import type { AiResponseFailureReason } from '@shared/ipc/errors'
import type { AiUsageRecord, AiUsageRepository } from '../db/repositories/aiUsage'
import { AppError } from '../ipc/errors'
import { isSecretStoreError, type SecretStore } from '../secrets/store'
import {
  getActionSpec,
  SERVER_FALLBACK_BETA,
  usesServerFallback,
  WEB_FETCH_TOOL_TYPE,
  WEB_SEARCH_TOOL_TYPE,
  type AiActionSpec,
  type AiFeature
} from './actions'
import { ANTHROPIC_ERROR_MESSAGES, classifyAnthropicError, describeAnthropicError } from './errors'
import type { CostEstimate } from './estimates'
import { eurToUsd, usdToEur, type FxService } from './fx'
import { ANTHROPIC_API_BASE_URL } from './keyTester'
import type { AiModelId } from './models'
import { PRICING_VERSION, ZERO_TOKENS } from './pricing'
import type { SpendService } from './spend'
import { mergeUsage, summarizeUsage, type UsageSummary } from './usage'

/** Espera máxima por intento (las llamadas con búsqueda web pueden tardar). */
export const GATEWAY_TIMEOUT_MS = 180_000
/** Reintentos del SDK ante fallos temporales (429, 5xx, red). */
export const GATEWAY_MAX_RETRIES = 2
/** Veces que se continúa un turno que el servidor ha pausado (`pause_turn`). */
export const MAX_TURN_CONTINUATIONS = 2

// --- Peticiones y resultados --------------------------------------------------

interface AiRequestBase {
  feature: AiFeature
  /** Canción a la que se imputa el coste (coste por ficha, ADR 0006 D5). */
  songId?: string | null
  /** Modelo distinto del de la acción (p. ej. Opus bajo demanda; siempre cara). */
  model?: AiModelId
  /**
   * *System prompt*. Si es una función, recibe el idioma efectivo de `main`
   * (ADR 0012 D9): el mismo que se guarda en `ai_usage.locale`.
   */
  system?: string | ((locale: Locale) => string)
  /**
   * Bloque común que va primero en el mensaje (p. ej. los datos de la
   * canción). Lleva `cache_control` de 5 min si la acción usa caché (D6).
   */
  sharedPrefix?: string
  /** Petición concreta (va después del bloque común). */
  prompt: string
  /** La interfaz ya ha pedido confirmación de una acción cara (D1 paso 3). */
  confirmedExpensive?: boolean
  signal?: AbortSignal
  /**
   * Se llama una vez, justo antes de la primera petición a la API: ya hay
   * clave, cabe en el límite y está confirmada. Para mostrar «generando».
   */
  onStart?: () => void
}

/** Petición con salida estructurada validada con zod (ADR 0008 D3). */
export interface AiJsonRequest<T> extends AiRequestBase {
  schema: z.ZodType<T>
}

/** Petición con salida en texto libre. */
export interface AiTextRequest extends AiRequestBase {
  schema?: undefined
}

export interface AiResult<T> {
  value: T
  /** Texto de la respuesta (los bloques `text` unidos). */
  text: string
  /** Bloques de la respuesta (citas de la búsqueda web, etc.). */
  content: BetaContentBlock[]
  /** Fila de `ai_usage` (para `song_field_values.ai_usage_id`); `null` si no se pudo guardar. */
  usageId: string | null
  /** Modelo que dio la respuesta (con *fallback*, el sustituto): va a la procedencia. */
  model: string
  fallbackUsed: boolean
  costUsd: number
  /** Idioma en que se pidió la respuesta. */
  locale: Locale
  estimate: CostEstimate
}

/** Por qué una respuesta cobrada no sirve (`AI_RESPONSE_FAILURES`, contrato IPC). */
export type AiResponseFailure = AiResponseFailureReason

/**
 * Respuesta de Claude que se ha cobrado (y registrado) pero no se puede usar.
 * Quien llama la traduce a `AI_RESPONSE_UNUSABLE` (contrato IPC). El mensaje no
 * lleva el contenido de la respuesta.
 */
export class AiResponseError extends Error {
  readonly reason: AiResponseFailure
  readonly usageId: string | null
  readonly costUsd: number

  constructor(reason: AiResponseFailure, usageId: string | null, costUsd: number) {
    super(`La respuesta de Claude no se puede usar (${reason})`)
    this.name = 'AiResponseError'
    this.reason = reason
    this.usageId = usageId
    this.costUsd = costUsd
  }
}

export interface AiGateway {
  run<T>(request: AiJsonRequest<T>): Promise<AiResult<T>>
  run(request: AiTextRequest): Promise<AiResult<string>>
}

// --- Dependencias ---------------------------------------------------------------

/** Lo que la pasarela usa del cliente (`Anthropic`): para inyectar un doble en los tests. */
export interface AiMessagesClient {
  beta: {
    messages: {
      create(
        body: MessageCreateParamsNonStreaming,
        options?: { signal?: AbortSignal }
      ): PromiseLike<BetaMessage>
    }
  }
}

export type AiClientFactory = (options: ClientOptions) => AiMessagesClient

export const createGatewayClient: AiClientFactory = (options) => new Anthropic(options)

export interface GatewayLogger {
  warn: (message: string) => void
  error: (message: string, ...extra: unknown[]) => void
}

export interface AiGatewayDeps {
  secrets: Pick<SecretStore, 'getSecret'>
  repository: Pick<AiUsageRepository, 'insert'>
  spend: Pick<SpendService, 'estimateUsd' | 'getMonthUsd' | 'getSettings' | 'notifySpendChanged'>
  fx: Pick<FxService, 'getRate'>
  /** Idioma efectivo de `main` (`I18nService.getEffectiveLocale`). */
  getLocale: () => Locale
  createClient?: AiClientFactory
  logger?: GatewayLogger
}

/** Opciones del cliente (exportado para los tests). */
export function gatewayClientOptions(apiKey: string): ClientOptions {
  return {
    apiKey,
    // Fijo: así `ANTHROPIC_BASE_URL` del entorno no puede desviar la clave.
    baseURL: ANTHROPIC_API_BASE_URL,
    timeout: GATEWAY_TIMEOUT_MS,
    maxRetries: GATEWAY_MAX_RETRIES,
    logLevel: 'off'
  }
}

/** Formato de salida estructurada a partir de un esquema de zod (helper del SDK). */
export function toOutputFormat(schema: z.ZodType): BetaJSONOutputFormat {
  // El helper añade una función `parse` (para `messages.parse`); se quita para
  // mandar solo el JSON Schema.
  const { type, schema: jsonSchema } = betaZodOutputFormat(schema)
  return { type, schema: jsonSchema }
}

interface BuildParamsInput {
  spec: AiActionSpec
  model: string
  system: string | undefined
  sharedPrefix: string | undefined
  prompt: string
  format: BetaJSONOutputFormat | undefined
}

/** Parámetros de la llamada (exportado para los tests). */
export function buildMessageParams(input: BuildParamsInput): MessageCreateParamsNonStreaming {
  const { spec, model, system, sharedPrefix, prompt, format } = input
  const content: BetaTextBlockParam[] = []
  if (sharedPrefix) {
    content.push(
      spec.promptCache
        ? { type: 'text', text: sharedPrefix, cache_control: { type: 'ephemeral' } }
        : { type: 'text', text: sharedPrefix }
    )
  }
  content.push({ type: 'text', text: prompt })

  return {
    model,
    max_tokens: spec.maxTokens,
    messages: [{ role: 'user', content }],
    // Sin `thinking` (adaptativo por defecto), sin `temperature`/`top_p`/`top_k`
    // y sin `tool_choice` forzado: dan 400 en Sonnet 5.5.
    output_config: format ? { effort: spec.effort, format } : { effort: spec.effort },
    ...(system ? { system } : {}),
    ...(spec.webSearch
      ? {
          tools: [
            {
              type: WEB_SEARCH_TOOL_TYPE,
              name: 'web_search',
              max_uses: spec.webSearch.maxUses,
              // Sin filtrado dinámico (ejecución de código): así `max_uses` limita
              // también un turno pausado y no hay contenedor que mantener.
              allowed_callers: ['direct']
            },
            ...(spec.webFetch
              ? [
                  {
                    type: WEB_FETCH_TOOL_TYPE as typeof WEB_FETCH_TOOL_TYPE,
                    name: 'web_fetch' as const,
                    max_uses: spec.webFetch.maxUses,
                    max_content_tokens: spec.webFetch.maxContentTokens
                  }
                ]
              : [])
          ]
        }
      : {}),
    ...(usesServerFallback(model)
      ? { betas: [SERVER_FALLBACK_BETA], fallbacks: 'default' as const }
      : {})
  }
}

/** Texto de la respuesta: los bloques `text` unidos. */
export function responseText(content: readonly BetaContentBlock[]): string {
  return content
    .filter((block): block is Extract<BetaContentBlock, { type: 'text' }> => block.type === 'text')
    .map((block) => block.text)
    .join('')
}

/** Motivo de fallo según `stop_reason`, o `null` si la respuesta está completa. */
export function stopFailure(stopReason: string | null): AiResponseFailure | null {
  switch (stopReason) {
    case 'end_turn':
    case 'stop_sequence':
      return null
    case 'refusal':
      return 'refusal'
    case 'max_tokens':
      return 'max_tokens'
    case 'model_context_window_exceeded':
      return 'context_window_exceeded'
    case 'pause_turn':
      return 'incomplete'
    default:
      return 'unexpected_stop'
  }
}

// --- Pasarela ---------------------------------------------------------------------

export function createAiGateway(deps: AiGatewayDeps): AiGateway {
  const { secrets, repository, spend, fx, getLocale } = deps
  const createClient = deps.createClient ?? createGatewayClient
  const logger: GatewayLogger = deps.logger ?? console
  /** Peor caso de las llamadas en curso: cuenta para el límite (llamadas simultáneas). */
  let reservedUsd = 0

  const readApiKey = async (): Promise<string> => {
    let key: string | undefined
    try {
      key = await secrets.getSecret('anthropicApiKey')
    } catch (error) {
      if (isSecretStoreError(error)) {
        if (error.code === 'DECRYPTION_FAILED') {
          throw new AppError('INVALID_API_KEY', 'No se puede descifrar la clave guardada')
        }
        throw new AppError('ENCRYPTION_UNAVAILABLE', 'El cifrado del sistema no está disponible')
      }
      throw error
    }
    if (!key) throw new AppError('NO_API_KEY', 'No hay clave de la API de Claude')
    return key
  }

  const checkBudget = async (estimate: CostEstimate): Promise<void> => {
    const { monthlyLimitEur } = spend.getSettings()
    if (monthlyLimitEur === null) return
    const rate = await fx.getRate()
    const limitUsd = eurToUsd(monthlyLimitEur, rate)
    const monthUsd = spend.getMonthUsd()
    if (monthUsd + reservedUsd + estimate.worstCaseUsd > limitUsd) {
      throw new AppError('BUDGET_EXCEEDED', 'La llamada superaría el límite mensual de IA', {
        monthUsd,
        monthEur: usdToEur(monthUsd, rate),
        limitEur: monthlyLimitEur,
        limitUsd,
        estimateUsd: estimate.worstCaseUsd,
        estimateEur: usdToEur(estimate.worstCaseUsd, rate)
      })
    }
  }

  /** Guarda una fila; si falla, lo registra y devuelve `null` (la respuesta ya está pagada). */
  const record = (row: AiUsageRecord): string | null => {
    try {
      return repository.insert(row)
    } catch (error) {
      logger.error(`[ai] No se ha podido registrar el gasto de ${row.feature}`, error)
      return null
    }
  }

  const usageRow = (
    base: Pick<AiUsageRecord, 'feature' | 'songId' | 'locale'>,
    status: AiUsageRecord['status'],
    model: string,
    summary: UsageSummary | null
  ): AiUsageRecord => ({
    ...base,
    model,
    ...(summary ? summary.totals : ZERO_TOKENS),
    webSearchRequests: summary?.webSearchRequests ?? 0,
    costUsd: summary?.costUsd ?? 0,
    pricingVersion: PRICING_VERSION,
    status
  })

  async function run(request: AiJsonRequest<unknown> | AiTextRequest): Promise<AiResult<unknown>> {
    const spec = getActionSpec(request.feature)
    const model = request.model ?? spec.model
    const locale = getLocale()

    // 1. Clave.
    const apiKey = await readApiKey()

    // 2. Estimación y límite.
    const system = typeof request.system === 'function' ? request.system(locale) : request.system
    const format = request.schema ? toOutputFormat(request.schema) : undefined
    const promptChars =
      (system?.length ?? 0) +
      (request.sharedPrefix?.length ?? 0) +
      request.prompt.length +
      (format ? JSON.stringify(format.schema).length : 0)
    const estimate = spend.estimateUsd({ feature: request.feature, model, promptChars })
    await checkBudget(estimate)

    // 3. Acción cara.
    if (
      estimate.expensive &&
      spend.getSettings().warnExpensive &&
      request.confirmedExpensive !== true
    ) {
      // El tipo solo se pide aquí (no en cada llamada) para dar los euros (H-073 CA3).
      const rate = await fx.getRate()
      throw new AppError('CONFIRMATION_REQUIRED', 'La acción es cara y necesita confirmación', {
        typicalUsd: estimate.typicalUsd,
        worstCaseUsd: estimate.worstCaseUsd,
        typicalEur: usdToEur(estimate.typicalUsd, rate),
        worstCaseEur: usdToEur(estimate.worstCaseUsd, rate)
      })
    }

    // 4. Llamada.
    const params = buildMessageParams({
      spec,
      model,
      system,
      sharedPrefix: request.sharedPrefix,
      prompt: request.prompt,
      format
    })
    const base = { feature: request.feature, songId: request.songId ?? null, locale }
    const client = createClient(gatewayClientOptions(apiKey))
    let message: BetaMessage
    /** Uso de las peticiones ya cobradas de este turno. */
    let summary: UsageSummary | null = null
    const blocks: BetaContentBlock[] = []
    const send = async (body: MessageCreateParamsNonStreaming): Promise<BetaMessage> => {
      const response = await client.beta.messages.create(
        body,
        request.signal ? { signal: request.signal } : undefined
      )
      const usage = summarizeUsage(response, model, logger)
      summary = summary ? mergeUsage(summary, usage) : usage
      blocks.push(...response.content)
      return response
    }
    request.onStart?.()
    reservedUsd += estimate.worstCaseUsd
    try {
      message = await send(params)
      const messages = [...params.messages]
      for (let n = 0; message.stop_reason === 'pause_turn' && n < MAX_TURN_CONTINUATIONS; n++) {
        messages.push({ role: 'assistant', content: message.content })
        message = await send({
          ...params,
          messages: [...messages],
          ...(message.container ? { container: message.container.id } : {})
        })
      }
    } catch (error) {
      // Falla al continuar un turno pausado: lo anterior ya se ha cobrado.
      const billed = summary as UsageSummary | null
      if (billed) {
        record(usageRow(base, 'error', billed.servedModel, billed))
        void spend.notifySpendChanged()
      }
      if (request.signal?.aborted || error instanceof APIUserAbortError) {
        throw new AppError('CANCELLED', 'Llamada a Claude cancelada')
      }
      const code = classifyAnthropicError(error)
      // No es un error de la API (un bug): que lo convierta `dispatch` en INTERNAL.
      if (code === null) throw error
      logger.warn(
        `[ai] La llamada de ${request.feature} ha fallado (${code}): ${describeAnthropicError(error)}`
      )
      // La API ha respondido con un error: no se cobra, pero queda constancia (D1).
      if (!billed && error instanceof APIError && typeof error.status === 'number') {
        record(usageRow(base, 'error', model, null))
      }
      throw new AppError(code, ANTHROPIC_ERROR_MESSAGES[code])
    } finally {
      reservedUsd -= estimate.worstCaseUsd
    }

    // 5. Contabilidad (antes de mirar si la respuesta sirve: los tokens se cobran).
    const total: UsageSummary = summary ?? summarizeUsage(message, model, logger)
    let failure = stopFailure(message.stop_reason)
    let value: unknown
    const text = failure === null ? responseText(blocks) : ''
    if (failure === null) {
      if (request.schema) {
        try {
          const parsed = request.schema.safeParse(JSON.parse(text) as unknown)
          if (parsed.success) value = parsed.data
          else failure = 'invalid_output'
        } catch {
          failure = 'invalid_output'
        }
      } else {
        value = text
      }
    }
    const usageId = record(
      usageRow(base, failure === null ? 'ok' : 'error', total.servedModel, total)
    )

    // 6. Aviso de gasto cambiado (no bloquea la respuesta).
    void spend.notifySpendChanged()

    if (failure !== null) {
      logger.warn(
        `[ai] Respuesta no utilizable de ${request.feature} (${failure}, stop_reason=${String(message.stop_reason)}, modelo=${total.servedModel}, coste=${total.costUsd.toFixed(4)} USD)`
      )
      throw new AiResponseError(failure, usageId, total.costUsd)
    }

    return {
      value,
      text,
      content: blocks,
      usageId,
      model: total.servedModel,
      fallbackUsed: total.fallbackUsed,
      costUsd: total.costUsd,
      locale,
      estimate
    }
  }

  return { run: run as AiGateway['run'] }
}
