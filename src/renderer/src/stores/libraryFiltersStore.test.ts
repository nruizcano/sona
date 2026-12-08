import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LIBRARY_FILTERS } from '../library/libraryFilters'
import { createLibraryFiltersStore, useLibraryFilters } from './libraryFiltersStore'

// La instancia por defecto (la del *hook*) se resetea tras cada test en `test/setup.ts`.

describe('libraryFiltersStore', () => {
  it('empieza con los valores por defecto y cambia solo lo que se pasa', () => {
    const store = createLibraryFiltersStore()
    expect(store.getState().filters).toEqual(DEFAULT_LIBRARY_FILTERS)

    store.getState().update({ query: 'rosa', kind: 'cover' })
    expect(store.getState().filters).toEqual({
      ...DEFAULT_LIBRARY_FILTERS,
      query: 'rosa',
      kind: 'cover'
    })

    store.setState(store.getInitialState(), true)
    expect(store.getState().filters).toEqual(DEFAULT_LIBRARY_FILTERS)
  })

  it('no comparte el objeto de los valores iniciales', () => {
    const store = createLibraryFiltersStore()
    expect(store.getState().filters).not.toBe(DEFAULT_LIBRARY_FILTERS)
  })

  it('avisa solo si algo cambia', () => {
    const store = createLibraryFiltersStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    store.getState().update({ sort: 'lastEdited' })
    expect(listener).not.toHaveBeenCalled()
    store.getState().update({ sort: 'title' })
    expect(listener).toHaveBeenCalledOnce()

    unsubscribe()
    store.getState().update({ sort: 'artist' })
    expect(listener).toHaveBeenCalledOnce()
  })

  it('CA4: el estado sobrevive al desmontar y volver a montar', () => {
    const first = renderHook(() => useLibraryFilters((state) => state.update))
    act(() => first.result.current({ origin: 'imported' }))
    first.unmount()

    const second = renderHook(() => useLibraryFilters((state) => state.filters.origin))
    expect(second.result.current).toBe('imported')
  })
})
