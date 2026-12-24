import * as z from 'zod'
import { SUPPORTED_LOCALES } from '../i18n/locales'
import { LibraryArrangementSchema } from './library'
import { MbidSchema, SONG_KINDS, SongDurationMsSchema, SongYearSchema } from './song'
import {
  ChordsInputSchema,
  ChordsValueSchema,
  ContextTextValueSchema,
  HttpsUrlSchema,
  KeySignatureInputSchema,
  KeyValueSchema,
  LyricsValueSchema,
  MelodyRangeInputSchema,
  MelodyRangeValueSchema,
  TempoInputSchema,
  TempoValueSchema,
  TimeSignatureInputSchema,
  TimeSignatureValueSchema
} from './songFacts'

/**
 * Ficha de canción (pantalla P3, SONA-35: H-030 y H-031).
 *
 * Cada dato de la ficha es una **lista de valores candidatos** con su
 * procedencia (ADR 0002 D1, tabla `song_field_values`): si las fuentes no
 * coinciden, hay varios y uno está elegido (H-031 CA2).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 */

// --- Vocabularios (iguales que los de `src/main/db/schema.ts`, lo comprueba un test) ---

/** Datos de la ficha (`song_field_values.field`). */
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
export type SongField = (typeof SONG_FIELDS)[number]

/** De dónde sale un valor: una fuente externa, la IA o la autora. */
export const PROVENANCE_KINDS = ['source', 'ai', 'user'] as const
export type ProvenanceKind = (typeof PROVENANCE_KINDS)[number]

/** Fuentes externas de datos de canciones (SONA-34). */
export const EXTERNAL_SOURCE_NAMES = ['MusicBrainz', 'GetSongBPM', 'LRCLIB', 'Wikipedia'] as const
export type ExternalSourceName = (typeof EXTERNAL_SOURCE_NAMES)[number]

/**
 * Por qué una fuente no ha dado sus datos. Iguales que `SOURCE_ERROR_CODES` de
 * `src/main/sources/errors.ts`. No son errores IPC: van dentro de la ficha.
 * - `NETWORK_ERROR`: sin conexión o tiempo agotado.
 * - `SERVICE_UNAVAILABLE`: la fuente falla (5xx) o rechaza el cliente.
 * - `RATE_LIMITED`: límite de peticiones de la fuente.
 * - `NOT_FOUND`: la fuente no tiene la canción (letra: «No encontrada: pégala aquí»).
 * - `INVALID_RESPONSE`: respuesta inesperada.
 * - `NO_API_KEY` / `INVALID_API_KEY`: la fuente necesita clave (GetSongBPM).
 */
export const SOURCE_FAILURE_CODES = [
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED',
  'NOT_FOUND',
  'INVALID_RESPONSE',
  'NO_API_KEY',
  'INVALID_API_KEY'
] as const
export type SourceFailureCode = (typeof SOURCE_FAILURE_CODES)[number]

// --- Valores con procedencia --------------------------------------------------------

/**
 * Procedencia de un valor (H-031 CA1):
 * - `source`: fuente con nombre y enlace al recurso (atribución).
 * - `ai`: «IA, por verificar», con el modelo que lo generó (SONA-38, SONA-40).
 * - `user`: «Editado por mí» (o introducido al crear una composición).
 * Que esté verificado va aparte (`verifiedAt`): se puede verificar cualquier valor.
 */
export const SheetProvenanceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('source'),
    sourceName: z.enum(EXTERNAL_SOURCE_NAMES),
    /** Página pública del recurso (`https`), o `null`. */
    sourceUrl: HttpsUrlSchema.nullable()
  }),
  z.object({ kind: z.literal('ai'), model: z.string().min(1) }),
  z.object({ kind: z.literal('user') })
])
export type SheetProvenance = z.infer<typeof SheetProvenanceSchema>

/** Fuente citada por un texto (H-031 CA3, H-035 CA2). */
export const CitationSchema = z.object({
  url: HttpsUrlSchema,
  title: z.string().min(1)
})
export type Citation = z.infer<typeof CitationSchema>

