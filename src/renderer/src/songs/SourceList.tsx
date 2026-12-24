import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import type { Citation } from '@shared/domain/songSheet'
import { ExternalLink } from '../ui/ExternalLink'
import { httpsUrl, readableTitle } from './sheetState'

/** Enlace a una fuente: su título y su web ("Yesterday (en.wikipedia.org)"). */
function CitationLink({ citation }: { citation: Citation }): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const href = httpsUrl(citation.url)
  if (!href) return null
  const site = new URL(href).host.replace(/^www\./, '')
  // Si el título es la propia dirección, basta con la web.
  const title = citation.title.trim()
  return (
    <ExternalLink href={href}>
      {title === href || title.includes(site)
        ? title.replace(/^https:\/\//, '')
        : t('context.citation', { title: readableTitle(title), site })}
    </ExternalLink>
  )
}

/** Lista "Fuentes" con las páginas que apoyan un dato o un texto. Nada si no hay. */
export function SourceList({
  citations
}: {
  citations: readonly Citation[]
}): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const headingId = useId()
  if (citations.length === 0) return null
  return (
    <div className="flex flex-col gap-1">
      <p id={headingId} className="text-sm font-strong">
        {t('context.sources')}
      </p>
      <ul aria-labelledby={headingId} className="flex flex-col gap-1 text-sm">
        {citations.map((citation) => (
          <li key={citation.url}>
            <CitationLink citation={citation} />
          </li>
        ))}
      </ul>
    </div>
  )
}
