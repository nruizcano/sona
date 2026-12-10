import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { SongSheet } from '@shared/domain/songSheet'
import type { IpcError } from '@shared/ipc/errors'
import type { SonaApi } from '@shared/ipc/api'
import { songsStore } from './songsStore'

/** Lo que se sabe de la ficha de una canción (P3). */
export type SheetView =
  | { status: 'loading' }
  | { status: 'ready'; sheet: SongSheet }
  | { status: 'notFound' }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

/** Ficha de una canción y las peticiones que hay en marcha sobre ella. */
export interface SheetEntry {
  readonly view: SheetView
  /** Hay una llamada a `fetchSheetFacts` de esta ventana sin responder. */
  readonly requestingFacts: boolean
  /**
   * Error del **canal** `fetchSheetFacts` (un fallo de Sona, no de una
   * fuente: esos van en `sourceFetch.failures`). `undefined` si no hay.
   */
  readonly factsError: IpcError | null | undefined
  /** Valor que se está eligiendo (`selectFieldValue` sin responder), o `null`. */
  readonly selectingValueId: string | null
  /** Error al elegir un valor, con el valor que se quería elegir. */
  readonly selectError: { readonly valueId: string; readonly error: IpcError | null } | undefined
  /**
   * Ya se ha lanzado la consulta automática al abrir (H-035 CA3: una sola vez
   * por sesión; después, solo si la pide la autora).
   */
  readonly autoFetched: boolean
}

/** Entrada de una canción que aún no se ha abierto. */
export const EMPTY_SHEET_ENTRY: SheetEntry = {
  view: { status: 'loading' },
  requestingFacts: false,
  factsError: undefined,
  selectingValueId: null,
  selectError: undefined,
  autoFetched: false
}

/**
 * Fichas de canción (P3; SONA-35, H-030 y H-031), por id de canción.
 *
 * `main` es la fuente de verdad (ADR 0015 D4): el *store* guarda la ficha
 * completa que devuelve cada canal y la que trae cada evento
 * `songs:sheetChanged`, en el orden en que llegan (gana la última: ADR 0008
 * D6, precisión del 2026-12-10). El evento llega para cualquier canción: se
 * filtra por `sheet.song.id` y solo se aplica a las fichas abiertas.
 */
export interface SongSheetState {
  readonly entries: Readonly<Record<string, SheetEntry>>
  /**
   * Abre la ficha de `songId` (la pantalla lo llama al montarse): se suscribe
   * a `songs:sheetChanged` **antes** de pedir la ficha (para no perder un
   * cambio entre medias), la carga y, si es un cover cuyas fuentes nunca se
   * han consultado (`sourceFetch.status === 'never'`), las consulta una vez.
   * Devuelve la función que la cierra (deja de escuchar si no queda ninguna
   * abierta). Se puede abrir varias veces: cuenta las aperturas.
   */
  readonly open: (songId: string) => () => void
  /**
   * Pide la ficha (`getSheet`, solo BD: funciona sin conexión). Si está
   * abierta y es un cover sin consultar, lanza la consulta automática (una vez).
   */
  readonly load: (songId: string) => Promise<void>
  /**
   * Consulta las fuentes (`fetchSheetFacts`). Si ya hay una llamada de esta
   * ventana sin responder, no hace otra (y `main` funde las concurrentes).
   */
  readonly fetchFacts: (songId: string) => Promise<void>
  /** Elige otro valor de un dato (H-031 CA2). `true` si `main` lo ha guardado. */
  readonly selectValue: (songId: string, valueId: string) => Promise<boolean>
}

export type SongSheetStore = StoreApi<SongSheetState>

export interface SongSheetStoreDeps {
  /** Acceso a `window.sona`. Es una función para leerlo al usarlo (tests). */
  readonly sona: () => Pick<SonaApi, 'songs'>
  /**
   * Avisa de que ha cambiado algo que copia la librería (título, artista,
   * tonalidad elegida, última edición, arreglos). Por defecto, refresca
   * `songsStore` si está cargado.
   */
  readonly onLibraryChanged: () => void
}

const DEFAULT_DEPS: SongSheetStoreDeps = {
  sona: () => window.sona,
  onLibraryChanged: () => void songsStore.getState().refresh()
}

/** Lo que la librería (P1) copia de la ficha: si cambia, hay que refrescarla. */
function libraryProjection({ song, fields, arrangements }: SongSheet): string {
  const key = fields.key.find((value) => value.isSelected)?.value ?? null
  return JSON.stringify([
    song.title,
    song.artist,
    song.kind,
    song.updatedAt,
    key,
    arrangements.map(({ id, name, origin, key: arrangementKey, updatedAt }) => [
      id,
      name,
      origin,
      arrangementKey,
      updatedAt
    ])
  ])
}

