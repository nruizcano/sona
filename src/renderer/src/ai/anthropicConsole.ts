/**
 * Páginas de la consola de Anthropic (Claude Console) que enlaza la interfaz.
 * Se abren en el navegador del sistema con `ExternalLink` (solo `https:`).
 * Comprobadas el 2026-12-07; la consola vive ahora en `platform.claude.com`.
 */
export const ANTHROPIC_CONSOLE_URLS = {
  /** Crear o ver las claves de la API (Settings › API keys). */
  apiKeys: 'https://platform.claude.com/settings/keys',
  /** Saldo y recarga de créditos (Settings › Billing). */
  billing: 'https://platform.claude.com/settings/billing'
} as const satisfies Record<string, `https://${string}`>
