import { clsx } from 'clsx'
import { BadgeCheck, BookOpen, Pencil, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'

export type ProvenanceTagProps =
  | { kind: 'user'; source?: never; verified?: never; className?: string }
  /**
   * `verified`: la autora lo ha marcado como verificado. Cambia el texto a
   * "IA, verificado" (una sola etiqueta en lugar de "IA, por verificar"), en
   * verde y con el icono de verificado (SONA-51).
   */
  | { kind: 'ai'; source?: never; verified?: boolean; className?: string }
  /** `source`: nombre de la fuente (dato, no se traduce: MusicBrainz, LRCLIB…). */
  | { kind: 'source'; source: string; verified?: never; className?: string }

const KIND = {
  ai: { icon: Sparkles, classes: 'border-provenance-ai text-provenance-ai' },
  user: { icon: Pencil, classes: 'border-provenance-user text-provenance-user' },
  source: { icon: BookOpen, classes: 'border-provenance-source text-provenance-source' }
} as const

const VERIFIED = { icon: BadgeCheck, classes: 'border-success text-success' } as const

/**
 * Etiqueta de procedencia de un dato (ADR 0014 D2): contorneada, con icono y
 * texto en el color del token y sin fondo (propuesta-colores.md §5). El texto
 * lo dice todo; el color solo refuerza.
 */
export function ProvenanceTag({
  kind,
  source,
  verified = false,
  className
}: ProvenanceTagProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  const { icon, classes } = verified ? VERIFIED : KIND[kind]
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full border-thin px-2 text-sm font-strong',
        classes,
        className
      )}
    >
      <Icon icon={icon} size="inline" />
      {kind === 'source' ? (
        <>
          <span className="sr-only">{t('provenance.source')} </span>
          {source}
        </>
      ) : kind === 'ai' && verified ? (
        t('provenance.aiVerified')
      ) : (
        t(`provenance.${kind}`)
      )}
    </span>
  )
}
