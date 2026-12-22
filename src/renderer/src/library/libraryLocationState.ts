/** Estado de navegación con el que la ficha vuelve a la librería tras borrar la canción. */
export interface LibraryLocationState {
  deletedTitle: string
}

/** Título de la canción recién borrada, o `null`. El estado del historial se valida. */
export function deletedTitleFrom(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('deletedTitle' in state)) return null
  return typeof state.deletedTitle === 'string' ? state.deletedTitle : null
}
