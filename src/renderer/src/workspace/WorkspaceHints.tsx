import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useMidiStatus } from '../midi/useMidiStatus'
import { paths } from '../router/paths'
import type { WorkspaceMode } from '../stores/editorUiStore'

/** Qué se puede hacer sin piano o con la partitura vacía (CA5). */
export function WorkspaceHints({
  mode,
  empty
}: {
  mode: WorkspaceMode
  empty: boolean
}): React.JSX.Element | null {
  const { t } = useTranslation('workspace')
  const { connected } = useMidiStatus()
  const noPiano = mode === 'play' && !connected
  if (!empty && !noPiano) return null
  return (
    <div className="flex flex-col gap-1 rounded-md border-thin border-border bg-surface px-3 py-2">
      {empty && <p>{t(`empty.${mode}`)}</p>}
      {noPiano && (
        <p>
          {t('noPiano.text')}{' '}
          <Link to={paths.settings('piano')} className="text-accent underline">
            {t('noPiano.link')}
          </Link>
        </p>
      )}
    </div>
  )
}
