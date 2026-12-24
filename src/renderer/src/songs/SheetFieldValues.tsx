import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Citation, EditableSheetField, SheetProvenance } from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { selectSheetEntry, useSongSheets } from '../stores/songSheetStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ExternalLink } from '../ui/ExternalLink'
import { Icon } from '../ui/Icon'
import { BadgeCheck } from '../ui/icons'
import { ProvenanceTag } from '../ui/ProvenanceTag'
import { useSheetAnnouncer } from './sheetAnnouncer'
import { httpsUrl } from './sheetState'
import { SourceList } from './SourceList'

/** Lo que necesita la interfaz de un valor de la ficha (`SongSheet['fields'][…][number]`). */
export interface SheetValueLike<V> {
  readonly id: string
  readonly value: V
  readonly provenance: SheetProvenance
  readonly isSelected: boolean
  readonly verifiedAt: string | null
  /** Páginas que ha citado la IA para este dato. */
  readonly citations?: readonly Citation[] | null
}

interface ValueProvenanceProps {
  provenance: SheetProvenance
  verifiedAt: string | null
  /** Enlace "Ver en {fuente}" a la página del recurso (por defecto, sí). */
  showSourceLink?: boolean
}

/**
 * Procedencia de un valor (H-031 CA1): fuente con nombre (y enlace a su
 * página), "IA, por verificar" o "Editado por mí"; y si la autora lo ha
 * marcado como verificado (H-032 CA3), con la fecha al pasar el ratón:
 * - IA: una sola etiqueta, "IA, verificado" (sustituye a "por verificar").
 * - Fuente (y cualquier otro): "Verificado" junto a la etiqueta de la fuente,
 *   que sigue diciendo de dónde sale el dato.
 */
export function ValueProvenance({
  provenance,
  verifiedAt,
  showSourceLink = true
}: ValueProvenanceProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  const sourceUrl = provenance.kind === 'source' ? httpsUrl(provenance.sourceUrl) : null
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {provenance.kind === 'source' ? (
        <ProvenanceTag kind="source" source={provenance.sourceName} />
      ) : provenance.kind === 'ai' ? (
        <ProvenanceTag kind="ai" verified={verifiedAt !== null} />
      ) : (
        <ProvenanceTag kind="user" />
      )}
      {verifiedAt !== null && provenance.kind !== 'ai' && (
        <span className="inline-flex items-center gap-1 text-sm font-strong text-success">
          <Icon icon={BadgeCheck} size="inline" />
          <time dateTime={verifiedAt} title={fmt.date(verifiedAt)}>
            {t('value.verified')}
          </time>
        </span>
      )}
      {showSourceLink && provenance.kind === 'source' && sourceUrl && (
        <ExternalLink href={sourceUrl} className="text-sm">
          {t('value.viewSource', { source: provenance.sourceName })}
        </ExternalLink>
      )}
    </span>
  )
}

export interface SheetFieldValuesProps<V> {
  songId: string
  /** Valores del dato, el elegido primero (lo garantiza `main`). Al menos uno. */
  values: readonly SheetValueLike<V>[]
  /** Cómo se pinta un valor. */
  renderValue: (value: V) => ReactNode
  showSourceLink?: boolean
  /** Explicación sobre los demás valores (por defecto, que las fuentes no coinciden). */
  othersHint?: string
  /**
   * Qué describe los botones de cada valor: el propio valor o, si es largo
   * (acordes, contexto), su procedencia, para que el lector no lo lea entero.
   */
  describeBy?: 'value' | 'provenance'
  /**
   * La procedencia va antes del valor. Para los acordes: debajo de la lista
   * parecería solo de la última sección (SONA-51).
   */
  provenanceFirst?: boolean
  /**
   * Dato editable (SONA-36): se ofrece "Marcar como verificado" en los valores
   * que no son de la autora. Sin él, solo se muestran.
   */
  editable?: {
    field: EditableSheetField
    /** Nombre del dato para los anuncios ("Tonalidad"). */
    label: string
    /**
     * Se ofrece "Quitar mi edición" en el valor de la autora. No en las
     * composiciones: el dato se quedaría vacío.
     */
    canRemoveEdit: boolean
    /** Tras quitar la edición (el botón desaparece): el foco va al "Editar" del dato. */
    onEditRemoved: () => void
  }
}

