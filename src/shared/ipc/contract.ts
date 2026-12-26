import * as z from 'zod'
import { AiKeyStatusSchema, SetAiKeyInputSchema, TestAiKeyInputSchema } from '../ai/apiKey'
import {
  AiCostEstimateSchema,
  AiEstimateInputSchema,
  AiSpendSchema,
  AiSpendSettingsPatchSchema,
  AiSpendSettingsSchema,
  SongAiCostSchema
} from '../ai/spend'
import {
  BackupListSchema,
  RestoreBackupInputSchema,
  RestoreBackupResultSchema
} from '../backups/schema'
import {
  ArrangementIdInputSchema,
  CreateArrangementInputSchema,
  NamedArrangementInputSchema
} from '../domain/arrangementInput'
import { LibraryArrangementSchema, LibrarySchema } from '../domain/library'
import {
  OpenArrangementSchema,
  SavedDocumentSchema,
  SaveDocumentInputSchema
} from '../domain/openArrangement'
import {
  CreateCoverFromRecordingInputSchema,
  CreateCoverInputSchema,
  CreateOriginalInputSchema,
  RecordingSearchResultsSchema,
  SearchRecordingsInputSchema,
  SongIdInputSchema,
  SongSummarySchema,
  UpdateSongHeaderInputSchema
} from '../domain/song'
import {
  EditFieldValueInputSchema,
  GenerateWithAiInputSchema,
  RemoveFieldEditInputSchema,
  SelectFieldValueInputSchema,
  SetFieldValueVerifiedInputSchema,
  SongSheetSchema
} from '../domain/songSheet'
import { PreferredMidiInputResultSchema, SetPreferredMidiInputSchema } from '../midi/preferredInput'
import { I18nSettingsPatchSchema, I18nSettingsSchema } from '../i18n/schema'
import { AppearanceSettingsPatchSchema, AppearanceSettingsSchema } from '../ui/appearance'
import { WorkspaceSettingsPatchSchema, WorkspaceSettingsSchema } from '../ui/workspace'
import type { IpcChannel, IpcEvent } from './channels'
import type { IpcErrorCode } from './errors'

/**
 * Esquemas de cada canal y evento IPC (ADR 0008 D2 y D3).
 *
 * **Importa zod: el preload no puede importar este fichero como valor** (lo
 * impide una regla de ESLint). `main` lo usa para validar y los tipos de
 * `api.ts` se derivan de aquí.
 *
 * Reglas de los esquemas (ADR 0008 D3):
 * - Entradas: `z.void()` (sin argumento) o `z.strictObject` (un objeto).
 *   Salidas: `z.object`.
 * - Sin `.transform`, `.pipe` ni `z.coerce`: tipo de entrada = tipo de salida.
 * - Solo tipos compatibles con *structured clone* y `contextBridge` (sin `Date`,
 *   `Map`, `Set`, clases ni funciones; fechas en ISO 8601; `null` para "sin valor").
 * - Los esquemas del dominio viven en `src/shared/domain/` y se importan aquí.
 */

export interface ChannelSpec {
  readonly input: z.ZodType
  readonly output: z.ZodType
  /** Errores de dominio que puede devolver el canal (además de `INVALID_INPUT` e `INTERNAL`). */
  readonly errors: readonly IpcErrorCode[]
}

export interface EventSpec {
  readonly payload: z.ZodType
}

/** Errores de las peticiones a la IA desde la ficha (pasarela de la ADR 0006 y SONA-38). */
const AI_GENERATION_ERRORS = [
  'NOT_FOUND',
  'NO_API_KEY',
  'INVALID_API_KEY',
  'ENCRYPTION_UNAVAILABLE',
  'BUDGET_EXCEEDED',
  'CONFIRMATION_REQUIRED',
  'CREDIT_EXHAUSTED',
  'PROVIDER_LIMIT',
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED',
  'AI_SONG_UNKNOWN',
  'AI_NO_SOURCES',
  'AI_RESPONSE_UNUSABLE',
  'AI_NOT_APPLICABLE'
] as const satisfies readonly IpcErrorCode[]