/** Un valor candidato de un dato de la ficha, con su procedencia y su estado. */
function sheetValueSchema<V extends z.ZodType>(value: V) {
  return z.object({
    /** Id del valor (`song_field_values.id`): sirve para elegirlo. */
    id: z.uuid(),
    value,
    provenance: SheetProvenanceSchema,
    /** Fuentes enlazadas (contexto), o `null`. */
    citations: z.array(CitationSchema).nullable(),
    /** 0..1 (IA), o `null`. */
    confidence: z.number().min(0).max(1).nullable(),
    /** Idioma de los textos libres (contexto); `null` en datos sin idioma (ADR 0012 D9-D10). */
    locale: z.enum(SUPPORTED_LOCALES).nullable(),
    /** Es el valor que se usa (uno por dato si hay valores, H-031 CA2). */
    isSelected: z.boolean(),
    /** Cuándo lo marcó la autora como verificado (H-032 CA3), o `null`. */
    verifiedAt: z.iso.datetime().nullable(),
    /** Cuándo se obtuvo de la fuente, se generó o lo escribió la autora. */
    obtainedAt: z.iso.datetime()
  })
}

/**
 * Lista de valores de un dato. `main` garantiza que, si hay valores, uno está
 * elegido, y los ordena: el elegido primero y después por prioridad de
 * procedencia (la autora, lo verificado, las fuentes y la IA). El esquema solo
 * exige que no haya más de uno elegido.
 */
function sheetFieldSchema<V extends z.ZodType>(value: V) {
  return z
    .array(sheetValueSchema(value))
    .refine((values) => values.filter((v) => v.isSelected).length <= 1, {
      message: 'Más de un valor elegido'
    })
}

export const KeySheetValueSchema = sheetValueSchema(KeyValueSchema)
export type KeySheetValue = z.infer<typeof KeySheetValueSchema>
export const TempoSheetValueSchema = sheetValueSchema(TempoValueSchema)
export type TempoSheetValue = z.infer<typeof TempoSheetValueSchema>
export const TimeSignatureSheetValueSchema = sheetValueSchema(TimeSignatureValueSchema)
export type TimeSignatureSheetValue = z.infer<typeof TimeSignatureSheetValueSchema>
export const LyricsSheetValueSchema = sheetValueSchema(LyricsValueSchema)
export type LyricsSheetValue = z.infer<typeof LyricsSheetValueSchema>
export const ContextSheetValueSchema = sheetValueSchema(ContextTextValueSchema)
export type ContextSheetValue = z.infer<typeof ContextSheetValueSchema>
export const ChordsSheetValueSchema = sheetValueSchema(ChordsValueSchema)
export type ChordsSheetValue = z.infer<typeof ChordsSheetValueSchema>

/**
 * Datos de la ficha que ya tienen forma (SONA-35; acordes y el resto del
 * contexto, SONA-38). La estructura no tiene clave propia: es la lista de
 * secciones de `chords` (SONA-40).
 */
export const SheetFieldsSchema = z.object({
  key: sheetFieldSchema(KeyValueSchema),
  tempo: sheetFieldSchema(TempoValueSchema),
  timeSignature: sheetFieldSchema(TimeSignatureValueSchema),
  melodyRange: sheetFieldSchema(MelodyRangeValueSchema),
  chords: sheetFieldSchema(ChordsValueSchema),
  lyrics: sheetFieldSchema(LyricsValueSchema),
  'context.about': sheetFieldSchema(ContextTextValueSchema),
  'context.composition': sheetFieldSchema(ContextTextValueSchema),
  'context.trivia': sheetFieldSchema(ContextTextValueSchema)
})
export type SheetFields = z.infer<typeof SheetFieldsSchema>
/** Datos de la ficha que devuelve `songs:getSheet` hoy. */
export type SheetFieldName = keyof SheetFields

// --- Cabecera y consulta a las fuentes ----------------------------------------------

/** Cabecera de la ficha (P3): título, artista, álbum, año y duración. */
export const SheetSongSchema = z.object({
  id: z.uuid(),
  kind: z.enum(SONG_KINDS),
  title: z.string().min(1),
  /** `null` en composiciones propias. */
  artist: z.string().min(1).nullable(),
  album: z.string().min(1).nullable(),
  year: SongYearSchema.nullable(),
  durationMs: SongDurationMsSchema.nullable(),
  /** Grabación de MusicBrainz de la que salen título, artista, álbum, año y duración, o `null` (a mano). */
  mbid: MbidSchema.nullable(),
  /** Página de esa grabación en MusicBrainz (atribución de la cabecera), o `null`. */
  musicBrainzUrl: HttpsUrlSchema.nullable(),
  createdAt: z.iso.datetime(),
  /** Última edición de la ficha por la autora (no cambia al consultar las fuentes). */
  updatedAt: z.iso.datetime()
})
export type SheetSong = z.infer<typeof SheetSongSchema>