interface ValueActionsProps {
  songId: string
  value: SheetValueLike<unknown>
  /** Id del texto del valor: describe los botones (qué valor se verifica). */
  describedBy: string
  /** Id del botón de verificar (para devolverle el foco si el valor cambia de sitio). */
  verifyButtonId: string
  editable: NonNullable<SheetFieldValuesProps<unknown>['editable']>
  /** Antes de enviar: al llegar la ficha con el cambio, el foco vuelve al botón. */
  onVerifyStart: (valueId: string, verified: boolean) => void
  onVerifyFailed: () => void
}

/**
 * Acciones de la autora sobre un valor: "Marcar como verificado" o "Quitar
 * verificado" en los de una fuente o la IA (CA3; no en los suyos, que ya son
 * suyos); "Quitar mi edición" en el suyo si se puede. Cada error va junto a
 * su valor.
 */
function ValueActions({
  songId,
  value,
  describedBy,
  verifyButtonId,
  editable,
  onVerifyStart,
  onVerifyFailed
}: ValueActionsProps): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const announce = useSheetAnnouncer()
  const { verifyingValueId, verifyError, removingField, removeError } = useSongSheets(
    selectSheetEntry(songId)
  )
  const setVerified = useSongSheets((state) => state.setVerified)
  const removeEdit = useSongSheets((state) => state.removeEdit)
  const isUser = value.provenance.kind === 'user'

  if (isUser && !editable.canRemoveEdit) return null

  if (isUser) {
    const busy = removingField !== null
    const remove = async () => {
      if (busy) return
      if (await removeEdit(songId, editable.field)) {
        announce(t('announce.removed', { field: editable.label }))
        editable.onEditRemoved()
      }
    }
    return (
      <>
        <div>
          <Button
            variant="quiet"
            aria-describedby={describedBy}
            loading={removingField === editable.field}
            aria-disabled={busy || undefined}
            onClick={() => void remove()}
          >
            {t('value.removeEdit')}
          </Button>
        </div>
        {removeError?.field === editable.field && (
          <Alert tone="danger" title={t('value.removeEditError')}>
            {errorMessage(removeError.error).text}
          </Alert>
        )}
      </>
    )
  }

  const verified = value.verifiedAt !== null
  const busy = verifyingValueId !== null
  const toggle = async () => {
    if (busy) return
    onVerifyStart(value.id, !verified)
    if (await setVerified(songId, value.id, !verified)) {
      announce(t(verified ? 'announce.unverified' : 'announce.verified', { field: editable.label }))
    } else {
      onVerifyFailed()
    }
  }
  return (
    <>
      <div>
        <Button
          id={verifyButtonId}
          variant="quiet"
          icon={verified ? undefined : BadgeCheck}
          aria-describedby={describedBy}
          loading={verifyingValueId === value.id}
          aria-disabled={busy || undefined}
          onClick={() => void toggle()}
        >
          {verified ? t('value.unverify') : t('value.verify')}
        </Button>
      </div>
      {verifyError?.valueId === value.id && (
        <Alert tone="danger" title={t('value.verifyError')}>
          {errorMessage(verifyError.error).text}
        </Alert>
      )}
    </>
  )
}

/**
 * Valores de un dato de la ficha: el que se usa, con su procedencia, y si
 * las fuentes no coinciden (H-031 CA2), los demás, cada uno con su
 * procedencia y un botón "Usar este valor" (descrito por el propio valor).
 *
 * Al elegir otro, el elegido pasa arriba y el foco va a él (el lector lee el
 * valor y su procedencia); el botón pulsado desaparece con su valor.
 */
