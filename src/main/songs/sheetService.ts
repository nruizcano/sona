/**
 * Ficha de canción (SONA-35: H-030, H-031; SONA-36: H-032): leerla, rellenarla
 * con las fuentes externas, elegir otro valor de un dato y corregirla.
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
 *
 * **Corregir la ficha** (H-032, reglas en el repositorio): editar un dato,
 * quitar la edición, verificar un valor y corregir la cabecera. Cada acción que
 * cambia algo avisa con `songs:sheetChanged`; si no cambia nada, no avisa.
 * Se puede corregir mientras hay una consulta en marcha: la ficha que se
 * devuelve sigue «consultando».
 *
 * **Generar con IA** (SONA-38, SONA-39 y SONA-52: H-033, H-035, H-037, H-022 CA2), solo
 * en covers y solo cuando lo pide la autora. Todo pasa por la pasarela (ADR 0006):
 * - Mientras la API trabaja, la ficha lo dice en `aiGenerations` (desde que la
 *   llamada sale de verdad: si falta la clave o la confirmación, no llega a
 *   verse) y se avisa al empezar y al acabar, bien o mal.
 * - **No se gasta dos veces**: una petición igual a otra en marcha recibe la
 *   misma promesa; y con «rellenar» en marcha, también la reciben las de acordes
 *   y contexto, que ya van incluidas.
 * - Si la respuesta no sirve o la IA no conoce la canción, no se guarda nada y
 *   lo que había se conserva.
 */
import type { UpdateSongHeaderInput } from '@shared/domain/song'
import {
  missingMusicalFacts,
  SHEET_SOURCE_NAMES,
  type AiGenerationKind,
  type EditableSheetField,
  type EditFieldValueInput,
  type SheetSourceName,
  type SongSheet,
  type SourceFailure
} from '@shared/domain/songSheet'
import { withOccurrences } from '@shared/domain/songFacts'
import type { Locale, NoteNaming } from '@shared/i18n/locales'
import { AiResponseError, type AiGateway, type AiResult } from '../ai/gateway'
import { chordsPrompt, chordsSystemPrompt } from '../ai/prompts/chords'
import { contextPrompt, contextSystemPrompt } from '../ai/prompts/context'
import { factsPrompt, factsSystemPrompt } from '../ai/prompts/facts'
import { fillPrompt, fillSystemPrompt } from '../ai/prompts/fill'
import { toPromptSongData } from '../ai/prompts/songData'
import type {
  SongSheetRepository,
  SourceValueToSave,
  StoredSongSheet,
  UserValueToSave
} from '../db/repositories/songSheet'
import { AppError } from '../ipc/errors'
import {
  AiChordsSchema,
  chordsValues,
  contextValues,
  factsValues,
  fillValues,
  type AiValuesResult,
  type SheetFacts
} from './aiValues'
import type { SongSourcesService, SourceFailure as ServiceFailure } from '../sources/service'

export interface SongSheetService {
  /** @throws AppError NOT_FOUND */
  getSheet(songId: string): SongSheet
  /** @throws AppError NOT_FOUND (también si se borra la canción durante la consulta) */
  fetchSheetFacts(songId: string): Promise<SongSheet>
  /** @throws AppError NOT_FOUND (canción o valor que no existe o no es de esa canción) */
  selectFieldValue(songId: string, valueId: string): SongSheet
  /** @throws AppError NOT_FOUND */
  editFieldValue(input: EditFieldValueInput): SongSheet
  /** @throws AppError NOT_FOUND */
  removeFieldEdit(songId: string, field: EditableSheetField): SongSheet
  /** @throws AppError NOT_FOUND; INVALID_INPUT si el valor es de la autora */
  setFieldValueVerified(songId: string, valueId: string, verified: boolean): SongSheet
  /** @throws AppError NOT_FOUND; INVALID_INPUT si el artista no encaja con el tipo de canción */
  updateHeader(input: UpdateSongHeaderInput): SongSheet
  /**
   * Genera (o regenera) acordes, contexto, los datos musicales que faltan o la ficha
   * entera con la IA.
   * @throws AppError NOT_FOUND, AI_NOT_APPLICABLE, AI_SONG_UNKNOWN, AI_NO_SOURCES,
   * AI_RESPONSE_UNUSABLE y los de la pasarela
   */
  generateWithAi(
    kind: AiGenerationKind,
    songId: string,
    options?: { confirmedExpensive?: boolean }
  ): Promise<SongSheet>
}

