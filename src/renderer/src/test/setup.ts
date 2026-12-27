// Preparación común de los tests del renderer (proyecto `renderer` de Vitest, ADR 0011 D3).
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import type { StoreApi } from 'zustand/vanilla'
import { documentStore } from '../stores/documentStore'
import { editorUiStore } from '../stores/editorUiStore'
import { libraryFiltersStore } from '../stores/libraryFiltersStore'
import { playbackStore } from '../stores/playbackStore'
import { songSheetStore } from '../stores/songSheetStore'
import { songsStore } from '../stores/songsStore'
import { workspaceSettingsStore } from '../stores/workspaceSettingsStore'

/**
 * Instancias por defecto de los *stores* de Zustand (ADR 0015 D4). Son de la
 * ventana (módulo), así que viven entre tests: se vuelven a su estado inicial
 * después de cada uno. Al crear un *store* nuevo, se añade aquí.
 */
function resetStore<T>(store: StoreApi<T>): void {
  store.setState(store.getInitialState(), true)
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  resetStore(documentStore)
  resetStore(editorUiStore)
  resetStore(libraryFiltersStore)
  playbackStore.getState().stop()
  resetStore(playbackStore)
  resetStore(songsStore)
  resetStore(songSheetStore)
  resetStore(workspaceSettingsStore)
})
