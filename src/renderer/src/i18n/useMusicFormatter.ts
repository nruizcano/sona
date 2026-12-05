import { useMemo } from 'react'
import { createMusicFormatter, type MusicFormatter } from '@shared/music/format'
import { useI18nSettings } from './settingsContext'
import { useLocale } from './useLocale'

/**
 * Formateador musical del idioma efectivo y las preferencias de nombres de
 * notas y cifrado (ADR 0012 D8). Cambia al cambiar cualquiera de los tres.
 */
export function useMusicFormatter(): MusicFormatter {
  const locale = useLocale()
  const { noteNaming, chordNaming } = useI18nSettings().settings
  return useMemo(
    () => createMusicFormatter({ locale, noteNaming, chordNaming }),
    [locale, noteNaming, chordNaming]
  )
}
