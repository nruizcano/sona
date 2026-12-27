import { expect, it } from 'vitest'
import { createMemorySettingsStore } from '../../settings/store'
import { dispatch } from '../dispatch'
import { failingHandlers } from '../testHandlers'
import { createWorkspaceHandlers, NOTE_SOUND_KEY, WATERFALL_MODE_KEY } from './workspace'

const strict = { validateOutput: true } as const

function handlers(initial: Record<string, string> = {}) {
  const store = createMemorySettingsStore(initial)
  return { store, all: failingHandlers(createWorkspaceHandlers({ store })) }
}

it('guarda la cascada elegida y la devuelve', async () => {
  const { store, all } = handlers()
  const get = () => dispatch('workspace:getSettings', [], all, strict)
  expect(await get()).toEqual({ ok: true, value: { waterfallMode: 'simple', noteSound: true } })
  expect(await dispatch('workspace:setSettings', [{ waterfallMode: 'none' }], all, strict)).toEqual(
    { ok: true, value: { waterfallMode: 'none', noteSound: true } }
  )
  expect(store.get(WATERFALL_MODE_KEY)).toBe('none')
  expect(await dispatch('workspace:setSettings', [{}], all, strict)).toEqual(await get())
})

it('si la cascada guardada no es válida, usa la simple y respeta lo demás', async () => {
  const { all } = handlers({ [WATERFALL_MODE_KEY]: 'otra', [NOTE_SOUND_KEY]: 'false' })
  expect(await dispatch('workspace:getSettings', [], all, strict)).toEqual({
    ok: true,
    value: { waterfallMode: 'simple', noteSound: false }
  })
})

it('guarda si las notas suenan al elegirlas, sin tocar la cascada', async () => {
  const { store, all } = handlers({ [WATERFALL_MODE_KEY]: 'magic' })
  expect(await dispatch('workspace:setSettings', [{ noteSound: false }], all, strict)).toEqual({
    ok: true,
    value: { waterfallMode: 'magic', noteSound: false }
  })
  expect(store.get(NOTE_SOUND_KEY)).toBe('false')
})
