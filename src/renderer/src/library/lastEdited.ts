import type { Formatters } from '../i18n/format'

/** Hasta este margen la fecha se dice en relativo ("ayer"); después, fecha corta. */
const RELATIVE_LIMIT_MS = 7 * 24 * 3600 * 1000

/**
 * Última edición de una canción o un arreglo (H-010 CA2 y CA4), con `Intl` en
 * el idioma de la interfaz: en relativo si es de la última semana ("hace 3
 * horas", "ayer") y, si no, la fecha media ("4 dic 2026"). Una fecha futura
 * (reloj del sistema cambiado) se dice como "ahora".
 */
export function formatLastEdited(iso: string, fmt: Formatters, now: Date = new Date()): string {
  const elapsed = now.getTime() - Date.parse(iso)
  if (elapsed <= 0) return fmt.relative(now.toISOString(), now)
  if (elapsed < RELATIVE_LIMIT_MS) return fmt.relative(iso, now)
  return fmt.date(iso)
}
