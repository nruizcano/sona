/**
 * Repositorio de la ficha de canción (SONA-35: H-030, H-031; ADR 0002 D1).
 *
 * Cada dato de la ficha es una lista de valores candidatos en
 * `song_field_values`, con su procedencia. Reglas:
 *
 * **Guardar lo que da una fuente** (`saveSourceValues`, en una transacción):
 * - Un valor **idéntico** (mismo JSON) de la misma fuente y el mismo dato no
 *   se duplica: se actualiza su procedencia (URL, citas, idioma, fecha) y se
 *   conservan su id, si está elegido y si está verificado.
 * - Un valor **distinto** de la misma fuente se añade como candidato nuevo y
 *   **sustituye** (borra) a los anteriores de esa fuente para ese dato, salvo
 *   a los verificados (`verified_at`) y a los elegidos por la autora
 *   (`user_selected_at`), H-032 CA2. Un valor elegido automáticamente sí se
 *   sustituye.
 * - Nunca se tocan los valores de otras fuentes, de la IA ni de la autora.
 * - Una fuente que falla o que no da un dato no borra lo que dio antes.
 *
 * **Guardar lo que genera la IA** (`saveAiValues`, SONA-38): las mismas reglas,
 * con la IA como una sola «fuente» (sea cual sea el modelo). Regenerar un dato
 * sustituye su valor anterior de la IA, salvo verificado o elegido por la autora.
 *
 * **Valor elegido** (ADR 0002 D1, precisión SONA-35): si la autora eligió un
 * valor (`user_selected_at`), solo ella cambia la elección. Si no, tras
 * cualquier cambio en los valores de un dato se elige el mejor por prioridad
 * (`compareByPriority`): 1) la autora, 2) verificado, 3) fuente externa
 * (GetSongBPM, LRCLIB, Wikipedia, MusicBrainz), 4) IA; a igualdad, el más
 * antiguo. Es estable: un valor de igual rango no desplaza al elegido.
 *
 * **Columnas copiadas en `songs`** (tonalidad, tempo, compás): se actualizan
 * cada vez que cambia el valor elegido, sea la elección automática o de la
 * autora. `songs.updated_at` (última edición de la ficha, la que ordena la
 * librería) solo cambia cuando la autora elige, edita, verifica o corrige la
 * cabecera, no al consultar las fuentes ni al recalcular la elección automática.
 *
 * **Corregir la ficha** (SONA-36, H-032):
 * - **Editar** (`editFieldValue`): la autora tiene **un solo valor** por dato
 *   (`provenance_kind = 'user'`). Si ya lo tiene (también el de una composición),
 *   se sustituye su contenido; si no, se crea. Queda elegido por ella
 *   (`user_selected_at`) y los demás valores se conservan como alternativas.
 *   Consultar las fuentes nunca toca los valores de la autora (CA2).
 * - **Quitar la edición** (`removeFieldEdit`): borra el valor de la autora y
 *   recalcula la elección automática (si ella había elegido otro valor, se
 *   respeta).
 * - **Verificar** (`setValueVerified`): pone o quita `verified_at` sin cambiar
 *   el valor (CA3) y recalcula la elección automática; no fija la elección.
 *   Los valores de la autora no se verifican.
 * - **Cabecera** (`updateHeader`): título, artista, álbum y año, en `songs`
 *   (sin procedencia, como al crear). El MBID y la duración no cambian.
 */
import { and, eq } from 'drizzle-orm'
import * as z from 'zod'
import { LibraryArrangementSchema, type LibraryArrangement } from '@shared/domain/library'
import { normalizeForSearch } from '@shared/domain/song'
import {
  ChordsValueSchema,
  ContextTextValueSchema,
  KeyValueSchema,
  LyricsValueSchema,
  MelodyRangeValueSchema,
  TempoValueSchema,
  TimeSignatureValueSchema
} from '@shared/domain/songFacts'
import {
  CitationSchema,
  EXTERNAL_SOURCE_NAMES,
  SheetProvenanceSchema,
  SourceFailureSchema,
  type Citation,
  type ExternalSourceName,
  type SheetFieldName,
  type SheetFields,
  type SheetProvenance,
  type SheetSong,
  type SongField,
  type SongSheet,
  type SourceFailure,
  type SourceFetchState
} from '@shared/domain/songSheet'
import { SUPPORTED_LOCALES, type Locale } from '@shared/i18n/locales'
import { musicBrainzRecordingUrl } from '../../sources/musicbrainz'
import type { SonaDatabase } from '../client'
import { arrangements, songFieldValues, songs } from '../schema'
import { compareArrangements, toKey } from './songs'

