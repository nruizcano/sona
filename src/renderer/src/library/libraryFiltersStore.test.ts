import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_LIBRARY_FILTERS } from './libraryFilters'
import { createLibraryFiltersStore, useLibraryFilters } from './libraryFiltersStore'

describe('libraryFiltersStore', () => {
  it('empieza con los valores por defecto y cambia solo lo que se pasa', () => {
    const store = createLibraryFiltersStore()
    expect(store.getSnapshot()).toEqual(DEFAULT_LIBRARY_FILTERS)

    store.update({ query: 'rosa', kind: 'cover' })
    expect(store.getSnapshot()).toEqual({
      ...DEFAULT_LIBRARY_FILTERS,
      query: 'rosa',
      kind: 'cover'
    })

    store.reset()
    expect(store.getSnapshot()).toEqual(DEFAULT_LIBRARY_FILTERS)
  })

  it('avisa solo si algo cambia', () => {
    const store = createLibraryFiltersStore()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)

    store.update({ sort: 'lastEdited' })
    expect(listener).not.toHaveBeenCalled()
    store.update({ sort: 'title' })
    expect(listener).toHaveBeenCalledOnce()

    unsubscribe()
    store.update({ sort: 'artist' })
    expect(listener).toHaveBeenCalledOnce()
  })

  it('CA4: el estado sobrevive al desmontar y volver a montar', () => {
    const store = createLibraryFiltersStore()
    const first = renderHook(() => useLibraryFilters(store))
    act(() => first.result.current.update({ origin: 'imported' }))
    first.unmount()

    const second = renderHook(() => useLibraryFilters(store))
    expect(second.result.current.filters.origin).toBe('imported')
  })
})
