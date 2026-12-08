import { useCallback, useEffect, useState } from 'react'
import type { AiSpend } from '@shared/ai/spend'
import type { IpcError } from '@shared/ipc/errors'

/**
 * Motivo de una pausa de la IA (ADR 0006 D1), para `AiPausedNotice`:
 * - `budget`: se ha llegado al límite mensual de Sona (`AiSpend.limitReached`).
 * - `credit`: la cuenta de Anthropic se ha quedado sin saldo (`CREDIT_EXHAUSTED`).
 */
export type AiPauseReason = { kind: 'budget'; limitEur: number } | { kind: 'credit' }

/** Pausa por el límite de Sona según el gasto, o `null`. */
export function budgetPauseReason(spend: AiSpend | null): AiPauseReason | null {
  if (!spend?.limitReached || spend.limitEur === null) return null
  return { kind: 'budget', limitEur: spend.limitEur }
}

/** Gasto de IA visto desde la interfaz. */
export type AiSpendView =
  | { status: 'loading' }
  | { status: 'ready'; spend: AiSpend }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

export interface UseAiSpendResult {
  view: AiSpendView
  /** El gasto, si se conoce. */
  spend: AiSpend | null
  /**
   * La IA está en pausa por el límite mensual de Sona (H-073 CA4). `false`
   * mientras carga o si no se ha podido saber: entonces decide la pasarela
   * (`BUDGET_EXCEEDED`), que es la que bloquea de verdad.
   */
  limitReached: boolean
  /** Motivo de la pausa por el límite (para `AiPausedNotice`), o `null`. */
  pauseReason: AiPauseReason | null
  /** Vuelve a pedir el gasto (tras un error). */
  reload: () => void
}

/**
 * Gasto de IA del mes (`ai.getSpend` + evento `ai.spendChanged`, ADR 0006
 * D10; SONA-31). Lo usan Ajustes › IA (P7) y las funciones de IA para
 * mostrar `AiPausedNotice` cuando se llega al límite. Se actualiza solo tras
 * cada llamada a Claude y al cambiar los ajustes del gasto.
 *
 * De momento es un *hook* local como `useAiKeyStatus`, no un *store* de
 * Zustand (no se migró en SONA-49): cada pantalla lo pide al montarse.
 */
export function useAiSpend(): UseAiSpendResult {
  const [view, setView] = useState<AiSpendView>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    // Si llega un evento antes que la respuesta, el evento es más reciente.
    let gotEvent = false
    const unsubscribe = window.sona.ai.onSpendChanged((spend) => {
      if (cancelled) return
      gotEvent = true
      setView({ status: 'ready', spend })
    })
    window.sona.ai.getSpend().then(
      (result) => {
        if (cancelled || gotEvent) return
        if (result.ok) setView({ status: 'ready', spend: result.value })
        else setView({ status: 'error', error: result.error })
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] ai:getSpend rechazada', error)
        if (!cancelled && !gotEvent) setView({ status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [attempt])

  const reload = useCallback(() => {
    setView({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  const spend = view.status === 'ready' ? view.spend : null
  const pauseReason = budgetPauseReason(spend)
  return { view, spend, limitReached: pauseReason !== null, pauseReason, reload }
}
