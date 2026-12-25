import type { ReactNode, Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { beatUnitOf } from '@shared/domain/score'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import {
  BEAT_TYPES,
  KEY_SIGNATURE_MODES,
  MAX_TEMPO_BPM,
  MAX_TIME_BEATS,
  MIN_TEMPO_BPM
} from '@shared/domain/songFacts'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { TextField } from '../ui/Field'
import { Select } from '../ui/Select'
import { encodeKeyChoice, KEY_CHOICES } from './songFacts'
import { parseBeats, parseBeatType, type SongTextError } from './songForm'

/**
 * Controles de los datos de una canción que comparten la creación (P2,
 * SONA-24) y la corrección de la ficha (P3, SONA-36): título y artista,
 * tonalidad, compás y tempo. Los textos salen de `newSong.fields`. Cada
 * control solo pinta; la validación es de `songForm.ts`.
 */

export interface SongTextFieldProps {
  field: 'title' | 'artist'
  value: string
  onChange: (value: string) => void
  /** Motivo del error (ya calculado por quien valida), o `null`. */
  error: SongTextError | null
  ref?: Ref<HTMLInputElement>
}

/** Título o artista, con su error por campo. */
export function SongTextField({
  field,
  value,
  onChange,
  error,
  ref
}: SongTextFieldProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  return (
    <TextField
      ref={ref}
      label={t(`fields.${field}.label`)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error && t(`fields.${field}.errors.${error}`, { max: SONG_TEXT_MAX_LENGTH })}
      autoComplete="off"
    />
  )
}

export interface KeySelectProps {
  /** Tonalidad elegida, codificada con `encodeKeyChoice` (`"Eb:major"`). */
  value: string
  onChange: (value: string) => void
  ref?: Ref<HTMLSelectElement>
  /** Etiqueta del campo (por defecto, "Tonalidad"). */
  label?: string
  /** Si se da, primera opción con valor vacío: no elegir ninguna tonalidad. */
  noneLabel?: string
  description?: ReactNode
  className?: string
}

/**
 * Tonalidad: solo mayores y menores con armadura real (las que acepta `main`),
 * agrupadas por modo. Cada opción se lee con la forma larga ("mi bemol mayor",
 * `terminologia.md` §1).
 */
export function KeySelect({
  value,
  onChange,
  ref,
  label,
  noneLabel,
  description,
  className
}: KeySelectProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const fmt = useMusicFormatter()
  return (
    <Select
      ref={ref}
      className={className}
      label={label ?? t('fields.key.label')}
      description={description}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {noneLabel && <option value="">{noneLabel}</option>}
      {KEY_SIGNATURE_MODES.map((mode) => (
        <optgroup key={mode} label={t(`fields.key.${mode}`)}>
          {KEY_CHOICES[mode].map((choice) => (
            <option
              key={choice.tonic}
              value={encodeKeyChoice(choice)}
              aria-label={fmt.key(choice, 'long')}
            >
              {fmt.key(choice, 'label')}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  )
}

export interface TimeSignatureFieldsProps {
  beats: string
  beatType: string
  onBeatsChange: (value: string) => void
  onBeatTypeChange: (value: string) => void
  /** Muestra el error del numerador. */
  beatsInvalid: boolean
  beatsRef?: Ref<HTMLInputElement>
}

/** Compás: numerador escrito y denominador de una lista cerrada, en un `fieldset`. */
export function TimeSignatureFields({
  beats,
  beatType,
  onBeatsChange,
  onBeatTypeChange,
  beatsInvalid,
  beatsRef
}: TimeSignatureFieldsProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-strong text-text">{t('fields.timeSignature.legend')}</legend>
      <div className="flex flex-wrap gap-control-gap">
        <TextField
          ref={beatsRef}
          className="min-w-0 grow basis-40"
          label={t('fields.timeSignature.beats')}
          value={beats}
          onChange={(event) => onBeatsChange(event.target.value)}
          inputMode="numeric"
          autoComplete="off"
          error={
            beatsInvalid && t('fields.timeSignature.beatsError', { min: 1, max: MAX_TIME_BEATS })
          }
        />
        <Select
          className="min-w-0 grow basis-40"
          label={t('fields.timeSignature.beatType')}
          value={beatType}
          onChange={(event) => onBeatTypeChange(event.target.value)}
        >
          {BEAT_TYPES.map((value) => (
            <option key={value} value={String(value)}>
              {value}
            </option>
          ))}
        </Select>
      </div>
    </fieldset>
  )
}

export interface TempoFieldProps {
  value: string
  onChange: (value: string) => void
  /** Muestra el error del tempo. */
  invalid: boolean
  /**
   * Compás del que sale la figura del pulso que explica la descripción (negra,
   * negra con puntillo…). Como texto de los campos, o `null` si no se conoce.
   */
  timeSignature: { beats: string; beatType: string } | null
  ref?: Ref<HTMLInputElement>
}

/** Tempo en BPM (entero), con la figura del pulso en la descripción. */
export function TempoField({
  value,
  onChange,
  invalid,
  timeSignature,
  ref
}: TempoFieldProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const fmt = useMusicFormatter()
  const beats = timeSignature ? parseBeats(timeSignature.beats) : null
  const beatType = timeSignature ? parseBeatType(timeSignature.beatType) : null
  const description =
    beats !== null && beatType !== null
      ? t('fields.tempo.description', { unit: fmt.duration(beatUnitOf({ beats, beatType })) })
      : t('fields.tempo.descriptionWithoutUnit')
  return (
    <TextField
      ref={ref}
      label={t('fields.tempo.label')}
      description={description}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      inputMode="numeric"
      autoComplete="off"
      error={invalid && t('fields.tempo.error', { min: MIN_TEMPO_BPM, max: MAX_TEMPO_BPM })}
    />
  )
}
