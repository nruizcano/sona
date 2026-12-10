import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { KeySelect, SongTextField, TempoField, TimeSignatureFields } from './SongFactFields'
import { decodeKeyChoice, encodeKeyChoice } from './songFacts'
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
      <SongTextField
        ref={titleRef}
        field="title"
        value={title}
        onChange={setTitle}
        error={titleError}
      />
      <KeySelect value={key} onChange={setKey} />
      <TimeSignatureFields
        beats={beats}
        beatType={beatType}
        onBeatsChange={setBeats}
        onBeatTypeChange={setBeatType}
        beatsInvalid={beatsInvalid}
        beatsRef={beatsRef}
      />
      <TempoField
        ref={bpmRef}
        value={bpm}
        onChange={setBpm}
        invalid={bpmInvalid}
        timeSignature={{ beats, beatType }}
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
