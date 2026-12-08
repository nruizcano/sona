import { useSyncExternalStore } from 'react'
import { DEFAULT_LIBRARY_FILTERS, type LibraryFilters } from './libraryFilters'

/**
 * Búsqueda, filtros y orden de P1 durante la sesión (SONA-26, H-011 CA4): se
 * mantienen al ir a otra pantalla y volver, pero no se guardan entre
 * reinicios. Vive en memoria, fuera del árbol de React, con el mismo patrón
 * que `theme/appearanceStore.ts` (`subscribe`/`getSnapshot` para
 * `useSyncExternalStore`).
 */
export interface LibraryFiltersStore {
  readonly subscribe: (listener: () => void) => () => void
  readonly getSnapshot: () => LibraryFilters
  /** Cambia solo lo que se pasa. Si no cambia nada, no avisa. */
  readonly update: (patch: Partial<LibraryFilters>) => void
  /** Vuelve a los valores por defecto (tests). */
  readonly reset: () => void
}

export function createLibraryFiltersStore(
  initial: LibraryFilters = DEFAULT_LIBRARY_FILTERS
): LibraryFiltersStore {
  let filters: LibraryFilters = { ...initial }
  const listeners = new Set<() => void>()

  const set = (next: LibraryFilters): void => {
    const changed = (Object.keys(next) as (keyof LibraryFilters)[]).some(
      (key) => next[key] !== filters[key]
    )
    if (!changed) return
    filters = next
    for (const listener of listeners) listener()
  }

  return {
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => filters,
    update: (patch) => set({ ...filters, ...patch }),
    reset: () => set({ ...DEFAULT_LIBRARY_FILTERS })
  }
}

/** Almacén de la sesión (uno por ventana). */
export const libraryFiltersStore = createLibraryFiltersStore()

export interface UseLibraryFiltersResult {
  filters: LibraryFilters
  update: LibraryFiltersStore['update']
}

export function useLibraryFilters(
  store: LibraryFiltersStore = libraryFiltersStore
): UseLibraryFiltersResult {
  const filters = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return { filters, update: store.update }
}
