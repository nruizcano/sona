import type { AiSpend, AiSpendSettings } from '@shared/ai/spend'

/** Datos de ejemplo del gasto de IA para los tests (SONA-31). */

type Ai = Window['sona']['ai']

/** Gasto de diciembre sin límite ni saldo cargado, con el tipo del BCE. */
export const SPEND: AiSpend = {
  monthUsd: 1.62,
  monthEur: 1.5,
  monthStart: '2026-12-01T00:00:00.000Z',
  limitEur: null,
  limitUsd: null,
  limitReached: false,
  byFeature: { 'song.context': 1.2, 'song.chords': 0.42 },
  pricingVersion: '2026-12-04',
  fx: { usdPerEur: 1.0801, source: 'ECB', date: '2026-12-04' },
  estimatedBalanceUsd: null,
  estimatedBalanceEur: null,
  expensiveThresholdUsd: 0.05,
  expensiveThresholdEur: 0.046
}

/** Ajustes por defecto (ADR 0006 D2). */
export const SPEND_SETTINGS: AiSpendSettings = {
  monthlyLimitEur: null,
  warnExpensive: true,
  expensiveThresholdUsd: 0.05,
  creditLoadedUsd: null,
  creditLoadedAt: null,
  manualUsdPerEur: null,
  manualSetAt: null
}

/** Canales de `ai` que lee la ficha de un cover (SONA-38): hay clave y no hay límite. */
export function aiChannels(): Pick<Ai, 'getKeyStatus' | 'getSpend' | 'onSpendChanged'> {
  return {
    getKeyStatus: () =>
      Promise.resolve({ ok: true, value: { configured: true, source: 'stored' } }),
    getSpend: () => Promise.resolve({ ok: true, value: SPEND }),
    onSpendChanged: () => () => undefined
  }
}
