import { expect, it } from 'vitest'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createWorkspaceHandlers, WATERFALL_MODE_KEY } from './workspace'

const strict = { validateOutput: true } as const

function handlers(initial: Record<string, string> = {}) {
  const store = createMemorySettingsStore(initial)
  return { store, all: failingHandlers(createWorkspaceHandlers({ store })) }
}

it('guarda la cascada elegida y la devuelve', async () => {
  const { store, all } = handlers()
  const get = () => dispatch('workspace:getSettings', [], all, strict)
  expect(await get()).toEqual({ ok: true, value: { waterfallMode: 'simple' } })
  expect(await dispatch('workspace:setSettings', [{ waterfallMode: 'none' }], all, strict)).toEqual(
    { ok: true, value: { waterfallMode: 'none' } }
  )
  expect(store.get(WATERFALL_MODE_KEY)).toBe('none')
  expect(await dispatch('workspace:setSettings', [{}], all, strict)).toEqual(await get())
})

it('si lo guardado no es válido, usa la simple', async () => {
  const { all } = handlers({ [WATERFALL_MODE_KEY]: 'otra' })
  expect(await dispatch('workspace:getSettings', [], all, strict)).toEqual({
    ok: true,
    value: { waterfallMode: 'simple' }
  })
})
