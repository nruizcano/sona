import { useEffect, useRef, useState, type FormEvent, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import type { LibraryArrangement } from '@shared/domain/library'
import type { SongSheet } from '@shared/domain/songSheet'
import type { IpcError } from '@shared/ipc/errors'
import { useErrorMessage } from '../lib/errorMessages'
import { KeySelect, TempoField, TimeSignatureFields } from '../songs/SongFactFields'
import { decodeKeyChoice } from '../songs/songFacts'
import { parseBeats, parseBeatType, parseBpm, validateSongText } from '../songs/songForm'
import { useFocusOnMount } from '../songs/useFieldSave'
import { AccessibleLabel } from '../ui/AccessibleLabel'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import type { ButtonVariant } from '../ui/buttonStyles'
import { Dialog } from '../ui/Dialog'
import { Plus } from '../ui/icons'
import { arrangementFieldsFrom, newArrangementName } from './arrangementDefaults'
import { ArrangementFormActions } from './ArrangementFormActions'
import { ArrangementNameField } from './ArrangementNameField'
import { useArrangementAction } from './useArrangementAction'

export interface NewArrangementProps {
  song: { id: string; title: string }
  /** La ficha, si ya se tiene a la vista. Si no, se pide al abrir el diálogo. */
  sheet?: SongSheet
  /** Con las listas ya al día y el diálogo cerrado. */
  onCreated: (arrangement: LibraryArrangement) => void
  variant?: ButtonVariant
  buttonRef?: Ref<HTMLButtonElement>
}

/**
 * "Nuevo arreglo" de una canción que ya existe (H-025 CA1): un diálogo con el
 * nombre y la tonalidad, el compás y el tempo del arreglo, que empiezan siendo
 * los de la ficha (CA3).
 */
export function NewArrangement({
  song,
  sheet,
  onCreated,
  variant = 'secondary',
  buttonRef
}: NewArrangementProps): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const [open, setOpen] = useState(false)
  const close = (): void => setOpen(false)
  const formProps = {
    onCancel: close,
    onCreated: (arrangement: LibraryArrangement) => {
      close()
      onCreated(arrangement)
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      triggerRef={buttonRef}
      triggerVariant={variant}
      triggerIcon={Plus}
      triggerLabel={
        <AccessibleLabel
          visible={t('create.action')}
          spoken={t('create.actionName', { title: song.title })}
        />
      }
      title={t('create.title', { title: song.title })}
      description={t('create.description')}
    >
      {sheet ? (
        <NewArrangementForm sheet={sheet} {...formProps} />
      ) : (
        <LoadedNewArrangementForm songId={song.id} {...formProps} />
      )}
    </Dialog>
  )
}

interface FormProps {
  onCancel: () => void
  onCreated: (arrangement: LibraryArrangement) => void
}

/** Pide la ficha antes de enseñar el formulario (desde la librería o la búsqueda). */
function LoadedNewArrangementForm({
  songId,
  ...formProps
}: FormProps & { songId: string }): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const errorMessage = useErrorMessage()
  const [sheet, setSheet] = useState<SongSheet | null>(null)
  const [error, setError] = useState<IpcError | null | undefined>(undefined)

  const [attempt, setAttempt] = useState(1)

  useEffect(() => {
    let current = true
    window.sona.songs.getSheet({ id: songId }).then(
      (result) => {
        if (!current) return
        if (result.ok) setSheet(result.value)
        else setError(result.error)
      },
      (rejection: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:getSheet rechazada', rejection)
        if (current) setError(null)
      }
    )
    return () => {
      current = false
    }
  }, [songId, attempt])

  if (sheet) return <NewArrangementForm sheet={sheet} {...formProps} />
  if (error !== undefined) {
    return (
      <Alert
        tone="danger"
        title={t('create.loadError')}
        action={
          <Button
            onClick={() => {
              setError(undefined)
              setAttempt((value) => value + 1)
            }}
          >
            {t('create.retry')}
          </Button>
        }
      >
        {errorMessage(error).text}
      </Alert>
    )
  }
  return (
    <p role="status" className="text-muted">
      {t('create.loading')}
    </p>
  )
}

function NewArrangementForm({
  sheet,
  onCancel,
  onCreated
}: FormProps & { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const { busy, error, run } = useArrangementAction(sheet.song.id)
  const [fields, setFields] = useState(() =>
    arrangementFieldsFrom(
      sheet,
      newArrangementName(
        sheet.arrangements.map(({ name }) => name),
        (number) => t('names.default', { number })
      )
    )
  )
  const [submitted, setSubmitted] = useState(false)
  const nameRef = useFocusOnMount<HTMLInputElement>()
  const beatsRef = useRef<HTMLInputElement>(null)
  const bpmRef = useRef<HTMLInputElement>(null)

  const nameError = submitted ? validateSongText(fields.name.trim()) : null
  const set = (changes: Partial<typeof fields>): void =>
    setFields((current) => ({ ...current, ...changes }))

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    const name = fields.name.trim()
    const key = decodeKeyChoice(fields.key)
    const beats = parseBeats(fields.beats)
    const beatType = parseBeatType(fields.beatType)
    const bpm = parseBpm(fields.bpm)
    if (validateSongText(name)) {
      nameRef.current?.focus()
      return
    }
    if (beats === null) {
      beatsRef.current?.focus()
      return
    }
    if (bpm === null) {
      bpmRef.current?.focus()
      return
    }
    // La tonalidad y el denominador salen de listas cerradas: no pueden fallar.
    if (!key || beatType === null) return
    void run(
      () =>
        window.sona.arrangements.create({
          songId: sheet.song.id,
          name,
          key,
          timeSignature: { beats, beatType },
          tempo: { bpm }
        }),
      onCreated
    )
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <ArrangementNameField
        ref={nameRef}
        value={fields.name}
        onChange={(name) => set({ name })}
        error={nameError}
      />
      <KeySelect value={fields.key} onChange={(key) => set({ key })} />
      <TimeSignatureFields
        beats={fields.beats}
        beatType={fields.beatType}
        onBeatsChange={(beats) => set({ beats })}
        onBeatTypeChange={(beatType) => set({ beatType })}
        beatsInvalid={submitted && parseBeats(fields.beats) === null}
        beatsRef={beatsRef}
      />
      <TempoField
        ref={bpmRef}
        value={fields.bpm}
        onChange={(bpm) => set({ bpm })}
        invalid={submitted && parseBpm(fields.bpm) === null}
        timeSignature={fields}
      />
      <ArrangementFormActions
        submitLabel={t('create.submit')}
        busy={busy}
        error={error}
        errorTitle={t('create.error')}
        onCancel={onCancel}
      />
    </form>
  )
}
