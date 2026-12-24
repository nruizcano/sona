/**
 * Esquema de la base de datos (ADR 0002 D1, ADR 0006 D2, ADR 0012 D9).
 *
 * Convenciones:
 * - Identificadores: UUID en texto (`crypto.randomUUID()`).
 * - Fechas: ISO 8601 en UTC, en texto (`new Date().toISOString()`).
 * - Columnas JSON: texto con `mode: 'json'` (Drizzle serializa y parsea).
 * - Claves foráneas con `ON DELETE CASCADE` salvo que se indique.
 *
 * Este fichero **no** importa el driver (better-sqlite3): el esquema sirve igual
 * con `node:sqlite` si algún día se cambia (ADR 0009). Tampoco importa alias
 * (`@shared`): lo carga `drizzle-kit` fuera de Vite.
 *
 * Tras cambiar algo aquí: `npm run db:generate` y versionar la migración nueva
 * de `src/main/db/migrations/` (no se editan a mano las ya publicadas).
 */
import { sql, type SQL } from 'drizzle-orm'
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex
} from 'drizzle-orm/sqlite-core'

// --- Valores permitidos -------------------------------------------------------
// Las listas que no van a crecer llevan además una restricción CHECK. Las que
// crecerán con las fases (`field`, `feature`, `source_name`) solo se tipan, para
// no reconstruir la tabla en cada ampliación.

export const SONG_KINDS = ['cover', 'original'] as const
export const SONG_FIELDS = [
  'key',
  'tempo',
  'timeSignature',
  'melodyRange',
  'chords',
  'structure',
  'lyrics',
  'context.about',
  'context.composition',
  'context.trivia'
] as const
export const PROVENANCE_KINDS = ['source', 'ai', 'user'] as const
export const SOURCE_NAMES = ['MusicBrainz', 'GetSongBPM', 'LRCLIB', 'Wikipedia', 'Claude'] as const
export const ARRANGEMENT_ORIGINS = ['created', 'imported'] as const
export const IMPORTED_FORMATS = ['musicxml', 'midi'] as const
export const TAKE_MODES = ['metronome', 'free', 'import'] as const
export const AI_FEATURES = [
  'song.context',
  'song.chords',
  'song.structure',
  'song.fill',
  'song.facts',
  'normalize',
  'chat',
  'suggestion'
] as const
export const AI_USAGE_STATUSES = ['ok', 'error'] as const
/** Igual que `SUPPORTED_LOCALES` de `src/shared/i18n/locales.ts` (lo comprueba schema.test.ts). */
export const DB_LOCALES = ['es', 'en-GB'] as const

/** Cita de un texto con fuentes (H-035 CA2). */
export interface Citation {
  url: string
  title: string
}

// --- Ayudas -------------------------------------------------------------------

const nowIso = (): string => new Date().toISOString()
const newId = (): string => crypto.randomUUID()

/** `columna IN ('a', 'b')` para un CHECK. Los valores son constantes de este fichero. */
function oneOf(column: AnySQLiteColumn, values: readonly string[]): SQL {
  const list = values.map((value) => `'${value.replaceAll("'", "''")}'`).join(', ')
  return sql`${column} in (${sql.raw(list)})`
}

const id = () => text('id').primaryKey().$defaultFn(newId)
const createdAt = () => text('created_at').notNull().$defaultFn(nowIso)
const updatedAt = () => text('updated_at').notNull().$defaultFn(nowIso).$onUpdateFn(nowIso)

// --- Tablas -------------------------------------------------------------------

/** Canciones (covers y composiciones). La ficha cuelga de aquí. */
export const songs = sqliteTable(
  'songs',
  {
    id: id(),
    kind: text('kind', { enum: SONG_KINDS }).notNull(),
    title: text('title').notNull(),
    /** null en composiciones propias. */
    artist: text('artist'),
    album: text('album'),
    year: integer('year'),
    durationMs: integer('duration_ms'),
    /** MusicBrainz recording id (null en canciones manuales y composiciones). */
    mbid: text('mbid').unique(),
    /** Minúsculas y sin tildes: búsqueda (H-011 CA2) y duplicados (H-020 CA3). */
    titleNorm: text('title_norm').notNull(),
    artistNorm: text('artist_norm'),
    // Valores elegidos, copiados de song_field_values para listar y filtrar.
    keyTonic: text('key_tonic'),
    keyMode: text('key_mode'),
    tempoBpm: real('tempo_bpm'),
    timeBeats: integer('time_beats'),
    timeBeatType: integer('time_beat_type'),
    /**
     * Última consulta completa a las fuentes externas (SONA-35): cuándo terminó
     * y qué fuentes fallaron (`SourceFailure[]` de `src/shared/domain/songSheet.ts`).
     * `null` si nunca se completó una (la ficha la pide al abrirse).
     */
    sourcesFetchedAt: text('sources_fetched_at'),
    sourcesFailures: text('sources_failures', { mode: 'json' }).$type<unknown>(),
    createdAt: createdAt(),
    /** Última edición de la ficha por la autora. Consultar las fuentes no la cambia. */
    updatedAt: updatedAt()
  },
  (t) => [
    index('songs_title_artist_norm_idx').on(t.titleNorm, t.artistNorm),
    check('songs_kind_check', oneOf(t.kind, SONG_KINDS))
  ]
)

