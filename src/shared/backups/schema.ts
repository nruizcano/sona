import * as z from 'zod'

/**
 * Copias de seguridad de la BD en Ajustes (ADR 0017 D5). Contrato compartido
 * entre `main` (`src/main/db/backupCatalog.ts`, handlers `backups:*`) y el
 * renderer (sección «Copias de seguridad» de Ajustes, ADR 0017 D6).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * El renderer nunca envía ni recibe rutas: cada copia tiene un `id` opaco
 * (`'<kind>/<fileName>'`) que `main` resuelve comparándolo por igualdad con la
 * lista que acaba de leer (ADR 0017 D4).
 */

/**
 * Tipo de copia (lo da la carpeta):
 * - `periodic`: semanal, al abrir Sona (`backups/periodic/`).
 * - `migration`: antes de actualizar la BD (`backups/`).
 * - `previous`: guardada aparte, nunca se borra sola (`backups/previous/`).
 */
export const BACKUP_KINDS = ['periodic', 'migration', 'previous'] as const
export const BackupKindSchema = z.enum(BACKUP_KINDS)
export type BackupKind = z.infer<typeof BackupKindSchema>

/** Longitud máxima del `id` que acepta `backups:restore`. */
export const BACKUP_ID_MAX_LENGTH = 200

export const BackupEntrySchema = z.object({
  /** Opaco: `'<kind>/<fileName>'`. No interpretarlo en el renderer. */
  id: z.string().min(1).max(BACKUP_ID_MAX_LENGTH),
  kind: BackupKindSchema,
  /** UTC, del nombre del fichero (ISO 8601). */
  createdAt: z.iso.datetime(),
  /** Versión de Sona que la hizo. */
  appVersion: z.string().min(1),
  /** tag de la última migración aplicada (dato técnico: no se muestra). */
  schemaTag: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  /** `false` si el tag no es de esta versión de Sona (esquema más nuevo o desconocido). */
  restorable: z.boolean()
})
export type BackupEntry = z.infer<typeof BackupEntrySchema>

export const BackupListSchema = z.object({
  /** De la más reciente a la más antigua, los tres tipos juntos. */
  backups: z.array(BackupEntrySchema)
})
export type BackupList = z.infer<typeof BackupListSchema>

export const RestoreBackupInputSchema = z.strictObject({
  id: z.string().min(1).max(BACKUP_ID_MAX_LENGTH)
})
export type RestoreBackupInput = z.infer<typeof RestoreBackupInputSchema>

/** `main` reinicia Sona justo después de responder. */
export const RestoreBackupResultSchema = z.object({ restarting: z.literal(true) })
export type RestoreBackupResult = z.infer<typeof RestoreBackupResultSchema>
