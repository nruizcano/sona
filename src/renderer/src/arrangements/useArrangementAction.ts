import { useCallback, useRef, useState } from 'react'
import type { IpcError, IpcErrorCode } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'
import { songSheetStore } from '../stores/songSheetStore'
import { songsStore } from '../stores/songsStore'

/** Vuelve a pedir lo que lista los arreglos: la librería y, si se ha abierto, la ficha. */
async function reloadArrangements(songId: string): Promise<void> {
  const { entries, load } = songSheetStore.getState()
  await Promise.all([
    songsStore.getState().refresh(),
    entries[songId]?.view.status === 'ready' ? load(songId) : undefined
  ])
}

export interface ArrangementAction {
  busy: boolean
  /** Error del último intento; `null` si falló el puente; `undefined` si no hay. */
  error: IpcError | null | undefined
  clearError: () => void
  /**
   * Lanza una acción sobre los arreglos de la canción y, si va bien, llama a
   * `onDone` con las listas ya al día. Una a la vez.
   */
  run: <T>(
    request: () => Promise<IpcResult<T, IpcErrorCode>>,
    onDone: (value: T) => void
  ) => Promise<void>
}

export function useArrangementAction(songId: string): ArrangementAction {
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<IpcError | null | undefined>(undefined)
  const clearError = useCallback(() => setError(undefined), [])

  const run = useCallback<ArrangementAction['run']>(
    async (request, onDone) => {
      // Un `ref` y no el estado: dos clics seguidos llegan antes de que React pinte.
      if (inFlight.current) return
      inFlight.current = true
      setBusy(true)
      setError(undefined)
      try {
        const result = await request()
        if (result.ok) {
          await reloadArrangements(songId)
          onDone(result.value)
        } else {
          setError(result.error)
        }
      } catch (rejection: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] arrangements: petición rechazada', rejection)
        setError(null)
      }
      inFlight.current = false
      setBusy(false)
    },
    [songId]
  )
  return { busy, error, clearError, run }
}
