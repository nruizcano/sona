import { SongSummarySchema, type SongSummary } from '@shared/domain/song'

/** Estado de navegación con el que P2 abre la ficha de la canción recién creada. */
export interface SongLocationState {
  song: SongSummary
}

/**
 * Canción que llega por el estado de navegación, si es la de `songId`. El
 * estado de la historia sobrevive a recargas y a "Atrás", así que se valida
 * con el esquema del contrato en vez de fiarse de su forma.
 */
export function songFromLocationState(state: unknown, songId: string): SongSummary | null {
  if (typeof state !== 'object' || state === null || !('song' in state)) return null
  const parsed = SongSummarySchema.safeParse(state.song)
  return parsed.success && parsed.data.id === songId ? parsed.data : null
}