export function createSongSheetStore(deps: Partial<SongSheetStoreDeps> = {}): SongSheetStore {
  const { sona, onLibraryChanged } = { ...DEFAULT_DEPS, ...deps }
  /** Aperturas de cada ficha (las pantallas que la tienen montada). */
  const watchers = new Map<string, number>()
  let unsubscribe: (() => void) | null = null

  return createStore<SongSheetState>()((set, get) => {
    function entry(songId: string): SheetEntry {
      return get().entries[songId] ?? EMPTY_SHEET_ENTRY
    }

    function patch(songId: string, changes: Partial<SheetEntry>): void {
      set((state) => ({
        entries: { ...state.entries, [songId]: { ...entry(songId), ...changes } }
      }))
    }

    /** Guarda una ficha de `main` y avisa a la librería si cambia lo que copia. */
    function applySheet(sheet: SongSheet): void {
      const songId = sheet.song.id
      const previous = entry(songId).view
      patch(songId, { view: { status: 'ready', sheet } })
      if (
        previous.status === 'ready' &&
        libraryProjection(previous.sheet) !== libraryProjection(sheet)
      ) {
        onLibraryChanged()
      }
    }

    function isOpen(songId: string): boolean {
      return (watchers.get(songId) ?? 0) > 0
    }

    function subscribe(): void {
      if (unsubscribe) return
      unsubscribe = sona().songs.onSheetChanged((sheet) => {
        // Llega para cualquier canción: solo interesan las fichas abiertas.
        if (isOpen(sheet.song.id)) applySheet(sheet)
      })
    }

    function maybeAutoFetch(songId: string): void {
      const { view, requestingFacts, autoFetched } = entry(songId)
      if (
        isOpen(songId) &&
        !requestingFacts &&
        !autoFetched &&
        view.status === 'ready' &&
        view.sheet.song.kind === 'cover' &&
        view.sheet.sourceFetch.status === 'never'
      ) {
        patch(songId, { autoFetched: true })
        void get().fetchFacts(songId)
      }
    }

    return {
      entries: {},

      open: (songId) => {
        watchers.set(songId, (watchers.get(songId) ?? 0) + 1)
        // Primero la suscripción y después la petición (ADR 0008 D6).
        subscribe()
        void get().load(songId)
        let closed = false
        return () => {
          if (closed) return
          closed = true
          const count = (watchers.get(songId) ?? 1) - 1
          if (count > 0) watchers.set(songId, count)
          else watchers.delete(songId)
          if (watchers.size === 0 && unsubscribe) {
            unsubscribe()
            unsubscribe = null
          }
        }
      },

      load: async (songId) => {
        // Con una ficha ya cargada (volver a la pantalla), se sigue viendo
        // mientras llega la de `main`.
        if (entry(songId).view.status !== 'ready') patch(songId, { view: { status: 'loading' } })
        try {
          const result = await sona().songs.getSheet({ id: songId })
          if (result.ok) {
            applySheet(result.value)
            maybeAutoFetch(songId)
          } else if (result.error.code === 'NOT_FOUND')
            patch(songId, { view: { status: 'notFound' } })
          else patch(songId, { view: { status: 'error', error: result.error } })
        } catch (error: unknown) {
          // El preload no lanza por errores de la operación (ADR 0008 D5).
          console.error('[ipc] songs:getSheet rechazada', error)
          patch(songId, { view: { status: 'error', error: null } })
        }
      },

      fetchFacts: async (songId) => {
        if (entry(songId).requestingFacts) return
        patch(songId, { requestingFacts: true, factsError: undefined })
        try {
          const result = await sona().songs.fetchSheetFacts({ id: songId })
          if (result.ok) {
            applySheet(result.value)
            patch(songId, { requestingFacts: false })
          } else if (result.error.code === 'NOT_FOUND') {
            patch(songId, { requestingFacts: false, view: { status: 'notFound' } })
          } else {
            patch(songId, { requestingFacts: false, factsError: result.error })
          }
        } catch (error: unknown) {
          console.error('[ipc] songs:fetchSheetFacts rechazada', error)
          patch(songId, { requestingFacts: false, factsError: null })
        }
      },

      selectValue: async (songId, valueId) => {
        if (entry(songId).selectingValueId !== null) return false
        patch(songId, { selectingValueId: valueId, selectError: undefined })
        try {
          const result = await sona().songs.selectFieldValue({ songId, valueId })
          if (result.ok) {
            applySheet(result.value)
            patch(songId, { selectingValueId: null })
            return true
          }
          patch(songId, { selectingValueId: null, selectError: { valueId, error: result.error } })
          // La canción o el valor ya no existen: se vuelve a leer lo guardado.
          if (result.error.code === 'NOT_FOUND') void get().load(songId)
          return false
        } catch (error: unknown) {
          console.error('[ipc] songs:selectFieldValue rechazada', error)
          patch(songId, { selectingValueId: null, selectError: { valueId, error: null } })
          return false
        }
      }
    }
  })
}

/** Almacén de la ventana. */
export const songSheetStore = createSongSheetStore()

/** Lee el almacén de fichas con un selector. */
export function useSongSheets<T>(selector: (state: SongSheetState) => T): T {
  return useStore(songSheetStore, selector)
}

/** Selector de la entrada de una canción (la vacía si no se ha abierto). */
export function selectSheetEntry(songId: string): (state: SongSheetState) => SheetEntry {
  return (state) => state.entries[songId] ?? EMPTY_SHEET_ENTRY
}
