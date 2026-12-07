/**
 * Modelos de Claude que usa Sona (ADR 0001 D6, ADR 0006).
 *
 * IDs exactos, sin sufijo de fecha (comprobados en el tipo `Model` de
 * `@anthropic-ai/sdk` 1.17.0):
 * - Sonnet 5.5: modelo por defecto (sugerencias, contexto, acordes).
 * - Haiku 5.5: extracción y normalización.
 * - Opus 5.5: solo bajo demanda ("piensa a fondo"); siempre es acción cara (ADR 0006 D4).
 */
export const AI_MODELS = {
  sonnet: 'claude-sonnet-5-5',
  haiku: 'claude-haiku-5-5',
  opus: 'claude-opus-5-5'
} as const

export type AiModelId = (typeof AI_MODELS)[keyof typeof AI_MODELS]

/** Modelo por defecto de la pasarela. */
export const DEFAULT_AI_MODEL: AiModelId = AI_MODELS.sonnet

/** Si un id de modelo es Opus (cualquier versión): la acción es cara (ADR 0006 D4). */
export function isOpusModel(model: string): boolean {
  return /^claude-opus-/i.test(model)
}
