import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { SheetProvenance } from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { selectSheetEntry, useSongSheets } from '../stores/songSheetStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ExternalLink } from '../ui/ExternalLink'
import { Icon } from '../ui/Icon'
import { BadgeCheck } from '../ui/icons'
import { ProvenanceTag } from '../ui/ProvenanceTag'
import { httpsUrl } from './sheetState'

/** Lo que necesita la interfaz de un valor de la ficha (`SongSheet['fields'][…][number]`). */
export interface SheetValueLike<V> {
  readonly id: string
  readonly value: V
  readonly provenance: SheetProvenance
  readonly isSelected: boolean
  readonly verifiedAt: string | null
}

interface ValueProvenanceProps {
  provenance: SheetProvenance
  verifiedAt: string | null
  /** Enlace "Ver en {fuente}" a la página del recurso (por defecto, sí). */
  showSourceLink?: boolean
}

/**
 * Procedencia de un valor (H-031 CA1): fuente con nombre (y enlace a su
 * página), "IA, por verificar" o "Editado por mí"; y "Verificado" si la
 * autora lo ha marcado (con la fecha para los lectores y al pasar el ratón).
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
      ) : (
        <ProvenanceTag kind={provenance.kind} />
      )}
      {verifiedAt !== null && (
        <span className="inline-flex items-center gap-1 text-sm font-strong">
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
  showSourceLink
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

  const selected = values.find((value) => value.isSelected) ?? values[0]
  const others = values.filter((value) => value !== selected)

  useEffect(() => {
    if (selected && focusOnSelected.current === selected.id) {
      focusOnSelected.current = null
      selectedRef.current?.focus()
    }
  })

  async function choose(valueId: string): Promise<void> {
    focusOnSelected.current = valueId
    const done = await selectValue(songId, valueId)
    if (!done) focusOnSelected.current = null
  }

  if (!selected) return <></>

  return (
    <div className="flex flex-col gap-3">
      <div ref={selectedRef} tabIndex={-1} className="flex flex-col gap-1 rounded-sm">
        <div className="wrap-break-word">{renderValue(selected.value)}</div>
        <ValueProvenance
          provenance={selected.provenance}
          verifiedAt={selected.verifiedAt}
          showSourceLink={showSourceLink}
        />
      </div>
      {others.length > 0 && (
        <div className="flex flex-col gap-2 border-t-thin border-border pt-3">
          <p id={othersId} className="font-strong">
            {t('value.others')}
          </p>
          <p className="text-sm text-muted">{t('value.othersHint')}</p>
          <ul aria-labelledby={othersId} className="flex flex-col gap-3">
            {others.map((value) => {
              const valueTextId = `${idPrefix}-${value.id}`
              const failed = selectError?.valueId === value.id
              return (
                <li key={value.id} className="flex flex-col gap-2">
                  <div id={valueTextId} className="wrap-break-word">
                    {renderValue(value.value)}
                  </div>
                  <ValueProvenance
                    provenance={value.provenance}
                    verifiedAt={value.verifiedAt}
                    showSourceLink={showSourceLink}
                  />
                  <div>
                    <Button
                      aria-describedby={valueTextId}
                      loading={selectingValueId === value.id}
                      aria-disabled={selectingValueId !== null || undefined}
                      onClick={() => {
                        if (selectingValueId === null) void choose(value.id)
                      }}
                    >
                      {t('value.use')}
                    </Button>
                  </div>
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
