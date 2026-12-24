import {
  CreateCoverFromRecordingInputSchema,
  type CreateCoverFromRecordingInput,
  type RecordingSearchResult
} from '@shared/domain/song'
import type { SpendService } from '../../ai/spend'
import type { SongsRepository } from '../../db/repositories/songs'
import { isSourceError, toSearchIpcErrorCode } from '../../sources/errors'
import type { MusicBrainzRecording } from '../../sources/musicbrainz'
import type { SongSourcesService } from '../../sources/service'
import type { SongSheetService } from '../../songs/sheetService'
import type { IpcHandlers } from '../dispatch'
import { AppError } from '../errors'

export interface SongsHandlersDeps {
  /** Canciones en SQLite (ADR 0002 D1). */
  repository: Pick<
    SongsRepository,
    | 'createCover'
    | 'createOriginal'
    | 'createCoverFromRecording'
    | 'findSongIdsByMbids'
    | 'listLibrary'
    | 'deleteSong'
  >
  /** Fuentes externas (SONA-34): aquí solo la búsqueda en MusicBrainz. */
  sources: Pick<SongSourcesService, 'searchRecordings'>
  /** Ficha de canción (SONA-35 y SONA-36): lectura, consulta a las fuentes, elección y corrección. */
  sheet: SongSheetService
  /** Gasto de IA: aquí solo el coste por ficha (SONA-38). */
  spend: Pick<SpendService, 'getSongCost'>
}

type SongsChannels =
  | 'songs:createCover'
  | 'songs:createOriginal'
  | 'songs:list'
  | 'songs:searchRecordings'
  | 'songs:createCoverFromRecording'
  | 'songs:getSheet'
  | 'songs:fetchSheetFacts'
  | 'songs:selectFieldValue'
  | 'songs:editFieldValue'
  | 'songs:removeFieldEdit'
  | 'songs:setFieldValueVerified'
  | 'songs:updateHeader'
  | 'songs:delete'
  | 'songs:generateChords'
  | 'songs:generateContext'
  | 'songs:fillWithAi'
  | 'songs:findFactsWithAi'
  | 'songs:getAiCost'

/**
 * Grabación de MusicBrainz → datos con los que se puede crear el cover, o `null`
 * si el título o el artista no cumplen los límites de Sona (vacío, demasiado
 * largo, con caracteres de control). El álbum, el año y la duración que no los
 * cumplan se quedan en `null`. Así, todo resultado que ve la usuaria se puede
 * crear tal cual.
 */
function toCreatable(recording: MusicBrainzRecording): CreateCoverFromRecordingInput | null {
  const { shape } = CreateCoverFromRecordingInputSchema
  const mbid = shape.mbid.safeParse(recording.mbid)
  const title = shape.title.safeParse(recording.title)
  const artist = shape.artist.safeParse(recording.artist)
  if (!mbid.success || !title.success || !artist.success) return null
  const album = shape.album.safeParse(recording.album)
  const year = shape.year.safeParse(recording.year)
  const durationMs = shape.durationMs.safeParse(recording.durationMs)
  return {
    mbid: mbid.data,
    title: title.data,
    artist: artist.data,
    album: album.success ? album.data : null,
    year: year.success ? year.data : null,
    durationMs: durationMs.success ? durationMs.data : null
  }
}

/**
 * Handlers del dominio `songs` (SONA-24, SONA-25, SONA-28, SONA-35 y SONA-36). La
 * entrada ya llega validada por `dispatch`.
 */
export function createSongsHandlers(deps: SongsHandlersDeps): Pick<IpcHandlers, SongsChannels> {
  return {
    'songs:createCover': (input) => deps.repository.createCover(input),
    'songs:createOriginal': (input) => deps.repository.createOriginal(input),
    'songs:list': () => deps.repository.listLibrary(),

    'songs:searchRecordings': async ({ title, artist }) => {
      let found
      try {
        found = await deps.sources.searchRecordings(
          artist === undefined ? { title } : { title, artist }
        )
      } catch (error) {
        // Mensaje fijo: nunca lleva lo buscado ni la URL de la petición.
        if (isSourceError(error)) {
          throw new AppError(toSearchIpcErrorCode(error.code), 'Fallo al buscar en MusicBrainz')
        }
        throw error
      }
      const seen = new Set<string>()
      const results: (CreateCoverFromRecordingInput & { disambiguation: string | null })[] = []
      for (const { value } of found) {
        const creatable = toCreatable(value)
        if (!creatable || seen.has(creatable.mbid)) continue
        seen.add(creatable.mbid)
        results.push({ ...creatable, disambiguation: value.disambiguation?.trim() || null })
      }
      const existing = deps.repository.findSongIdsByMbids(results.map(({ mbid }) => mbid))
      const recordings: RecordingSearchResult[] = results.map((result) => ({
        ...result,
        existingSongId: existing.get(result.mbid) ?? null
      }))
      return { recordings }
    },

    'songs:createCoverFromRecording': (input) => {
      const result = deps.repository.createCoverFromRecording(input)
      if (result.status === 'exists') {
        throw new AppError('SONG_ALREADY_EXISTS', 'La canción ya está en la librería', {
          songId: result.songId
        })
      }
      return result.song
    },

    'songs:getSheet': ({ id }) => deps.sheet.getSheet(id),
    'songs:fetchSheetFacts': ({ id }) => deps.sheet.fetchSheetFacts(id),
    'songs:selectFieldValue': ({ songId, valueId }) => deps.sheet.selectFieldValue(songId, valueId),
    'songs:editFieldValue': (input) => deps.sheet.editFieldValue(input),
    'songs:removeFieldEdit': ({ songId, field }) => deps.sheet.removeFieldEdit(songId, field),
    'songs:setFieldValueVerified': ({ songId, valueId, verified }) =>
      deps.sheet.setFieldValueVerified(songId, valueId, verified),
    'songs:updateHeader': (input) => deps.sheet.updateHeader(input),

    'songs:delete': ({ id }) => {
      if (!deps.repository.deleteSong(id)) throw new AppError('NOT_FOUND', 'Canción no encontrada')
      return null
    },

    'songs:generateChords': ({ songId, ...options }) =>
      deps.sheet.generateWithAi('chords', songId, options),
    'songs:generateContext': ({ songId, ...options }) =>
      deps.sheet.generateWithAi('context', songId, options),
    'songs:fillWithAi': ({ songId, ...options }) =>
      deps.sheet.generateWithAi('fill', songId, options),
    'songs:findFactsWithAi': ({ songId, ...options }) =>
      deps.sheet.generateWithAi('facts', songId, options),
    'songs:getAiCost': ({ id }) => deps.spend.getSongCost(id)
  }
}
