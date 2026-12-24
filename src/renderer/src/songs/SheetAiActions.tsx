import { clsx } from 'clsx'
import { useId, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { AiFeature } from '@shared/ai/spend'
import {
  missingMusicalFacts,
  type AiGenerationKind,
  type SongSheet
} from '@shared/domain/songSheet'
import type { IpcError } from '@shared/ipc/errors'
import { AiKeyRequiredNotice } from '../ai/AiKeyRequiredNotice'
import { AiPausedNotice } from '../ai/AiPausedNotice'
import { useExpensiveActionConfirm } from '../ai/useExpensiveActionConfirm'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { useSongSheets } from '../stores/songSheetStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Sparkles } from '../ui/icons'
import { LightLoader } from '../ui/LightLoader'
import { useSheetAi, type SheetAi } from './sheetAiContext'
import type { ChordsRequestField } from './sheetAiState'
import { useMusicalFactList } from './useMusicalFactList'
import { useSongAiCost } from './useSongAiCost'

/** Tipo de acción de IA de cada generación (para estimar su coste). */
const FEATURES = {
  chords: 'song.chords',
  context: 'song.context',
  fill: 'song.fill',
  facts: 'song.facts'
} as const satisfies Record<AiGenerationKind, AiFeature>

/** Aspecto de un botón de IA que no se puede usar pero conserva el foco (`aria-disabled`). */
const UNAVAILABLE = 'aria-disabled:cursor-not-allowed aria-disabled:opacity-60'

/** Fallo de la última petición. Sin rol vivo: lo anuncia la región de la pantalla. */
function AiFailure({
  kind,
  error
}: {
  kind: AiGenerationKind
  error: IpcError | null
}): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const { text, action } = errorMessage(error)
  return (
    <Alert
      tone="danger"
      live="off"
      title={t(`ai.failed.${kind}`)}
      action={
        action?.kind === 'openSettings' && (
          <Link to={paths.settings('ai')} className="text-accent underline">
            {action.label}
          </Link>
        )
      }
    >
      {text}
    </Alert>
  )
}

interface AiActionProps {
  ai: SheetAi
  kind: AiGenerationKind
  /** Ya hay datos de la IA: el botón dice "Volver a…". */
  hasAiValues: boolean
  /** Hay algún dato: se explica qué no cambia. */
  hasValues: boolean
  /** Qué hace, si no basta el texto fijo de su tipo. */
  hint?: string
}

/**
 * Botón que pide algo a la IA, con lo que hay que saber debajo: qué hace, por
 * qué no se puede usar ahora o que está en marcha. Ese texto describe el botón
 * (`aria-describedby`). El botón usa `aria-disabled`, no `disabled`: así
 * conserva el foco al empezar y el lector de pantalla puede leer el motivo.
 */