/**
 * Ficha tal como está en la BD: sin el estado `fetching` ni las generaciones en
 * marcha, que los pone el servicio.
 */
export type StoredSongSheet = Omit<SongSheet, 'sourceFetch' | 'aiGenerations'> & {
  sourceFetch: Exclude<SourceFetchState, { status: 'fetching' }>
}

/** Lo que hace falta para consultar las fuentes de una canción. */
export interface SongFactsTarget {
  kind: 'cover' | 'original'
  title: string
  artist: string | null
  album: string | null
  durationMs: number | null
}

/** Un valor de una fuente externa listo para guardar (`toSongFieldValueInsert`, sin `songId`). */
export interface SourceValueToSave {
  field: SheetFieldName
  value: unknown
  sourceName: ExternalSourceName
  sourceUrl: string | null
  fetchedAt: string
  citations: Citation[] | null
  locale: (typeof SUPPORTED_LOCALES)[number] | null
}

/** Un valor generado por la IA listo para guardar. */
export interface AiValueToSave {
  field: SheetFieldName
  value: unknown
  /** Modelo que respondió (procedencia). */
  model: string
  /** Fila de `ai_usage` de la llamada, o `null` si no se pudo registrar. */
  aiUsageId: string | null
  confidence: number | null
  fetchedAt: string
  citations: Citation[] | null
  locale: Locale | null
}

export type SelectFieldValueResult = 'selected' | 'unchanged' | 'notFound'
export type EditFieldValueResult = 'saved' | 'unchanged' | 'notFound'
export type RemoveFieldEditResult = 'removed' | 'unchanged' | 'notFound'
/** `userValue`: el valor es de la autora (no se verifica). */
export type SetValueVerifiedResult = 'changed' | 'unchanged' | 'notFound' | 'userValue'
/** `artistMismatch`: cover sin artista o composición con artista. */
export type UpdateHeaderResult = 'updated' | 'unchanged' | 'notFound' | 'artistMismatch'

/** Valor de la autora listo para guardar: ya con la forma de `song_field_values.value`. */
export interface UserValueToSave {
  field: SongField
  value: unknown
  /** Idioma de los textos libres (contexto); `null` en datos sin idioma. */
  locale: Locale | null
}

/** Cabecera de la ficha (SONA-36), ya validada. */
export interface SongHeader {
  title: string
  artist: string | null
  album: string | null
  year: number | null
}

export interface SongSheetRepository {
  /** Ficha guardada, o `undefined` si la canción no existe. Solo lee la BD (funciona sin red). */
  getSheet(songId: string): StoredSongSheet | undefined
  /** Datos para consultar las fuentes, o `undefined` si la canción no existe. */
  getFactsTarget(songId: string): SongFactsTarget | undefined
  /**
   * Guarda los valores que ha dado **una** fuente (reglas arriba). Devuelve
   * `false` si la canción ya no existe (no guarda nada).
   */
  saveSourceValues(songId: string, values: readonly SourceValueToSave[]): boolean
  /** Guarda lo generado por la IA (reglas arriba). `false` si la canción ya no existe. */
  saveAiValues(songId: string, values: readonly AiValueToSave[]): boolean
  /** Fin de una consulta a las fuentes. `false` si la canción ya no existe. */
  finishSourceFetch(
    songId: string,
    completedAt: string,
    failures: readonly SourceFailure[]
  ): boolean
  /** La autora elige otro valor de un dato (H-031 CA2). */
  selectFieldValue(songId: string, valueId: string): SelectFieldValueResult
  /** La autora edita un dato (H-032 CA1-CA2): guarda su valor y lo elige. */
  editFieldValue(songId: string, edit: UserValueToSave): EditFieldValueResult
  /** Borra el valor de la autora de un dato y recalcula la elección automática. */
  removeFieldEdit(songId: string, field: SongField): RemoveFieldEditResult
  /** Marca o desmarca un valor como verificado sin cambiarlo (H-032 CA3). */
  setValueVerified(songId: string, valueId: string, verified: boolean): SetValueVerifiedResult
  /** Corrige título, artista, álbum y año (H-032 CA1). */
  updateHeader(songId: string, header: SongHeader): UpdateHeaderResult
}

