import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  KeyValue,
  LyricsValue,
  TempoValue,
  TimeSignatureValue
} from '@shared/domain/songFacts'
import {
  CONTEXT_TEXT_MAX_LENGTH,
  type EditableFieldInput,
  type EditableSheetField,
  LYRICS_TEXT_MAX_LENGTH
} from '@shared/domain/songSheet'
import { selectSheetEntry, useSongSheets } from '../stores/songSheetStore'
import { Checkbox } from '../ui/Checkbox'
import { CONTROL_CLASSES, Field as FormField } from '../ui/Field'
import { InlineEditForm } from './InlineEditForm'
import { LYRICS_WARNING_LENGTH, lyricsLength, validateLyricsText } from './lyricsForm'
import { FIELD_TEXT_ID, lyricsText } from './sheetState'
import { KeySelect, TempoField, TimeSignatureFields } from './SongFactFields'
import { decodeKeyChoice, encodeKeyChoice } from './songFacts'
import {
  DEFAULT_ORIGINAL,
  parseBeats,
  parseBeatType,
  parseBpm,
  validateContextText
} from './songForm'

/**
 * Formularios para corregir un dato de la ficha (P3, SONA-36, H-032 CA1). Se
 * abren en el sitio del dato con su valor elegido (o los valores por defecto
 * de una composición si está vacío) y llaman a `onClose(saved)` al guardar o
 * cancelar. Los errores de validación van en su campo y se ven tras el primer
 * intento de guardar; el foco va al primer campo con error.
 */

export interface FieldEditorProps<V> {
  songId: string
  /** Valor elegido del dato, o `null` si está vacío ("Añadir"). */
  current: V | null
  onClose: (saved: boolean) => void
}

/** Guardar y el estado del envío de un dato, compartido por los formularios. */
function useFieldSave<F extends EditableSheetField>(
  songId: string,
  field: F,
  onClose: (saved: boolean) => void
) {
  const { t } = useTranslation('song')
  const { savingField, saveError } = useSongSheets(selectSheetEntry(songId))
  const editField = useSongSheets((state) => state.editField)
  const clearError = useSongSheets((state) => state.clearError)
  const textId: (typeof FIELD_TEXT_ID)[EditableSheetField] = FIELD_TEXT_ID[field]
  return {
    formProps: {
      label: t(`edit.editName.${textId}`),
      saving: savingField === field,
      error: saveError?.field === field ? saveError.error : undefined,
      errorTitle: t('edit.saveError'),
      onCancel: () => {
        clearError(songId, 'saveError')
        onClose(false)
      }
    },
    save: async (value: EditableFieldInput<F>) => {
      if (await editField(songId, field, value)) onClose(true)
    }
  }
}

/** Enfoca un control al montarse el formulario (al pasar a modo edición). */
function useFocusOnMount<E extends HTMLElement>() {
  const ref = useRef<E>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return ref
}

/** Tonalidad: solo mayor y menor (las de la creación de composiciones). */
export function KeyEditor({ songId, current, onClose }: FieldEditorProps<KeyValue>) {
  const { formProps, save } = useFieldSave(songId, 'key', onClose)
  // Una tonalidad de una fuente en otro modo o sin armadura real no está en la
  // lista: se empieza por la de por defecto.
  const initial =
    (current && decodeKeyChoice(`${current.tonic}:${current.mode}`)) ?? DEFAULT_ORIGINAL.key
  const [key, setKey] = useState(encodeKeyChoice(initial))
  const selectRef = useFocusOnMount<HTMLSelectElement>()

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        const choice = decodeKeyChoice(key)
        if (choice) void save(choice)
      }}
    >
      <KeySelect ref={selectRef} value={key} onChange={setKey} />
    </InlineEditForm>
  )
}

/** Tempo en BPM (entero, como al crear). El pulso que explica sale del compás elegido. */
export function TempoEditor({
  songId,
  current,
  onClose,
  timeSignature
}: FieldEditorProps<TempoValue> & { timeSignature: TimeSignatureValue | null }) {
  const { formProps, save } = useFieldSave(songId, 'tempo', onClose)
  const [bpm, setBpm] = useState(String(Math.round(current?.bpm ?? DEFAULT_ORIGINAL.bpm)))
  const [submitted, setSubmitted] = useState(false)
  const inputRef = useFocusOnMount<HTMLInputElement>()

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        setSubmitted(true)
        const value = parseBpm(bpm)
        if (value === null) inputRef.current?.focus()
        else void save({ bpm: value })
      }}
    >
      <TempoField
        ref={inputRef}
        value={bpm}
        onChange={setBpm}
        invalid={submitted && parseBpm(bpm) === null}
        timeSignature={
          timeSignature
            ? { beats: String(timeSignature.beats), beatType: String(timeSignature.beatType) }
            : null
        }
      />
    </InlineEditForm>
  )
}

