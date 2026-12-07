/**
 * Tabla de precios de Claude en código (ADR 0006 D2), en **USD por millón de
 * tokens** (MTok), con su fecha (`PRICING_VERSION`, que se guarda en cada fila
 * de `ai_usage`).
 *
 * Fuente: tabla de la ADR 0006 (precios comprobados el 2026-12-04 en
 * https://platform.claude.com/docs/en/about-claude/pricing) y el ticket SONA-30.
 * Coinciden. Lo que la ADR no recoge se ha completado así:
 * - Escritura de caché de 1 h = 2 × la entrada (multiplicador estándar); la de
 *   5 min = 1,25 × la entrada (coincide con la ADR).
 * - Haiku 5.5 con prompts de más de 100 k tokens: entrada 0,50 y salida 2,50
 *   (ticket SONA-30). Sus precios de caché se **derivan** con las mismas
 *   proporciones que el tramo corto (escritura 1,25× / 2×, lectura 0,1×): no
 *   están en la ADR y quedan por verificar.
 *
 * La tabla se actualiza a mano: si cambian los precios, se cambia aquí y se
 * sube `PRICING_VERSION` (las filas antiguas conservan el suyo).
 */
import { AI_MODELS } from './models'

/** Fecha de la tabla de precios. */
export const PRICING_VERSION = '2026-12-04'

/** Precio por búsqueda web: 10 USD por 1.000 búsquedas (las fallidas no se cobran). */
export const WEB_SEARCH_USD_PER_REQUEST = 0.01

const PER_MILLION = 1_000_000

/** Precios de un tramo, en USD por MTok. */
export interface TokenPrices {
  input: number
  output: number
  cacheWrite5m: number
  cacheWrite1h: number
  cacheRead: number
}

export interface ModelPricing extends TokenPrices {
  /**
   * Tramo de contexto largo: si el prompt de una iteración (entrada + escrituras
   * y lecturas de caché) supera `thresholdTokens`, se usan estos precios.
   */
  longContext?: TokenPrices & { thresholdTokens: number }
}

export const MODEL_PRICING: Readonly<Record<string, ModelPricing>> = {
  [AI_MODELS.sonnet]: {
    input: 2,
    output: 10,
    cacheWrite5m: 2.5,
    cacheWrite1h: 4,
    cacheRead: 0.1
  },
  [AI_MODELS.haiku]: {
    input: 0.1,
    output: 0.5,
    cacheWrite5m: 0.125,
    cacheWrite1h: 0.2,
    cacheRead: 0.01,
    longContext: {
      thresholdTokens: 100_000,
      input: 0.5,
      output: 2.5,
      cacheWrite5m: 0.625,
      cacheWrite1h: 1,
      cacheRead: 0.05
    }
  },
  [AI_MODELS.opus]: {
    input: 4,
    output: 20,
    cacheWrite5m: 5,
    cacheWrite1h: 8,
    cacheRead: 0.2
  }
}

/** Tokens de una llamada (o de una iteración) con un modelo. */
export interface TokenCounts {
  inputTokens: number
  outputTokens: number
  cacheWrite5mTokens: number
  cacheWrite1hTokens: number
  cacheReadTokens: number
}

export const ZERO_TOKENS: Readonly<TokenCounts> = {
  inputTokens: 0,
  outputTokens: 0,
  cacheWrite5mTokens: 0,
  cacheWrite1hTokens: 0,
  cacheReadTokens: 0
}

export interface PricingLogger {
  warn: (message: string) => void
}

/** Id conocido de la tabla para un modelo (admite un sufijo de fecha: `claude-sonnet-5-5-20261201`). */
export function knownPricingModel(model: string): string | undefined {
  if (model in MODEL_PRICING) return model
  return Object.keys(MODEL_PRICING).find((known) => model.startsWith(`${known}-`))
}

/** El modelo conocido más caro (por precio de salida): se aplica a los desconocidos (ADR 0006 D2). */
export function mostExpensiveKnownModel(): string {
  const [first, ...rest] = Object.entries(MODEL_PRICING)
  if (!first) throw new Error('La tabla de precios está vacía')
  return rest.reduce((max, entry) => (entry[1].output > max[1].output ? entry : max), first)[0]
}

/**
 * Precios de un modelo. Si no está en la tabla, los del más caro conocido y un
 * aviso en el log (sin datos de la usuaria: solo el id del modelo).
 */
export function pricingFor(model: string, logger?: PricingLogger): ModelPricing {
  const known = knownPricingModel(model)
  if (known !== undefined) return MODEL_PRICING[known] as ModelPricing
  const fallback = mostExpensiveKnownModel()
  logger?.warn(
    `[ai] Modelo sin precio en la tabla (${model}): se aplica el de ${fallback} (${PRICING_VERSION})`
  )
  return MODEL_PRICING[fallback] as ModelPricing
}

/** Tokens de prompt de una iteración (lo que decide el tramo de contexto largo). */
export function promptTokens(tokens: TokenCounts): number {
  return (
    tokens.inputTokens +
    tokens.cacheWrite5mTokens +
    tokens.cacheWrite1hTokens +
    tokens.cacheReadTokens
  )
}

/** Coste en USD de unos tokens con un modelo. */
export function tokenCostUsd(model: string, tokens: TokenCounts, logger?: PricingLogger): number {
  const pricing = pricingFor(model, logger)
  const long = pricing.longContext
  const prices: TokenPrices = long && promptTokens(tokens) > long.thresholdTokens ? long : pricing
  return (
    (tokens.inputTokens * prices.input +
      tokens.outputTokens * prices.output +
      tokens.cacheWrite5mTokens * prices.cacheWrite5m +
      tokens.cacheWrite1hTokens * prices.cacheWrite1h +
      tokens.cacheReadTokens * prices.cacheRead) /
    PER_MILLION
  )
}

/** Coste de las búsquedas web. */
export function webSearchCostUsd(requests: number): number {
  return Math.max(0, requests) * WEB_SEARCH_USD_PER_REQUEST
}
