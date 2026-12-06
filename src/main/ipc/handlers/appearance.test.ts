import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE } from '@shared/ui/appearance'
import { createAppearanceService } from '../../appearance/service'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createAppearanceHandlers } from './appearance'

function handlers() {
  const store = createMemorySettingsStore()
  const onChange = vi.fn()
  const service = createAppearanceService({ store, onChange })
  return { store, onChange, all: failingHandlers(createAppearanceHandlers({ service })) }
}

const strict = { validateOutput: true } as const

describe('handlers de appearance (ADR 0014 D6)', () => {
  it('appearance:getSettings devuelve los ajustes, que cumplen el contrato', async () => {
    const result = await dispatch('appearance:getSettings', [], handlers().all, strict)
    expect(result).toEqual({ ok: true, value: DEFAULT_APPEARANCE })
  })

  it('appearance:setSettings guarda y devuelve los ajustes completos', async () => {
    const { store, onChange, all } = handlers()
    const result = await dispatch(
      'appearance:setSettings',
      [{ theme: 'dark', textSize: '175', motion: 'reduce' }],
      all,
      strict
    )
    const expected = { ...DEFAULT_APPEARANCE, theme: 'dark', textSize: '175', motion: 'reduce' }
    expect(result).toEqual({ ok: true, value: expected })
    expect(store.get('ui.theme')).toBe('dark')
    expect(store.get('ui.textSize')).toBe('175')
    expect(onChange).toHaveBeenCalledOnce()
  })

  it.each([
    [{ theme: 'blue' }],
    [{ textSize: 150 }],
    [{ textSize: '300' }],
    [{ font: 'opendyslexic' }],
    [{ theme: 'dark', extra: true }],
    ['dark']
  ])('appearance:setSettings rechaza %j sin guardar nada', async (input) => {
    const { store, onChange, all } = handlers()
    const result = await dispatch('appearance:setSettings', [input], all, strict)
    expect(result).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } })
    expect(store.get('ui.theme')).toBeUndefined()
    expect(store.get('ui.textSize')).toBeUndefined()
    expect(onChange).not.toHaveBeenCalled()
  })
})
