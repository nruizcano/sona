import * as z from 'zod'

/**
 * Ajustes del espacio de trabajo (P4, SONA-67 y SONA-68). `main` los guarda en `settings`.
 *
 * | Clave (`settings`)        | Campo           | Valores                       | Por defecto |
 * |---------------------------|-----------------|-------------------------------|-------------|
 * | `workspace.waterfallMode` | `waterfallMode` | `simple` \| `magic` \| `none` | `simple`    |
 * | `workspace.noteSound`     | `noteSound`     | `true` \| `false`             | `true`      |
 */

/**
 * Cascada elegida (ADR 0014 D13). `magic` añade halos, humo y chispas a lo que se
 * toca (SONA-81); `none` deja solo el teclado iluminado.
 */
export const WATERFALL_MODES = ['simple', 'magic', 'none'] as const
export type WaterfallMode = (typeof WATERFALL_MODES)[number]

export const WorkspaceSettingsSchema = z.object({
  waterfallMode: z.enum(WATERFALL_MODES),
  /** En Editar, una nota suena al elegirla (H-048 CA6). */
  noteSound: z.boolean()
})
export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>

export const WorkspaceSettingsPatchSchema = z.strictObject({
  waterfallMode: z.enum(WATERFALL_MODES).optional(),
  noteSound: z.boolean().optional()
})

export const DEFAULT_WORKSPACE_SETTINGS: Readonly<WorkspaceSettings> = Object.freeze({
  waterfallMode: 'simple',
  noteSound: true
})
