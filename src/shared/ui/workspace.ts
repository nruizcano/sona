import * as z from 'zod'

/**
 * Ajustes del espacio de trabajo (P4, SONA-67). `main` los guarda en `settings`.
 *
 * | Clave (`settings`)        | Campo           | Valores            | Por defecto |
 * |---------------------------|-----------------|--------------------|-------------|
 * | `workspace.waterfallMode` | `waterfallMode` | `simple` \| `none` | `simple`    |
 */

/** Cascada elegida (ADR 0014 D13): `none` deja solo el teclado iluminado. */
export const WATERFALL_MODES = ['simple', 'none'] as const
export type WaterfallMode = (typeof WATERFALL_MODES)[number]

export const WorkspaceSettingsSchema = z.object({ waterfallMode: z.enum(WATERFALL_MODES) })
export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>

export const WorkspaceSettingsPatchSchema = z.strictObject({
  waterfallMode: z.enum(WATERFALL_MODES).optional()
})

export const DEFAULT_WORKSPACE_SETTINGS: Readonly<WorkspaceSettings> = Object.freeze({
  waterfallMode: 'simple'
})
