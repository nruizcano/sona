/**
 * Ficha de canción (SONA-35: H-030, H-031): leerla, rellenarla con las fuentes
 * externas y elegir otro valor de un dato.
 *
 * - **Leer** (`getSheet`) solo lee la BD: funciona sin conexión (H-030 CA3).
 * - **Consultar las fuentes** (`fetchSheetFacts`): GetSongBPM, LRCLIB y
 *   Wikipedia en paralelo. Lo que da cada fuente se guarda **en cuanto llega**
 *   y se avisa con `songs:sheetChanged` (carga progresiva, H-030 CA2). Una
 *   fuente que falla (sin red, sin clave, sin datos…) queda en `failures` y no
 *   bloquea a las demás. Solo un fallo de la BD hace fallar la operación.
 * - **Una sola consulta por canción a la vez**: una segunda llamada mientras
 *   hay otra en marcha recibe la misma promesa.
 * - Las composiciones propias no se consultan (sus datos son de la autora).
 *
 * Cuándo se consulta lo decide la interfaz: al abrir la ficha de un cover con
 * `sourceFetch.status === 'never'`, o cuando la autora pide volver a consultar
 * (H-035 CA3). `main` nunca consulta por su cuenta.
 */
import type { SongSheet, SourceFailure } from '@shared/domain/songSheet'
import { SHEET_SOURCE_NAMES, type SheetSourceName } from '@shared/domain/songSheet'
import type {
  SongSheetRepository,
  SourceValueToSave,
  StoredSongSheet
} from '../db/repositories/songSheet'
import { AppError } from '../ipc/errors'
import type { SongSourcesService, SourceFailure as ServiceFailure } from '../sources/service'

export interface SongSheetService {
  /** @throws AppError NOT_FOUND */
  getSheet(songId: string): SongSheet
  /** @throws AppError NOT_FOUND (también si se borra la canción durante la consulta) */
  fetchSheetFacts(songId: string): Promise<SongSheet>
  /** @throws AppError NOT_FOUND (canción o valor que no existe o no es de esa canción) */
  selectFieldValue(songId: string, valueId: string): SongSheet
}

export interface SongSheetServiceDeps {
  repository: SongSheetRepository
  sources: Pick<SongSourcesService, 'fetchSongFacts'>
  /** Avisa al renderer de que la ficha ha cambiado (`songs:sheetChanged`). */
  onSheetChanged: (sheet: SongSheet) => void
  now?: () => Date
  /** Registro de errores inesperados (por defecto, `console`). */
  logger?: Pick<Console, 'error'>
}

interface InFlight {
  startedAt: string
  pendingSources: SheetSourceName[]
  failures: SourceFailure[]
  promise: Promise<SongSheet>
}

function toSheetFailure(failure: ServiceFailure): SourceFailure {
  return {
    source: failure.source,
    code: failure.code,
    retryAfterMs: failure.retryAfterMs ?? null
  }
}

/** Ordena los fallos como `SHEET_SOURCE_NAMES` (estable aunque respondan en otro orden). */
function sortFailures(failures: readonly SourceFailure[]): SourceFailure[] {
  const order = (source: string): number => {
    const index = (SHEET_SOURCE_NAMES as readonly string[]).indexOf(source)
    return index === -1 ? SHEET_SOURCE_NAMES.length : index
  }
  return [...failures].sort((a, b) => order(a.source) - order(b.source))
}

