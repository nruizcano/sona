import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_CHORD_SECTIONS, type ChordsValue, type KeyValue } from '@shared/domain/songFacts'
import { SECTION_TYPES, type SectionType } from '@shared/music/format'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { Button } from '../ui/Button'
import { CONTROL_CLASSES, Field } from '../ui/Field'
import { ArrowDown, ArrowUp, Plus, Trash2 } from '../ui/icons'
import { Select } from '../ui/Select'
import { editableProgression, readProgressionField } from './chordsText'
import { InlineEditForm } from './InlineEditForm'
import { EditingOriginalNote } from './KeyViewSelector'
import { useSheetAnnouncer } from './sheetAnnouncer'
import { KeySelect } from './SongFactFields'
import { decodeKeyChoice, encodeKeyChoice } from './songFacts'
import { useFieldSave, type FieldEditorProps } from './useFieldSave'

/** Una sección mientras se edita. */
interface Row {
  /** Clave estable al mover y quitar filas. */
  id: number
  type: SectionType
  /** Tonalidad codificada (`encodeKeyChoice`), o vacía: la de la canción. */
  key: string
  /** Tonalidad que dio la IA y no se puede elegir aquí (dórico…), o `null`. */
  unsupportedKey: KeyValue | null
  text: string
}

/** Control de una fila que recibe el foco tras un cambio de la lista. */
type RowControl = 'type' | 'text' | 'up' | 'down'

interface SectionRowProps {
  row: Row
  label: string
  isFirst: boolean
  isLast: boolean
  canRemove: boolean
  /** Id de la ayuda del formato, común a todas las filas. */
  helpId: string
  error: string | null
  onChange: (changes: Partial<Row>) => void
  onMove: (step: -1 | 1) => void
  onRemove: () => void
}

/** Valor de `data-row-control` de un control: sirve para enfocarlo tras un cambio de la lista. */
function controlId(rowId: number, control: RowControl): string {
  return `${rowId}-${control}`
}

/** Una sección: tipo, tonalidad, acordes y los botones para moverla y quitarla. */
function SectionRow({
  row,
  label,
  isFirst,
  isLast,
  canRemove,
  helpId,
  error,
  onChange,
  onMove,
  onRemove
}: SectionRowProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  return (
    <fieldset className="flex min-w-0 flex-col gap-3 border-t-thin border-border pt-3">
      <legend className="font-strong text-text">{label}</legend>
      <div className="flex flex-wrap gap-control-gap">
        <Select
          className="min-w-0 grow basis-40"
          label={t('edit.chords.type')}
          value={row.type}
          data-row-control={controlId(row.id, 'type')}
          onChange={(event) => {
            const type = SECTION_TYPES.find((value) => value === event.target.value)
            if (type) onChange({ type })
          }}
        >
          {SECTION_TYPES.map((type) => (
            <option key={type} value={type}>
              {type === 'other' ? t('edit.chords.otherType') : fmt.section({ type })}
            </option>
          ))}
        </Select>
        <KeySelect
          className="min-w-0 grow basis-40"
          label={t('edit.chords.key')}
          noneLabel={t('edit.chords.sameKey')}
          description={
            row.unsupportedKey &&
            t('edit.chords.unsupportedKey', { key: fmt.key(row.unsupportedKey, 'inline') })
          }
          value={row.key}
          onChange={(key) => onChange({ key })}
        />
      </div>
      <Field
        label={t('edit.chords.progression')}
        description={t('edit.chords.progressionHint')}
        error={error}
      >
        {(control) => (
          <textarea
            {...control}
            aria-describedby={[control['aria-describedby'], helpId].filter(Boolean).join(' ')}
            data-row-control={controlId(row.id, 'text')}
            value={row.text}
            onChange={(event) => onChange({ text: event.target.value })}
            rows={2}
            spellCheck={false}
            autoComplete="off"
            className={`${CONTROL_CLASSES} resize-y py-2`}
          />
        )}
      </Field>
      <div className="flex flex-wrap gap-control-gap">
        {/* Se ve "Subir"; se oye "Subir Estrofa 2" (contiene lo visible, WCAG 2.5.3). */}
        <Button
          variant="quiet"
          icon={ArrowUp}
          data-row-control={controlId(row.id, 'up')}
          aria-disabled={isFirst || undefined}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          onClick={() => {
            if (!isFirst) onMove(-1)
          }}
        >
          <span aria-hidden="true">{t('edit.chords.up')}</span>
          <span className="sr-only">{t('edit.chords.upName', { section: label })}</span>
        </Button>
        <Button
          variant="quiet"
          icon={ArrowDown}
          data-row-control={controlId(row.id, 'down')}
          aria-disabled={isLast || undefined}
          className="aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          onClick={() => {
            if (!isLast) onMove(1)
          }}
        >
          <span aria-hidden="true">{t('edit.chords.down')}</span>
          <span className="sr-only">{t('edit.chords.downName', { section: label })}</span>
        </Button>
        {canRemove && (
          <Button variant="quiet-danger" icon={Trash2} onClick={onRemove}>
            <span aria-hidden="true">{t('edit.chords.remove')}</span>
            <span className="sr-only">{t('edit.chords.removeName', { section: label })}</span>
          </Button>
        )}
      </div>
    </fieldset>
  )
}

