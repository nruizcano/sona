import { describe, expect, it } from 'vitest'
import { createI18nService } from '../../i18n/service'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createI18nHandlers } from './i18n'

function handlers() {
  const store = createMemorySettingsStore()
  const service = createI18nService({
    store,
    getSystemLanguages: () => ['es-ES', 'en-GB'],
    initialLocale: 'es'
  })
  return { store, all: failingHandlers(createI18nHandlers({ service })) }
}

const strict = { validateOutput: true } as const

describe('handlers de i18n (ADR 0012 D4)', () => {
  it('i18n:getSettings devuelve los ajustes, que cumplen el contrato', async () => {
    const result = await dispatch('i18n:getSettings', [], handlers().all, strict)
    expect(result).toEqual({
      ok: true,
      value: {
        localePreference: 'system',
        effectiveLocale: 'es',
        systemLanguages: ['es-ES', 'en-GB'],
        noteNaming: 'solfege',
        chordNaming: 'american'
      }
    })
  })

  it('i18n:setSettings guarda y devuelve los ajustes completos', async () => {
    const { store, all } = handlers()
    const result = await dispatch(
      'i18n:setSettings',
      [{ localePreference: 'en-GB', noteNaming: 'letters' }],
      all,
      strict
    )
    expect(result).toEqual({
      ok: true,
      value: {
        localePreference: 'en-GB',
        effectiveLocale: 'en-GB',
        systemLanguages: ['es-ES', 'en-GB'],
        noteNaming: 'letters',
        chordNaming: 'american'
      }
    })
    expect(store.get('ui.locale')).toBe('en-GB')
  })

  it.each([
    [{ localePreference: 'de' }],
    [{ effectiveLocale: 'en-GB' }],
    [{ noteNaming: 'letters', extra: true }],
    ['en-GB']
  ])('i18n:setSettings rechaza %j sin guardar nada', async (input) => {
    const { store, all } = handlers()
    const result = await dispatch('i18n:setSettings', [input], all, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(store.get('ui.locale')).toBeUndefined()
    expect(store.get('music.noteNaming')).toBeUndefined()
  })
})
