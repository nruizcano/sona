/**
 * Contabilidad de una respuesta de Claude (ADR 0006 D1 paso 5 y D2): convierte
 * el `usage` de la respuesta en tokens por modelo y en coste en USD.
 *
 * - **Por modelo realmente usado.** Con el *fallback* del servidor (Sonnet 5.5
 *   rechaza y otro modelo responde), `usage.iterations` trae una entrada por
 *   intento, cada una con su `model`: el intento rechazado (`message`) y el que
 *   sirvió la respuesta (`fallback_message`). El coste se calcula entrada a
 *   entrada con el precio de su modelo. Si una entrada no trae modelo, es el
 *   pedido. Sin `iterations`, se usa el `usage` de primer nivel con el modelo de
 *   la respuesta.
 * - **Caché:** `cache_creation` desglosa las escrituras en 5 min y 1 h. Si no
 *   viene, todas las escrituras se cuentan como de 5 min (el TTL que usa Sona).
 * - **Búsqueda web:** `server_tool_use.web_search_requests` × 0,01 USD.
 */
import type {
  BetaCacheCreation,
  BetaIterationsUsage,
  BetaUsage
} from '@anthropic-ai/sdk/resources/beta/messages/messages'
import {
  ZERO_TOKENS,
  tokenCostUsd,
  webSearchCostUsd,
  type PricingLogger,
  type TokenCounts
} from './pricing'

/** Lo que se usa de una respuesta (para poder construirla en los tests). */
export interface UsageSource {
  /** Modelo que dio la respuesta (con *fallback*, el del último intento). */
  model: string
  usage: Pick<
    BetaUsage,
    | 'input_tokens'
    | 'output_tokens'
    | 'cache_creation_input_tokens'
    | 'cache_read_input_tokens'
    | 'cache_creation'
    | 'server_tool_use'
  > & { iterations?: BetaIterationsUsage | null }
}

export interface ModelUsage extends TokenCounts {
  model: string
}

export interface UsageSummary {
  /** Modelo que sirvió la respuesta (el que se guarda en `ai_usage.model`). */
  servedModel: string
  /** Si la respuesta la dio un modelo de *fallback*. */
  fallbackUsed: boolean
  /** Tokens agrupados por modelo, en orden de aparición. */
  byModel: ModelUsage[]
  /** Suma de todos los modelos (columnas de `ai_usage`). */
  totals: TokenCounts
  webSearchRequests: number
  /** Coste total en USD (tokens por modelo + búsquedas). */
  costUsd: number
}

const nonNegative = (value: number | null | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0

/** Reparte las escrituras de caché en 5 min y 1 h. */
function cacheWrites(
  total: number | null | undefined,
  breakdown: BetaCacheCreation | null | undefined
): Pick<TokenCounts, 'cacheWrite5mTokens' | 'cacheWrite1hTokens'> {
  if (breakdown) {
    return {
      cacheWrite5mTokens: nonNegative(breakdown.ephemeral_5m_input_tokens),
      cacheWrite1hTokens: nonNegative(breakdown.ephemeral_1h_input_tokens)
    }
  }
  return { cacheWrite5mTokens: nonNegative(total), cacheWrite1hTokens: 0 }
}

function addTokens(a: TokenCounts, b: TokenCounts): TokenCounts {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheWrite5mTokens: a.cacheWrite5mTokens + b.cacheWrite5mTokens,
    cacheWrite1hTokens: a.cacheWrite1hTokens + b.cacheWrite1hTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens
  }
}

/** Suma el uso de dos peticiones del mismo turno (`pause_turn`). */
export function mergeUsage(a: UsageSummary, b: UsageSummary): UsageSummary {
  const byModel = new Map<string, TokenCounts>()
  for (const { model, ...tokens } of [...a.byModel, ...b.byModel]) {
    byModel.set(model, addTokens(byModel.get(model) ?? ZERO_TOKENS, tokens))
  }
  return {
    servedModel: b.servedModel,
    fallbackUsed: a.fallbackUsed || b.fallbackUsed,
    byModel: [...byModel].map(([model, tokens]) => ({ model, ...tokens })),
    totals: addTokens(a.totals, b.totals),
    webSearchRequests: a.webSearchRequests + b.webSearchRequests,
    costUsd: a.costUsd + b.costUsd
  }
}

/**
 * Resume el `usage` de una respuesta.
 * @param requestedModel modelo pedido (para las iteraciones que no traen modelo).
 */
export function summarizeUsage(
  source: UsageSource,
  requestedModel: string,
  logger?: PricingLogger
): UsageSummary {
  const { usage } = source
  const entries: { model: string; tokens: TokenCounts }[] = []
  let fallbackUsed = false
  let servedModel = source.model

  const iterations = usage.iterations ?? []
  if (iterations.length > 0) {
    for (const iteration of iterations) {
      const model =
        'model' in iteration && typeof iteration.model === 'string' && iteration.model
          ? iteration.model
          : requestedModel
      if (iteration.type === 'fallback_message') {
        fallbackUsed = true
        servedModel = model
      }
      entries.push({
        model,
        tokens: {
          inputTokens: nonNegative(iteration.input_tokens),
          outputTokens: nonNegative(iteration.output_tokens),
          cacheReadTokens: nonNegative(iteration.cache_read_input_tokens),
          ...cacheWrites(iteration.cache_creation_input_tokens, iteration.cache_creation)
        }
      })
    }
  } else {
    entries.push({
      model: source.model || requestedModel,
      tokens: {
        inputTokens: nonNegative(usage.input_tokens),
        outputTokens: nonNegative(usage.output_tokens),
        cacheReadTokens: nonNegative(usage.cache_read_input_tokens),
        ...cacheWrites(usage.cache_creation_input_tokens, usage.cache_creation)
      }
    })
  }

  const byModelMap = new Map<string, TokenCounts>()
  let costUsd = 0
  for (const { model, tokens } of entries) {
    // El tramo de contexto largo se decide por iteración: se calcula aquí y no
    // con los totales por modelo.
    costUsd += tokenCostUsd(model, tokens, logger)
    byModelMap.set(model, addTokens(byModelMap.get(model) ?? ZERO_TOKENS, tokens))
  }

  const webSearchRequests = nonNegative(usage.server_tool_use?.web_search_requests)
  costUsd += webSearchCostUsd(webSearchRequests)

  const byModel = [...byModelMap].map(([model, tokens]) => ({ model, ...tokens }))
  const totals = byModel.reduce<TokenCounts>((sum, item) => addTokens(sum, item), ZERO_TOKENS)

  return { servedModel, fallbackUsed, byModel, totals, webSearchRequests, costUsd }
}