export function createSongSheetService(deps: SongSheetServiceDeps): SongSheetService {
  const now = deps.now ?? (() => new Date())
  const logger = deps.logger ?? console
  const inFlight = new Map<string, InFlight>()

  /** Lo guardado más, si hay una consulta en marcha, su estado. */
  function withFetchState(songId: string, stored: StoredSongSheet): SongSheet {
    const running = inFlight.get(songId)
    if (!running) return stored
    return {
      ...stored,
      sourceFetch: {
        status: 'fetching',
        startedAt: running.startedAt,
        pendingSources: [...running.pendingSources],
        failures: sortFailures(running.failures)
      }
    }
  }

  function getSheet(songId: string): SongSheet {
    const stored = deps.repository.getSheet(songId)
    // Sin el id ni datos de la canción en el mensaje: llega al renderer.
    if (!stored) throw new AppError('NOT_FOUND', 'Canción no encontrada')
    return withFetchState(songId, stored)
  }

  /** Avisa con la ficha actual (si la canción ya no existe, no avisa). */
  function notify(songId: string): void {
    const stored = deps.repository.getSheet(songId)
    if (stored) deps.onSheetChanged(withFetchState(songId, stored))
  }

  async function run(
    songId: string,
    query: { title: string; artist: string; album: string | null; durationMs: number | null },
    state: Omit<InFlight, 'promise'>
  ): Promise<SongSheet> {
    // Se cede el turno antes de empezar, para que `inFlight` ya tenga la
    // promesa (una segunda llamada la recibe y la ficha sale «consultando»).
    await Promise.resolve()
    notify(songId)
    const result = await deps.sources.fetchSongFacts(query, {
      onSourceSettled: ({ source, values, failure }) => {
        // Tras un fallo de la BD, lo que llegue después ya no se guarda.
        if (inFlight.get(songId) !== state) return
        state.pendingSources = state.pendingSources.filter((name) => name !== source)
        if (failure) state.failures.push(toSheetFailure(failure))
        const toSave: SourceValueToSave[] = values.map((value) => ({
          field: value.field,
          value: value.value,
          sourceName: value.provenance.sourceName,
          sourceUrl: value.provenance.sourceUrl,
          fetchedAt: value.provenance.fetchedAt,
          citations: value.citations,
          locale: value.locale
        }))
        // Si la canción ya no existe, no se guarda nada (y no se avisa).
        if (toSave.length > 0 && !deps.repository.saveSourceValues(songId, toSave)) return
        notify(songId)
      }
    })
    const failures = sortFailures(result.failures.map(toSheetFailure))
    if (!deps.repository.finishSourceFetch(songId, now().toISOString(), failures)) {
      throw new AppError('NOT_FOUND', 'Canción no encontrada')
    }
    inFlight.delete(songId)
    const sheet = getSheet(songId)
    deps.onSheetChanged(sheet)
    return sheet
  }

  return {
    getSheet,

    fetchSheetFacts(songId) {
      const running = inFlight.get(songId)
      if (running) return running.promise

      const target = deps.repository.getFactsTarget(songId)
      if (!target) return Promise.reject(new AppError('NOT_FOUND', 'Canción no encontrada'))
      // Composición propia (o cover sin artista): no hay nada que consultar.
      if (target.kind === 'original' || target.artist === null) {
        return Promise.resolve(getSheet(songId))
      }

      const state: Omit<InFlight, 'promise'> = {
        startedAt: now().toISOString(),
        pendingSources: [...SHEET_SOURCE_NAMES],
        failures: []
      }
      const query = {
        title: target.title,
        artist: target.artist,
        album: target.album,
        durationMs: target.durationMs
      }
      const promise = run(songId, query, state).catch((error: unknown) => {
        if (inFlight.get(songId) === state) inFlight.delete(songId)
        // La ficha deja de estar «consultando» (vuelve a lo guardado).
        try {
          notify(songId)
        } catch (notifyError) {
          logger.error('songs: no se pudo avisar del fallo de la consulta', notifyError)
        }
        throw error
      })
      // El estado se comparte: `getSheet` ve las fuentes pendientes al momento.
      inFlight.set(songId, Object.assign(state, { promise }))
      return promise
    },

    selectFieldValue(songId, valueId) {
      const result = deps.repository.selectFieldValue(songId, valueId)
      if (result === 'notFound') throw new AppError('NOT_FOUND', 'Valor no encontrado')
      const sheet = getSheet(songId)
      if (result === 'selected') deps.onSheetChanged(sheet)
      return sheet
    }
  }
}
