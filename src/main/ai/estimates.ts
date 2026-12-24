/**
 * Estimación previa del coste de una acción de IA (ADR 0006 D3) y regla de
 * "acción cara" (D4). Funciones puras: los registros de `ai_usage` los pasa
 * quien llama.
 *
 * - Entrada: longitud del prompt / 3,5 caracteres por token × 1,3 de margen
 *   (tokenizador nuevo). No se usa el endpoint de conteo de tokens.
 * - Salida: `max_tokens` × 0,6 (típica) y × 1 (peor caso).
 * - Búsqueda web: `max_uses` × 0,01 USD + `max_uses` × 8.000 tokens de entrada.
 * - Lectura de páginas: `max_uses` × `max_content_tokens`, solo en el peor caso
 *   (en la prueba de SONA-53 casi nunca abrió ninguna).
 * - Recalibrado: con ≥ 5 registros correctos de la `feature` y el idioma (o, si
 *   no, de la `feature`; ADR 0012 D9), la típica pasa a ser la **mediana real**.
 *   El peor caso nunca baja de la típica.
 * - No se descuenta la caché de *prompts* (la estimación queda del lado caro) ni
 *   el intento rechazado de un *fallback* (raro).
 */
import type { AiActionSpec } from './actions'
import { isOpusModel } from './models'
import { tokenCostUsd, webSearchCostUsd, type PricingLogger } from './pricing'

export const CHARS_PER_TOKEN = 3.5
export const TOKENIZER_MARGIN = 1.3
export const TYPICAL_OUTPUT_RATIO = 0.6
/** Tokens de entrada por cada búsqueda web (resultados). Valor inicial de la ADR. */
export const WEB_SEARCH_INPUT_TOKENS_PER_USE = 8_000
/** Registros necesarios para recalibrar con la mediana real. */
export const RECALIBRATION_MIN_SAMPLES = 5
/** Umbral de acción cara por defecto, en USD (aprobado por la autora, ADR 0006 D2). */
export const DEFAULT_EXPENSIVE_THRESHOLD_USD = 0.05

export interface CostEstimate {
  /** Estimación típica (la del aviso). */
  typicalUsd: number
  /** Peor caso (el que se compara con el límite). */
  worstCaseUsd: number
  /** Acción cara (D4): hay que pedir confirmación si los avisos están activos. */
  expensive: boolean
  /** Si la típica sale de la mediana real de `ai_usage`. */
  calibrated: boolean
}

/** Tokens de entrada estimados de un prompt. */
export function estimateInputTokens(promptChars: number): number {
  if (!Number.isFinite(promptChars) || promptChars <= 0) return 0
  return Math.ceil((promptChars / CHARS_PER_TOKEN) * TOKENIZER_MARGIN)
}

/** Mediana de una lista (`undefined` si está vacía). */
export function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1
    ? sorted[middle]
    : ((sorted[middle - 1] as number) + (sorted[middle] as number)) / 2
}

/**
 * Elige las muestras para recalibrar (ADR 0012 D9): las de la `feature` en ese
 * idioma si hay bastantes; si no, las de la `feature`; si tampoco, ninguna.
 */
export function pickCalibrationSamples(
  byFeatureAndLocale: readonly number[],
  byFeature: readonly number[]
): readonly number[] {
  if (byFeatureAndLocale.length >= RECALIBRATION_MIN_SAMPLES) return byFeatureAndLocale
  if (byFeature.length >= RECALIBRATION_MIN_SAMPLES) return byFeature
  return []
}

export interface EstimateInput {
  spec: Pick<AiActionSpec, 'maxTokens' | 'webSearch' | 'webFetch' | 'alwaysExpensive'>
  /** Modelo que se va a usar (el de la acción o el pedido, p. ej. Opus). */
  model: string
  /** Longitud del prompt construido (sistema + bloque común + petición + esquema). */
  promptChars: number
  /** Costes reales de llamadas anteriores correctas (ya elegidos con `pickCalibrationSamples`). */
  samples?: readonly number[]
  /** Umbral de acción cara en USD. */
  expensiveThresholdUsd: number
  logger?: PricingLogger
}

export function estimateCost(input: EstimateInput): CostEstimate {
  const { spec, model, promptChars, samples = [], expensiveThresholdUsd, logger } = input
  const searches = spec.webSearch?.maxUses ?? 0
  const inputTokens = estimateInputTokens(promptChars) + searches * WEB_SEARCH_INPUT_TOKENS_PER_USE
  const fetchTokens = (spec.webFetch?.maxUses ?? 0) * (spec.webFetch?.maxContentTokens ?? 0)
  const cost = (outputTokens: number, extraInputTokens = 0): number =>
    tokenCostUsd(
      model,
      {
        inputTokens: inputTokens + extraInputTokens,
        outputTokens,
        cacheWrite5mTokens: 0,
        cacheWrite1hTokens: 0,
        cacheReadTokens: 0
      },
      logger
    ) + webSearchCostUsd(searches)

  const heuristicTypical = cost(Math.ceil(spec.maxTokens * TYPICAL_OUTPUT_RATIO))
  const heuristicWorst = cost(spec.maxTokens, fetchTokens)

  const calibratedTypical =
    samples.length >= RECALIBRATION_MIN_SAMPLES ? median(samples) : undefined
  const typicalUsd = calibratedTypical ?? heuristicTypical
  const worstCaseUsd = Math.max(heuristicWorst, typicalUsd)

  const expensive =
    searches > 0 ||
    isOpusModel(model) ||
    spec.alwaysExpensive === true ||
    // H-073 CA3: "0,05 USD o más".
    typicalUsd >= expensiveThresholdUsd

  return { typicalUsd, worstCaseUsd, expensive, calibrated: calibratedTypical !== undefined }
}
