import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import type { SongSheet } from '@shared/domain/songSheet'
import type { IpcError } from '@shared/ipc/errors'
import type { LibraryLocationState } from '../library/libraryLocationState'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { songsStore } from '../stores/songsStore'
import { Alert } from '../ui/Alert'
import { ConfirmDialog } from '../ui/Dialog'
import { Trash2 } from '../ui/icons'

/**
 * Borrar la canción desde su ficha (SONA-50): pide confirmación, con el número
 * de arreglos que se borrarán (H-025 CA5), y vuelve a la librería, que lo
 * confirma. Sustituye la ficha en el historial: «Atrás» no vuelve a una canción
 * que ya no existe. Si ya estaba borrada, el resultado es el mismo.
 */
export function DeleteSong({ sheet }: { sheet: SongSheet }): React.JSX.Element {
  const { t } = useTranslation('song')
  const errorMessage = useErrorMessage()
  const navigate = useNavigate()
  const inFlight = useRef(false)
  /** Error del último intento; `null` si falló el puente; `undefined` si no hay. */
  const [error, setError] = useState<IpcError | null | undefined>(undefined)
  const { id, title } = sheet.song
  const count = sheet.arrangements.length

  async function remove(): Promise<void> {
    if (inFlight.current) return
    inFlight.current = true
    setError(undefined)
    let failure: IpcError | null = null
    try {
      const result = await window.sona.songs.delete({ id })
      if (result.ok || result.error.code === 'NOT_FOUND') {
        // Antes de volver: la librería no debe enseñar la canción borrada.
        await songsStore.getState().refresh()
        const state: LibraryLocationState = { deletedTitle: title }
        await navigate(paths.library(), { replace: true, state })
        return
      }
      failure = result.error
    } catch (rejection: unknown) {
      // El preload no lanza por errores de la operación (ADR 0008 D5).
      console.error('[ipc] songs:delete rechazada', rejection)
    }
    inFlight.current = false
    setError(failure)
  }

  return (
    <>
      <ConfirmDialog
        triggerVariant="quiet-danger"
        triggerIcon={Trash2}
        triggerLabel={t('delete.action')}
        title={t('delete.title', { title })}
        description={count > 0 ? t('delete.withArrangements', { count }) : t('delete.description')}
        confirmLabel={t('delete.confirm')}
        onConfirm={remove}
      />
      {error !== undefined && (
        <Alert tone="danger" title={t('delete.error')} className="basis-full">
          {errorMessage(error).text}
        </Alert>
      )}
    </>
  )
}
