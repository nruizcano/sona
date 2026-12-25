import { useRef, useState, type FormEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import type { LibraryArrangement } from '@shared/domain/library'
import { useErrorMessage } from '../lib/errorMessages'
import { useSheetAnnouncer } from '../songs/sheetAnnouncer'
import { validateSongText } from '../songs/songForm'
import { useFocusOnMount } from '../songs/useFieldSave'
import { AccessibleLabel } from '../ui/AccessibleLabel'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ControlledConfirmDialog, Dialog } from '../ui/Dialog'
import { Copy, Pencil, Trash2 } from '../ui/icons'
import { copyArrangementName } from './arrangementDefaults'
import { ArrangementFormActions } from './ArrangementFormActions'
import { ArrangementNameField } from './ArrangementNameField'
import { useArrangementAction } from './useArrangementAction'

export interface ArrangementActionsProps {
  songId: string
  arrangement: LibraryArrangement
  /** Todos los arreglos de la canción: el nombre de la copia no repite ninguno. */
  siblings: readonly LibraryArrangement[]
  /** Adónde va el foco tras borrar: el arreglo desaparece con sus botones. */
  afterDeleteRef: RefObject<HTMLElement | null>
}

/** Renombrar, duplicar y borrar un arreglo (H-025 CA4 y CA6), en la ficha y en la librería. */
export function ArrangementActions(props: ArrangementActionsProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-control-gap">
      <RenameArrangement {...props} />
      <DuplicateArrangement {...props} />
      <DeleteArrangement {...props} />
    </div>
  )
}

function RenameArrangement({ songId, arrangement }: ArrangementActionsProps): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const announce = useSheetAnnouncer()
  const [open, setOpen] = useState(false)
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      triggerVariant="quiet"
      triggerIcon={Pencil}
      triggerLabel={
        <AccessibleLabel
          visible={t('rename.action')}
          spoken={t('rename.actionName', { name: arrangement.name })}
        />
      }
      title={t('rename.title')}
    >
      <RenameForm
        songId={songId}
        arrangement={arrangement}
        onClose={() => setOpen(false)}
        onRenamed={({ name }) => {
          setOpen(false)
          announce(t('rename.done', { name }))
        }}
      />
    </Dialog>
  )
}

function RenameForm({
  songId,
  arrangement,
  onClose,
  onRenamed
}: {
  songId: string
  arrangement: LibraryArrangement
  onClose: () => void
  onRenamed: (arrangement: LibraryArrangement) => void
}): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const { busy, error, run } = useArrangementAction(songId)
  const [name, setName] = useState(arrangement.name)
  const [submitted, setSubmitted] = useState(false)
  const nameRef = useFocusOnMount<HTMLInputElement>()

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    const trimmed = name.trim()
    if (validateSongText(trimmed)) {
      nameRef.current?.focus()
      return
    }
    if (trimmed === arrangement.name) {
      onClose()
      return
    }
    void run(
      () => window.sona.arrangements.rename({ id: arrangement.id, name: trimmed }),
      onRenamed
    )
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <ArrangementNameField
        ref={nameRef}
        value={name}
        onChange={setName}
        error={submitted ? validateSongText(name.trim()) : null}
      />
      <ArrangementFormActions
        submitLabel={t('rename.submit')}
        busy={busy}
        error={error}
        errorTitle={t('rename.error')}
        onCancel={onClose}
      />
    </form>
  )
}

function DuplicateArrangement({
  songId,
  arrangement,
  siblings
}: ArrangementActionsProps): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const errorMessage = useErrorMessage()
  const announce = useSheetAnnouncer()
  const { busy, error, run } = useArrangementAction(songId)

  function duplicate(): void {
    const name = copyArrangementName(
      arrangement.name,
      siblings.map((sibling) => sibling.name),
      (original, number) =>
        number === 1
          ? t('names.copy', { name: original })
          : t('names.copyNumber', { name: original, number })
    )
    void run(
      () => window.sona.arrangements.duplicate({ id: arrangement.id, name }),
      (copy) => announce(t('duplicate.done', { name: copy.name }))
    )
  }

  return (
    <>
      <Button
        variant="quiet"
        icon={Copy}
        loading={busy}
        aria-disabled={busy || undefined}
        onClick={duplicate}
      >
        <AccessibleLabel
          visible={t('duplicate.action')}
          spoken={t('duplicate.actionName', { name: arrangement.name })}
        />
      </Button>
      {error !== undefined && (
        <Alert tone="danger" title={t('duplicate.error')} className="order-last basis-full">
          {errorMessage(error).text}
        </Alert>
      )}
    </>
  )
}

function DeleteArrangement({
  songId,
  arrangement,
  afterDeleteRef
}: ArrangementActionsProps): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  const errorMessage = useErrorMessage()
  const announce = useSheetAnnouncer()
  const { busy, error, run } = useArrangementAction(songId)
  const [asking, setAsking] = useState(false)
  const confirmed = useRef(false)
  const { id, name } = arrangement

  async function remove(): Promise<void> {
    confirmed.current = true
    setAsking(false)
    await run(
      async () => {
        const result = await window.sona.arrangements.delete({ id })
        // Si ya no existía, el resultado es el mismo.
        const gone = !result.ok && result.error.code === 'NOT_FOUND'
        return gone ? { ok: true, value: null } : result
      },
      () => announce(t('delete.done', { name }))
    )
  }

  return (
    <>
      <Button
        variant="quiet-danger"
        icon={Trash2}
        loading={busy}
        aria-disabled={busy || undefined}
        onClick={() => {
          confirmed.current = false
          if (!busy) setAsking(true)
        }}
      >
        <AccessibleLabel visible={t('delete.action')} spoken={t('delete.actionName', { name })} />
      </Button>
      <ControlledConfirmDialog
        open={asking}
        tone="danger"
        title={t('delete.title', { name })}
        description={t('delete.description')}
        confirmLabel={t('delete.confirm')}
        // Al confirmar, el foco sale ya del arreglo, que está a punto de desaparecer.
        restoreFocus={() => (confirmed.current ? afterDeleteRef.current : true)}
        onConfirm={() => void remove()}
        onCancel={() => setAsking(false)}
      />
      {error !== undefined && (
        <Alert tone="danger" title={t('delete.error')} className="order-last basis-full">
          {errorMessage(error).text}
        </Alert>
      )}
    </>
  )
}
