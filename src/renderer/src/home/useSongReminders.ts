import { useEffect, useState } from 'react'
import type { SongSheet } from '@shared/domain/songSheet'
import { sheetReminders, type SheetReminders } from './sheetReminders'

export type RemindersBySong = Readonly<Record<string, SheetReminders>>

/**
 * Avisos de las canciones `songIds`, leídos de sus fichas guardadas
 * (`songs:getSheet` solo lee la base de datos: ni consulta fuentes ni gasta en
 * IA). Se actualizan si una ficha cambia mientras Inicio está a la vista (una
 * consulta que termina). Si una ficha no se puede leer, su canción se queda sin
 * avisos (CA8).
 */
export function useSongReminders(songIds: readonly string[]): RemindersBySong {
  const [reminders, setReminders] = useState<RemindersBySong>({})
  // La lista se crea en cada render: el efecto depende de su contenido.
  const key = songIds.join(' ')

  useEffect(() => {
    if (key === '') return
    const ids = key.split(' ')
    let active = true
    /** Fichas que ya han llegado por el evento: son más nuevas que la lectura. */
    const updated = new Set<string>()

    function store(sheet: SongSheet): void {
      setReminders((current) => ({ ...current, [sheet.song.id]: sheetReminders(sheet) }))
    }

    const unsubscribe = window.sona.songs.onSheetChanged((sheet) => {
      if (!ids.includes(sheet.song.id)) return
      updated.add(sheet.song.id)
      store(sheet)
    })

    async function read(id: string): Promise<void> {
      try {
        const result = await window.sona.songs.getSheet({ id })
        if (active && result.ok && !updated.has(id)) store(result.value)
      } catch (error: unknown) {
        // El preload no lanza por errores de la operación (ADR 0008 D5).
        console.error('[ipc] songs:getSheet rechazada', error)
      }
    }
    for (const id of ids) void read(id)

    return () => {
      active = false
      unsubscribe()
    }
  }, [key])

  return reminders
}
