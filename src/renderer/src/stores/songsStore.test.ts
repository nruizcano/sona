import { describe, expect, it, vi } from 'vitest'
import type { Library } from '@shared/domain/library'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { createSongsStore } from './songsStore'

const LIBRARY: Library = {
  songs: [
    {
      id: '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69',
      kind: 'cover',
      title: 'Yesterday',
      artist: 'The Beatles',
      key: null,
      arrangementCount: 0,
      lastEditedAt: '2026-12-07T09:00:00.000Z',
      arrangements: []
    }
  ]
}

type SonaList = Window['sona']['songs']['list']

/** Store con un `window.sona` falso que solo tiene `songs.list`. */
function storeWith(list: SonaList) {
  const sona = createSonaMock({ songs: { list } })
  return createSongsStore({ sona: () => sona })
}

describe('songsStore', () => {
  it('empieza cargando, sin pedir nada hasta que se llama a load', () => {
    const list = vi.fn<SonaList>()
    const store = storeWith(list)
    expect(store.getState().library).toEqual({ status: 'loading' })
    expect(list).not.toHaveBeenCalled()
  })

  it('guarda la librería que devuelve main', async () => {
    const list = vi.fn<SonaList>().mockResolvedValue(ok(LIBRARY))
    const store = storeWith(list)

    await store.getState().load()

    expect(list).toHaveBeenCalledExactlyOnceWith()
    expect(store.getState().library).toEqual({ status: 'ready', library: LIBRARY })
  })

  it('guarda el error del sobre', async () => {
    const store = storeWith(() => Promise.resolve(err('INTERNAL')))

    await store.getState().load()

    const { library } = store.getState()
    expect(library.status).toBe('error')
    expect(library.status === 'error' && library.error?.code).toBe('INTERNAL')
  })

  it('si la promesa se rechaza, el error es null y se registra', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = storeWith(() => Promise.reject(new Error('puente')))

    await store.getState().load()

    expect(store.getState().library).toEqual({ status: 'error', error: null })
    expect(consoleError).toHaveBeenCalledOnce()
  })

  it('tras un error, al volver a cargar pasa a loading y después a lo que diga main', async () => {
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof ok<Library>>>()
    const list = vi
      .fn<SonaList>()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockReturnValueOnce(promise)
    const store = storeWith(list)
    await store.getState().load()

    const reloading = store.getState().load()
    expect(store.getState().library).toEqual({ status: 'loading' })

    resolve(ok(LIBRARY))
    await reloading
    expect(store.getState().library).toEqual({ status: 'ready', library: LIBRARY })
    expect(list).toHaveBeenCalledTimes(2)
  })

  it('con la librería ya cargada, load la mantiene a la vista hasta que llega la nueva', async () => {
    const list = vi
      .fn<SonaList>()
      .mockResolvedValueOnce(ok(LIBRARY))
      .mockResolvedValueOnce(ok({ songs: [] }))
    const store = storeWith(list)
    await store.getState().load()

    const reloading = store.getState().load()
    expect(store.getState().library).toEqual({ status: 'ready', library: LIBRARY })
    await reloading

    expect(store.getState().library).toEqual({ status: 'ready', library: { songs: [] } })
  })

  it('con dos cargas a la vez, solo cuenta la última aunque la primera llegue después', async () => {
    type ListResult = Awaited<ReturnType<SonaList>>
    const first = Promise.withResolvers<ListResult>()
    const second = Promise.withResolvers<ListResult>()
    const list = vi
      .fn<SonaList>()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const store = storeWith(list)

    const firstLoad = store.getState().load()
    const secondLoad = store.getState().load()
    second.resolve(ok(LIBRARY))
    await secondLoad
    first.resolve(err('INTERNAL'))
    await firstLoad

    expect(store.getState().library).toEqual({ status: 'ready', library: LIBRARY })
  })

  it('avisa a quien se suscribe', async () => {
    const store = storeWith(() => Promise.resolve(ok(LIBRARY)))
    const listener = vi.fn()
    store.subscribe(listener)

    await store.getState().load()

    // `loading` (otra vez) y `ready`.
    expect(listener).toHaveBeenCalledTimes(2)
  })

  describe('refresh (SONA-35)', () => {
    it('sin librería cargada no pide nada', async () => {
      const list = vi.fn<SonaList>()
      const store = storeWith(list)

      await store.getState().refresh()

      expect(list).not.toHaveBeenCalled()
      expect(store.getState().library).toEqual({ status: 'loading' })
    })

    it('con la librería cargada la vuelve a pedir sin pasar por loading', async () => {
      const updated: Library = {
        songs: [{ ...LIBRARY.songs[0]!, key: { tonic: 'F', mode: 'major' } }]
      }
      const list = vi
        .fn<SonaList>()
        .mockResolvedValueOnce(ok(LIBRARY))
        .mockResolvedValueOnce(ok(updated))
      const store = storeWith(list)
      await store.getState().load()
      const states: string[] = []
      store.subscribe((state) => states.push(state.library.status))

      await store.getState().refresh()

      expect(states).toEqual(['ready'])
      expect(store.getState().library).toEqual({ status: 'ready', library: updated })
    })

    it('si falla, se queda lo que había', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const list = vi
        .fn<SonaList>()
        .mockResolvedValueOnce(ok(LIBRARY))
        .mockResolvedValueOnce(err('INTERNAL'))
        .mockRejectedValueOnce(new Error('puente'))
      const store = storeWith(list)
      await store.getState().load()

      await store.getState().refresh()
      await store.getState().refresh()

      expect(store.getState().library).toEqual({ status: 'ready', library: LIBRARY })
    })
  })
})
