import { useCallback, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import type { SongSummary } from '@shared/domain/song'
import type { IpcError, IpcErrorCode } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'
import { paths } from '../router/paths'
import { songsStore } from '../stores/songsStore'
import type { SongLocationState } from './songLocationState'

export interface CreateSong {
  /** `true` mientras se espera a `main`: el botón muestra su estado de carga. */
  submitting: boolean
  /**
   * Error del último intento (el sobre con `ok: false`), o `null` si la
   * promesa se rechazó (fallo del puente). `undefined` si no hay error.
   */
  error: IpcError | null | undefined
  /**
   * Lanza la petición. Si ya hay una en curso, no hace nada (sin envíos
   * dobles). Devuelve el error, como `error`, para reaccionar a él (p. ej.
   * `SONG_ALREADY_EXISTS`); `undefined` si ha ido bien o no se ha lanzado.
   */
  create: (
    request: () => Promise<IpcResult<SongSummary, IpcErrorCode>>
  ) => Promise<IpcError | null | undefined>
}

/**
 * Crear una canción desde P2 (SONA-24): evita los envíos dobles, guarda el
 * error del sobre y, si va bien, navega a la ficha (`paths.song`) pasándole la
 * canción creada por el estado de navegación, para que se pinte sin esperar.
 */
export function useCreateSong(): CreateSong {
  const navigate = useNavigate()
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<IpcError | null | undefined>(undefined)

  const create = useCallback<CreateSong['create']>(
    async (request) => {
      // Un `ref` y no el estado: dos clics seguidos llegan antes de que React pinte.
      if (inFlight.current) return undefined
      inFlight.current = true
      setSubmitting(true)
      setError(undefined)
      let failure: IpcError | null
      try {
        const result = await request()
        if (result.ok) {
          void songsStore.getState().refresh()
          const state: SongLocationState = { song: result.value }
          // La pantalla se desmonta: no se vuelve a habilitar el envío.
          await navigate(paths.song(result.value.id), { state })
          return undefined
        }
        failure = result.error
      } catch (rejection: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs: creación rechazada', rejection)
        failure = null
      }
      setError(failure)
      inFlight.current = false
      setSubmitting(false)
      return failure
    },
    [navigate]
  )

  return { submitting, error, create }
}
