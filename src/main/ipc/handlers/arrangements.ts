import { parseScoreDocument } from '@shared/domain/scoreSchema'
import type { ArrangementsRepository } from '../../db/repositories/arrangements'
import type { IpcHandlers } from '../dispatch'
import { AppError } from '../errors'

export interface ArrangementsHandlersDeps {
  repository: ArrangementsRepository
}

type ArrangementsChannels = Extract<keyof IpcHandlers, `arrangements:${string}`>

/** Handlers del dominio `arrangements` (SONA-27). La entrada ya llega validada por `dispatch`. */
export function createArrangementsHandlers({
  repository
}: ArrangementsHandlersDeps): Pick<IpcHandlers, ArrangementsChannels> {
  function found<T>(arrangement: T | undefined, message = 'Arreglo no encontrado'): T {
    if (arrangement === undefined) throw new AppError('NOT_FOUND', message)
    return arrangement
  }
  return {
    'arrangements:get': ({ id }) => {
      const arrangement = found(repository.get(id))
      const parsed = parseScoreDocument(arrangement.document)
      if (parsed.ok) return { ...arrangement, document: parsed.document }
      if (parsed.reason === 'newer-version') {
        throw new AppError('SCORE_NEWER_VERSION', `Partitura de la versión ${parsed.version}`)
      }
      throw new AppError('SCORE_UNREADABLE', parsed.message)
    },
    'arrangements:saveDocument': (input) => {
      const { saved, revision } = found(repository.saveDocument(input))
      if (!saved) {
        throw new AppError('CONFLICT', 'Revisión desactualizada', { currentRevision: revision })
      }
      return { revision }
    },
    'arrangements:create': (input) => found(repository.create(input), 'Canción no encontrada'),
    'arrangements:rename': (input) => found(repository.rename(input)),
    'arrangements:duplicate': (input) => found(repository.duplicate(input)),
    'arrangements:delete': ({ id }) => {
      if (!repository.delete(id)) throw new AppError('NOT_FOUND', 'Arreglo no encontrado')
      return null
    }
  }
}