/**
 * Cada llamada a Claude con su coste (ADR 0006 D2). Va antes de
 * `song_field_values` porque esta la referencia.
 */
export const aiUsage = sqliteTable(
  'ai_usage',
  {
    id: id(),
    createdAt: createdAt(),
    feature: text('feature', { enum: AI_FEATURES }).notNull(),
    /** Para el coste por ficha. Se conserva el registro si se borra la canción. */
    songId: text('song_id').references(() => songs.id, { onDelete: 'set null' }),
    model: text('model').notNull(),
    inputTokens: integer('input_tokens').notNull().default(0),
    outputTokens: integer('output_tokens').notNull().default(0),
    cacheWrite5mTokens: integer('cache_write_5m_tokens').notNull().default(0),
    cacheWrite1hTokens: integer('cache_write_1h_tokens').notNull().default(0),
    cacheReadTokens: integer('cache_read_tokens').notNull().default(0),
    webSearchRequests: integer('web_search_requests').notNull().default(0),
    /** Siempre en USD, con la tabla de precios de `pricingVersion`. */
    costUsd: real('cost_usd').notNull(),
    pricingVersion: text('pricing_version').notNull(),
    status: text('status', { enum: AI_USAGE_STATUSES }).notNull(),
    /** Idioma de la interfaz al pedirla: recalibrado por `feature` y `locale` (ADR 0012 D9). */
    locale: text('locale', { enum: DB_LOCALES }).notNull()
  },
  (t) => [
    index('ai_usage_created_at_idx').on(t.createdAt),
    index('ai_usage_song_id_idx').on(t.songId),
    index('ai_usage_feature_locale_idx').on(t.feature, t.locale),
    check('ai_usage_status_check', oneOf(t.status, AI_USAGE_STATUSES)),
    check('ai_usage_locale_check', oneOf(t.locale, DB_LOCALES))
  ]
)

