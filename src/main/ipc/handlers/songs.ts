import type { SongsRepository } from '../../db/repositories/songs'
import type { IpcHandlers } from '../dispatch'
import { AppError } from '../errors'

export interface SongsHandlersDeps {
  /** Canciones en SQLite (ADR 0002 D1). */
  repository: Pick<SongsRepository, 'createCover' | 'createOriginal' | 'getSummary' | 'listLibrary'>
}

/** Handlers del dominio `songs` (SONA-24 y SONA-25). La entrada ya llega validada por `dispatch`. */
export function createSongsHandlers(
  deps: SongsHandlersDeps
): Pick<IpcHandlers, 'songs:createCover' | 'songs:createOriginal' | 'songs:get' | 'songs:list'> {
  return {
    'songs:createCover': (input) => deps.repository.createCover(input),
    'songs:createOriginal': (input) => deps.repository.createOriginal(input),
    'songs:get': ({ id }) => {
      const song = deps.repository.getSummary(id)
      // Sin el id ni datos de la canción en el mensaje: llega al renderer.
      if (!song) throw new AppError('NOT_FOUND', 'Canción no encontrada')
      return song
    },
    'songs:list': () => deps.repository.listLibrary()
  }
}
