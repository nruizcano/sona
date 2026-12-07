import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import {
  BEAT_TYPES,
  KEY_SIGNATURE_MODES,
  MAX_TEMPO_BPM,
  MAX_TIME_BEATS,
  MIN_TEMPO_BPM
} from '@shared/domain/songFacts'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { TextField } from '../ui/Field'
import { Select } from '../ui/Select'
import { beatUnitOf, decodeKeyChoice, encodeKeyChoice, KEY_CHOICES } from './songFacts'
import { DEFAULT_ORIGINAL, parseBeats, parseBeatType, parseBpm, validateSongText } from './songForm'
import { useCreateSong } from './useCreateSong'

/**
 * Composición propia (H-021 CA1): título, tonalidad, compás y tempo, con los
 * valores por defecto do mayor, 4/4 y 90 BPM. Solo se ofrecen tonalidades con
 * armadura real (las que acepta `main`). Los errores de cada campo se ven tras
 * el primer envío; al enviar con errores, el foco va al primer campo con error.
 */
export function OriginalForm(): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const fmt = useMusicFormatter()
  const errorMessage = useErrorMessage()
  const { submitting, error, create } = useCreateSong()
  const [title, setTitle] = useState('')
  const [key, setKey] = useState(encodeKeyChoice(DEFAULT_ORIGINAL.key))
  const [beats, setBeats] = useState(String(DEFAULT_ORIGINAL.beats))
  const [beatType, setBeatType] = useState(String(DEFAULT_ORIGINAL.beatType))
  const [bpm, setBpm] = useState(String(DEFAULT_ORIGINAL.bpm))
  const [submitted, setSubmitted] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const beatsRef = useRef<HTMLInputElement>(null)
  const bpmRef = useRef<HTMLInputElement>(null)

  const titleError = submitted ? validateSongText(title.trim()) : null
  const beatsInvalid = submitted && parseBeats(beats) === null
  const bpmInvalid = submitted && parseBpm(bpm) === null

  const parsedBeats = parseBeats(beats)
  const parsedBeatType = parseBeatType(beatType)
  const tempoDescription =
    parsedBeats !== null && parsedBeatType !== null
      ? t('fields.tempo.description', {
          unit: fmt.duration(beatUnitOf({ beats: parsedBeats, beatType: parsedBeatType }))
        })
      : t('fields.tempo.descriptionWithoutUnit')

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    const trimmedTitle = title.trim()
    const keyChoice = decodeKeyChoice(key)
    const beatsValue = parseBeats(beats)
    const beatTypeValue = parseBeatType(beatType)
    const bpmValue = parseBpm(bpm)
    if (validateSongText(trimmedTitle)) {
      titleRef.current?.focus()
      return
    }
    if (beatsValue === null) {
      beatsRef.current?.focus()
      return
    }
    if (bpmValue === null) {
      bpmRef.current?.focus()
      return
    }
    // La tonalidad y el denominador salen de listas cerradas: no pueden fallar.
    if (!keyChoice || beatTypeValue === null) return
    void create(() =>
      window.sona.songs.createOriginal({
        title: trimmedTitle,
        key: keyChoice,
        timeSignature: { beats: beatsValue, beatType: beatTypeValue },
        tempo: { bpm: bpmValue }
      })
    )
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-muted">{t('original.intro')}</p>
      <TextField
        ref={titleRef}
        label={t('fields.title.label')}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={titleError && t(`fields.title.errors.${titleError}`, { max: SONG_TEXT_MAX_LENGTH })}
        autoComplete="off"
      />
      <Select
        label={t('fields.key.label')}
        value={key}
        onChange={(event) => setKey(event.target.value)}
      >
        {KEY_SIGNATURE_MODES.map((mode) => (
          <optgroup key={mode} label={t(`fields.key.${mode}`)}>
            {KEY_CHOICES[mode].map((choice) => (
              // El nombre accesible usa la forma larga ("mi bemol mayor", terminologia.md §1).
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
      <fieldset className="flex flex-col gap-2">
        <legend className="font-strong text-text">{t('fields.timeSignature.legend')}</legend>
        <div className="flex flex-wrap gap-control-gap">
          <TextField
            ref={beatsRef}
            className="min-w-0 grow basis-40"
            label={t('fields.timeSignature.beats')}
            value={beats}
            onChange={(event) => setBeats(event.target.value)}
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
            onChange={(event) => setBeatType(event.target.value)}
          >
            {BEAT_TYPES.map((value) => (
              <option key={value} value={String(value)}>
                {value}
              </option>
            ))}
          </Select>
        </div>
      </fieldset>
      <TextField
        ref={bpmRef}
        label={t('fields.tempo.label')}
        description={tempoDescription}
        value={bpm}
        onChange={(event) => setBpm(event.target.value)}
        inputMode="numeric"
        autoComplete="off"
        error={bpmInvalid && t('fields.tempo.error', { min: MIN_TEMPO_BPM, max: MAX_TEMPO_BPM })}
      />
      {error !== undefined && <Alert tone="danger">{errorMessage(error).text}</Alert>}
      <div>
        <Button type="submit" variant="primary" loading={submitting}>
          {t('original.submit')}
        </Button>
      </div>
    </form>
  )
}
