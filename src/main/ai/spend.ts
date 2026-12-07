/**
 * Servicio del gasto de IA (ADR 0006 D2, D3, D8, D9 y D10). Es lo que usarán
 * los canales de SONA-31 («Ver y limitar el gasto de IA»):
 *
 * | Canal (SONA-31) | Método |
 * |---|---|
 * | `ai:getSpend` | `getSpend()` |
 * | `ai:getSettings` | `getSettings()` |
 * | `ai:setSettings` | `setSettings(patch)` |
 * | `ai:estimate` | `estimate({ feature, promptChars?, model? })` |
 * | `songs:getAiCost` (pendiente, con la ficha) | `getSongCost(songId)` |
 * | evento `ai:spendChanged` | `onSpendChanged(listener)` |
 *
 * Los handlers están en `src/main/ipc/handlers/aiSpend.ts`.
 *
 * Todo se guarda y se calcula en USD; los equivalentes en euros se calculan
 * aquí con el tipo de `fx.ts`, para que la interfaz no convierta (D10).
 *
 * **Mes:** natural en UTC (coherente con la facturación de la consola).
 */
import type { AiCostEstimate, AiSpend } from '@shared/ai/spend'
import type { Locale } from '@shared/i18n/locales'
import type { AiUsageRepository } from '../db/repositories/aiUsage'
import type { SettingsStore } from '../settings/store'
import { getActionSpec, type AiFeature } from './actions'
import {
  estimateCost,
  pickCalibrationSamples,
  RECALIBRATION_MIN_SAMPLES,
  type CostEstimate
} from './estimates'
import { eurToUsd, usdToEur, type FxService } from './fx'
import type { AiModelId } from './models'
import { PRICING_VERSION, type PricingLogger } from './pricing'
import {
  readAiSpendSettings,
  writeAiSpendSettings,
  type AiSpendSettings,
  type AiSpendSettingsPatch
} from './spendSettings'

/** Registros que se miran para la mediana del recalibrado. */
export const CALIBRATION_WINDOW = 50

// `AiSpend`, `AiCostEstimate` y `AiSpendSettings` están en `@shared/ai/spend`
// (contrato IPC de SONA-31).
export type { AiCostEstimate, AiSpend }

export interface SongAiCost {
  totalUsd: number
  totalEur: number
  /** Llamadas correctas (`status = 'ok'`). */
  calls: number
}

export interface EstimateRequest {
  feature: AiFeature
  /**
   * Longitud del prompt construido. Si no se conoce (la interfaz pide la
   * estimación antes de construirlo), la típica de la acción.
   */
  promptChars?: number
  /** Modelo distinto del de la acción (p. ej. Opus bajo demanda). */
  model?: AiModelId
}

export type SpendListener = (spend: AiSpend) => void

export interface SpendService {
  getSpend(): Promise<AiSpend>
  /** Gasto del mes en USD (sin red). */
  getMonthUsd(): number
  getSettings(): AiSpendSettings
  /** Valida y guarda; avisa de que el gasto ha cambiado (cambia el límite o el saldo). */
  setSettings(patch: AiSpendSettingsPatch): Promise<AiSpendSettings>
  /** Estimación previa (D3) en USD y EUR, con la regla de acción cara (D4) y si los avisos están activos. */
  estimate(request: EstimateRequest): Promise<AiCostEstimate>
  /** Estimación en USD sin red (la usa la pasarela antes de cada llamada). */
  estimateUsd(request: EstimateRequest): CostEstimate
  getSongCost(songId: string): Promise<SongAiCost>
  /** Se suscribe al evento "gasto cambiado". Devuelve la baja. */
  onSpendChanged(listener: SpendListener): () => void
  /** Calcula el gasto y avisa a los suscriptores (no lanza). */
  notifySpendChanged(): Promise<void>
}

export interface SpendServiceDeps {
  repository: AiUsageRepository
  store: SettingsStore
  fx: FxService
  /** Idioma efectivo de `main` (para recalibrar por idioma, ADR 0012 D9). */
  getLocale: () => Locale
  now?: () => Date
  logger?: PricingLogger & { error: (message: string, ...extra: unknown[]) => void }
}

