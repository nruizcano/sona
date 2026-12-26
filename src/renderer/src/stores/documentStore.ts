import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer'
import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { OpenArrangement } from '@shared/domain/openArrangement'
import type { ScoreDocument } from '@shared/domain/score'
import type { SonaApi } from '@shared/ipc/api'
import type { IpcError } from '@shared/ipc/errors'
import { editorUiStore } from './editorUiStore'

enablePatches()

/** Lo que se espera tras el último cambio antes de guardar (ADR 0002 D5). */
export const SAVE_DELAY_MS = 1000

/** Pasos que se pueden deshacer (ADR 0002 D4). */
export const HISTORY_LIMIT = 200

/** Qué ha cambiado un paso: se le dice a la autora al deshacerlo (`edits` de `workspace`). */
export type EditLabel = 'tempo'

/** Un paso del historial: lo que cambió y cómo volver atrás. */
export interface HistoryStep {
  readonly label: EditLabel
  readonly patches: readonly Patch[]
  readonly inversePatches: readonly Patch[]
}

export type DocumentView =
  | { status: 'loading' }
  | {
      status: 'ready'
      arrangement: Pick<OpenArrangement, 'id' | 'name' | 'song'>
      document: ScoreDocument
    }
  /** `error: null` si el puente rechazó la promesa. */
  | { status: 'error'; error: IpcError | null }

export type SaveState =
  | { status: 'saved' }
  /** Hay cambios sin guardar: se guardan enseguida o se están guardando. */
  | { status: 'saving' }
  /** Los cambios siguen en pantalla, pero no en el disco. */
  | { status: 'error'; error: IpcError | null }

/**
 * La partitura abierta (ADR 0002 D4 y D5, SONA-61). `commit` es el único punto
 * por el que cambia; cada cambio se guarda solo y se puede deshacer (SONA-62).
 */
export interface DocumentState {
  readonly view: DocumentView
  readonly save: SaveState
  /** Pasos que se pueden deshacer; el último es el más reciente. */
  readonly past: readonly HistoryStep[]
  /** Pasos deshechos que se pueden rehacer; el último es el primero que se rehace. */
  readonly future: readonly HistoryStep[]
  /** Abre un arreglo tal como está guardado. Lo que hubiera sin guardar se pierde, y el historial. */
  readonly load: (id: string) => Promise<void>
  /** Cambia la partitura. Si la receta no cambia nada, no se guarda ni cuenta como paso. */
  readonly commit: (label: EditLabel, recipe: (draft: ScoreDocument) => void) => void
  /**
   * Junta en un solo paso los `commit` que se hagan hasta `endTransaction`
   * (p. ej. arrastrar una nota). El paso lleva esta etiqueta.
   */
  readonly beginTransaction: (label: EditLabel) => void
  readonly endTransaction: () => void
  /** Deshace el último paso y dice cuál era; `null` si no hay ninguno. */
  readonly undo: () => EditLabel | null
  /** Rehace el último paso deshecho y dice cuál era; `null` si no hay ninguno. */
  readonly redo: () => EditLabel | null
  /** Guarda ya lo pendiente. `false` si no se ha podido. */
  readonly flush: () => Promise<boolean>
}

export type DocumentStore = StoreApi<DocumentState>

export interface DocumentStoreDeps {
  /** Acceso a `window.sona`. Es una función para leerlo al usarlo (tests). */
  readonly sona: () => Pick<SonaApi, 'arrangements'>
}

const DEFAULT_DEPS: DocumentStoreDeps = { sona: () => window.sona }

/** Lo último que se sabe que está en el disco. */
interface Stored {
  readonly id: string
  document: ScoreDocument
  revision: number
}

