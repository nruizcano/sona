import * as z from 'zod'

/**
 * Ajustes de "Apariencia y accesibilidad" (ADR 0014 D5 y D6). Contrato
 * compartido entre `main` (persistencia, `nativeTheme`, fondo de la ventana) y
 * el renderer (`applyAppearance`, que pone los `data-*` en `<html>`).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * | Clave (`settings`) | Campo         | Valores                                   | Por defecto |
 * |--------------------|---------------|-------------------------------------------|-------------|
 * | `ui.theme`         | `theme`       | `system` \| `light` \| `dark`             | `system`    |
 * | `ui.contrast`      | `contrast`    | `system` \| `high` \| `standard`          | `system`    |
 * | `ui.textSize`      | `textSize`    | `100` \| `125` \| `150` \| `175` \| `200` | `100`       |
 * | `ui.textWeight`    | `textWeight`  | `normal` \| `bold`                        | `normal`    |
 * | `ui.font`          | `font`        | `segoe` \| `atkinson` \| `lexend`         | `segoe`     |
 * | `ui.controlSize`   | `controlSize` | `compact` \| `normal` \| `large`          | `normal`    |
 * | `ui.motion`        | `motion`      | `system` \| `reduce` \| `normal`          | `system`    |
 * | `ui.textSpacing`   | `textSpacing` | `normal` \| `wide`                        | `normal`    |
 *
 * Todos los valores son **texto**, también `textSize` (`'150'`): así coinciden
 * con lo que se guarda en `settings`, con el atributo `data-text-size="150"` y
 * con el `value` de un `<select>`.
 */

export const THEMES = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof THEMES)[number]

export const CONTRASTS = ['system', 'high', 'standard'] as const
export type ContrastPreference = (typeof CONTRASTS)[number]

/** Tamaño del texto en % (100 a 200). */
export const TEXT_SIZES = ['100', '125', '150', '175', '200'] as const
export type TextSize = (typeof TEXT_SIZES)[number]

export const TEXT_WEIGHTS = ['normal', 'bold'] as const
export type TextWeight = (typeof TEXT_WEIGHTS)[number]

/** Segoe UI (por defecto), Atkinson Hyperlegible Next y Lexend. */
export const FONTS = ['segoe', 'atkinson', 'lexend'] as const
export type FontChoice = (typeof FONTS)[number]

export const CONTROL_SIZES = ['compact', 'normal', 'large'] as const
export type ControlSize = (typeof CONTROL_SIZES)[number]

export const MOTIONS = ['system', 'reduce', 'normal'] as const
export type MotionPreference = (typeof MOTIONS)[number]

/**
 * Espaciado del texto (SONA-44, ADR 0014 "Trabajo futuro: espaciado del
 * texto"). `wide` aplica los valores de WCAG 1.4.12: interlineado 1,5, espacio
 * tras párrafo 2, entre letras 0,12 y entre palabras 0,16 (veces la fuente).
 */
export const TEXT_SPACINGS = ['normal', 'wide'] as const
export type TextSpacing = (typeof TEXT_SPACINGS)[number]

/** Ajustes de apariencia tal como los devuelve `main` (`appearance:getSettings`). */
export const AppearanceSettingsSchema = z.object({
  theme: z.enum(THEMES),
  contrast: z.enum(CONTRASTS),
  textSize: z.enum(TEXT_SIZES),
  textWeight: z.enum(TEXT_WEIGHTS),
  font: z.enum(FONTS),
  controlSize: z.enum(CONTROL_SIZES),
  motion: z.enum(MOTIONS),
  textSpacing: z.enum(TEXT_SPACINGS)
})

export type Appearance = z.infer<typeof AppearanceSettingsSchema>

/** Cambios de los ajustes de apariencia (`appearance:setSettings`): solo los campos que cambian. */
export const AppearanceSettingsPatchSchema = z.strictObject({
  theme: z.enum(THEMES).optional(),
  contrast: z.enum(CONTRASTS).optional(),
  textSize: z.enum(TEXT_SIZES).optional(),
  textWeight: z.enum(TEXT_WEIGHTS).optional(),
  font: z.enum(FONTS).optional(),
  controlSize: z.enum(CONTROL_SIZES).optional(),
  motion: z.enum(MOTIONS).optional(),
  textSpacing: z.enum(TEXT_SPACINGS).optional()
})

export type AppearancePatch = z.infer<typeof AppearanceSettingsPatchSchema>

/** Valores por defecto (ADR 0014 D6). También se usan si la lectura falla. */
export const DEFAULT_APPEARANCE: Readonly<Appearance> = Object.freeze({
  theme: 'system',
  contrast: 'system',
  textSize: '100',
  textWeight: 'normal',
  font: 'segoe',
  controlSize: 'normal',
  motion: 'system',
  textSpacing: 'normal'
})

/** Tema ya resuelto (sin `system`). */
export type EffectiveTheme = 'light' | 'dark'

/** Contraste ya resuelto (sin `system`). */
export type EffectiveContrast = 'standard' | 'high'

/**
 * Fondo de la ventana por contraste y tema efectivos (ADR 0014 D5): el
 * `--sona-color-bg` de cada juego de `tokens.css` ("Colores por rol" en
 * `docs/producto/estilo-visual.md`). `main` lo usa en
 * `BrowserWindow({ backgroundColor })` y en `setBackgroundColor` para que no
 * haya destello al arrancar ni al cambiar de tema. Un test debe comprobar que
 * coincide con `tokens.css`.
 */
export const WINDOW_BACKGROUND = Object.freeze({
  standard: Object.freeze({ light: '#F5F5F5', dark: '#0A0A0A' }),
  high: Object.freeze({ light: '#FFFFFF', dark: '#000000' })
} as const satisfies Record<EffectiveContrast, Record<EffectiveTheme, string>>)

/** Color de fondo de la ventana para un tema y un contraste efectivos. */
export function windowBackground(theme: EffectiveTheme, contrast: EffectiveContrast): string {
  return WINDOW_BACKGROUND[contrast][theme]
}