/** Una fuente que no ha podido dar sus datos en la última consulta. */
export const SourceFailureSchema = z.object({
  source: z.enum(EXTERNAL_SOURCE_NAMES),
  code: z.enum(SOURCE_FAILURE_CODES),
  /** Espera que pidió la fuente antes de reintentar (solo `RATE_LIMITED`), o `null`. */
  retryAfterMs: z.int().nonnegative().nullable()
})
export type SourceFailure = z.infer<typeof SourceFailureSchema>

/**
 * Fuentes que consulta la ficha y los datos que da cada una. Con esto la
 * interfaz sabe qué secciones siguen cargando mientras la fuente está en
 * `pendingSources` (H-030 CA2).
 */
export const SHEET_SOURCE_FIELDS = {
  GetSongBPM: ['key', 'tempo', 'timeSignature'],
  LRCLIB: ['lyrics'],
  Wikipedia: ['context.about']
} as const satisfies Partial<Record<ExternalSourceName, readonly SheetFieldName[]>>
/** Fuentes de la ficha, en el orden en que se muestran sus fallos. */
export const SHEET_SOURCE_NAMES = [
  'GetSongBPM',
  'LRCLIB',
  'Wikipedia'
] as const satisfies readonly (keyof typeof SHEET_SOURCE_FIELDS)[]
export type SheetSourceName = (typeof SHEET_SOURCE_NAMES)[number]

/**
 * Estado de la consulta a las fuentes externas de un cover:
 * - `notApplicable`: composición propia (sus datos son de la autora, no se consulta).
 * - `never`: nunca se ha completado una consulta. La interfaz llama a
 *   `songs:fetchSheetFacts` al abrir la ficha.
 * - `fetching`: hay una consulta en marcha. `pendingSources`, las fuentes que
 *   aún no han respondido; `failures`, las que ya han fallado. Cada cambio
 *   llega con `songs:sheetChanged`.
 * - `done`: la última consulta terminó en `completedAt`; `failures`, las
 *   fuentes que fallaron (vacío si todas respondieron).
 */
export const SourceFetchStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('notApplicable') }),
  z.object({ status: z.literal('never') }),
  z.object({
    status: z.literal('fetching'),
    startedAt: z.iso.datetime(),
    pendingSources: z.array(z.enum(SHEET_SOURCE_NAMES)),
    failures: z.array(SourceFailureSchema)
  }),
  z.object({
    status: z.literal('done'),
    completedAt: z.iso.datetime(),
    failures: z.array(SourceFailureSchema)
  })
])
export type SourceFetchState = z.infer<typeof SourceFetchStateSchema>

// --- Generación con IA (SONA-38) ------------------------------------------------------

/**
 * Lo que se puede pedir a la IA en la ficha de un cover, cada cosa con su canal:
 * - `chords` (`songs:generateChords`): acordes por secciones (H-033) y ámbito de
 *   la melodía (H-037), en la misma llamada.
 * - `context` (`songs:generateContext`): los tres textos de contexto (H-035).
 * - `fill` (`songs:fillWithAi`): todo lo anterior más tonalidad, tempo y compás,
 *   solo en covers introducidos a mano (H-022 CA2).
 * - `facts` (`songs:findFactsWithAi`): la tonalidad, el tempo y el compás que
 *   falten, solo en covers de la búsqueda (SONA-52).
 */
export const AI_GENERATION_KINDS = ['chords', 'context', 'fill', 'facts'] as const
export type AiGenerationKind = (typeof AI_GENERATION_KINDS)[number]

/** Datos musicales básicos: los de GetSongBPM o, si no los tiene, los de la IA. */
export const MUSICAL_FACT_FIELDS = [
  'key',
  'tempo',
  'timeSignature'
] as const satisfies readonly SheetFieldName[]
export type MusicalFactField = (typeof MUSICAL_FACT_FIELDS)[number]

/** Datos que puede rellenar cada generación (para saber qué secciones están «generando»). */
export const AI_GENERATION_FIELDS = {
  chords: ['chords', 'melodyRange'],
  context: ['context.about', 'context.composition', 'context.trivia'],
  fill: [
    'key',
    'tempo',
    'timeSignature',
    'melodyRange',
    'chords',
    'context.about',
    'context.composition',
    'context.trivia'
  ],
  facts: MUSICAL_FACT_FIELDS
} as const satisfies Record<AiGenerationKind, readonly SheetFieldName[]>

/** Datos musicales básicos sin ningún valor: los que se pueden pedir con `facts`. */
export function missingMusicalFacts(sheet: {
  fields: Record<MusicalFactField, readonly unknown[]>
}): MusicalFactField[] {
  return MUSICAL_FACT_FIELDS.filter((field) => sheet.fields[field].length === 0)
}

