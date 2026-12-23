import type { CoverFields } from './songForm'

/**
 * Estado de navegación con el que Inicio abre P2 (SONA-55): la búsqueda de un
 * cover, que se lanza al entrar, o la pestaña Composición.
 */
export type NewSongLocationState = { kind: 'cover'; search: CoverFields } | { kind: 'original' }

/**
 * Lo pedido desde Inicio, o `null`. El estado del historial sobrevive a
 * recargas y a "Atrás", así que se valida en vez de fiarse de su forma.
 */
export function newSongRequestFrom(state: unknown): NewSongLocationState | null {
  if (typeof state !== 'object' || state === null || !('kind' in state)) return null
  if (state.kind === 'original') return { kind: 'original' }
  if (state.kind !== 'cover' || !('search' in state)) return null
  const { search } = state
  if (typeof search !== 'object' || search === null) return null
  if (!('title' in search) || typeof search.title !== 'string') return null
  if (!('artist' in search) || typeof search.artist !== 'string') return null
  return { kind: 'cover', search: { title: search.title, artist: search.artist } }
}
