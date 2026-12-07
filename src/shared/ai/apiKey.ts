import * as z from 'zod'

/**
 * Clave de la API de Claude en Ajustes › IA (H-070, SONA-29; ADR 0001 D6).
 * Contrato compartido entre `main` (almacén cifrado con `safeStorage` y prueba
 * de la clave) y el renderer (pantalla P7).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * La clave solo viaja **del renderer a `main`** (al guardarla o probarla antes
 * de guardar). `main` nunca la devuelve, ni completa ni enmascarada: solo el
 * estado (`AiKeyStatus`).
 */

/** Longitud máxima admitida (igual que `MAX_SECRET_LENGTH` del almacén de `main`). */
export const AI_API_KEY_MAX_LENGTH = 1024

/** Caracteres de control (C0, DEL y C1), saltos de línea y tabuladores incluidos. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/

/**
 * Clave tal como la escribe o pega la usuaria. Se admiten espacios al principio
 * y al final (`main` los quita al guardar), pero no vacía, ni de más de
 * `AI_API_KEY_MAX_LENGTH` caracteres, ni con caracteres de control. No se
 * comprueba el prefijo (`sk-ant-…`): el formato lo decide Anthropic y puede
 * cambiar; la prueba (`ai:testKey`) es la que dice si vale.
 *
 * Sin transformaciones (ADR 0008 D3): solo `refine`. Los `issues` de zod no
 * incluyen el valor recibido.
 */
export const AiApiKeySchema = z
  .string()
  .refine((value) => value.trim() !== '', { message: 'La clave está vacía' })
  .refine((value) => value.trim().length <= AI_API_KEY_MAX_LENGTH, {
    message: 'La clave es demasiado larga'
  })
  .refine((value) => !CONTROL_CHARS.test(value.trim()), {
    message: 'La clave tiene caracteres no admitidos'
  })

/**
 * De dónde sale la clave vigente:
 * - `stored`: guardada en Ajustes (cifrada con `safeStorage`).
 * - `environment`: variable `SONA_ANTHROPIC_API_KEY`, solo en desarrollo (sin empaquetar).
 *
 * La de Claude nunca va incluida en el build (ADR 0006, ADR 0016 D2): no hay `bundled`.
 */
export const AI_KEY_SOURCES = ['stored', 'environment'] as const
export type AiKeySource = (typeof AI_KEY_SOURCES)[number]

/** Estado de la clave (`ai:getKeyStatus`, `ai:setKey`, `ai:deleteKey`). Nunca lleva la clave. */
export const AiKeyStatusSchema = z
  .object({
    /** Hay una clave que Sona usaría. Sin clave, las funciones de IA se muestran desactivadas (CA3). */
    configured: z.boolean(),
    /** `null` si no hay clave. */
    source: z.enum(AI_KEY_SOURCES).nullable()
  })
  .refine((status) => status.configured === (status.source !== null), {
    message: 'configured y source no coinciden'
  })

export type AiKeyStatus = z.infer<typeof AiKeyStatusSchema>

/** Entrada de `ai:setKey`: cifra y guarda la clave (sustituye a la anterior). */
export const SetAiKeyInputSchema = z.strictObject({ apiKey: AiApiKeySchema })
export type SetAiKeyInput = z.infer<typeof SetAiKeyInputSchema>

/**
 * Entrada de `ai:testKey`:
 * - `{}`: prueba la clave vigente (guardada o, en desarrollo, la del entorno).
 * - `{ apiKey }`: prueba esa clave **sin guardarla** (para probar antes de guardar).
 */
export const TestAiKeyInputSchema = z.strictObject({ apiKey: AiApiKeySchema.optional() })
export type TestAiKeyInput = z.infer<typeof TestAiKeyInputSchema>
