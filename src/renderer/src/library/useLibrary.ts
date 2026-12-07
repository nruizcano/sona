import { useCallback, useEffect, useState } from 'react'
import type { Library } from '@shared/domain/library'
import type { IpcError } from '@shared/ipc/errors'

/** Estado de la librería (P1). */
export type LibraryView =
  | { status: 'loading' }
  | { status: 'ready'; library: Library }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

export interface UseLibraryResult {
  view: LibraryView
  /** Vuelve a pedir la librería (tras un error). */
  reload: () => void
}

/**
 * Carga la librería con `songs.list` al entrar en la pantalla (SONA-25,
 * H-010). El orden llega hecho de `main` (CA4) y no se toca. Hasta que haya
 * Zustand, es un *hook* local como `useSong`.
 */
export function useLibrary(): UseLibraryResult {
  const [view, setView] = useState<LibraryView>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    window.sona.songs.list().then(
      (result) => {
        if (cancelled) return
        if (result.ok) setView({ status: 'ready', library: result.value })
        else setView({ status: 'error', error: result.error })
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:list rechazada', error)
        if (!cancelled) setView({ status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const reload = useCallback(() => {
    setView({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  return { view, reload }
}
