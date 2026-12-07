import { describe, expect, it } from 'vitest'
import { createMemorySettingsStore } from '../settings/store'
import { DEFAULT_EXPENSIVE_THRESHOLD_USD } from './estimates'
import { AI_SPEND_SETTING_KEYS, readAiSpendSettings, writeAiSpendSettings } from './spendSettings'

const NOW = new Date('2026-12-07T10:00:00.000Z')

describe('ajustes del gasto de IA (ADR 0006 D2)', () => {
  it('valores por defecto: sin límite, avisos activos y umbral de 0,05 USD', () => {
    expect(readAiSpendSettings(createMemorySettingsStore())).toEqual({
      monthlyLimitEur: null,
      warnExpensive: true,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD,
      creditLoadedUsd: null,
      creditLoadedAt: null,
      manualUsdPerEur: null,
      manualSetAt: null
    })
    expect(DEFAULT_EXPENSIVE_THRESHOLD_USD).toBe(0.05)
  })

  it('guarda y lee cada ajuste; el saldo y el tipo manual llevan su fecha', () => {
    const store = createMemorySettingsStore()
    writeAiSpendSettings(
      store,
      {
        monthlyLimitEur: 5,
        warnExpensive: false,
        expensiveThresholdUsd: 0.1,
        creditLoadedUsd: 10,
        manualUsdPerEur: 1.1
      },
      NOW
    )
    expect(readAiSpendSettings(store)).toEqual({
      monthlyLimitEur: 5,
      warnExpensive: false,
      expensiveThresholdUsd: 0.1,
      creditLoadedUsd: 10,
      creditLoadedAt: NOW.toISOString(),
      manualUsdPerEur: 1.1,
      manualSetAt: NOW.toISOString()
    })
  })

  it('null borra los opcionales', () => {
    const store = createMemorySettingsStore()
    writeAiSpendSettings(
      store,
      { monthlyLimitEur: 5, creditLoadedUsd: 10, manualUsdPerEur: 1.1 },
      NOW
    )
    writeAiSpendSettings(
      store,
      { monthlyLimitEur: null, creditLoadedUsd: null, manualUsdPerEur: null },
      NOW
    )
    const settings = readAiSpendSettings(store)
    expect(settings).toMatchObject({
      monthlyLimitEur: null,
      creditLoadedUsd: null,
      creditLoadedAt: null,
      manualUsdPerEur: null,
      manualSetAt: null
    })
    expect(store.get(AI_SPEND_SETTING_KEYS.creditLoadedAt)).toBeUndefined()
  })

  it('un parche no válido no guarda nada', () => {
    const store = createMemorySettingsStore()
    for (const patch of [
      { monthlyLimitEur: 0 },
      { monthlyLimitEur: -1 },
      { expensiveThresholdUsd: Number.NaN },
      { manualUsdPerEur: 108 },
      { warnExpensive: 'no' },
      { otra: 1 }
    ]) {
      expect(() => {
        writeAiSpendSettings(store, patch as never, NOW)
      }).toThrow()
    }
    expect(readAiSpendSettings(store).monthlyLimitEur).toBeNull()
  })

  it('un valor guardado roto vuelve al de por defecto sin afectar a los demás', () => {
    const store = createMemorySettingsStore({
      [AI_SPEND_SETTING_KEYS.monthlyLimitEur]: 'mucho',
      [AI_SPEND_SETTING_KEYS.expensiveThresholdUsd]: '-3',
      [AI_SPEND_SETTING_KEYS.warnExpensive]: 'false',
      [AI_SPEND_SETTING_KEYS.creditLoadedUsd]: '7.5',
      [AI_SPEND_SETTING_KEYS.creditLoadedAt]: 'ayer'
    })
    expect(readAiSpendSettings(store)).toMatchObject({
      monthlyLimitEur: null,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD,
      warnExpensive: false,
      creditLoadedUsd: 7.5,
      creditLoadedAt: null
    })
  })
})