/** Mes natural UTC que contiene `date`: `[start, end)` en ISO. */
export function utcMonthRange(date: Date): { start: string; end: string } {
  const year = date.getUTCFullYear()
  const month = date.getUTCMonth()
  return {
    start: new Date(Date.UTC(year, month, 1)).toISOString(),
    end: new Date(Date.UTC(year, month + 1, 1)).toISOString()
  }
}

export function createSpendService(deps: SpendServiceDeps): SpendService {
  const { repository, store, fx, getLocale } = deps
  const now = deps.now ?? (() => new Date())
  const logger = deps.logger ?? console
  const listeners = new Set<SpendListener>()

  const getMonthUsd = (): number => {
    const { start, end } = utcMonthRange(now())
    return repository.sumCostBetween(start, end)
  }

  const estimateUsd = (request: EstimateRequest): CostEstimate => {
    const spec = getActionSpec(request.feature)
    const locale = getLocale()
    const samples = pickCalibrationSamples(
      repository.recentCosts(request.feature, { locale, limit: CALIBRATION_WINDOW }),
      repository.recentCosts(request.feature, { limit: CALIBRATION_WINDOW })
    )
    return estimateCost({
      spec,
      model: request.model ?? spec.model,
      promptChars: request.promptChars ?? spec.typicalPromptChars,
      samples: samples.length >= RECALIBRATION_MIN_SAMPLES ? samples : [],
      expensiveThresholdUsd: readAiSpendSettings(store).expensiveThresholdUsd,
      logger
    })
  }

  const getSpend = async (): Promise<AiSpend> => {
    const settings = readAiSpendSettings(store)
    const { start, end } = utcMonthRange(now())
    const monthUsd = repository.sumCostBetween(start, end)
    const rate = await fx.getRate()
    const limitUsd =
      settings.monthlyLimitEur === null ? null : eurToUsd(settings.monthlyLimitEur, rate)
    const estimatedBalanceUsd =
      settings.creditLoadedUsd === null
        ? null
        : settings.creditLoadedUsd -
          (settings.creditLoadedAt === null ? 0 : repository.sumCostSince(settings.creditLoadedAt))
    return {
      monthUsd,
      monthEur: usdToEur(monthUsd, rate),
      monthStart: start,
      limitEur: settings.monthlyLimitEur,
      limitUsd,
      limitReached: limitUsd !== null && monthUsd >= limitUsd,
      byFeature: repository.sumCostByFeatureBetween(start, end),
      expensiveThresholdUsd: settings.expensiveThresholdUsd,
      expensiveThresholdEur: usdToEur(settings.expensiveThresholdUsd, rate),
      pricingVersion: PRICING_VERSION,
      fx: rate,
      estimatedBalanceUsd,
      estimatedBalanceEur: estimatedBalanceUsd === null ? null : usdToEur(estimatedBalanceUsd, rate)
    }
  }

  const notifySpendChanged = async (): Promise<void> => {
    if (listeners.size === 0) return
    let spend: AiSpend
    try {
      spend = await getSpend()
    } catch (error) {
      logger.error('[ai] No se ha podido calcular el gasto para avisar del cambio', error)
      return
    }
    for (const listener of listeners) {
      try {
        listener(spend)
      } catch (error) {
        logger.error('[ai] Un suscriptor de "gasto cambiado" ha fallado', error)
      }
    }
  }

  return {
    getSpend,
    getMonthUsd,
    getSettings: () => readAiSpendSettings(store),

    async setSettings(patch) {
      writeAiSpendSettings(store, patch, now())
      await notifySpendChanged()
      return readAiSpendSettings(store)
    },

    async estimate(request) {
      const estimate = estimateUsd(request)
      const rate = await fx.getRate()
      return {
        ...estimate,
        typicalEur: usdToEur(estimate.typicalUsd, rate),
        worstCaseEur: usdToEur(estimate.worstCaseUsd, rate),
        warnExpensive: readAiSpendSettings(store).warnExpensive
      }
    },

    estimateUsd,

    async getSongCost(songId) {
      const { totalUsd, calls } = repository.songCost(songId)
      const rate = await fx.getRate()
      return { totalUsd, totalEur: usdToEur(totalUsd, rate), calls }
    },

    onSpendChanged(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },

    notifySpendChanged
  }
}
