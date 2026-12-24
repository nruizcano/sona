import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { UpdateSongHeaderInput } from '@shared/domain/song'
import type {
  AiGenerationKind,
  EditableFieldInput,
  EditableSheetField,
  EditFieldValueInput,
  SongSheet
} from '@shared/domain/songSheet'
import type { IpcError, IpcErrorDetailsMap } from '@shared/ipc/errors'
import type { SonaApi } from '@shared/ipc/api'
import { songsStore } from './songsStore'

/** Lo que se sabe de la ficha de una canción (P3). */
export type SheetView =
  | { status: 'loading' }
  | { status: 'ready'; sheet: SongSheet }
  | { status: 'notFound' }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

/** Cómo ha terminado la última petición a la IA de un tipo. */
export type AiResult = { status: 'done' } | { status: 'failed'; error: IpcError | null }

/** Respuesta a `generateWithAi`. */
export type AiRequestOutcome =
  /** Ha terminado, bien o mal (`aiResults`), o ya había otra igual en marcha. */
  | { status: 'settled' }
  /** `main` pide confirmar el coste antes de llamar a la IA: no se ha gastado nada. */
  | { status: 'confirmationRequired'; details: IpcErrorDetailsMap['CONFIRMATION_REQUIRED'] }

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
  /** Dato cuyo valor de la autora se está guardando (`editFieldValue`), o `null`. */
  readonly savingField: EditableSheetField | null
  /** Error al guardar un dato, con el dato. */
  readonly saveError:
    { readonly field: EditableSheetField; readonly error: IpcError | null } | undefined
  /** Dato cuya edición se está quitando (`removeFieldEdit`), o `null`. */
  readonly removingField: EditableSheetField | null
  /** Error al quitar la edición de un dato, con el dato. */
  readonly removeError:
    { readonly field: EditableSheetField; readonly error: IpcError | null } | undefined
  /** Valor que se está marcando o desmarcando como verificado, o `null`. */
  readonly verifyingValueId: string | null
  /** Error al marcar o desmarcar un valor, con el valor. */
  readonly verifyError: { readonly valueId: string; readonly error: IpcError | null } | undefined
  /** Se está guardando la cabecera (`updateHeader`). */
  readonly savingHeader: boolean
  /** Error al guardar la cabecera. `undefined` si no hay. */
  readonly headerError: IpcError | null | undefined
  /**
   * La autora ha cambiado el título o el artista de un cover y aún no ha
   * vuelto a consultar las fuentes: se le ofrece hacerlo (ADR 0002 D1,
   * precisión SONA-36). Lo ya consultado no se borra.
   */
  readonly suggestRefetch: boolean
  /**
   * Peticiones a la IA de esta ventana sin responder. Lo que está generando de
   * verdad lo dice `sheet.aiGenerations` (también tras recargar la ventana).
   */
  readonly requestingAi: readonly AiGenerationKind[]
  /**
   * Resultado de la última petición de cada tipo. El motivo de un fallo solo
   * llega por la promesa, así que se guarda aquí: si la autora ha salido de la
   * ficha, lo ve al volver. Se descarta al salir después de haberlo visto.
   */
  readonly aiResults: Readonly<Partial<Record<AiGenerationKind, AiResult>>>
}

/** Errores de las acciones de la autora que la interfaz puede descartar (al cancelar o reabrir). */
export type SheetActionError = 'saveError' | 'removeError' | 'verifyError' | 'headerError'

