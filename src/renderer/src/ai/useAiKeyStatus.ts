import { useCallback, useEffect, useState } from 'react'
import type { AiKeyStatus } from '@shared/ai/apiKey'
import type { IpcError } from '@shared/ipc/errors'

/** Estado de la clave de la API de Claude visto desde la interfaz. */
export type AiKeyStatusView =
  | { status: 'loading' }
  | { status: 'ready'; keyStatus: AiKeyStatus }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

export interface UseAiKeyStatusResult {
  view: AiKeyStatusView
  /**
   * `true` o `false` cuando se sabe si hay clave; `null` mientras carga o si
   * no se ha podido saber. Las funciones de IA solo se activan con `true` (CA3).
   */
  configured: boolean | null
  /** Vuelve a pedir el estado (tras un error). */
  reload: () => void
  /** Sustituye el estado por el que devuelve `main` al guardar o borrar la clave. */
  replace: (keyStatus: AiKeyStatus) => void
}

/**
 * Estado de la clave de la API de Claude (`ai.getKeyStatus`, H-070). Lo usan
 * Ajustes › IA y cada función de IA para mostrarse desactivada sin clave (CA3,
 * con `AiKeyRequiredNotice`). Nunca recibe la clave: solo si hay una y de
 * dónde sale. De momento es un *hook* local, no un *store* de Zustand (no se
 * migró en SONA-49): cada pantalla lo pide al montarse.
 */
export function useAiKeyStatus(): UseAiKeyStatusResult {
  const [view, setView] = useState<AiKeyStatusView>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    window.sona.ai.getKeyStatus().then(
      (result) => {
        if (cancelled) return
        if (result.ok) setView({ status: 'ready', keyStatus: result.value })
        else setView({ status: 'error', error: result.error })
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] ai:getKeyStatus rechazada', error)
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

  const replace = useCallback((keyStatus: AiKeyStatus) => {
    setView({ status: 'ready', keyStatus })
  }, [])

  const configured = view.status === 'ready' ? view.keyStatus.configured : null

  return { view, configured, reload, replace }
}