/**
 * Editor de los acordes (SONA-38, H-033): la lista de secciones entera, que se
 * reordena con botones (nada depende de arrastrar, WCAG 2.5.7). Lo escrito
 * vive en el formulario: si no se puede guardar, sigue ahí. Los errores salen
 * en su sección tras el primer intento de guardar. Se editan siempre los acordes
 * originales, también con la vista transportada (SONA-39).
 */
export function ChordsEditor({
  songId,
  current,
  onClose
}: FieldEditorProps<ChordsValue>): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const announce = useSheetAnnouncer()
  const { formProps, save } = useFieldSave(songId, 'chords', onClose)
  const helpId = useId()
  const listRef = useRef<HTMLDivElement>(null)

  const [rows, setRows] = useState<Row[]>(() =>
    (current?.sections ?? [{ type: 'verse' as const, key: null, progression: null }]).map(
      ({ type, key, progression }, id) => {
        const choice = key && decodeKeyChoice(`${key.tonic}:${key.mode}`)
        return {
          id,
          type,
          key: choice ? encodeKeyChoice(choice) : '',
          unsupportedKey: key && !choice ? key : null,
          text: progression === null ? '' : editableProgression(progression, fmt)
        }
      }
    )
  )
  const nextId = useRef(rows.length)
  const [submitted, setSubmitted] = useState(false)

  function focusControl(id: string): void {
    listRef.current?.querySelector<HTMLElement>(`[data-row-control="${id}"]`)?.focus()
  }

  /** Control que recibe el foco cuando la lista ya esté pintada. */
  const pendingFocus = useRef<string | null>(rows[0] ? controlId(rows[0].id, 'text') : null)
  useEffect(() => {
    const target = pendingFocus.current
    if (target === null) return
    pendingFocus.current = null
    focusControl(target)
  })

  const labels = fmt.sectionLabels(rows.map(({ type }) => ({ type })))
  const fields = rows.map((row) => readProgressionField(row.text, fmt))
  // Varias secciones sin acordes ya son una estructura (H-036); una sola no dice nada.
  const nothingToSave =
    rows.length === 1 && fields[0]?.ok === true && fields[0].progression === null

  function errorText(index: number): string | null {
    const field = fields[index]
    if (!submitted || !field) return null
    if (!field.ok) {
      const { code, token, max } = field.error
      return t(`edit.chords.errors.${code}`, { token, max })
    }
    return nothingToSave ? t('edit.chords.errors.required') : null
  }

  function update(id: number, changes: Partial<Row>): void {
    setRows((list) => list.map((row) => (row.id === id ? { ...row, ...changes } : row)))
  }

  function move(index: number, step: -1 | 1): void {
    const row = rows[index]
    const other = rows[index + step]
    if (!row || !other) return
    const next = [...rows]
    next[index] = other
    next[index + step] = row
    setRows(next)
    // Al recolocar la fila en el DOM, su botón puede perder el foco.
    pendingFocus.current = controlId(row.id, step === -1 ? 'up' : 'down')
    announce(
      t('announce.sectionMoved', {
        section: labels[index] ?? '',
        position: index + step + 1,
        total: rows.length
      })
    )
  }

  function remove(index: number): void {
    const neighbour = rows[index + 1] ?? rows[index - 1]
    if (!neighbour) return
    setRows(rows.filter((_, other) => other !== index))
    pendingFocus.current = controlId(neighbour.id, 'type')
    announce(t('announce.sectionRemoved', { section: labels[index] ?? '' }))
  }

  const full = rows.length >= MAX_CHORD_SECTIONS

  function add(): void {
    if (full) return
    const id = nextId.current++
    setRows([...rows, { id, type: 'verse', key: '', unsupportedKey: null, text: '' }])
    pendingFocus.current = controlId(id, 'type')
  }

  function submit(): void {
    setSubmitted(true)
    const invalid = nothingToSave ? 0 : fields.findIndex((field) => !field.ok)
    const invalidRow = rows[invalid]
    if (invalidRow) {
      focusControl(controlId(invalidRow.id, 'text'))
      return
    }
    void save({
      sections: rows.map((row, index) => {
        const field = fields[index]
        return {
          type: row.type,
          key: decodeKeyChoice(row.key),
          progression: field?.ok ? field.progression : null
        }
      })
    })
  }

  return (
    <InlineEditForm {...formProps} onSubmit={submit}>
      <div id={helpId} className="flex flex-col gap-1 text-sm text-muted">
        <EditingOriginalNote />
        <p>{t('edit.chords.help')}</p>
        <p>{t('edit.chords.helpMore')}</p>
      </div>
      <div ref={listRef} className="flex flex-col gap-4">
        {rows.map((row, index) => (
          <SectionRow
            key={row.id}
            row={row}
            label={labels[index] ?? ''}
            isFirst={index === 0}
            isLast={index === rows.length - 1}
            canRemove={rows.length > 1}
            helpId={helpId}
            error={errorText(index)}
            onChange={(changes) => update(row.id, changes)}
            onMove={(step) => move(index, step)}
            onRemove={() => remove(index)}
          />
        ))}
      </div>
      {full ? (
        <p className="text-sm text-muted">
          {t('edit.chords.maxSections', { max: MAX_CHORD_SECTIONS })}
        </p>
      ) : (
        <div>
          <Button icon={Plus} onClick={add}>
            {t('edit.chords.add')}
          </Button>
        </div>
      )}
    </InlineEditForm>
  )
}