export function SheetFieldValues<V>({
  songId,
  values,
  renderValue,
  showSourceLink = true,
  othersHint,
  describeBy = 'value',
  provenanceFirst = false,
  editable
}: SheetFieldValuesProps<V>): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const { selectingValueId, selectError } = useSongSheets(selectSheetEntry(songId))
  const selectValue = useSongSheets((state) => state.selectValue)
  const othersId = useId()
  const idPrefix = useId()
  const selectedRef = useRef<HTMLDivElement>(null)
  /** Valor recién elegido: cuando aparezca arriba, recibe el foco. */
  const focusOnSelected = useRef<string | null>(null)
  /**
   * Valor recién verificado o desverificado: `main` puede reordenarlo (lo
   * verificado va antes) y su botón se vuelve a crear en otro sitio; el foco
   * vuelve a ese botón, con su texto nuevo.
   */
  const focusVerify = useRef<{ valueId: string; verified: boolean } | null>(null)
  const verifyButtonId = (valueId: string) => `${idPrefix}-verify-${valueId}`
  const valueTextId = (valueId: string) => `${idPrefix}-${valueId}`
  const provenanceId = (valueId: string) => `${idPrefix}-provenance-${valueId}`
  const describedBy = describeBy === 'value' ? valueTextId : provenanceId

  const selected = values.find((value) => value.isSelected) ?? values[0]
  const others = values.filter((value) => value !== selected)

  useEffect(() => {
    if (selected && focusOnSelected.current === selected.id) {
      focusOnSelected.current = null
      selectedRef.current?.focus()
    }
  })

  useEffect(() => {
    const target = focusVerify.current
    if (!target) return
    const value = values.find((candidate) => candidate.id === target.valueId)
    if (value && (value.verifiedAt !== null) === target.verified) {
      focusVerify.current = null
      document.getElementById(verifyButtonId(target.valueId))?.focus()
    }
  })

  function onVerifyStart(valueId: string, verified: boolean): void {
    focusVerify.current = { valueId, verified }
  }

  function onVerifyFailed(): void {
    focusVerify.current = null
  }

  async function choose(valueId: string): Promise<void> {
    focusOnSelected.current = valueId
    const done = await selectValue(songId, valueId)
    if (!done) focusOnSelected.current = null
  }

  if (!selected) return <></>

  /** El valor y su procedencia, en el orden en que se ven y se leen. */
  function valueWithProvenance(value: SheetValueLike<V>): React.JSX.Element {
    const text = (
      <div id={valueTextId(value.id)} className="wrap-break-word">
        {renderValue(value.value)}
      </div>
    )
    const provenance = (
      <div id={provenanceId(value.id)}>
        <ValueProvenance
          provenance={value.provenance}
          verifiedAt={value.verifiedAt}
          showSourceLink={showSourceLink}
        />
      </div>
    )
    return provenanceFirst ? (
      <>
        {provenance}
        {text}
      </>
    ) : (
      <>
        {text}
        {provenance}
        {showSourceLink && value.provenance.kind === 'ai' && (
          <SourceList citations={value.citations ?? []} />
        )}
      </>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <div ref={selectedRef} tabIndex={-1} className="flex flex-col gap-1 rounded-sm">
          {valueWithProvenance(selected)}
        </div>
        {editable && (
          <ValueActions
            songId={songId}
            value={selected}
            describedBy={describedBy(selected.id)}
            verifyButtonId={verifyButtonId(selected.id)}
            editable={editable}
            onVerifyStart={onVerifyStart}
            onVerifyFailed={onVerifyFailed}
          />
        )}
      </div>
      {others.length > 0 && (
        <div className="flex flex-col gap-2 border-t-thin border-border pt-3">
          <p id={othersId} className="font-strong">
            {t('value.others')}
          </p>
          <p className="text-sm text-muted">{othersHint ?? t('value.othersHint')}</p>
          <ul aria-labelledby={othersId} className="flex flex-col gap-3">
            {others.map((value) => {
              const failed = selectError?.valueId === value.id
              return (
                <li key={value.id} className="flex flex-col gap-2">
                  {valueWithProvenance(value)}
                  <div className="flex flex-wrap gap-control-gap">
                    <Button
                      aria-describedby={describedBy(value.id)}
                      loading={selectingValueId === value.id}
                      aria-disabled={selectingValueId !== null || undefined}
                      onClick={() => {
                        if (selectingValueId === null) void choose(value.id)
                      }}
                    >
                      {t('value.use')}
                    </Button>
                  </div>
                  {editable && (
                    <ValueActions
                      songId={songId}
                      value={value}
                      describedBy={describedBy(value.id)}
                      verifyButtonId={verifyButtonId(value.id)}
                      editable={editable}
                      onVerifyStart={onVerifyStart}
                      onVerifyFailed={onVerifyFailed}
                    />
                  )}
                  {failed && (
                    <Alert tone="danger" title={t('value.selectError')}>
                      {errorMessage(selectError.error).text}
                    </Alert>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}
