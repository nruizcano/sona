import type { SpendService } from '../../ai/spend'
import type { IpcHandlers } from '../dispatch'

export interface AiSpendHandlersDeps {
  /** Servicio del gasto (`createAppAi().spend`, ADR 0006). */
  spend: Pick<SpendService, 'getSpend' | 'getSettings' | 'setSettings' | 'estimate'>
}

/**
 * Handlers del gasto de IA (SONA-31, H-073; ADR 0006 D10). La entrada ya llega
 * validada por `dispatch` con los esquemas de `@shared/ai/spend`.
 *
 * El evento `ai:spendChanged` no se emite aquí: lo emite `src/main/index.ts`
 * suscrito a `SpendService.onSpendChanged`, que avisa tanto tras `setSettings`
 * como tras cada llamada de la pasarela.
 */
export function createAiSpendHandlers(
  deps: AiSpendHandlersDeps
): Pick<IpcHandlers, 'ai:getSpend' | 'ai:getSettings' | 'ai:setSettings' | 'ai:estimate'> {
  const { spend } = deps
  return {
    'ai:getSpend': () => spend.getSpend(),
    'ai:getSettings': () => spend.getSettings(),
    'ai:setSettings': (patch) => spend.setSettings(patch),
    'ai:estimate': async (input) => {
      const estimate = await spend.estimate(input)
      // Solo los campos del contrato (la salida no se valida empaquetada).
      return {
        typicalUsd: estimate.typicalUsd,
        typicalEur: estimate.typicalEur,
        worstCaseUsd: estimate.worstCaseUsd,
        worstCaseEur: estimate.worstCaseEur,
        expensive: estimate.expensive,
        calibrated: estimate.calibrated,
        warnExpensive: estimate.warnExpensive
      }
    }
  }
}