export interface SongSheetRepositoryOptions {
  /** Reloj (los tests fijan la fecha). */
  now?: () => Date
}

type ValueRow = typeof songFieldValues.$inferSelect
type Transaction = Parameters<Parameters<SonaDatabase['transaction']>[0]>[0]
type Db = SonaDatabase | Transaction

/** Esquema del valor de cada dato que devuelve la ficha. */
const FIELD_VALUE_SCHEMAS = {
  key: KeyValueSchema,
  tempo: TempoValueSchema,
  timeSignature: TimeSignatureValueSchema,
  melodyRange: MelodyRangeValueSchema,
  chords: ChordsValueSchema,
  lyrics: LyricsValueSchema,
  'context.about': ContextTextValueSchema,
  'context.composition': ContextTextValueSchema,
  'context.trivia': ContextTextValueSchema
} as const satisfies Record<SheetFieldName, z.ZodType>

const SHEET_FIELD_NAMES = Object.keys(FIELD_VALUE_SCHEMAS) as SheetFieldName[]

/** Orden de las fuentes externas al elegir un valor (todas dan datos distintos hoy). */
const SOURCE_PRIORITY: readonly ExternalSourceName[] = [
  'GetSongBPM',
  'LRCLIB',
  'Wikipedia',
  'MusicBrainz'
]

function isExternalSource(name: string | null): name is ExternalSourceName {
  return name !== null && (EXTERNAL_SOURCE_NAMES as readonly string[]).includes(name)
}

/** Prioridad de procedencia: menor = mejor. */
function priorityRank(row: ValueRow): number {
  if (row.provenanceKind === 'user') return 0
  if (row.verifiedAt !== null) return 1
  if (row.provenanceKind === 'source') {
    const index = isExternalSource(row.sourceName) ? SOURCE_PRIORITY.indexOf(row.sourceName) : -1
    return 2 + (index === -1 ? SOURCE_PRIORITY.length : index)
  }
  return 100
}

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Prioridad; a igualdad, el más antiguo y luego por id (orden estable). */
export function compareByPriority(a: ValueRow, b: ValueRow): number {
  return (
    priorityRank(a) - priorityRank(b) ||
    compareText(a.fetchedAt, b.fetchedAt) ||
    compareText(a.id, b.id)
  )
}

/** JSON con las claves ordenadas: dos valores iguales dan el mismo texto. */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => compareText(a, b))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** Procedencia para la interfaz, o `null` si la fila no es coherente (se omite). */
function toProvenance(row: ValueRow): SheetProvenance | null {
  const candidate =
    row.provenanceKind === 'source'
      ? {
          kind: 'source',
          sourceName: row.sourceName,
          sourceUrl: row.sourceUrl
        }
      : row.provenanceKind === 'ai'
        ? { kind: 'ai', model: row.model }
        : { kind: 'user' }
  const parsed = SheetProvenanceSchema.safeParse(candidate)
  if (parsed.success) return parsed.data
  // Una URL que no es https no impide mostrar el valor: se queda sin enlace.
  if (row.provenanceKind === 'source' && isExternalSource(row.sourceName)) {
    return { kind: 'source', sourceName: row.sourceName, sourceUrl: null }
  }
  return null
}

function toCitations(raw: unknown): Citation[] | null {
  if (!Array.isArray(raw)) return null
  return raw.flatMap((item) => {
    const parsed = CitationSchema.safeParse(item)
    return parsed.success ? [parsed.data] : []
  })
}