function AiAction({ ai, kind, hasAiValues, hasValues, hint }: AiActionProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const generate = useSongSheets((state) => state.generateWithAi)
  const failAi = useSongSheets((state) => state.failAi)
  const expensive = useExpensiveActionConfirm(FEATURES[kind], {
    title: t(`ai.confirm.${kind}.title`),
    confirmLabel: t(`ai.confirm.${kind}.action`)
  })
  const descriptionId = useId()
  /** Desde el clic hasta la respuesta: un doble clic no pide dos veces. */
  const busy = useRef(false)

  const { songId, running, keyConfigured, pauseReason } = ai
  const isRunning = running.has(kind)
  const blockedByFill = kind !== 'fill' && running.has('fill')
  const blockedByOthers = kind === 'fill' && (running.has('chords') || running.has('context'))
  const unavailable =
    isRunning || blockedByFill || blockedByOthers || pauseReason !== null || keyConfigured !== true
  const result = ai.results[kind]
  const failure = result?.status === 'failed' && !isRunning ? result : null
  const noCredit = failure?.error?.code === 'CREDIT_EXHAUSTED'

  async function request(): Promise<void> {
    if (unavailable || busy.current) return
    busy.current = true
    try {
      const decision = await expensive.confirm()
      if (decision.status === 'error') failAi(songId, kind, decision.error)
      if (decision.status !== 'proceed') return
      const outcome = await generate(songId, kind, decision.confirmedExpensive)
      if (outcome.status !== 'confirmationRequired') return
      const confirmed = await expensive.confirmRequired(outcome.details)
      if (confirmed.status === 'proceed') await generate(songId, kind, true)
    } finally {
      busy.current = false
    }
  }

  function description(): React.JSX.Element {
    const text = (content: string) => (
      <p id={descriptionId} className="text-sm text-muted">
        {content}
      </p>
    )
    if (isRunning) return text(t(`ai.progress.${kind}`))
    if (blockedByFill) return text(t('ai.progress.section'))
    if (blockedByOthers) return text(t('ai.unavailable.others'))
    if (keyConfigured === false) return <AiKeyRequiredNotice id={descriptionId} />
    if (keyConfigured === 'unknown') return text(t('ai.unavailable.keyUnknown'))
    if (pauseReason) return text(t('ai.unavailable.paused'))
    return (
      <p id={descriptionId} className="text-sm text-muted">
        {hint ?? (kind !== 'facts' && t(`ai.hint.${kind}`))}{' '}
        {hasValues && <span>{t('ai.keeps')}</span>}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {failure && !noCredit && <AiFailure kind={kind} error={failure.error} />}
      <div>
        {/* Siempre montado: anuncia él solo la falta de saldo. */}
        <AiPausedNotice
          reason={noCredit ? { kind: 'credit' } : null}
          className={noCredit ? 'mb-2' : undefined}
        />
        <Button
          icon={Sparkles}
          light={!unavailable || isRunning}
          loading={expensive.checking}
          aria-disabled={unavailable || expensive.checking || undefined}
          aria-describedby={descriptionId}
          className={UNAVAILABLE}
          onClick={() => void request()}
        >
          {isRunning
            ? t(`ai.running.${kind}`)
            : hasAiValues && kind !== 'fill' && kind !== 'facts'
              ? t(`ai.regenerate.${kind}`)
              : t(`ai.generate.${kind}`)}
        </Button>
      </div>
      {/* La ficha entera se espera con la ola; una sección, con la rueda. */}
      {isRunning && (
        <LightLoader variant={kind === 'fill' ? 'wave' : 'wheel'} className="self-center" />
      )}
      {description()}
      {expensive.dialog}
    </div>
  )
}

export interface AiSectionActionProps {
  kind: 'chords' | 'context'
  /** Todos los valores que puede cambiar esta generación. */
  values: readonly { provenance: { kind: string } }[]
  /** Lo que falta si la IA ha terminado sin encontrarlo. */
  notFound?: readonly ChordsRequestField[]
}

/** Petición a la IA al final de una sección. Nada en las composiciones propias. */
export function AiSectionAction({
  kind,
  values,
  notFound = []
}: AiSectionActionProps): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const ai = useSheetAi()
  if (!ai) return null
  const finished = ai.results[kind]?.status === 'done' && !ai.running.has(kind)
  return (
    <div className="flex flex-col gap-4 border-t-thin border-border pt-4">
      {finished &&
        // Sin rol vivo: lo anuncia la región de la pantalla.
        notFound.map((field) => (
          <Alert key={field} tone="info" live="off">
            {t(`ai.notFound.${field}`)}
          </Alert>
        ))}
      <AiAction
        ai={ai}
        kind={kind}
        hasAiValues={values.some((value) => value.provenance.kind === 'ai')}
        hasValues={values.length > 0}
      />
    </div>
  )
}

/**
 * "Buscar con IA lo que falta" (SONA-52), al final de "Datos musicales": la
 * tonalidad, el tempo y el compás que no tienen las fuentes de un cover de la
 * búsqueda (en uno introducido a mano ya lo hace "Rellenar la ficha con IA"). No
 * está si no falta nada ni hasta que contestan las fuentes, que son gratis.
 */
