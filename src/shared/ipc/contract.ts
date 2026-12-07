import * as z from 'zod'
import { AiKeyStatusSchema, SetAiKeyInputSchema, TestAiKeyInputSchema } from '../ai/apiKey'
import { LibrarySchema } from '../domain/library'
import {
  CreateCoverInputSchema,
  CreateOriginalInputSchema,
  SongIdInputSchema,
  SongSummarySchema
} from '../domain/song'
import { I18nSettingsPatchSchema, I18nSettingsSchema } from '../i18n/schema'
import { AppearanceSettingsPatchSchema, AppearanceSettingsSchema } from '../ui/appearance'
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
  // Canciones (SONA-24). Crear devuelve la ficha mínima, para abrirla sin otra petición.
  'songs:createCover': { input: CreateCoverInputSchema, output: SongSummarySchema, errors: [] },
  'songs:createOriginal': {
    input: CreateOriginalInputSchema,
    output: SongSummarySchema,
    errors: []
  },
  'songs:get': { input: SongIdInputSchema, output: SongSummarySchema, errors: ['NOT_FOUND'] },
  // Librería (SONA-25, H-010): todas las canciones con sus arreglos, ya ordenadas (CA4).
  'songs:list': { input: z.void(), output: LibrarySchema, errors: [] }
} as const satisfies Record<IpcChannel, ChannelSpec>

export const ipcEvents = {
  // Se emite tras cada cambio guardado, con los ajustes completos.
  'appearance:settingsChanged': { payload: AppearanceSettingsSchema }
} as const satisfies Record<IpcEvent, EventSpec>
