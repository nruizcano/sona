import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import { DEFAULT_LIBRARY_FILTERS, type LibraryFilters } from '../library/libraryFilters'

/**
 * Búsqueda, filtros y orden de P1 durante la sesión (SONA-26, H-011 CA4): se
 * mantienen al ir a otra pantalla y volver, pero no se guardan entre
 * reinicios (sin `persist`, ADR 0015 D4). No habla con `main`: es estado solo
 * del renderer.
 */
export interface LibraryFiltersState {
  readonly filters: LibraryFilters
  /** Cambia solo lo que se pasa. Si no cambia nada, no avisa. */
  readonly update: (patch: Partial<LibraryFilters>) => void
}

export type LibraryFiltersStore = StoreApi<LibraryFiltersState>

export function createLibraryFiltersStore(
  initial: LibraryFilters = DEFAULT_LIBRARY_FILTERS
): LibraryFiltersStore {
  return createStore<LibraryFiltersState>()((set, get) => ({
    filters: { ...initial },
    update: (patch) => {
      const current = get().filters
      const next = { ...current, ...patch }
      const changed = (Object.keys(next) as (keyof LibraryFilters)[]).some(
        (key) => next[key] !== current[key]
      )
      if (changed) set({ filters: next })
    }
  }))
}

/** Almacén de la sesión (uno por ventana). */
export const libraryFiltersStore = createLibraryFiltersStore()

/** Lee el almacén de la sesión con un selector. */
export function useLibraryFilters<T>(selector: (state: LibraryFiltersState) => T): T {
  return useStore(libraryFiltersStore, selector)
}