export function AiFactsAction({
  sheet,
  sourcePending,
  onFocusLost
}: {
  sheet: SongSheet
  sourcePending: boolean
  /** El botón tenía el foco y desaparece: ya están todos los datos. */
  onFocusLost: () => void
}): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const factList = useMusicalFactList()
  const ai = useSheetAi()
  const missing = missingMusicalFacts(sheet)
  if (!ai || sheet.song.mbid === null) return null
  const isRunning = ai.running.has('facts')
  const waiting = sourcePending || sheet.sourceFetch.status === 'never'
  if (!isRunning && (missing.length === 0 || waiting)) return null
  const fields = factList(missing)
  return (
    <KeepFocusOnRemoval onFocusLost={onFocusLost}>
      {ai.results.facts?.status === 'done' && !isRunning && (
        // Sin rol vivo: lo anuncia la región de la pantalla.
        <Alert tone="info" live="off">
          {t('ai.factsNotFound', { fields })}
        </Alert>
      )}
      <AiAction
        ai={ai}
        kind="facts"
        hasAiValues={false}
        hasValues={false}
        hint={t('ai.factsHint', { fields })}
      />
    </KeepFocusOnRemoval>
  )
}

/** Avisa si al quitarse de la pantalla tenía el foco dentro, para llevarlo a otro sitio. */
function KeepFocusOnRemoval({
  onFocusLost,
  children
}: {
  onFocusLost: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const latest = useRef(onFocusLost)
  useLayoutEffect(() => {
    latest.current = onFocusLost
  })
  useLayoutEffect(() => {
    const container = containerRef.current
    return () => {
      if (container?.contains(document.activeElement)) latest.current()
    }
  }, [])
  return (
    <div ref={containerRef} className="flex flex-col gap-4 border-t-thin border-border pt-4">
      {children}
    </div>
  )
}

/** Aviso en una sección que se está rellenando y no tiene su propio botón de IA. */
export function AiFillProgress(): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const ai = useSheetAi()
  if (!ai?.running.has('fill')) return null
  return <p className="text-sm text-muted">{t('ai.progress.section')}</p>
}

/**
 * El ámbito lo propone la IA en la misma petición que los acordes, cuyo botón
 * está en otra sección: aquí se dice que está en marcha o, si falta, dónde se pide.
 */
export function AiRangeNote({ isEmpty }: { isEmpty: boolean }): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const ai = useSheetAi()
  if (!ai) return null
  if (ai.running.has('fill')) return <AiFillProgress />
  if (ai.running.has('chords')) {
    return <p className="text-sm text-muted">{t('ai.progress.range')}</p>
  }
  return isEmpty ? <p className="text-sm text-muted">{t('ai.rangeWithChords')}</p> : null
}

/**
 * Principio de la ficha de un cover: la IA en pausa por el límite (con su
 * enlace a Ajustes) y, si se introdujo a mano, "Rellenar la ficha con IA"
 * (H-022 CA2).
 */
export function SheetAiBar({
  canFill,
  hasValues
}: {
  canFill: boolean
  hasValues: boolean
}): React.JSX.Element | null {
  const ai = useSheetAi()
  if (!ai) return null
  return (
    // Vacía (solo la región viva), no deja un hueco entre la cabecera y las secciones.
    <div className={clsx('flex flex-col gap-3', !canFill && !ai.pauseReason && '-mt-6')}>
      <AiPausedNotice reason={ai.pauseReason} />
      {canFill && <AiAction ai={ai} kind="fill" hasAiValues={false} hasValues={hasValues} />}
    </div>
  )
}

/** Importe más pequeño que se ve con dos decimales. */
const MIN_VISIBLE_EUR = 0.01

/**
 * "Coste de IA de esta ficha" (ADR 0006 D5). Oculto si no se ha gastado nada.
 * Mira el importe, no `calls`: una respuesta que no sirvió también se cobra.
 */
export function SongAiCostLine({ songId }: { songId: string }): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const cost = useSongAiCost(songId)
  if (!cost || cost.totalUsd === 0) return null
  return (
    <p className="text-sm text-muted">
      {cost.totalEur < MIN_VISIBLE_EUR
        ? t('ai.costBelow', { amount: fmt.eur(MIN_VISIBLE_EUR) })
        : t('ai.cost', { amount: fmt.eur(cost.totalEur) })}
    </p>
  )
}
