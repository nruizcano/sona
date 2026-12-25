import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import type { OpenArrangement } from '@shared/domain/openArrangement'
import { composeView, hasNotes } from '@shared/domain/view'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { usePageTitle } from '../router/usePageTitle'
import { useEditorUi } from '../stores/editorUiStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ModeSelector } from './ModeSelector'
import { TransportBar } from './TransportBar'
import { useOpenArrangement } from './useOpenArrangement'
import { WorkspaceHints } from './WorkspaceHints'
import { WorkspaceZones } from './WorkspaceZones'

/** P4. Espacio de trabajo (SONA-60, H-040): un arreglo y sus tres modos. */
export function WorkspaceScreen(): React.JSX.Element {
  const { arrangementId = '' } = useParams()
  return <Workspace key={arrangementId} id={arrangementId} />
}

function Workspace({ id }: { id: string }): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const errorMessage = useErrorMessage()
  const { state, retry } = useOpenArrangement(id)
  const arrangement = state.status === 'ready' ? state.arrangement : null
  const title = arrangement?.name ?? t('title')
  usePageTitle(title)

  return (
    // Con la ventana baja o el texto grande, se desplaza la pantalla entera.
    <div className="flex h-full flex-col gap-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          {/* El mismo `<h1>` antes y después de cargar: no pierde el foco. */}
          <h1 tabIndex={-1} className="text-xl wrap-break-word">
            {title}
          </h1>
          {arrangement && (
            <Link to={paths.song(arrangement.song.id)} className="text-accent underline">
              {t('songLink', { title: arrangement.song.title })}
            </Link>
          )}
        </div>
        {arrangement && <ModeSelector />}
      </div>
      {state.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('loading')}
        </p>
      )}
      {state.status === 'error' && (
        <>
          <Alert
            tone="danger"
            title={t('loadError')}
            action={
              state.error?.code === 'NOT_FOUND' ? undefined : (
                <Button onClick={retry}>{t('retry')}</Button>
              )
            }
          >
            {errorMessage(state.error).text}
          </Alert>
          <p>
            <Link to={paths.library()} className="text-accent underline">
              {t('backToLibrary')}
            </Link>
          </p>
        </>
      )}
      {arrangement && <OpenWorkspace arrangement={arrangement} />}
    </div>
  )
}

function OpenWorkspace({ arrangement }: { arrangement: OpenArrangement }): React.JSX.Element {
  const mode = useEditorUi((state) => state.mode)
  const { document } = arrangement
  const view = useMemo(() => composeView(document), [document])
  return (
    <>
      <TransportBar view={view} />
      <WorkspaceHints mode={mode} empty={!hasNotes(view)} />
      <WorkspaceZones view={view} />
    </>
  )
}
