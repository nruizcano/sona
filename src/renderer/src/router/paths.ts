import { generatePath } from 'react-router'

/**
 * Secciones de Ajustes (ADR 0015 D3), en el orden de la lista de secciones.
 * En M2 se añaden `metronome` y `export`; en F2, `audio`. El orden y los
 * nombres definitivos los cierra `producto`.
 */
export const SETTINGS_SECTIONS = [
  'piano',
  'ai',
  'appearance',
  'language',
  // Copias de seguridad (SONA-41, ADR 0017 D6): antes de "Acerca de".
  'backups',
  'about'
] as const

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]

export const DEFAULT_SETTINGS_SECTION: SettingsSection = 'piano'

export function isSettingsSection(value: string | undefined): value is SettingsSection {
  return (SETTINGS_SECTIONS as readonly (string | undefined)[]).includes(value)
}

/** Patrones de las rutas (tras `#`). Solo los usan `routes.tsx` y `paths`. */
export const ROUTE_PATTERNS = {
  home: '/',
  library: '/library',
  newSong: '/new',
  song: '/library/songs/:songId',
  arrangement: '/library/arrangements/:arrangementId',
  settingsRoot: '/settings',
  settings: '/settings/:section',
  uiCatalog: '/ui-catalog',
  scoreSample: '/ui-catalog/score'
} as const

/**
 * Ayudas tipadas para construir rutas (ADR 0015 D3): ninguna pantalla escribe
 * cadenas de ruta sueltas. `song` y `arrangement` ya están aquí aunque sus
 * pantallas (P3, P4) lleguen con sus tickets.
 */
export const paths = {
  /** Inicio (SONA-55): lo que se ve al abrir la app. */
  home: (): string => ROUTE_PATTERNS.home,
  library: (): string => ROUTE_PATTERNS.library,
  newSong: (): string => ROUTE_PATTERNS.newSong,
  song: (songId: string): string => generatePath(ROUTE_PATTERNS.song, { songId }),
  arrangement: (arrangementId: string): string =>
    generatePath(ROUTE_PATTERNS.arrangement, { arrangementId }),
  /**
   * Sin sección, `/settings`: redirige a la sección por defecto, y como
   * prefijo marca la entrada "Ajustes" de la barra en todas las secciones.
   */
  settings: (section?: SettingsSection): string =>
    section ? generatePath(ROUTE_PATTERNS.settings, { section }) : ROUTE_PATTERNS.settingsRoot,
  /** Página de muestra (ADR 0014 D7): la ruta solo existe en desarrollo. */
  uiCatalog: (): string => ROUTE_PATTERNS.uiCatalog,
  /** Prueba de la partitura con VexFlow (SONA-12): también solo en desarrollo. */
  scoreSample: (): string => ROUTE_PATTERNS.scoreSample
} as const
