import { useCallback, useEffect, useState } from 'react'
import type { OpenArrangement } from '@shared/domain/openArrangement'
import type { IpcError } from '@shared/ipc/errors'
import { editorUiStore } from '../stores/editorUiStore'

export type OpenArrangementState =
  | { status: 'loading' }
  | { status: 'ready'; arrangement: OpenArrangement }
  /** `error: null` si el puente rechazó la promesa. */
  | { status: 'error'; error: IpcError | null }

/** Lee el arreglo y prepara el estado de la pantalla para él. */
export function useOpenArrangement(id: string): {
  state: OpenArrangementState
  retry: () => void
} {
  const [state, setState] = useState<OpenArrangementState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(1)

  useEffect(() => {
    let current = true
    window.sona.arrangements.get({ id }).then(
      (result) => {
        if (!current) return
        if (!result.ok) {
          setState({ status: 'error', error: result.error })
          return
        }
        const { document } = result.value
        editorUiStore.getState().open(
          id,
          document.measures.map((measure) => measure.id)
        )
        setState({ status: 'ready', arrangement: result.value })
      },
      (rejection: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] arrangements:get rechazada', rejection)
        if (current) setState({ status: 'error', error: null })
      }
    )
    return () => {
      current = false
    }
  }, [id, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])
  return { state, retry }
}
