import { useCallback, useEffect, useRef, useState } from 'react'
import type { AiFeature, AiModelId } from '@shared/ai/spend'
import type { SonaApi } from '@shared/ipc/api'
import type { IpcError, IpcErrorDetailsMap } from '@shared/ipc/errors'
import { ExpensiveActionDialog, type ExpensiveActionCost } from './ExpensiveActionDialog'

/** Qué hacer tras el aviso. */
export type ExpensiveActionDecision =
  /**
   * Lanzar la acción con `confirmedExpensive`: `true` si la usuaria ha
   * confirmado; `false` si no hacía falta preguntar (no es cara o los avisos
   * están desactivados).
   */
  | { status: 'proceed'; confirmedExpensive: boolean }
  /** La usuaria ha cancelado: no se lanza nada. */
  | { status: 'cancelled' }
  /** No se ha podido estimar (`null`: el puente rechazó la promesa). Mostrar con `useErrorMessage`. */
  | { status: 'error'; error: IpcError | null }

export interface UseExpensiveActionConfirmOptions {
  /** Título del diálogo: qué se va a hacer ("¿Generar el contexto con IA?"). */
  title: string
  /** Verbo del botón de confirmar ("Generar"). Por defecto, "Continuar". */
  confirmLabel?: string
  /** Modelo distinto del de la acción (p. ej. Opus bajo demanda). */
  model?: AiModelId
}

export interface UseExpensiveActionConfirmResult {
  /**
   * Pide la estimación (`ai.estimate`) y, solo si la acción es cara y los
   * avisos están activos (`expensive && warnExpensive`), abre el diálogo.
   */
  confirm: (input?: { promptChars?: number }) => Promise<ExpensiveActionDecision>
  /**
   * La pasarela ha respondido `CONFIRMATION_REQUIRED` (p. ej. la estimación
   * cambió entre medias): abre el diálogo con los importes del error.
   */
  confirmRequired: (
    details: IpcErrorDetailsMap['CONFIRMATION_REQUIRED']
  ) => Promise<ExpensiveActionDecision>
  /** Se está pidiendo la estimación (para el `loading` del botón). */
  checking: boolean
  /** El diálogo: se pinta en la pantalla de la acción. */
  dialog: React.ReactNode
}

type Resolve = (decision: ExpensiveActionDecision) => void

const NO_COST: ExpensiveActionCost = { typicalEur: 0, worstCaseEur: 0 }

/**
 * Aviso antes de una acción cara de IA (H-073 CA3; ADR 0006 D1 paso 3 y D4).
 *
 * ```tsx
 * const expensive = useExpensiveActionConfirm('song.context', {
 *   title: t('…'), confirmLabel: t('…')
 * })
 * async function generate() {
 *   const decision = await expensive.confirm()
 *   if (decision.status !== 'proceed') return // 'error': mostrar el mensaje
 *   const result = await window.sona.songs.generateContext({ …, confirmedExpensive: decision.confirmedExpensive })
 *   if (!result.ok && result.error.code === 'CONFIRMATION_REQUIRED') {
 *     const again = await expensive.confirmRequired(result.error.details)
 *     …
 *   }
 * }
 * <Button loading={expensive.checking} onClick={generate}>…</Button>
 * {expensive.dialog}
 * ```
 *
 * Al cerrarse el diálogo, el foco vuelve al botón que lanzó la acción.
 */
export function useExpensiveActionConfirm(
  feature: AiFeature,
  { title, confirmLabel, model }: UseExpensiveActionConfirmOptions
): UseExpensiveActionConfirmResult {
  const [open, setOpen] = useState(false)
  // El último coste se conserva para que el texto no cambie mientras se cierra.
  const [cost, setCost] = useState<ExpensiveActionCost>(NO_COST)
  const [checking, setChecking] = useState(false)
  const resolveRef = useRef<Resolve | null>(null)
  const mountedRef = useRef(true)

  const settle = useCallback((decision: ExpensiveActionDecision) => {
    const resolve = resolveRef.current
    resolveRef.current = null
    setOpen(false)
    resolve?.(decision)
  }, [])

  // Si la pantalla se desmonta con el diálogo abierto, la acción no se lanza.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      const resolve = resolveRef.current
      resolveRef.current = null
      resolve?.({ status: 'cancelled' })
    }
  }, [])

  const ask = useCallback(
    (next: ExpensiveActionCost): Promise<ExpensiveActionDecision> => {
      // Una pregunta anterior sin responder queda cancelada.
      settle({ status: 'cancelled' })
      return new Promise<ExpensiveActionDecision>((resolve) => {
        if (!mountedRef.current) {
          resolve({ status: 'cancelled' })
          return
        }
        resolveRef.current = resolve
        setCost(next)
        setOpen(true)
      })
    },
    [settle]
  )

  const confirm = useCallback(
    async (input: { promptChars?: number } = {}): Promise<ExpensiveActionDecision> => {
      setChecking(true)
      let estimate: Awaited<ReturnType<SonaApi['ai']['estimate']>>
      try {
        estimate = await window.sona.ai.estimate({
          feature,
          ...(input.promptChars === undefined ? {} : { promptChars: input.promptChars }),
          ...(model === undefined ? {} : { model })
        })
      } catch (error) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] ai:estimate rechazada', error)
        return { status: 'error', error: null }
      } finally {
        if (mountedRef.current) setChecking(false)
      }
      if (!estimate.ok) return { status: 'error', error: estimate.error }
      const { expensive, warnExpensive, typicalEur, worstCaseEur } = estimate.value
      if (!expensive || !warnExpensive) return { status: 'proceed', confirmedExpensive: false }
      return ask({ typicalEur, worstCaseEur })
    },
    [ask, feature, model]
  )

  const confirmRequired = useCallback(
    (details: IpcErrorDetailsMap['CONFIRMATION_REQUIRED']) =>
      ask({ typicalEur: details.typicalEur, worstCaseEur: details.worstCaseEur }),
    [ask]
  )

  const dialog = (
    <ExpensiveActionDialog
      open={open}
      cost={cost}
      title={title}
      confirmLabel={confirmLabel}
      onConfirm={() => settle({ status: 'proceed', confirmedExpensive: true })}
      onCancel={() => settle({ status: 'cancelled' })}
    />
  )

  return { confirm, confirmRequired, checking, dialog }
}
