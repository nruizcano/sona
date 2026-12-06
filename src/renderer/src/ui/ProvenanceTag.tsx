import { clsx } from 'clsx'
import { BookOpen, Pencil, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'

export type ProvenanceTagProps =
  | { kind: 'ai' | 'user'; source?: never; className?: string }
  /** `source`: nombre de la fuente (dato, no se traduce: MusicBrainz, LRCLIB…). */
  | { kind: 'source'; source: string; className?: string }

const KIND = {
  ai: { icon: Sparkles, classes: 'border-provenance-ai text-provenance-ai' },
  user: { icon: Pencil, classes: 'border-provenance-user text-provenance-user' },
  source: { icon: BookOpen, classes: 'border-provenance-source text-provenance-source' }
} as const

/**
 * Etiqueta de procedencia de un dato (ADR 0014 D2): contorneada, con icono y
 * texto en el color del token y sin fondo (propuesta-colores.md §5). El texto
 * lo dice todo; el color solo refuerza.
 */
export function ProvenanceTag({ kind, source, className }: ProvenanceTagProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  const { icon, classes } = KIND[kind]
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
      ) : (
        t(`provenance.${kind}`)
      )}
    </span>
  )
}