/** Compás: numerador y denominador, como al crear. */
export function TimeSignatureEditor({
  songId,
  current,
  onClose
}: FieldEditorProps<TimeSignatureValue>) {
  const { formProps, save } = useFieldSave(songId, 'timeSignature', onClose)
  const [beats, setBeats] = useState(String(current?.beats ?? DEFAULT_ORIGINAL.beats))
  const [beatType, setBeatType] = useState(String(current?.beatType ?? DEFAULT_ORIGINAL.beatType))
  const [submitted, setSubmitted] = useState(false)
  const beatsRef = useFocusOnMount<HTMLInputElement>()

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        setSubmitted(true)
        const beatsValue = parseBeats(beats)
        const beatTypeValue = parseBeatType(beatType)
        if (beatsValue === null) beatsRef.current?.focus()
        else if (beatTypeValue !== null) void save({ beats: beatsValue, beatType: beatTypeValue })
      }}
    >
      <TimeSignatureFields
        beats={beats}
        beatType={beatType}
        onBeatsChange={setBeats}
        onBeatTypeChange={setBeatType}
        beatsInvalid={submitted && parseBeats(beats) === null}
        beatsRef={beatsRef}
      />
    </InlineEditForm>
  )
}

/** "De qué trata": texto libre con párrafos. Se guarda en el idioma de la interfaz (lo pone `main`). */
export function AboutEditor({ songId, current, onClose }: FieldEditorProps<{ text: string }>) {
  const { t } = useTranslation('song')
  const { formProps, save } = useFieldSave(songId, 'context.about', onClose)
  const [text, setText] = useState(current?.text ?? '')
  const [submitted, setSubmitted] = useState(false)
  const textRef = useFocusOnMount<HTMLTextAreaElement>()
  const error = submitted ? validateContextText(text.trim()) : null

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        setSubmitted(true)
        const trimmed = text.trim()
        if (validateContextText(trimmed)) textRef.current?.focus()
        else void save({ text: trimmed })
      }}
    >
      <FormField
        label={t('edit.about.label')}
        description={t('edit.about.description')}
        error={error && t(`edit.about.errors.${error}`, { max: CONTEXT_TEXT_MAX_LENGTH })}
      >
        {(control) => (
          <textarea
            {...control}
            ref={textRef}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={8}
            className={`${CONTROL_CLASSES} py-2`}
          />
        )}
      </FormField>
    </InlineEditForm>
  )
}

/**
 * Letra (SONA-37, H-034 CA1): se pega a mano si LRCLIB no la tiene o se
 * equivoca, o se marca que la canción es instrumental. El texto se envía tal
 * cual: `main` normaliza saltos de línea y tabuladores y recorta. Sin
 * `maxLength`: cortar en silencio una letra pegada perdería su final; desde el
 * 90 % del máximo se dice cuánto queda (o cuánto sobra) en la descripción del
 * campo, sin región viva para no interrumpir al escribir.
 */
export function LyricsEditor({ songId, current, onClose }: FieldEditorProps<LyricsValue>) {
  const { t } = useTranslation('song')
  const { formProps, save } = useFieldSave(songId, 'lyrics', onClose)
  const [text, setText] = useState(() => (current ? (lyricsText(current) ?? '') : ''))
  const [instrumental, setInstrumental] = useState(current?.instrumental ?? false)
  const [submitted, setSubmitted] = useState(false)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const instrumentalRef = useRef<HTMLInputElement>(null)
  /** Al abrir, el foco va a la letra o, si ya es instrumental, a la casilla. */
  const initialFocus = useRef(instrumental ? instrumentalRef : textRef)
  useEffect(() => {
    initialFocus.current.current?.focus()
  }, [])

  const length = lyricsLength(text)
  const error = submitted && !instrumental ? validateLyricsText(text) : null
  const counter =
    length < LYRICS_WARNING_LENGTH
      ? null
      : length <= LYRICS_TEXT_MAX_LENGTH
        ? t('edit.lyrics.remaining', {
            count: LYRICS_TEXT_MAX_LENGTH - length,
            max: LYRICS_TEXT_MAX_LENGTH
          })
        : t('edit.lyrics.over', {
            count: length - LYRICS_TEXT_MAX_LENGTH,
            max: LYRICS_TEXT_MAX_LENGTH
          })

  return (
    <InlineEditForm
      {...formProps}
      onSubmit={() => {
        if (instrumental) {
          void save({ instrumental: true })
          return
        }
        setSubmitted(true)
        if (validateLyricsText(text)) textRef.current?.focus()
        else void save({ instrumental: false, text })
      }}
    >
      {!instrumental && (
        <FormField
          label={t('edit.lyrics.label')}
          description={
            <>
              <span className="block">{t('edit.lyrics.description')}</span>
              {counter && <span className="block font-strong">{counter}</span>}
            </>
          }
          error={error && t(`edit.lyrics.errors.${error}`, { max: LYRICS_TEXT_MAX_LENGTH })}
        >
          {(control) => (
            <textarea
              {...control}
              ref={textRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={16}
              // La letra puede estar en cualquier idioma: sin subrayados del corrector.
              spellCheck={false}
              className={`${CONTROL_CLASSES} resize-y py-2`}
            />
          )}
        </FormField>
      )}
      <Checkbox
        ref={instrumentalRef}
        label={t('edit.lyrics.instrumental')}
        checked={instrumental}
        onChange={(event) => setInstrumental(event.target.checked)}
      />
    </InlineEditForm>
  )
}
