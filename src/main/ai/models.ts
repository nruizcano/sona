/**
 * Modelos de Claude que usa Sona (ADR 0001 D6, ADR 0006).
 *
 * Los IDs (`AI_MODELS`) están en `@shared/ai/spend`, con su explicación.
 */
import { AI_MODELS, type AiModelId } from '@shared/ai/spend'

// Los IDs viven en `src/shared/ai/spend.ts` porque el renderer los usa (`ai:estimate`).
export { AI_MODELS, type AiModelId }

/** Modelo por defecto de la pasarela. */
export const DEFAULT_AI_MODEL: AiModelId = AI_MODELS.sonnet

/** Si un id de modelo es Opus (cualquier versión): la acción es cara (ADR 0006 D4). */
export function isOpusModel(model: string): boolean {
  return /^claude-opus-/i.test(model)
}
