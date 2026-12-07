import { useEffect, useState } from 'react'
import { SongIdInputSchema, type SongSummary } from '@shared/domain/song'
import type { IpcError } from '@shared/ipc/errors'

/** Estado de la ficha mínima de una canción. */
export type SongView =
  | { status: 'loading' }
  | { status: 'ready'; song: SongSummary }
  | { status: 'notFound' }
  /** `error` es `null` si la promesa se rechazó (fallo del puente). */
  | { status: 'error'; error: IpcError | null }

type Loaded = Exclude<SongView, { status: 'loading' }> & { songId: string }

/** Los ids de canción son UUID (ADR 0002): con otra cosa no se pregunta a `main`. */
function isSongId(songId: string): boolean {
  return SongIdInputSchema.safeParse({ id: songId }).success
}

/**
 * Carga la ficha mínima con `songs.get` (SONA-24). Si llega `initial` (la
 * canción recién creada, por el estado de navegación) se pinta en seguida y
 * se refresca igualmente con `get`: así, al volver con "Atrás" a una canción
 * borrada o cambiada, se ve lo que hay guardado.
 */
export function useSong(songId: string, initial: SongSummary | null): SongView {
  const valid = isSongId(songId)
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!valid) return
    let cancelled = false
    window.sona.songs.get({ id: songId }).then(
      (result) => {
        if (cancelled) return
        if (result.ok) setLoaded({ songId, status: 'ready', song: result.value })
        else if (result.error.code === 'NOT_FOUND') setLoaded({ songId, status: 'notFound' })
        else setLoaded({ songId, status: 'error', error: result.error })
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:get rechazada', error)
        if (!cancelled) setLoaded({ songId, status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
    }
  }, [songId, valid])

  if (!valid) return { status: 'notFound' }
  if (loaded?.songId === songId) return loaded
  if (initial) return { status: 'ready', song: initial }
  return { status: 'loading' }
}