/** Una generación en marcha. */
export const AiGenerationSchema = z.object({
  kind: z.enum(AI_GENERATION_KINDS),
  startedAt: z.iso.datetime()
})
export type AiGeneration = z.infer<typeof AiGenerationSchema>

/**
 * Ficha completa: salida de `songs:getSheet`, `songs:fetchSheetFacts`,
 * `songs:selectFieldValue`, `songs:editFieldValue`, `songs:removeFieldEdit`,
 * `songs:setFieldValueVerified`, `songs:updateHeader`, `songs:generateChords`,
 * `songs:generateContext`, `songs:fillWithAi` y `songs:findFactsWithAi`, y payload de `songs:sheetChanged`.
 */
export const SongSheetSchema = z.object({
  song: SheetSongSchema,
  fields: SheetFieldsSchema,
  /** Arreglos de la canción (H-030 CA4), en el orden de la librería. En M1, vacío. */
  arrangements: z.array(LibraryArrangementSchema),
  sourceFetch: SourceFetchStateSchema,
  /**
   * Generaciones con IA en marcha (como mucho una de cada tipo); vacío si no hay
   * ninguna. No se guarda: si Sona se cierra a mitad, se pierde.
   */
  aiGenerations: z.array(AiGenerationSchema)
})
export type SongSheet = z.infer<typeof SongSheetSchema>

// --- Entradas ------------------------------------------------------------------------

/** Elegir otro valor de un dato (H-031 CA2). */
export const SelectFieldValueInputSchema = z.strictObject({
  songId: z.uuid(),
  valueId: z.uuid()
})
export type SelectFieldValueInput = z.infer<typeof SelectFieldValueInputSchema>

/**
 * Pedir algo a la IA (`songs:generateChords`, `songs:generateContext`,
 * `songs:fillWithAi`, `songs:findFactsWithAi`). `confirmedExpensive`: la autora ya ha aceptado el aviso de
 * acción cara (ADR 0006 D1 paso 3).
 */
export const GenerateWithAiInputSchema = z.strictObject({
  songId: z.uuid(),
  confirmedExpensive: z.boolean().optional()
})
export type GenerateWithAiInput = z.infer<typeof GenerateWithAiInputSchema>

// --- Corregir la ficha (SONA-36, H-032) ----------------------------------------------

/** Longitud máxima de un texto de contexto escrito por la autora. */
export const CONTEXT_TEXT_MAX_LENGTH = 20_000

/** Caracteres de control salvo tabulador y saltos de línea (un texto largo puede tener párrafos). */
const CONTROL_CHARACTERS_EXCEPT_NEWLINES = /[^\P{Cc}\t\n\r]/u

/**
 * Texto de contexto que escribe la autora: solo el texto. Sin título de
 * artículo, descripción ni licencia (no viene de ninguna fuente). Se guarda en
 * el idioma de la interfaz al editarlo (ADR 0012 D9-D10).
 */
export const ContextTextInputSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1)
    .max(CONTEXT_TEXT_MAX_LENGTH)
    .refine((text) => !CONTROL_CHARACTERS_EXCEPT_NEWLINES.test(text), {
      message: 'Caracteres de control'
    })
})
export type ContextTextInput = z.infer<typeof ContextTextInputSchema>

// --- Letra pegada por la autora (SONA-37, H-034) -------------------------------------

/**
 * Longitud máxima de una letra pegada por la autora (tras normalizar los saltos
 * de línea). Las letras más largas de canciones reales rondan los 10 000-20 000
 * caracteres (rap, temas épicos o narrativos de más de 15 minutos); 50 000 deja
 * margen de sobra para etiquetas de sección y estribillos repetidos y aun así
 * evita guardar por error un texto que no es una letra (unos 100 KB como mucho).
 */
export const LYRICS_TEXT_MAX_LENGTH = 50_000

/** Caracteres de control salvo el salto de línea (LF; los tabuladores ya se han cambiado por espacios). */
const CONTROL_CHARACTERS_EXCEPT_LF = /[^\P{Cc}\n]/u

