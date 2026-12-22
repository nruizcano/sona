import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MAX_RANGE_MIDI, MIN_RANGE_MIDI, type MelodyRangeValue } from '@shared/domain/songFacts'
import { transposeRange } from '@shared/music'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { Alert } from '../ui/Alert'
import { CONTROL_CLASSES, Field } from '../ui/Field'
import { InlineEditForm } from './InlineEditForm'
import { rangeNote, useSheetKeyView } from './keyView'
import { EditingOriginalNote } from './KeyViewSelector'
import {
  COMFORTABLE_HIGHEST,
  COMFORTABLE_LOWEST,
  editableRangeNote,
  rangeHints,
  readRangeForm,
  type RangeHint
} from './rangeForm'
import { Spoken } from './Spoken'
import { useFieldSave, useFocusOnMount, type FieldEditorProps } from './useFieldSave'

/** El ámbito tal como se ve: transportado, si la vista lo está. */
function useViewedRange(value: MelodyRangeValue): MelodyRangeValue {
  const { transposition } = useSheetKeyView()
  return transposition ? transposeRange(value, transposition) : value
}

/** "la3 – mi5 (una 12.ª)", con los nombres de la tonalidad de la vista (H-037 CA1 y CA3). */
export function MelodyRangeText({ value }: { value: MelodyRangeValue }): React.JSX.Element {
  const fmt = useMusicFormatter()
  const { original, transposition } = useSheetKeyView()
  const { lowest, highest } = useViewedRange(value)
  const key = transposition?.to ?? original
  const low = rangeNote(lowest, key)
  const high = rangeNote(highest, key)
  return (
    <span className="music-text">
      <Spoken visible={fmt.range(low, high)} spoken={fmt.range(low, high, 'long')} />
    </span>
  )
}

/** Avisos orientativos para la mano derecha, con el ámbito de la vista (`ficha.md` §6.1). */
export function MelodyRangeHints({ value }: { value: MelodyRangeValue }): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const hints = rangeHints(useViewedRange(value))
  if (hints.length === 0) return null
  const text = (context: 'inline' | 'long'): string => {
    const note = (midi: number): string => fmt.pitch(rangeNote(midi, null), { context })
    const texts: Record<RangeHint, string> = {
      low: t('range.hints.low', { note: note(COMFORTABLE_LOWEST) }),
      high: t('range.hints.high', { note: note(COMFORTABLE_HIGHEST) }),
      wide: t('range.hints.wide')
    }
    return hints.map((hint) => texts[hint]).join(' ')
  }
  return (
    <Alert tone="info" live="off" title={t('range.hints.title')}>
      <Spoken visible={text('inline')} spoken={text('long')} />
    </Alert>
  )
}

/**
 * Editor del ámbito (H-037 CA2): dos notas con su octava, siempre en la
 * tonalidad original aunque la vista esté transportada.
 */
export function MelodyRangeEditor({
  songId,
  current,
  onClose
}: FieldEditorProps<MelodyRangeValue>): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { original } = useSheetKeyView()
  const { formProps, save } = useFieldSave(songId, 'melodyRange', onClose)
  const helpId = useId()
  const lowestRef = useFocusOnMount<HTMLInputElement>()
  const highestRef = useRef<HTMLInputElement>(null)
  const [texts, setTexts] = useState(() => ({
    lowest: current ? editableRangeNote(current.lowest, original, fmt) : '',
    highest: current ? editableRangeNote(current.highest, original, fmt) : ''
  }))
  const [submitted, setSubmitted] = useState(false)

  const form = readRangeForm(texts.lowest, texts.highest, fmt)
  const name = (midi: number): string => fmt.pitch(rangeNote(midi, null), { context: 'inline' })

  const noteField = (
    field: 'lowest' | 'highest',
    ref: React.RefObject<HTMLInputElement | null>,
    example: number
  ): React.JSX.Element => {
    const error = submitted && !form.ok ? form[field] : null
    return (
      <Field
        className="min-w-0 grow basis-40"
        label={t(`edit.melodyRange.${field}`)}
        description={t('edit.melodyRange.example', { note: name(example) })}
        error={
          error &&
          t(`edit.melodyRange.errors.${error}`, {
            example: name(example),
            min: name(MIN_RANGE_MIDI),
            max: name(MAX_RANGE_MIDI)
          })
        }
      >
        {(control) => (
          <input
            {...control}
            // La ayuda común se lee al entrar en el formulario, no en cada campo.
            aria-describedby={[field === 'lowest' && helpId, control['aria-describedby']]
              .filter(Boolean)
              .join(' ')}
            ref={ref}
            type="text"
            value={texts[field]}
            onChange={(event) => setTexts({ ...texts, [field]: event.target.value })}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            className={CONTROL_CLASSES}
          />
        )}
      </Field>
    )
  }

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        setSubmitted(true)
        if (form.ok) void save(form.value)
        else (form.lowest ? lowestRef : highestRef).current?.focus()
      }}
    >
      <div id={helpId} className="flex flex-col gap-1 text-sm text-muted">
        <EditingOriginalNote />
        <p>{t('edit.melodyRange.help', { middleC: name(60) })}</p>
      </div>
      <div className="flex flex-wrap gap-control-gap">
        {noteField('lowest', lowestRef, 57)}
        {noteField('highest', highestRef, 76)}
      </div>
    </InlineEditForm>
  )
}
