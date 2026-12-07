/**
 * Ajustes del gasto de IA en la tabla `settings` (ADR 0006 D2, D8 y D9).
 *
 * | Clave | Valor | Por defecto |
 * |---|---|---|
 * | `ai.monthlyLimitEur` | límite mensual en euros (> 0) | sin clave = sin límite |
 * | `ai.warnExpensive` | `true` / `false` | `true` |
 * | `ai.expensiveThresholdUsd` | umbral de acción cara en USD (≥ 0) | 0,05 |
 * | `ai.creditLoadedUsd` + `ai.creditLoadedAt` | "He cargado X USD" y su fecha (D9) | sin clave |
 * | `fx.manualUsdPerEur` + `fx.manualSetAt` | tipo de cambio manual (D8, tiene prioridad) | sin clave |
 *
 * El último tipo del BCE (`fx.ecbUsdPerEur`, `fx.ecbDate`) lo guarda `fx.ts`.
 *
 * Al leer, un valor que falta o no es válido se sustituye por el de por
 * defecto: un ajuste roto nunca invalida los demás. Al escribir, el parche se
 * valida otra vez con zod (el canal `ai:setSettings` ya lo valida con el mismo
 * esquema, pero esta función también se usa fuera del IPC).
 */
import * as z from 'zod'
import {
  AiSpendSettingsPatchSchema,
  NonNegativeUsdSchema,
  PositiveEurSchema,
  USD_PER_EUR_RANGE,
  UsdPerEurSchema,
  type AiSpendSettings,
  type AiSpendSettingsPatch
} from '@shared/ai/spend'
import type { SettingsStore } from '../settings/store'
import { DEFAULT_EXPENSIVE_THRESHOLD_USD } from './estimates'

export const AI_SPEND_SETTING_KEYS = {
  monthlyLimitEur: 'ai.monthlyLimitEur',
  warnExpensive: 'ai.warnExpensive',
  expensiveThresholdUsd: 'ai.expensiveThresholdUsd',
  creditLoadedUsd: 'ai.creditLoadedUsd',
  creditLoadedAt: 'ai.creditLoadedAt',
  manualUsdPerEur: 'fx.manualUsdPerEur',
  manualSetAt: 'fx.manualSetAt'
} as const

// Los esquemas y tipos están en `@shared/ai/spend`: el contrato IPC los usa para
// validar `ai:setSettings` y el renderer, para los formularios.
export {
  AiSpendSettingsPatchSchema,
  USD_PER_EUR_RANGE,
  UsdPerEurSchema,
  type AiSpendSettings,
  type AiSpendSettingsPatch
}

const IsoDate = z.iso.datetime()

function readNumber(store: SettingsStore, key: string, schema: z.ZodType<number>): number | null {
  const raw = store.get(key)
  if (raw === undefined || raw.trim() === '') return null
  const parsed = schema.safeParse(Number(raw))
  return parsed.success ? parsed.data : null
}

function readDate(store: SettingsStore, key: string): string | null {
  const parsed = IsoDate.safeParse(store.get(key))
  return parsed.success ? parsed.data : null
}

/** Lee los ajustes con sus valores por defecto. No lanza por valores inválidos. */
export function readAiSpendSettings(store: SettingsStore): AiSpendSettings {
  const warn = store.get(AI_SPEND_SETTING_KEYS.warnExpensive)
  const creditLoadedUsd = readNumber(
    store,
    AI_SPEND_SETTING_KEYS.creditLoadedUsd,
    NonNegativeUsdSchema
  )
  const manualUsdPerEur = readNumber(store, AI_SPEND_SETTING_KEYS.manualUsdPerEur, UsdPerEurSchema)
  return {
    monthlyLimitEur: readNumber(store, AI_SPEND_SETTING_KEYS.monthlyLimitEur, PositiveEurSchema),
    warnExpensive: warn !== 'false',
    expensiveThresholdUsd:
      readNumber(store, AI_SPEND_SETTING_KEYS.expensiveThresholdUsd, NonNegativeUsdSchema) ??
      DEFAULT_EXPENSIVE_THRESHOLD_USD,
    creditLoadedUsd,
    creditLoadedAt:
      creditLoadedUsd === null ? null : readDate(store, AI_SPEND_SETTING_KEYS.creditLoadedAt),
    manualUsdPerEur,
    manualSetAt:
      manualUsdPerEur === null ? null : readDate(store, AI_SPEND_SETTING_KEYS.manualSetAt)
  }
}

/**
 * Valida y guarda los campos que vienen en `patch`; si el parche no es válido,
 * no se guarda nada. Al fijar
 * el saldo cargado o el tipo manual se guarda también su fecha (`now`).
 * @throws z.ZodError si el parche no es válido (no se guarda nada).
 */
export function writeAiSpendSettings(
  store: SettingsStore,
  patch: AiSpendSettingsPatch,
  now: Date
): void {
  const valid = AiSpendSettingsPatchSchema.parse(patch)
  const keys = AI_SPEND_SETTING_KEYS
  const set: Record<string, string> = {}
  const remove: string[] = []
  const nowIso = now.toISOString()

  if (valid.monthlyLimitEur !== undefined) {
    if (valid.monthlyLimitEur === null) remove.push(keys.monthlyLimitEur)
    else set[keys.monthlyLimitEur] = String(valid.monthlyLimitEur)
  }
  if (valid.warnExpensive !== undefined) set[keys.warnExpensive] = String(valid.warnExpensive)
  if (valid.expensiveThresholdUsd !== undefined) {
    set[keys.expensiveThresholdUsd] = String(valid.expensiveThresholdUsd)
  }
  if (valid.creditLoadedUsd !== undefined) {
    if (valid.creditLoadedUsd === null) remove.push(keys.creditLoadedUsd, keys.creditLoadedAt)
    else {
      set[keys.creditLoadedUsd] = String(valid.creditLoadedUsd)
      set[keys.creditLoadedAt] = nowIso
    }
  }
  if (valid.manualUsdPerEur !== undefined) {
    if (valid.manualUsdPerEur === null) remove.push(keys.manualUsdPerEur, keys.manualSetAt)
    else {
      set[keys.manualUsdPerEur] = String(valid.manualUsdPerEur)
      set[keys.manualSetAt] = nowIso
    }
  }

  if (Object.keys(set).length > 0) store.set(set)
  if (remove.length > 0) store.remove(remove)
}