/** Un valor candidato de un dato de la ficha, con su procedencia (ADR 0002, opción 5A). */
export const songFieldValues = sqliteTable(
  'song_field_values',
  {
    id: id(),
    songId: text('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    field: text('field', { enum: SONG_FIELDS }).notNull(),
    /** Forma según el campo (esquemas en src/shared/domain/songFacts.ts; los que lee la ficha, en songSheet.ts). */
    value: text('value', { mode: 'json' }).$type<unknown>().notNull(),
    provenanceKind: text('provenance_kind', { enum: PROVENANCE_KINDS }).notNull(),
    sourceName: text('source_name', { enum: SOURCE_NAMES }),
    /** Enlace al recurso (atribución). */
    sourceUrl: text('source_url'),
    /** Id del modelo si `provenanceKind = 'ai'`. */
    model: text('model'),
    citations: text('citations', { mode: 'json' }).$type<Citation[]>(),
    /** 0..1 o null. */
    confidence: real('confidence'),
    /** Como mucho uno por (canción, campo); lo garantiza un índice único parcial. */
    isSelected: integer('is_selected', { mode: 'boolean' }).notNull().default(false),
    verifiedAt: text('verified_at'),
    /**
     * Cuándo eligió la autora este valor (H-031 CA2). `null` si la elección es
     * automática o el valor no está elegido (ADR 0002 D1, precisión SONA-35).
     */
    userSelectedAt: text('user_selected_at'),
    /** Fecha en que se obtuvo el valor (de la fuente, de la IA o de la autora). */
    fetchedAt: text('fetched_at').notNull().$defaultFn(nowIso),
    aiUsageId: text('ai_usage_id').references(() => aiUsage.id, { onDelete: 'set null' }),
    /** Idioma de los textos libres (contexto, explicaciones); null en datos sin idioma (ADR 0012 D9). */
    locale: text('locale', { enum: DB_LOCALES })
  },
  (t) => [
    index('song_field_values_song_field_idx').on(t.songId, t.field),
    uniqueIndex('song_field_values_selected_uq')
      .on(t.songId, t.field)
      .where(sql`${t.isSelected} = 1`),
    check('song_field_values_provenance_check', oneOf(t.provenanceKind, PROVENANCE_KINDS)),
    check(
      'song_field_values_confidence_check',
      sql`${t.confidence} is null or (${t.confidence} >= 0 and ${t.confidence} <= 1)`
    ),
    check(
      'song_field_values_locale_check',
      sql`${t.locale} is null or ${oneOf(t.locale, DB_LOCALES)}`
    )
  ]
)

/** Arreglos de una canción. La partitura es un documento JSON (ADR 0002 D2). */
export const arrangements = sqliteTable(
  'arrangements',
  {
    id: id(),
    songId: text('song_id')
      .notNull()
      .references(() => songs.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Pasa a 'created' en la primera edición (H-012). */
    origin: text('origin', { enum: ARRANGEMENT_ORIGINS }).notNull(),
    importedFormat: text('imported_format', { enum: IMPORTED_FORMATS }),
    /** ScoreDocument (src/shared/domain/score.ts, pendiente). */
    document: text('document', { mode: 'json' }).$type<unknown>().notNull(),
    /** = document.schemaVersion */
    schemaVersion: integer('schema_version').notNull(),
    /** +1 en cada guardado (control de concurrencia simple, ADR 0002 D5). */
    revision: integer('revision').notNull().default(0),
    // Copia del primer compás del documento, para la librería.
    keyTonic: text('key_tonic'),
    keyMode: text('key_mode'),
    tempoBpm: real('tempo_bpm'),
    timeBeats: integer('time_beats'),
    timeBeatType: integer('time_beat_type'),
    pendingDrafts: integer('pending_drafts').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt()
  },
  (t) => [
    index('arrangements_song_id_idx').on(t.songId),
    check('arrangements_origin_check', oneOf(t.origin, ARRANGEMENT_ORIGINS)),
    check(
      'arrangements_imported_format_check',
      sql`${t.importedFormat} is null or ${oneOf(t.importedFormat, IMPORTED_FORMATS)}`
    )
  ]
)

/** Tomas MIDI del editor, tal como se tocaron. Inmutables (append-only), ADR 0002 D3. */
export const midiTakes = sqliteTable(
  'midi_takes',
  {
    id: id(),
    arrangementId: text('arrangement_id')
      .notNull()
      .references(() => arrangements.id, { onDelete: 'cascade' }),
    /** "Toma 3": correlativo por arreglo, nunca se reutiliza. */
    number: integer('number').notNull(),
    mode: text('mode', { enum: TAKE_MODES }).notNull(),
    recordedAt: text('recorded_at').notNull().$defaultFn(nowIso),
    deviceName: text('device_name'),
    /** RawMidiEvent[] (src/shared/domain/take.ts, pendiente). */
    events: text('events', { mode: 'json' }).$type<unknown>().notNull(),
    durationMs: real('duration_ms'),
    /** Solo en modo 'metronome'. */
    gridHint: text('grid_hint', { mode: 'json' }).$type<unknown>(),
    latencyCompMs: real('latency_comp_ms'),
    lastQuantization: text('last_quantization', { mode: 'json' }).$type<unknown>(),
    /** false mientras se graba (guardado por trozos), true al parar. */
    complete: integer('complete', { mode: 'boolean' }).notNull().default(false)
  },
  (t) => [
    uniqueIndex('midi_takes_arrangement_number_uq').on(t.arrangementId, t.number),
    check('midi_takes_mode_check', oneOf(t.mode, TAKE_MODES))
  ]
)

/** Caché de APIs externas (ADR 0001 D5, ADR 0006 D6). */
export const apiCache = sqliteTable(
  'api_cache',
  {
    key: text('key').primaryKey(),
    provider: text('provider').notNull(),
    response: text('response', { mode: 'json' }).$type<unknown>().notNull(),
    fetchedAt: text('fetched_at').notNull().$defaultFn(nowIso),
    expiresAt: text('expires_at').notNull()
  },
  (t) => [index('api_cache_expires_at_idx').on(t.expiresAt)]
)

/**
 * Ajustes clave/valor (ADR 0002, ADR 0012 D2). Valores en texto; cada módulo
 * valida lo suyo al leer. Los secretos van cifrados con `safeStorage` antes de
 * llegar aquí (nunca en claro).
 */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: updatedAt()
})