/**
 * Letra que pega la autora (H-034 CA1), discriminada por `instrumental`:
 * - `{ instrumental: false, text }`: la letra en texto plano. Los saltos de
 *   línea de Windows (CRLF) y los CR sueltos se normalizan a LF y cada
 *   tabulador pasa a un espacio, antes de recortar y validar (pegar una letra
 *   con tabuladores no la rechaza); no admite otros caracteres de control.
 *   Se guarda como `{ plain: text, synced: null, instrumental: false }`.
 * - `{ instrumental: true }`: la canción no tiene letra (p. ej. LRCLIB no la
 *   encuentra o se equivoca). Se guarda como `{ plain: null, synced: null,
 *   instrumental: true }`, igual que un instrumental de LRCLIB.
 * La letra no lleva idioma (`locale: null`): no es un texto de la interfaz ni
 * se traduce nunca (ADR 0012 D10), igual que la de LRCLIB.
 */
export const LyricsInputSchema = z.discriminatedUnion('instrumental', [
  z.strictObject({
    instrumental: z.literal(false),
    text: z
      .string()
      .overwrite((text) => text.replace(/\r\n?/g, '\n').replace(/\t/g, ' '))
      .trim()
      .min(1)
      .max(LYRICS_TEXT_MAX_LENGTH)
      .refine((text) => !CONTROL_CHARACTERS_EXCEPT_LF.test(text), {
        message: 'Caracteres de control'
      })
  }),
  z.strictObject({ instrumental: z.literal(true) })
])
export type LyricsInput = z.infer<typeof LyricsInputSchema>

/**
 * Datos de la ficha que la autora puede editar (H-032 CA1) y el esquema de lo
 * que introduce en cada uno: los mismos que al crear una composición (H-021).
 * Los que falten se añadirán aquí con sus historias, sin cambiar la forma del canal.
 */
export const EDITABLE_FIELD_INPUT_SCHEMAS = {
  key: KeySignatureInputSchema,
  tempo: TempoInputSchema,
  timeSignature: TimeSignatureInputSchema,
  melodyRange: MelodyRangeInputSchema,
  chords: ChordsInputSchema,
  lyrics: LyricsInputSchema,
  'context.about': ContextTextInputSchema,
  'context.composition': ContextTextInputSchema,
  'context.trivia': ContextTextInputSchema
} as const satisfies Partial<Record<SheetFieldName, z.ZodType>>

export type EditableSheetField = keyof typeof EDITABLE_FIELD_INPUT_SCHEMAS
export const EDITABLE_SHEET_FIELDS = Object.keys(
  EDITABLE_FIELD_INPUT_SCHEMAS
) as readonly EditableSheetField[]
/** Lo que introduce la autora en un dato editable. */
export type EditableFieldInput<F extends EditableSheetField = EditableSheetField> = z.infer<
  (typeof EDITABLE_FIELD_INPUT_SCHEMAS)[F]
>

const EditableFieldSchema = z.enum(
  EDITABLE_SHEET_FIELDS as unknown as [EditableSheetField, ...EditableSheetField[]]
)

/** Entrada de `songs:editFieldValue` para un dato: `{ songId, field, value }`. */
function editFieldValueOption<F extends EditableSheetField>(field: F) {
  return z.strictObject({
    songId: z.uuid(),
    field: z.literal(field),
    value: EDITABLE_FIELD_INPUT_SCHEMAS[field]
  })
}

/**
 * Editar un dato (H-032 CA1-CA2): un objeto estricto por dato editable, que
 * relaciona `field` con la forma de `value` (`EDITABLE_FIELD_INPUT_SCHEMAS`).
 * Un dato desconocido da un problema en la ruta `field`; un valor que no es del
 * dato, en `value`. Al añadir un dato editable, se añade aquí su opción.
 */
export const EditFieldValueInputSchema = z.discriminatedUnion('field', [
  editFieldValueOption('key'),
  editFieldValueOption('tempo'),
  editFieldValueOption('timeSignature'),
  editFieldValueOption('melodyRange'),
  editFieldValueOption('chords'),
  editFieldValueOption('lyrics'),
  editFieldValueOption('context.about'),
  editFieldValueOption('context.composition'),
  editFieldValueOption('context.trivia')
])
export type EditFieldValueInput = z.infer<typeof EditFieldValueInputSchema>

/** Quitar la edición de la autora de un dato (vuelve la elección automática). */
export const RemoveFieldEditInputSchema = z.strictObject({
  songId: z.uuid(),
  field: EditableFieldSchema
})
export type RemoveFieldEditInput = z.infer<typeof RemoveFieldEditInputSchema>

/** Marcar o desmarcar un valor como verificado sin cambiarlo (H-032 CA3). */
export const SetFieldValueVerifiedInputSchema = z.strictObject({
  songId: z.uuid(),
  valueId: z.uuid(),
  verified: z.boolean()
})
export type SetFieldValueVerifiedInput = z.infer<typeof SetFieldValueVerifiedInputSchema>
