import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { Id } from '@shared/domain/score'

/** Modos del espacio de trabajo (H-040), en el orden del selector y de sus atajos. */
export const WORKSPACE_MODES = ['play', 'edit', 'playback'] as const
export type WorkspaceMode = (typeof WORKSPACE_MODES)[number]

/** Voz en la que se escribe: la 1 (plicas arriba) o la 2. */
export type ActiveVoice = 1 | 2

interface EditorUi {
  readonly arrangementId: Id | null
  readonly mode: WorkspaceMode
  /** Compás del cursor. */
  readonly cursorMeasureId: Id | null
  /** Notas seleccionadas. */
  readonly selection: readonly Id[]
  readonly activeVoice: ActiveVoice
}

/**
 * Estado de la pantalla del espacio de trabajo (ADR 0003 D4), aparte de la
 * partitura: no se guarda ni entra en deshacer. Está fuera de los componentes,
 * así que cambiar de modo no pierde el cursor ni la selección (H-040 CA3).
 */
export interface EditorUiState extends EditorUi {
  /**
   * Empieza con un arreglo. Si es el mismo de antes (se ha ido a la ficha y se
   * ha vuelto), sigue donde estaba, salvo que ya no exista el compás del cursor.
   */
  readonly open: (arrangementId: Id, measureIds: readonly Id[]) => void
  readonly setMode: (mode: WorkspaceMode) => void
  readonly setCursor: (measureId: Id) => void
  readonly setSelection: (noteIds: readonly Id[]) => void
  readonly setActiveVoice: (voice: ActiveVoice) => void
}

export type EditorUiStore = StoreApi<EditorUiState>

const INITIAL: EditorUi = {
  arrangementId: null,
  mode: 'play',
  cursorMeasureId: null,
  selection: [],
  activeVoice: 1
}

export function createEditorUiStore(): EditorUiStore {
  return createStore<EditorUiState>()((set, get) => ({
    ...INITIAL,
    open: (arrangementId, measureIds) => {
      const { arrangementId: previous, cursorMeasureId } = get()
      const same = previous === arrangementId
      if (same && cursorMeasureId !== null && measureIds.includes(cursorMeasureId)) return
      set({
        ...INITIAL,
        arrangementId,
        ...(same && { mode: get().mode }),
        cursorMeasureId: measureIds[0] ?? null
      })
    },
    setMode: (mode) => set({ mode }),
    setCursor: (cursorMeasureId) => set({ cursorMeasureId }),
    setSelection: (selection) => set({ selection }),
    setActiveVoice: (activeVoice) => set({ activeVoice })
  }))
}

/** Almacén de la ventana. */
export const editorUiStore = createEditorUiStore()

export function useEditorUi<T>(selector: (state: EditorUiState) => T): T {
  return useStore(editorUiStore, selector)
}