export interface SongSheetServiceDeps {
  repository: SongSheetRepository
  sources: Pick<SongSourcesService, 'fetchSongFacts'>
  ai: AiGateway
  /** Avisa al renderer de que la ficha ha cambiado (`songs:sheetChanged`). */
  onSheetChanged: (sheet: SongSheet) => void
  /** Idioma efectivo de la interfaz: el de los textos que escribe la autora (ADR 0012 D9-D10). */
  getLocale: () => Locale
  /** Nombres de las notas en los textos de la IA (ADR 0012 D9). */
  getNoteNaming: () => NoteNaming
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

interface RunningGeneration {
  /** Cuándo salió la llamada a la API, o `null` si aún se comprueba si puede salir. */
  startedAt: string | null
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

/**
 * Lo que introduce la autora (ya validado por `dispatch`) → valor guardado
 * (`song_field_values.value`). El contexto lleva el idioma de la interfaz; la
 * letra, no (`null`, como la de LRCLIB).
 */
function toUserValue(input: EditFieldValueInput, locale: Locale): UserValueToSave {
  switch (input.field) {
    case 'key': {
      const { tonic, mode } = input.value
      return { field: input.field, value: { tonic, mode }, locale: null }
    }
    case 'tempo':
      return { field: input.field, value: { bpm: input.value.bpm }, locale: null }
    case 'timeSignature': {
      const { beats, beatType } = input.value
      return { field: input.field, value: { beats, beatType }, locale: null }
    }
    case 'melodyRange': {
      const { lowest, highest } = input.value
      return { field: input.field, value: { lowest, highest }, locale: null }
    }
    case 'lyrics': {
      // Letra pegada (texto plano) o «no tiene letra». Sin idioma: la letra no
      // es un texto de la interfaz y nunca se traduce (ADR 0012 D10).
      const lyrics = input.value.instrumental
        ? { plain: null, synced: null, instrumental: true }
        : { plain: input.value.text, synced: null, instrumental: false }
      return { field: input.field, value: lyrics, locale: null }
    }
    case 'chords': {
      const sections = input.value.sections.map(({ type, key, progression }) => ({
        type,
        key,
        progression,
        confidence: null
      }))
      return { field: input.field, value: { sections: withOccurrences(sections) }, locale: null }
    }
    case 'context.about':
    case 'context.composition':
    case 'context.trivia': {
      // Texto propio: sin artículo, descripción ni licencia de una fuente.
      const context = {
        text: input.value.text,
        articleTitle: null,
        description: null,
        license: null,
        licenseUrl: null
      }
      return { field: input.field, value: context, locale }
    }
  }
}

export function createSongSheetService(deps: SongSheetServiceDeps): SongSheetService {
  const now = deps.now ?? (() => new Date())
  const logger = deps.logger ?? console
  const inFlight = new Map<string, InFlight>()
  /** Generaciones con IA por canción y tipo. */
  const generations = new Map<string, Map<AiGenerationKind, RunningGeneration>>()

  /** Lo guardado más, si hay consultas o generaciones en marcha, su estado. */
  function withRunningState(songId: string, stored: StoredSongSheet): SongSheet {
    const aiGenerations = [...(generations.get(songId) ?? [])].flatMap(([kind, { startedAt }]) =>
      startedAt === null ? [] : [{ kind, startedAt }]
    )
    const running = inFlight.get(songId)
    if (!running) return { ...stored, aiGenerations }
    return {
      ...stored,
      aiGenerations,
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
    return withRunningState(songId, stored)
  }

  /** Avisa con la ficha actual (si la canción ya no existe, no avisa). */
  function notify(songId: string): void {
    const stored = deps.repository.getSheet(songId)
    if (stored) deps.onSheetChanged(withRunningState(songId, stored))
  }

  /** Ficha tras una acción de la autora; si ha cambiado algo, avisa. */
  function sheetAfter(songId: string, changed: boolean): SongSheet {
    const sheet = getSheet(songId)
    if (changed) deps.onSheetChanged(sheet)
    return sheet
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

  /** Llama a la IA y convierte su respuesta en valores. `null`: formato ilegible. */
  async function askAi(
    kind: AiGenerationKind,
    sheet: SongSheet,
    options: { confirmedExpensive: boolean; onStart: () => void }
  ): Promise<{ response: AiResult<unknown>; result: AiValuesResult | null }> {
    const data = toPromptSongData(sheet)
    const facts: SheetFacts = {
      songKey: sheet.fields.key.find((v) => v.isSelected)?.value ?? null,
      hasAiChords: sheet.fields.chords.some(
        ({ provenance, value }) =>
          provenance.kind === 'ai' && value.sections.some((s) => s.progression !== null)
      )
    }
    const noteNaming = deps.getNoteNaming()
    const base = { songId: sheet.song.id, ...options }
    switch (kind) {
      case 'chords': {
        const response = await deps.ai.run({
          ...base,
          feature: 'song.chords',
          system: (locale) => chordsSystemPrompt(locale, noteNaming),
          prompt: chordsPrompt(data),
          schema: AiChordsSchema
        })
        return { response, result: chordsValues(response.value, facts) }
      }
      case 'context': {
        const response = await deps.ai.run({
          ...base,
          feature: 'song.context',
          system: (locale) => contextSystemPrompt(locale, noteNaming),
          prompt: contextPrompt(data)
        })
        return { response, result: contextValues(response.content, response.locale) }
      }
      case 'fill': {
        const response = await deps.ai.run({
          ...base,
          feature: 'song.fill',
          system: (locale) => fillSystemPrompt(locale, noteNaming),
          prompt: fillPrompt(data)
        })
        return { response, result: fillValues(response.content, response.locale, facts) }
      }
      case 'facts': {
        const missing = missingMusicalFacts(sheet)
        const response = await deps.ai.run({
          ...base,
          feature: 'song.facts',
          system: (locale) => factsSystemPrompt(locale, noteNaming),
          prompt: factsPrompt(data, missing)
        })
        return { response, result: factsValues(response.content, missing) }
      }
    }
  }

  /** Genera y guarda. No toca el estado «en marcha» salvo con `onStart`. */
  async function generateAndSave(
    kind: AiGenerationKind,
    sheet: SongSheet,
    options: { confirmedExpensive: boolean; onStart: () => void }
  ): Promise<void> {
    let answer: Awaited<ReturnType<typeof askAi>>
    try {
      answer = await askAi(kind, sheet, options)
    } catch (error) {
      if (!(error instanceof AiResponseError)) throw error
      throw new AppError('AI_RESPONSE_UNUSABLE', 'La respuesta de la IA no se puede usar', {
        reason: error.reason
      })
    }
    const { response, result } = answer
    if (result === null) {
      throw new AppError('AI_RESPONSE_UNUSABLE', 'La respuesta de la IA no se puede usar', {
        reason: 'invalid_output'
      })
    }
    if (!result.ok) {
      throw result.reason === 'noSources'
        ? new AppError('AI_NO_SOURCES', 'La IA no ha dado ninguna fuente comprobada')
        : new AppError('AI_SONG_UNKNOWN', 'La IA no conoce la canción')
    }
    const fetchedAt = now().toISOString()
    const saved = deps.repository.saveAiValues(
      sheet.song.id,
      result.values.map((value) => ({
        ...value,
        model: response.model,
        aiUsageId: response.usageId,
        fetchedAt
      }))
    )
    if (!saved) throw new AppError('NOT_FOUND', 'Canción no encontrada')
  }

  async function runGeneration(
    kind: AiGenerationKind,
    sheet: SongSheet,
    confirmedExpensive: boolean,
    running: Pick<RunningGeneration, 'startedAt'>
  ): Promise<SongSheet> {
    const songId = sheet.song.id
    // Se cede el turno para que `generations` ya tenga la promesa.
    await Promise.resolve()
    try {
      await generateAndSave(kind, sheet, {
        confirmedExpensive,
        onStart: () => {
          running.startedAt = now().toISOString()
          notify(songId)
        }
      })
    } catch (error) {
      endGeneration(songId, kind)
      // Solo si llegó a verse «generando» (y sin tapar el error original).
      try {
        if (running.startedAt !== null) notify(songId)
      } catch (notifyError) {
        logger.error('songs: no se pudo avisar del fin de la generación', notifyError)
      }
      throw error
    }
    endGeneration(songId, kind)
    return sheetAfter(songId, true)
  }

  function endGeneration(songId: string, kind: AiGenerationKind): void {
    const running = generations.get(songId)
    running?.delete(kind)
    if (running?.size === 0) generations.delete(songId)
  }

  return {
    getSheet,

    async generateWithAi(kind, songId, { confirmedExpensive = false } = {}) {
      const running = generations.get(songId) ?? new Map<AiGenerationKind, RunningGeneration>()
      const same = running.get(kind) ?? running.get('fill')
      if (same) return same.promise

      const sheet = getSheet(songId)
      const typedByHand = sheet.song.mbid === null
      if (
        sheet.song.kind === 'original' ||
        (kind === 'fill' && !typedByHand) ||
        (kind === 'facts' && (typedByHand || missingMusicalFacts(sheet).length === 0))
      ) {
        throw new AppError('AI_NOT_APPLICABLE', `La IA no puede generar ${kind} en esta canción`)
      }
      const state: Pick<RunningGeneration, 'startedAt'> = { startedAt: null }
      const promise = runGeneration(kind, sheet, confirmedExpensive, state)
      running.set(kind, Object.assign(state, { promise }))
      generations.set(songId, running)
      return promise
    },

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
    },

    editFieldValue(input) {
      const result = deps.repository.editFieldValue(
        input.songId,
        toUserValue(input, deps.getLocale())
      )
      if (result === 'notFound') throw new AppError('NOT_FOUND', 'Canción no encontrada')
      return sheetAfter(input.songId, result === 'saved')
    },

    removeFieldEdit(songId, field) {
      const result = deps.repository.removeFieldEdit(songId, field)
      if (result === 'notFound') throw new AppError('NOT_FOUND', 'Canción no encontrada')
      return sheetAfter(songId, result === 'removed')
    },

    setFieldValueVerified(songId, valueId, verified) {
      const result = deps.repository.setValueVerified(songId, valueId, verified)
      if (result === 'notFound') throw new AppError('NOT_FOUND', 'Valor no encontrado')
      if (result === 'userValue') {
        // Es un bug de la interfaz: no debe ofrecer verificar lo que escribió la autora.
        throw new AppError('INVALID_INPUT', 'Un valor de la autora no se verifica', {
          issues: [{ path: 'valueId', code: 'user_value' }]
        })
      }
      return sheetAfter(songId, result === 'changed')
    },

    updateHeader({ id, title, artist, album, year }) {
      const result = deps.repository.updateHeader(id, { title, artist, album, year })
      if (result === 'notFound') throw new AppError('NOT_FOUND', 'Canción no encontrada')
      if (result === 'artistMismatch') {
        // Sin los datos recibidos en el mensaje: llega al renderer.
        throw new AppError('INVALID_INPUT', 'El artista no encaja con el tipo de canción', {
          issues: [{ path: 'artist', code: 'artist_kind_mismatch' }]
        })
      }
      return sheetAfter(id, result === 'updated')
    }
  }
}
