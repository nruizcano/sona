import { useTranslation } from 'react-i18next'
import type { MusicalFactField } from '@shared/domain/songSheet'
import { useFormatters } from '../i18n/format'

/** Nombra varios datos musicales en una frase: "la tonalidad, el tempo y el compás". */
export function useMusicalFactList(): (fields: readonly MusicalFactField[]) => string {
  const { t } = useTranslation('song')
  const fmt = useFormatters()
  return (fields) => fmt.list(fields.map((field) => t(`ai.factNames.${field}`)))
}