export function createDocumentStore({ sona }: DocumentStoreDeps = DEFAULT_DEPS): DocumentStore {
  let stored: Stored | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<boolean> | undefined
  let lastLoad = 0
  /** El paso que se está juntando entre `beginTransaction` y `endTransaction`. */
  let transaction: HistoryStep | null = null

  return createStore<DocumentState>()((set, get) => {
    /** Guarda hasta que no quede nada: puede haber cambios mientras se escribe. */
    const saveAll = async (): Promise<boolean> => {
      for (;;) {
        const { view } = get()
        const target = stored
        if (view.status !== 'ready' || !target) return true
        const { document } = view
        if (document === target.document) {
          set({ save: { status: 'saved' } })
          return true
        }
        set({ save: { status: 'saving' } })
        let error: IpcError | null = null
        try {
          const result = await sona().arrangements.saveDocument({
            id: target.id,
            document,
            baseRevision: target.revision
          })
          if (result.ok) {
            target.document = document
            target.revision = result.value.revision
            continue
          }
          error = result.error
        } catch (rejection: unknown) {
          // El preload no lanza por errores de la operación (ADR 0008 D5).
          console.error('[ipc] arrangements:saveDocument rechazada', rejection)
        }
        // Si entretanto se ha abierto otro arreglo, el fallo ya no es suyo.
        if (target === stored) set({ save: { status: 'error', error } })
        return false
      }
    }

    const flush = (): Promise<boolean> => {
      clearTimeout(timer)
      if (get().save.status === 'saved') return Promise.resolve(true)
      running ??= saveAll().finally(() => {
        running = undefined
      })
      return running
    }

    /** Pone la partitura cambiada y programa su guardado. */
    const change = (document: ScoreDocument): void => {
      const { view } = get()
      if (view.status !== 'ready') return
      set({ view: { ...view, document }, save: { status: 'saving' } })
      clearTimeout(timer)
      timer = setTimeout(() => void flush(), SAVE_DELAY_MS)
    }

    const endTransaction = (): void => {
      const step = transaction
      transaction = null
      if (step && step.patches.length > 0) {
        set({ past: [...get().past, step].slice(-HISTORY_LIMIT) })
      }
    }

    return {
      view: { status: 'loading' },
      save: { status: 'saved' },
      past: [],
      future: [],

      load: async (id) => {
        const request = ++lastLoad
        clearTimeout(timer)
        stored = null
        transaction = null
        set({ view: { status: 'loading' }, save: { status: 'saved' }, past: [], future: [] })
        let view: DocumentView
        try {
          const result = await sona().arrangements.get({ id })
          if (request !== lastLoad) return
          if (result.ok) {
            const { document, revision, ...arrangement } = result.value
            stored = { id, document, revision }
            view = { status: 'ready', arrangement, document }
            editorUiStore.getState().open(
              id,
              document.measures.map((measure) => measure.id)
            )
          } else {
            view = { status: 'error', error: result.error }
          }
        } catch (rejection: unknown) {
          console.error('[ipc] arrangements:get rechazada', rejection)
          view = { status: 'error', error: null }
        }
        if (request === lastLoad) set({ view })
      },

      commit: (label, recipe) => {
        const { view, past } = get()
        if (view.status !== 'ready') return
        const [document, patches, inversePatches] = produceWithPatches(view.document, recipe)
        if (patches.length === 0) return
        if (transaction) {
          transaction = {
            label: transaction.label,
            patches: [...transaction.patches, ...patches],
            // Se deshace del último cambio al primero.
            inversePatches: [...inversePatches, ...transaction.inversePatches]
          }
          set({ future: [] })
        } else {
          const step = { label, patches, inversePatches }
          set({ past: [...past, step].slice(-HISTORY_LIMIT), future: [] })
        }
        change(document)
      },

      beginTransaction: (label) => {
        endTransaction()
        transaction = { label, patches: [], inversePatches: [] }
      },
      endTransaction,

      undo: () => {
        endTransaction()
        const { view, past, future } = get()
        const step = past.at(-1)
        if (view.status !== 'ready' || !step) return null
        set({ past: past.slice(0, -1), future: [...future, step] })
        change(applyPatches(view.document, step.inversePatches))
        return step.label
      },

      redo: () => {
        endTransaction()
        const { view, past, future } = get()
        const step = future.at(-1)
        if (view.status !== 'ready' || !step) return null
        set({ past: [...past, step], future: future.slice(0, -1) })
        change(applyPatches(view.document, step.patches))
        return step.label
      },

      flush
    }
  })
}

/** Almacén de la ventana. */
export const documentStore = createDocumentStore()

export function useDocument<T>(selector: (state: DocumentState) => T): T {
  return useStore(documentStore, selector)
}
