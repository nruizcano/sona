import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import type { ScoreDocument } from '@shared/domain/score'
import { composeView, hasNotes } from '@shared/domain/view'
import { TestEdit } from '../dev/TestEdit'
import { useErrorMessage } from '../lib/errorMessages'
import { paths } from '../router/paths'
import { usePageTitle } from '../router/usePageTitle'
import { useDocument } from '../stores/documentStore'
import { useEditorUi } from '../stores/editorUiStore'
import { workspaceSettingsStore } from '../stores/workspaceSettingsStore'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { ModeSelector } from './ModeSelector'
import { SaveGuard } from './SaveGuard'
import { SaveError, SaveStatus } from './SaveStatus'
import { TransportBar } from './TransportBar'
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
  const load = useDocument((state) => state.load)
  const view = useDocument((state) => state.view)
  const arrangement = view.status === 'ready' ? view.arrangement : null
  const title = arrangement?.name ?? t('title')
  usePageTitle(title)

  useEffect(() => {
    void load(id)
    void workspaceSettingsStore.getState().load()
  }, [id, load])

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
            <div className="flex flex-wrap items-center gap-x-4">
              <Link to={paths.song(arrangement.song.id)} className="text-accent underline">
                {t('songLink', { title: arrangement.song.title })}
              </Link>
              <SaveStatus />
              {import.meta.env.DEV && <TestEdit />}
            </div>
          )}
        </div>
        {arrangement && <ModeSelector />}
      </div>
      {view.status === 'loading' && (
        <p role="status" className="text-muted">
          {t('loading')}
        </p>
      )}
      {view.status === 'error' && (
        <>
          <Alert
            tone="danger"
            title={t('loadError')}
            action={
              view.error?.code === 'NOT_FOUND' ? undefined : (
                <Button onClick={() => void load(id)}>{t('retry')}</Button>
              )
            }
          >
            {errorMessage(view.error).text}
          </Alert>
          <p>
            <Link to={paths.library()} className="text-accent underline">
              {t('backToLibrary')}
            </Link>
          </p>
        </>
      )}
      {view.status === 'ready' && (
        <>
          <SaveGuard />
          <SaveError id={id} />
          <OpenWorkspace document={view.document} />
        </>
      )}
    </div>
  )
}

function OpenWorkspace({ document }: { document: ScoreDocument }): React.JSX.Element {
  const mode = useEditorUi((state) => state.mode)
  const view = useMemo(() => composeView(document), [document])
  return (
    <>
      <TransportBar document={document} view={view} />
      <WorkspaceHints mode={mode} empty={!hasNotes(view)} />
      <WorkspaceZones document={document} view={view} />
    </>
  )
}