const ISO_DATETIME = z.iso.datetime()
const LOCALE = z.enum(SUPPORTED_LOCALES)
const CONFIDENCE = z.number().min(0).max(1)
const FAILURES = z.array(SourceFailureSchema)

/** Valores de un dato para la interfaz: válidos, el elegido primero y por prioridad. */
function toSheetValues(rows: readonly ValueRow[], schema: z.ZodType) {
  return [...rows]
    .sort((a, b) => Number(b.isSelected) - Number(a.isSelected) || compareByPriority(a, b))
    .flatMap((row) => {
      const value = schema.safeParse(row.value)
      const provenance = toProvenance(row)
      if (!value.success || !provenance || !ISO_DATETIME.safeParse(row.fetchedAt).success) return []
      return [
        {
          id: row.id,
          value: value.data,
          provenance,
          citations: toCitations(row.citations),
          confidence: CONFIDENCE.safeParse(row.confidence).success ? row.confidence : null,
          locale: LOCALE.safeParse(row.locale).success ? row.locale : null,
          isSelected: row.isSelected,
          verifiedAt: ISO_DATETIME.safeParse(row.verifiedAt).success ? row.verifiedAt : null,
          obtainedAt: row.fetchedAt
        }
      ]
    })
}

export function createSongSheetRepository(
  db: SonaDatabase,
  { now = () => new Date() }: SongSheetRepositoryOptions = {}
): SongSheetRepository {
  function selectSong(tx: Db, songId: string) {
    return tx.select().from(songs).where(eq(songs.id, songId)).get()
  }

  function selectValues(tx: Db, songId: string, field?: string): ValueRow[] {
    return tx
      .select()
      .from(songFieldValues)
      .where(
        field === undefined
          ? eq(songFieldValues.songId, songId)
          : and(
              eq(songFieldValues.songId, songId),
              eq(songFieldValues.field, field as ValueRow['field'])
            )
      )
      .all()
  }

  /**
   * Elección automática: si nadie ha elegido a mano un valor del dato, elige el
   * mejor por prioridad. Si el elegido actual tiene el mismo rango que el
   * mejor, se queda (estable). Devuelve si ha cambiado la elección.
   */
  function autoSelect(tx: Db, songId: string, field: string): boolean {
    const rows = selectValues(tx, songId, field)
    if (rows.length === 0 || rows.some((row) => row.userSelectedAt !== null)) return false
    const best = [...rows].sort(compareByPriority)[0]
    if (!best) return false
    const current = rows.find((row) => row.isSelected)
    if (current && priorityRank(current) === priorityRank(best)) return false
    // Primero se quita el anterior: el índice único no admite dos elegidos.
    if (current) {
      tx.update(songFieldValues)
        .set({ isSelected: false })
        .where(eq(songFieldValues.id, current.id))
        .run()
    }
    tx.update(songFieldValues)
      .set({ isSelected: true })
      .where(eq(songFieldValues.id, best.id))
      .run()
    return true
  }

  /** Valor elegido de un dato, validado con su esquema (o `null`). */
  function selectedValue<S extends z.ZodType>(
    tx: Db,
    songId: string,
    field: SheetFieldName,
    schema: S
  ): z.infer<S> | null {
    const row = selectValues(tx, songId, field).find((r) => r.isSelected)
    const parsed = schema.safeParse(row?.value)
    return parsed.success ? parsed.data : null
  }

  /**
   * Copia los valores elegidos de tonalidad, tempo y compás a `songs`. Con
   * `editedAt`, además marca la ficha como editada por la autora; sin él,
   * conserva `updated_at` (si no, Drizzle lo pondría a ahora).
   */
  function syncSelectedColumns(tx: Db, songId: string, editedAt?: string): void {
    const song = selectSong(tx, songId)
    if (!song) return
    const key = selectedValue(tx, songId, 'key', KeyValueSchema)
    const tempo = selectedValue(tx, songId, 'tempo', TempoValueSchema)
    const time = selectedValue(tx, songId, 'timeSignature', TimeSignatureValueSchema)
    tx.update(songs)
      .set({
        keyTonic: key?.tonic ?? null,
        keyMode: key?.mode ?? null,
        tempoBpm: tempo?.bpm ?? null,
        timeBeats: time?.beats ?? null,
        timeBeatType: time?.beatType ?? null,
        updatedAt: editedAt ?? song.updatedAt
      })
      .where(eq(songs.id, songId))
      .run()
  }

  /**
   * Guarda los valores de un mismo origen para un dato: conserva el idéntico
   * (con la procedencia nueva), inserta los demás y borra los anteriores de ese
   * origen que no estén verificados ni elegidos por la autora.
   */
  function replaceValues(
    tx: Db,
    songId: string,
    field: SheetFieldName,
    isSameOrigin: (row: ValueRow) => boolean,
    values: readonly (Omit<
      typeof songFieldValues.$inferInsert,
      'id' | 'songId' | 'field' | 'isSelected'
    > & { value: unknown })[]
  ): void {
    const existing = selectValues(tx, songId, field).filter(isSameOrigin)
    const kept = new Set<string>()
    for (const columns of values) {
      const same = existing.find(
        (row) => !kept.has(row.id) && canonicalJson(row.value) === canonicalJson(columns.value)
      )
      if (same) {
        kept.add(same.id)
        tx.update(songFieldValues).set(columns).where(eq(songFieldValues.id, same.id)).run()
      } else {
        const id = crypto.randomUUID()
        kept.add(id)
        tx.insert(songFieldValues)
          .values({ ...columns, id, songId, field, isSelected: false })
          .run()
      }
    }
    for (const row of existing) {
      if (kept.has(row.id) || row.verifiedAt !== null || row.userSelectedAt !== null) continue
      tx.delete(songFieldValues).where(eq(songFieldValues.id, row.id)).run()
    }
    autoSelect(tx, songId, field)
  }

  function toSheetSong(row: typeof songs.$inferSelect): SheetSong {
    return {
      id: row.id,
      kind: row.kind,
      title: row.title,
      artist: row.artist,
      album: row.album === '' ? null : row.album,
      year: row.year,
      durationMs: row.durationMs,
      mbid: row.mbid,
      musicBrainzUrl: row.mbid === null ? null : musicBrainzRecordingUrl(row.mbid),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt
    }
  }

  function toSourceFetch(row: typeof songs.$inferSelect): StoredSongSheet['sourceFetch'] {
    if (row.kind === 'original' || row.artist === null) return { status: 'notApplicable' }
    if (row.sourcesFetchedAt === null) return { status: 'never' }
    const failures = FAILURES.safeParse(row.sourcesFailures)
    return {
      status: 'done',
      completedAt: row.sourcesFetchedAt,
      failures: failures.success ? failures.data : []
    }
  }

  function selectArrangements(tx: Db, songId: string): LibraryArrangement[] {
    return tx
      .select({
        id: arrangements.id,
        name: arrangements.name,
        origin: arrangements.origin,
        keyTonic: arrangements.keyTonic,
        keyMode: arrangements.keyMode,
        updatedAt: arrangements.updatedAt
      })
      .from(arrangements)
      .where(eq(arrangements.songId, songId))
      .all()
      .map((row) => ({
        id: row.id,
        name: row.name,
        origin: row.origin,
        key: toKey(row.keyTonic, row.keyMode),
        updatedAt: row.updatedAt,
        nameNorm: normalizeForSearch(row.name)
      }))
      .sort(compareArrangements)
      .map(({ nameNorm: _nameNorm, ...arrangement }) => arrangement)
      .filter((arrangement) => LibraryArrangementSchema.safeParse(arrangement).success)
  }

  return {
    getSheet(songId) {
      // Todas las lecturas en una transacción: una foto coherente.
      return db.transaction((tx) => {
        const song = selectSong(tx, songId)
        if (!song) return undefined
        const rows = selectValues(tx, songId)
        const fields = Object.fromEntries(
          SHEET_FIELD_NAMES.map((field) => [
            field,
            toSheetValues(
              rows.filter((row) => row.field === field),
              FIELD_VALUE_SCHEMAS[field]
            )
          ])
        ) as SheetFields
        return {
          song: toSheetSong(song),
          fields,
          arrangements: selectArrangements(tx, songId),
          sourceFetch: toSourceFetch(song)
        }
      })
    },

    getFactsTarget(songId) {
      const song = selectSong(db, songId)
      if (!song) return undefined
      return {
        kind: song.kind,
        title: song.title,
        artist: song.artist,
        album: song.album,
        durationMs: song.durationMs
      }
    },

    saveSourceValues(songId, values) {
      return db.transaction((tx) => {
        if (!selectSong(tx, songId)) return false
        const touched = new Set<SheetFieldName>()
        // Una fuente da como mucho un valor por dato, pero se admite más de uno.
        const byField = new Map<SheetFieldName, SourceValueToSave[]>()
        for (const value of values) {
          // Lo que no cumple el esquema del dato no se guarda (la ficha no podría mostrarlo).
          if (!FIELD_VALUE_SCHEMAS[value.field].safeParse(value.value).success) continue
          byField.set(value.field, [...(byField.get(value.field) ?? []), value])
        }
        for (const [field, fieldValues] of byField) {
          for (const sourceName of new Set(fieldValues.map((v) => v.sourceName))) {
            replaceValues(
              tx,
              songId,
              field,
              (row) => row.provenanceKind === 'source' && row.sourceName === sourceName,
              fieldValues
                .filter((v) => v.sourceName === sourceName)
                .map((v) => ({
                  value: v.value,
                  provenanceKind: 'source',
                  sourceName,
                  sourceUrl: v.sourceUrl,
                  fetchedAt: v.fetchedAt,
                  citations: v.citations,
                  confidence: null,
                  locale: v.locale
                }))
            )
          }
          touched.add(field)
        }
        if (touched.has('key') || touched.has('tempo') || touched.has('timeSignature')) {
          syncSelectedColumns(tx, songId)
        }
        return true
      })
    },

    saveAiValues(songId, values) {
      return db.transaction((tx) => {
        if (!selectSong(tx, songId)) return false
        for (const { field, ...value } of values) {
          if (!FIELD_VALUE_SCHEMAS[field].safeParse(value.value).success) continue
          replaceValues(tx, songId, field, (row) => row.provenanceKind === 'ai', [
            { ...value, provenanceKind: 'ai', sourceName: null, sourceUrl: null }
          ])
        }
        syncSelectedColumns(tx, songId)
        return true
      })
    },

    finishSourceFetch(songId, completedAt, failures) {
      const song = selectSong(db, songId)
      if (!song) return false
      const { changes } = db
        .update(songs)
        .set({
          sourcesFetchedAt: completedAt,
          sourcesFailures: failures,
          // Consultar las fuentes no es una edición de la autora.
          updatedAt: song.updatedAt
        })
        .where(eq(songs.id, songId))
        .run()
      return changes > 0
    },

    selectFieldValue(songId, valueId) {
      return db.transaction((tx) => {
        const row = tx
          .select()
          .from(songFieldValues)
          .where(and(eq(songFieldValues.id, valueId), eq(songFieldValues.songId, songId)))
          .get()
        if (!row) return 'notFound'
        if (row.isSelected && row.userSelectedAt !== null) return 'unchanged'
        const editedAt = now().toISOString()
        // Primero se quita el anterior (el índice único no admite dos elegidos)
        // y la marca de elección de la autora de los demás valores del dato.
        tx.update(songFieldValues)
          .set({ isSelected: false, userSelectedAt: null })
          .where(and(eq(songFieldValues.songId, songId), eq(songFieldValues.field, row.field)))
          .run()
        // Elegir a mano el que ya estaba elegido automáticamente también lo fija.
        tx.update(songFieldValues)
          .set({ isSelected: true, userSelectedAt: editedAt })
          .where(eq(songFieldValues.id, valueId))
          .run()
        // Elegir es una edición de la ficha: cambia su última edición (librería).
        syncSelectedColumns(tx, songId, editedAt)
        return 'selected'
      })
    },

    editFieldValue(songId, { field, value, locale }) {
      return db.transaction((tx) => {
        if (!selectSong(tx, songId)) return 'notFound'
        const rows = selectValues(tx, songId, field)
        // Un solo valor de la autora por dato: se reutiliza el más antiguo.
        const [own, ...extra] = rows
          .filter((row) => row.provenanceKind === 'user')
          .sort(compareByPriority)
        if (
          own &&
          extra.length === 0 &&
          own.isSelected &&
          // Elegido automáticamente (p. ej. el de creación de una composición):
          // editar lo fija como elección de la autora.
          own.userSelectedAt !== null &&
          own.locale === locale &&
          canonicalJson(own.value) === canonicalJson(value)
        ) {
          return 'unchanged'
        }
        const editedAt = now().toISOString()
        // Primero se quita la elección actual (el índice único no admite dos
        // elegidos) y cualquier elección anterior de la autora en este dato.
        tx.update(songFieldValues)
          .set({ isSelected: false, userSelectedAt: null })
          .where(and(eq(songFieldValues.songId, songId), eq(songFieldValues.field, field)))
          .run()
        for (const row of extra) {
          tx.delete(songFieldValues).where(eq(songFieldValues.id, row.id)).run()
        }
        const userValue = {
          value,
          locale,
          fetchedAt: editedAt,
          isSelected: true,
          userSelectedAt: editedAt,
          verifiedAt: null
        }
        if (own) {
          tx.update(songFieldValues).set(userValue).where(eq(songFieldValues.id, own.id)).run()
        } else {
          tx.insert(songFieldValues)
            .values({
              id: crypto.randomUUID(),
              songId,
              field,
              provenanceKind: 'user',
              sourceName: null,
              sourceUrl: null,
              model: null,
              citations: null,
              confidence: null,
              ...userValue
            })
            .run()
        }
        syncSelectedColumns(tx, songId, editedAt)
        return 'saved'
      })
    },

    removeFieldEdit(songId, field) {
      return db.transaction((tx) => {
        if (!selectSong(tx, songId)) return 'notFound'
        const own = selectValues(tx, songId, field).filter((row) => row.provenanceKind === 'user')
        if (own.length === 0) return 'unchanged'
        for (const row of own) {
          tx.delete(songFieldValues).where(eq(songFieldValues.id, row.id)).run()
        }
        // Si la autora había elegido otro valor, se respeta; si no, se elige el mejor.
        autoSelect(tx, songId, field)
        syncSelectedColumns(tx, songId, now().toISOString())
        return 'removed'
      })
    },

    setValueVerified(songId, valueId, verified) {
      return db.transaction((tx) => {
        const row = tx
          .select()
          .from(songFieldValues)
          .where(and(eq(songFieldValues.id, valueId), eq(songFieldValues.songId, songId)))
          .get()
        if (!row) return 'notFound'
        if (row.provenanceKind === 'user') return 'userValue'
        if (verified === (row.verifiedAt !== null)) return 'unchanged'
        const editedAt = now().toISOString()
        tx.update(songFieldValues)
          .set({ verifiedAt: verified ? editedAt : null })
          .where(eq(songFieldValues.id, valueId))
          .run()
        // Lo verificado va antes que las fuentes; la elección de la autora se respeta.
        autoSelect(tx, songId, row.field)
        syncSelectedColumns(tx, songId, editedAt)
        return 'changed'
      })
    },

    updateHeader(songId, { title, artist, album, year }) {
      return db.transaction((tx) => {
        const song = selectSong(tx, songId)
        if (!song) return 'notFound'
        if ((song.kind === 'cover') !== (artist !== null)) return 'artistMismatch'
        if (
          song.title === title &&
          song.artist === artist &&
          (song.album === '' ? null : song.album) === album &&
          song.year === year
        ) {
          return 'unchanged'
        }
        tx.update(songs)
          .set({
            title,
            titleNorm: normalizeForSearch(title),
            artist,
            artistNorm: artist === null ? null : normalizeForSearch(artist),
            album,
            year,
            updatedAt: now().toISOString()
          })
          .where(eq(songs.id, songId))
          .run()
        return 'updated'
      })
    }
  }
}
