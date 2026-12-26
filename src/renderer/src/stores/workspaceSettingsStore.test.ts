import { expect, it, vi } from 'vitest'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { createWorkspaceSettingsStore } from './workspaceSettingsStore'

type Workspace = Window['sona']['workspace']

function setup() {
  const getSettings = vi.fn<Workspace['getSettings']>()
  const setSettings = vi.fn<Workspace['setSettings']>()
  const sona = createSonaMock({ workspace: { getSettings, setSettings } })
  const store = createWorkspaceSettingsStore({ sona: () => sona })
  return { getSettings, setSettings, store }
}

it('recuerda la cascada elegida', async () => {
  const { getSettings, setSettings, store } = setup()
  getSettings.mockResolvedValue(ok({ waterfallMode: 'none' }))
  await store.getState().load()
  expect(store.getState().waterfallMode).toBe('none')

  setSettings.mockResolvedValue(ok({ waterfallMode: 'simple' }))
  const saving = store.getState().setWaterfallMode('simple')
  expect(store.getState().waterfallMode).toBe('simple')
  await saving
  expect(setSettings).toHaveBeenCalledWith({ waterfallMode: 'simple' })
  expect(store.getState().saveFailed).toBe(false)
})

it('si no se puede guardar, avisa y mantiene lo elegido', async () => {
  const { getSettings, setSettings, store } = setup()
  setSettings.mockResolvedValue(err('INTERNAL'))
  await store.getState().setWaterfallMode('none')
  expect(store.getState()).toMatchObject({ waterfallMode: 'none', saveFailed: true })
  getSettings.mockResolvedValue(ok({ waterfallMode: 'simple' }))
  await store.getState().load()
  expect(store.getState().waterfallMode).toBe('none')
})

it('lo leído al abrir no pisa lo que se acaba de elegir', async () => {
  const { getSettings, setSettings, store } = setup()
  let answer: (value: Awaited<ReturnType<Workspace['getSettings']>>) => void = () => {}
  getSettings.mockReturnValue(new Promise((resolve) => (answer = resolve)))
  setSettings.mockResolvedValue(ok({ waterfallMode: 'none' }))
  const loading = store.getState().load()
  await store.getState().setWaterfallMode('none')
  answer(ok({ waterfallMode: 'simple' }))
  await loading
  expect(store.getState().waterfallMode).toBe('none')
})