export const ipcContract = {
  'app:getVersion': { input: z.void(), output: z.string(), errors: [] },
  // ADR 0012 D4. `setSettings` solo cambia los campos que recibe y devuelve los ajustes completos.
  'i18n:getSettings': { input: z.void(), output: I18nSettingsSchema, errors: [] },
  'i18n:setSettings': { input: I18nSettingsPatchSchema, output: I18nSettingsSchema, errors: [] },
  // ADR 0014 D6. Mismo patrón que `i18n`: `setSettings` recibe solo los campos que cambian.
  'appearance:getSettings': { input: z.void(), output: AppearanceSettingsSchema, errors: [] },
  'appearance:setSettings': {
    input: AppearanceSettingsPatchSchema,
    output: AppearanceSettingsSchema,
    errors: []
  },
  // Clave de la API de Claude (SONA-29, H-070). Ninguno devuelve la clave: solo su estado.
  'ai:getKeyStatus': { input: z.void(), output: AiKeyStatusSchema, errors: [] },
  'ai:setKey': {
    input: SetAiKeyInputSchema,
    output: AiKeyStatusSchema,
    errors: ['ENCRYPTION_UNAVAILABLE']
  },
  // Solo borra la guardada: en desarrollo, la del entorno sigue valiendo.
  'ai:deleteKey': { input: z.void(), output: AiKeyStatusSchema, errors: [] },
  // Prueba la clave vigente (`{}`) o la recibida sin guardarla (`{ apiKey }`).
  // Pide la lista de modelos: no gasta tokens. Bien → `null`.
  'ai:testKey': {
    input: TestAiKeyInputSchema,
    output: z.null(),
    errors: [
      'NO_API_KEY',
      'INVALID_API_KEY',
      'CREDIT_EXHAUSTED',
      'ENCRYPTION_UNAVAILABLE',
      'NETWORK_ERROR',
      'SERVICE_UNAVAILABLE',
      'RATE_LIMITED'
    ]
  },
  // Gasto de IA (SONA-31, H-073; ADR 0006 D10). Cantidades en USD con su
  // equivalente en EUR calculado en main. Pueden consultar el tipo del BCE
  // (como mucho una vez al día); sin conexión usan el último guardado.
  'ai:getSpend': { input: z.void(), output: AiSpendSchema, errors: [] },
  'ai:getSettings': { input: z.void(), output: AiSpendSettingsSchema, errors: [] },
  // Solo cambia los campos que recibe (`null` borra los opcionales) y devuelve
  // los ajustes completos. Emite `ai:spendChanged`.
  'ai:setSettings': {
    input: AiSpendSettingsPatchSchema,
    output: AiSpendSettingsSchema,
    errors: []
  },
  // Estimación previa de una acción, para el aviso de acción cara (CA3).
  'ai:estimate': { input: AiEstimateInputSchema, output: AiCostEstimateSchema, errors: [] },
  // Canciones (SONA-24). Crear devuelve la ficha mínima, para abrirla sin otra petición.
  'songs:createCover': { input: CreateCoverInputSchema, output: SongSummarySchema, errors: [] },
  'songs:createOriginal': {
    input: CreateOriginalInputSchema,
    output: SongSummarySchema,
    errors: []
  },
  // Librería (SONA-25, H-010): todas las canciones con sus arreglos, ya ordenadas (CA4).
  'songs:list': { input: z.void(), output: LibrarySchema, errors: [] },
  // Buscar la canción en MusicBrainz (SONA-28, H-020 CA1). Respeta 1 petición/s
  // y usa la caché local; cada resultado dice si ya está en la librería (CA3).
  // Sin resultados → `{ recordings: [] }` (CA4).
  'songs:searchRecordings': {
    input: SearchRecordingsInputSchema,
    output: RecordingSearchResultsSchema,
    errors: ['NETWORK_ERROR', 'SERVICE_UNAVAILABLE', 'RATE_LIMITED']
  },
  // Crear el cover desde la grabación elegida (CA2). Si ya hay una canción con
  // ese MBID, no se crea otra: `SONG_ALREADY_EXISTS` con su `songId` (CA3).
  'songs:createCoverFromRecording': {
    input: CreateCoverFromRecordingInputSchema,
    output: SongSummarySchema,
    errors: ['SONG_ALREADY_EXISTS']
  },
  // Ficha de canción (SONA-35, H-030 y H-031). Solo lee la BD: funciona sin
  // conexión. Cada dato trae todos sus valores con su procedencia; si hay una
  // consulta en marcha, `sourceFetch.status` es `fetching`.
  'songs:getSheet': { input: SongIdInputSchema, output: SongSheetSchema, errors: ['NOT_FOUND'] },
  // Consulta las fuentes de un cover (GetSongBPM, LRCLIB, Wikipedia) y guarda
  // cada valor en cuanto llega, avisando con `songs:sheetChanged`. Una fuente
  // que falla (sin red, sin clave…) va en `sourceFetch.failures`, no es un
  // error del canal. Una sola consulta por canción a la vez. En una
  // composición no consulta nada y devuelve la ficha. Devuelve la ficha final.
  'songs:fetchSheetFacts': {
    input: SongIdInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Elegir otro valor de un dato (H-031 CA2). Devuelve la ficha y, si ha
  // cambiado, emite `songs:sheetChanged`. NOT_FOUND si el valor no es de esa canción.
  'songs:selectFieldValue': {
    input: SelectFieldValueInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Corregir la ficha (SONA-36, H-032). Todos devuelven la ficha completa y, si
  // ha cambiado algo, emiten `songs:sheetChanged` y cambian `song.updatedAt`.
  // Si no cambia nada (mismo valor, ya verificado…), no emiten.
  //
  // Editar un dato (CA1-CA2): guarda el valor de la autora («Editado por mí»,
  // uno por dato: si ya hay uno, se sustituye) y lo elige. Los de las fuentes y
  // la IA quedan como alternativas y volver a consultar no lo cambia.
  'songs:editFieldValue': {
    input: EditFieldValueInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Quitar la edición de la autora de un dato: borra su valor y la elección
  // automática vuelve a elegir entre los que quedan (o el dato queda vacío).
  'songs:removeFieldEdit': {
    input: RemoveFieldEditInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Marcar o desmarcar un valor como verificado sin cambiarlo (CA3). No lo
  // elige: recalcula la elección automática (lo verificado va antes que las
  // fuentes) salvo que la autora haya elegido otro. Un valor de la autora no se
  // verifica: INVALID_INPUT en `valueId`. NOT_FOUND si el valor no es de esa canción.
  'songs:setFieldValueVerified': {
    input: SetFieldValueVerifiedInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Corregir la cabecera (CA1): título, artista, álbum y año. Sin artista en un
  // cover, o con artista en una composición: INVALID_INPUT en `artist`.
  'songs:updateHeader': {
    input: UpdateSongHeaderInputSchema,
    output: SongSheetSchema,
    errors: ['NOT_FOUND']
  },
  // Borrar una canción con su ficha y sus arreglos (SONA-50). No se puede
  // deshacer: la confirmación la pide la interfaz. El gasto de IA se conserva,
  // sin canción. No emite eventos. Bien → `null`.
  'songs:delete': { input: SongIdInputSchema, output: z.null(), errors: ['NOT_FOUND'] },
  // IA en la ficha (SONA-38). Solo en covers. Pueden tardar minutos: mientras,
  // `aiGenerations` de la ficha lo dice y se avisa con `songs:sheetChanged` al
  // empezar y al acabar (bien o mal). Una segunda petición igual en ese tiempo no
  // gasta otra vez: recibe el mismo resultado. Lo nuevo sustituye al valor
  // anterior de la IA salvo que esté verificado o elegido por la autora; nunca
  // toca lo editado por ella ni lo de las fuentes. Si fallan, no guardan nada.
  //
  // Acordes por secciones (H-033), con lo que el modelo sabe (sin búsqueda web).
  'songs:generateChords': {
    input: GenerateWithAiInputSchema,
    output: SongSheetSchema,
    errors: AI_GENERATION_ERRORS
  },
  // «De qué trata», «Cómo se compuso» y «Curiosidades» con búsqueda web (H-035).
  // Acción cara. Un texto sin ninguna fuente comprobada no se guarda (puede
  // faltar alguno de los tres); si no se salva ninguno, AI_NO_SOURCES.
  'songs:generateContext': {
    input: GenerateWithAiInputSchema,
    output: SongSheetSchema,
    errors: AI_GENERATION_ERRORS
  },
  // Rellenar un cover introducido a mano (H-022 CA2): tonalidad, tempo, compás,
  // acordes y contexto en una sola llamada. Acción cara. Guarda lo que sea válido.
  // En un cover de MusicBrainz (`song.mbid`), AI_NOT_APPLICABLE.
  'songs:fillWithAi': {
    input: GenerateWithAiInputSchema,
    output: SongSheetSchema,
    errors: AI_GENERATION_ERRORS
  },
  // Tonalidad, tempo y compás que no tienen las fuentes, con búsqueda web
  // (SONA-52). Acción cara. Solo pide los que no tienen ningún valor. Si no falta
  // ninguno o el cover se introdujo a mano (eso es `fillWithAi`), AI_NOT_APPLICABLE;
  // si no encuentra ninguno, AI_SONG_UNKNOWN.
  'songs:findFactsWithAi': {
    input: GenerateWithAiInputSchema,
    output: SongSheetSchema,
    errors: AI_GENERATION_ERRORS
  },
  // Coste de IA de la ficha (ADR 0006 D5 y D10). Cambia con `ai:spendChanged`.
  'songs:getAiCost': { input: SongIdInputSchema, output: SongAiCostSchema, errors: [] },
  // Arreglos (SONA-27, H-025). No emiten eventos: quien los llama vuelve a pedir
  // la ficha y la librería, que son las que los listan.
  //
  // El arreglo con su partitura, para abrirlo (SONA-60).
  'arrangements:get': {
    input: ArrangementIdInputSchema,
    output: OpenArrangementSchema,
    errors: ['NOT_FOUND', 'SCORE_NEWER_VERSION', 'SCORE_UNREADABLE']
  },
  // Guardado automático (SONA-61). CONFLICT si `baseRevision` no es la guardada.
  'arrangements:saveDocument': {
    input: SaveDocumentInputSchema,
    output: SavedDocumentSchema,
    errors: ['NOT_FOUND', 'CONFLICT']
  },
  // Crea una partitura vacía con esos datos. NOT_FOUND si la canción no existe.
  'arrangements:create': {
    input: CreateArrangementInputSchema,
    output: LibraryArrangementSchema,
    errors: ['NOT_FOUND']
  },
  'arrangements:rename': {
    input: NamedArrangementInputSchema,
    output: LibraryArrangementSchema,
    errors: ['NOT_FOUND']
  },
  // Copia la partitura con sus borradores y tomas. `name` es el de la copia.
  'arrangements:duplicate': {
    input: NamedArrangementInputSchema,
    output: LibraryArrangementSchema,
    errors: ['NOT_FOUND']
  },
  // Borra el arreglo y sus tomas, no la canción. No se puede deshacer: la
  // confirmación la pide la interfaz.
  'arrangements:delete': {
    input: ArrangementIdInputSchema,
    output: z.null(),
    errors: ['NOT_FOUND']
  },
  // Copias de seguridad (SONA-41, ADR 0017 D5). Los tres tipos juntos, más reciente primero.
  'backups:list': { input: z.void(), output: BackupListSchema, errors: ['FILE_ACCESS_DENIED'] },
  // Valida la copia, deja el marcador y reinicia Sona justo después de responder;
  // la sustitución se hace en el siguiente arranque (ADR 0017 D3).
  'backups:restore': {
    input: RestoreBackupInputSchema,
    output: RestoreBackupResultSchema,
    errors: [
      'NOT_FOUND',
      'BACKUP_INVALID',
      'BACKUP_NEWER_VERSION',
      'DISK_FULL',
      'FILE_ACCESS_DENIED',
      'RESTORE_ALREADY_PENDING'
    ]
  },
  // Abre solo `userData/backups` en el Explorador (la crea si no existe).
  'backups:openFolder': { input: z.void(), output: z.null(), errors: ['OPEN_FOLDER_FAILED'] },
  // Piano preferido (SONA-48). `null` = ninguno guardado (o lo guardado no es
  // válido). `setPreferredInput({ input: null })` lo borra; devuelve lo guardado.
  'midi:getPreferredInput': { input: z.void(), output: PreferredMidiInputResultSchema, errors: [] },
  'midi:setPreferredInput': {
    input: SetPreferredMidiInputSchema,
    output: PreferredMidiInputResultSchema,
    errors: []
  },
  'workspace:getSettings': { input: z.void(), output: WorkspaceSettingsSchema, errors: [] },
  'workspace:setSettings': {
    input: WorkspaceSettingsPatchSchema,
    output: WorkspaceSettingsSchema,
    errors: []
  }
} as const satisfies Record<IpcChannel, ChannelSpec>

export const ipcEvents = {
  // Se emite tras cada cambio guardado, con los ajustes completos.
  'appearance:settingsChanged': { payload: AppearanceSettingsSchema },
  // Gasto completo tras cada llamada a Claude o cambio de los ajustes del gasto.
  'ai:spendChanged': { payload: AiSpendSchema },
  // Ficha completa tras cada cambio (SONA-35), también los de la autora (SONA-36).
  'songs:sheetChanged': { payload: SongSheetSchema }
} as const satisfies Record<IpcEvent, EventSpec>
