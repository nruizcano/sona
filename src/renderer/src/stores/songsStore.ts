import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Library } from '@shared/domain/library'
import type { IpcError } from '@shared/ipc/errors'
import type { SonaApi } from '@shared/ipc/api'

/** Estado de la librería (P1). */
export type LibraryView =
  | { status: 'loading' }
  | { status: 'ready'; library: Library }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

/**
 * Canciones de la librería: la caché de `songs:list` (SONA-25, H-010; SONA-49).
 * `main` es la fuente de verdad (ADR 0015 D4): el orden llega hecho (H-010
 * CA4) y el *store* guarda la respuesta tal cual, sin actualizaciones
 * optimistas.
 *
 * Hoy no hay eventos de `main` sobre las canciones: la librería se vuelve a
 * pedir cada vez que se entra en P1 (así se ven las canciones creadas desde
 * P2) y al pulsar "Reintentar". Cuando lleguen eventos (crear, editar, borrar),
 * se suscriben aquí y llaman a `load`.
 */
export interface SongsState {
  readonly library: LibraryView
  /**
   * Pide la librería a `main` y guarda la respuesta. Si ya había una, se sigue
   * viendo hasta que llega la nueva; si no, pasa a `loading` (SONA-51). Si hay
   * varias peticiones a la vez, solo cuenta la última.
   */
  readonly load: () => Promise<void>
  /**
   * Vuelve a pedir la librería **solo si ya está cargada**. La llama la ficha
   * (SONA-35) cuando cambia algo que la librería copia (tonalidad elegida,
   * título…), y crear o borrar una canción, para que P1 no enseñe al entrar la
   * lista anterior. Si falla, se queda lo que había: P1 la vuelve a pedir
   * igualmente al entrar.
   */
  readonly refresh: () => Promise<void>
}

export type SongsStore = StoreApi<SongsState>

export interface SongsStoreDeps {
  /** Acceso a `window.sona`. Es una función para leerlo al usarlo (tests). */
  readonly sona: () => Pick<SonaApi, 'songs'>
}

const DEFAULT_DEPS: SongsStoreDeps = { sona: () => window.sona }

export function createSongsStore({ sona }: SongsStoreDeps = DEFAULT_DEPS): SongsStore {
  /** Número de la última petición: las respuestas anteriores se descartan. */
  let lastRequest = 0

  return createStore<SongsState>()((set, get) => ({
    library: { status: 'loading' },
    load: async () => {
      const request = ++lastRequest
      if (get().library.status !== 'ready') set({ library: { status: 'loading' } })
      let library: LibraryView
      try {
        const result = await sona().songs.list()
        library = result.ok
          ? { status: 'ready', library: result.value }
          : { status: 'error', error: result.error }
      } catch (error: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:list rechazada', error)
        library = { status: 'error', error: null }
      }
      if (request === lastRequest) set({ library })
    },
    refresh: async () => {
      if (get().library.status !== 'ready') return
      const request = ++lastRequest
      try {
        const result = await sona().songs.list()
        if (result.ok && request === lastRequest) {
          set({ library: { status: 'ready', library: result.value } })
        }
      } catch (error: unknown) {
        console.error('[ipc] songs:list rechazada', error)
      }
    }
  }))
}

/** Almacén de la ventana. */
export const songsStore = createSongsStore()

/** Lee el almacén de canciones con un selector. */
export function useSongs<T>(selector: (state: SongsState) => T): T {
  return useStore(songsStore, selector)
}