/** Entrada de una canción que aún no se ha abierto. */
export const EMPTY_SHEET_ENTRY: SheetEntry = {
  view: { status: 'loading' },
  requestingFacts: false,
  factsError: undefined,
  selectingValueId: null,
  selectError: undefined,
  autoFetched: false,
  savingField: null,
  saveError: undefined,
  removingField: null,
  removeError: undefined,
  verifyingValueId: null,
  verifyError: undefined,
  savingHeader: false,
  headerError: undefined,
  suggestRefetch: false,
  requestingAi: [],
  aiResults: {}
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
  /**
   * Guarda el valor de la autora de un dato (H-032 CA1-CA2): pasa a "Editado
   * por mí" y queda elegido. `true` si `main` lo ha guardado. Un envío a la vez.
   */
  readonly editField: <F extends EditableSheetField>(
    songId: string,
    field: F,
    value: EditableFieldInput<F>
  ) => Promise<boolean>
  /** Quita el valor de la autora de un dato (vuelve la elección automática). */
  readonly removeEdit: (songId: string, field: EditableSheetField) => Promise<boolean>
  /** Marca o desmarca un valor como verificado sin cambiarlo (H-032 CA3). */
  readonly setVerified: (songId: string, valueId: string, verified: boolean) => Promise<boolean>
  /** Corrige la cabecera (título, artista, álbum y año; H-032 CA1). */
  readonly updateHeader: (input: UpdateSongHeaderInput) => Promise<boolean>
  /**
   * Pide a la IA acordes, contexto o rellenar la ficha (SONA-38). Una petición
   * de cada tipo a la vez. Sigue aunque se cierre la ficha.
   */
  readonly generateWithAi: (
    songId: string,
    kind: AiGenerationKind,
    confirmedExpensive: boolean
  ) => Promise<AiRequestOutcome>
  /** Anota un fallo previo a la petición (no se ha podido estimar el coste). */
  readonly failAi: (songId: string, kind: AiGenerationKind, error: IpcError | null) => void
  /** Descarta el error de una acción (al cancelar un formulario o volver a abrirlo). */
  readonly clearError: (songId: string, error: SheetActionError) => void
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

/** Canal de cada tipo de generación con IA. */
const AI_CHANNELS = {
  chords: 'generateChords',
  context: 'generateContext',
  fill: 'fillWithAi',
  facts: 'findFactsWithAi'
} as const satisfies Record<AiGenerationKind, keyof SonaApi['songs']>

/** Quita una clave de los resultados de la IA. */
function withoutResult(
  results: SheetEntry['aiResults'],
  kind: AiGenerationKind
): SheetEntry['aiResults'] {
  return Object.fromEntries(Object.entries(results).filter(([key]) => key !== kind))
}

/** La IA ha respondido: la cuenta vuelve a tener saldo, así que esos fallos ya no valen. */
function withoutCreditFailures(results: SheetEntry['aiResults']): SheetEntry['aiResults'] {
  return Object.fromEntries(
    Object.entries(results).filter(
      ([, result]) => !(result.status === 'failed' && result.error?.code === 'CREDIT_EXHAUSTED')
    )
  )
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

    /**
     * Ejecuta una acción de la autora sobre la ficha: marca el envío, guarda
     * la ficha que devuelve `main` (el evento llega también, y gana la última)
     * o el error. Con NOT_FOUND vuelve a leer la ficha (la canción o el valor
     * ya no existen).
     */
    async function runAction(
      songId: string,
      channel: string,
      start: Partial<SheetEntry>,
      settle: Partial<SheetEntry>,
      fail: (error: IpcError | null) => Partial<SheetEntry>,
      call: () => Promise<{ ok: true; value: SongSheet } | { ok: false; error: IpcError }>
    ): Promise<boolean> {
      patch(songId, start)
      try {
        const result = await call()
        if (result.ok) {
          applySheet(result.value)
          patch(songId, settle)
          return true
        }
        patch(songId, { ...settle, ...fail(result.error) })
        if (result.error.code === 'NOT_FOUND') void get().load(songId)
        return false
      } catch (error: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error(`[ipc] ${channel} rechazada`, error)
        patch(songId, { ...settle, ...fail(null) })
        return false
      }
    }

    /** Cierra una petición a la IA en un solo cambio (así se anuncia una vez). */
    function settleAi(songId: string, kind: AiGenerationKind, result: AiResult | null): void {
      const { requestingAi, aiResults, view } = entry(songId)
      const base = result?.status === 'done' ? withoutCreditFailures(aiResults) : aiResults
      patch(songId, {
        requestingAi: requestingAi.filter((other) => other !== kind),
        aiResults: result ? { ...base, [kind]: result } : base,
        // Con la ficha cerrada no llega el evento del final: ya no está en marcha.
        ...(view.status === 'ready' && result
          ? {
              view: {
                status: 'ready' as const,
                sheet: {
                  ...view.sheet,
                  aiGenerations: view.sheet.aiGenerations.filter((other) => other.kind !== kind)
                }
              }
            }
          : {})
      })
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
          // Los resultados ya vistos se descartan al salir; los que lleguen
          // después esperan a que vuelva. Se comprueba al final del turno porque
          // React (StrictMode) cierra y vuelve a abrir la pantalla al montarla.
          queueMicrotask(() => {
            if (!isOpen(songId) && Object.keys(entry(songId).aiResults).length > 0) {
              patch(songId, { aiResults: {} })
            }
          })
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
        patch(songId, { requestingFacts: true, factsError: undefined, suggestRefetch: false })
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
      },

      editField: async (songId, field, value) => {
        if (entry(songId).savingField !== null) return false
        return runAction(
          songId,
          'songs:editFieldValue',
          { savingField: field, saveError: undefined },
          { savingField: null },
          (error) => ({ saveError: { field, error } }),
          // El genérico `F` ya ata `field` con su `value`; TypeScript no lo
          // relaciona con la unión discriminada por `field` de la entrada.
          () => sona().songs.editFieldValue({ songId, field, value } as EditFieldValueInput)
        )
      },

      removeEdit: async (songId, field) => {
        if (entry(songId).removingField !== null) return false
        return runAction(
          songId,
          'songs:removeFieldEdit',
          { removingField: field, removeError: undefined },
          { removingField: null },
          (error) => ({ removeError: { field, error } }),
          () => sona().songs.removeFieldEdit({ songId, field })
        )
      },

      setVerified: async (songId, valueId, verified) => {
        if (entry(songId).verifyingValueId !== null) return false
        return runAction(
          songId,
          'songs:setFieldValueVerified',
          { verifyingValueId: valueId, verifyError: undefined },
          { verifyingValueId: null },
          (error) => ({ verifyError: { valueId, error } }),
          () => sona().songs.setFieldValueVerified({ songId, valueId, verified })
        )
      },

      updateHeader: async (input) => {
        const songId = input.id
        if (entry(songId).savingHeader) return false
        const before = entry(songId).view
        const saved = await runAction(
          songId,
          'songs:updateHeader',
          { savingHeader: true, headerError: undefined },
          { savingHeader: false },
          (error) => ({ headerError: error }),
          () => sona().songs.updateHeader(input)
        )
        const after = entry(songId).view
        if (
          saved &&
          before.status === 'ready' &&
          after.status === 'ready' &&
          after.sheet.song.kind === 'cover' &&
          (before.sheet.song.title !== after.sheet.song.title ||
            before.sheet.song.artist !== after.sheet.song.artist)
        ) {
          patch(songId, { suggestRefetch: true })
        }
        return saved
      },

      generateWithAi: async (songId, kind, confirmedExpensive) => {
        const { requestingAi, aiResults } = entry(songId)
        if (requestingAi.includes(kind)) return { status: 'settled' }
        patch(songId, {
          requestingAi: [...requestingAi, kind],
          aiResults: withoutResult(aiResults, kind)
        })
        try {
          const result = await sona().songs[AI_CHANNELS[kind]]({ songId, confirmedExpensive })
          if (result.ok) {
            applySheet(result.value)
            settleAi(songId, kind, { status: 'done' })
            return { status: 'settled' }
          }
          if (result.error.code === 'CONFIRMATION_REQUIRED') {
            settleAi(songId, kind, null)
            return { status: 'confirmationRequired', details: result.error.details }
          }
          settleAi(songId, kind, { status: 'failed', error: result.error })
          if (result.error.code === 'NOT_FOUND') void get().load(songId)
        } catch (error: unknown) {
          // El preload no lanza por errores de la operación (ADR 0008 D5).
          console.error(`[ipc] songs:${AI_CHANNELS[kind]} rechazada`, error)
          settleAi(songId, kind, { status: 'failed', error: null })
        }
        return { status: 'settled' }
      },

      failAi: (songId, kind, error) => {
        patch(songId, {
          aiResults: { ...entry(songId).aiResults, [kind]: { status: 'failed', error } }
        })
      },

      clearError: (songId, error) => {
        if (entry(songId)[error] !== undefined) patch(songId, { [error]: undefined })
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
