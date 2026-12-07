import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { BackupEntry } from '@shared/backups/schema'
import type { IpcError } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card, ListRow } from '../ui/Card'
import { ControlledConfirmDialog } from '../ui/Dialog'

/** Resultado de una petición: el sobre, o `error: null` si el puente rechazó la promesa. */
type Outcome<T> = { ok: true; value: T } | { ok: false; error: IpcError | null }

async function request<T>(channel: string, call: () => Promise<IpcResult<T>>): Promise<Outcome<T>> {
  try {
    return await call()
  } catch (error) {
    // El preload no lanza por errores de la operación (ADR 0008 D5).
    console.error(`[ipc] ${channel} rechazada`, error)
    return { ok: false, error: null }
  }
}

type ListState =
  | { status: 'loading' }
  | { status: 'ready'; backups: readonly BackupEntry[] }
  | { status: 'error'; error: IpcError | null }

/** Pide la lista de copias a `main`. */
async function fetchList(): Promise<ListState> {
  const result = await request('backups:list', () => window.sona.backups.list())
  return result.ok
    ? { status: 'ready', backups: result.value.backups }
    : { status: 'error', error: result.error }
}

/**
 * Lo último que ha pasado al restaurar: `restarting` tras aceptar `main` la
 * restauración (la app se cierra sola) o el error que haya devuelto.
 */
type RestoreFeedback = { kind: 'restarting' } | { kind: 'error'; error: IpcError | null }

/**
 * Ajustes › Copias de seguridad (SONA-41, ADR 0017 D6).
 *
 * - Lista las copias de `backups:list` (semanales, de antes de actualizar y
 *   guardadas aparte), de la más reciente a la más antigua, con fecha y hora,
 *   tipo, versión de Sona y tamaño. El *tag* del esquema no se muestra.
 * - "Restaurar…" pide confirmación (foco inicial en Cancelar) y llama a
 *   `backups:restore`: `main` deja un marcador y reinicia Sona; la
 *   sustitución se hace en el siguiente arranque (D3). Aquí solo se anuncia
 *   "Reiniciando Sona…". **No** se registra ningún `beforeunload`: cancelaría
 *   el `app.quit()` del reinicio. Cuando exista el autoguardado del editor, hay
 *   que vaciar los guardados pendientes antes de llamar a `restore`.
 * - "Abrir la carpeta de copias" (`backups:openFolder`): el renderer nunca
 *   maneja rutas (D4).
 */
export function BackupSettings(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const { t: tCommon } = useTranslation()
  const errorMessage = useErrorMessage()
  const fmt = useFormatters()
  const listHeadingId = useId()

  const [list, setList] = useState<ListState>({ status: 'loading' })
  const [confirming, setConfirming] = useState<BackupEntry | null>(null)
  const [restoringId, setRestoringId] = useState<string | null>(null)
  const [restoreFeedback, setRestoreFeedback] = useState<RestoreFeedback | null>(null)
  const [openingFolder, setOpeningFolder] = useState(false)
  const [folderError, setFolderError] = useState<{ error: IpcError | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    void fetchList().then((next) => {
      if (!cancelled) setList(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function reload(): Promise<void> {
    setList({ status: 'loading' })
    setList(await fetchList())
  }

  async function restore(entry: BackupEntry): Promise<void> {
    // Al cerrar el diálogo, el foco vuelve al botón "Restaurar…" de la copia.
    setConfirming(null)
    setRestoringId(entry.id)
    setRestoreFeedback(null)
    const result = await request('backups:restore', () =>
      window.sona.backups.restore({ id: entry.id })
    )
    setRestoringId(null)
    setRestoreFeedback(result.ok ? { kind: 'restarting' } : { kind: 'error', error: result.error })
  }

  async function openFolder(): Promise<void> {
    if (openingFolder) return
    setOpeningFolder(true)
    setFolderError(null)
    const result = await request('backups:openFolder', () => window.sona.backups.openFolder())
    setOpeningFolder(false)
    if (!result.ok) setFolderError({ error: result.error })
  }

  function renderList(): React.ReactNode {
    switch (list.status) {
      case 'loading':
        return <p>{tCommon('loading')}</p>
      case 'error':
        return (
          <Alert
            tone="danger"
            title={t('backups.loadError')}
            action={<Button onClick={() => void reload()}>{t('backups.retry')}</Button>}
          >
            {errorMessage(list.error).text}
          </Alert>
        )
      case 'ready':
        if (list.backups.length === 0) return <p>{t('backups.empty')}</p>
        return (
          <Card>
            <ul aria-labelledby={listHeadingId}>
              {list.backups.map((entry) => (
                <BackupRow
                  key={entry.id}
                  entry={entry}
                  date={fmt.dateTime(entry.createdAt)}
                  details={t('backups.details', {
                    kind: t(`backups.kinds.${entry.kind}`),
                    version: t('backups.version', { version: entry.appVersion }),
                    size: fmt.fileSize(entry.sizeBytes)
                  })}
                  loading={restoringId === entry.id}
                  onRestore={() => {
                    if (restoringId === null) setConfirming(entry)
                  }}
                />
              ))}
            </ul>
          </Card>
        )
    }
  }

  const confirmingDate = confirming ? fmt.dateTime(confirming.createdAt) : ''

  return (
    <div className="flex flex-col gap-6">
      <p>{t('backups.help')}</p>

      <div className="flex flex-col gap-4">
        <div>
          <Button loading={openingFolder} onClick={() => void openFolder()}>
            {t('backups.openFolder')}
          </Button>
        </div>
        {folderError && <Alert tone="danger">{errorMessage(folderError.error).text}</Alert>}
      </div>

      <section aria-labelledby={listHeadingId} className="flex flex-col gap-4">
        <h2 id={listHeadingId} className="text-xl">
          {t('backups.listTitle')}
        </h2>
        {renderList()}
        {/* Región viva montada desde el principio: así se anuncia "Reiniciando Sona…" al aparecer. */}
        <div role="status">
          {restoreFeedback?.kind === 'restarting' && (
            <Alert tone="info" live="off">
              {t('backups.restarting')}
            </Alert>
          )}
        </div>
        {restoreFeedback?.kind === 'error' && (
          <Alert tone="danger">{errorMessage(restoreFeedback.error).text}</Alert>
        )}
      </section>

      <ControlledConfirmDialog
        open={confirming !== null}
        tone="danger"
        title={t('backups.confirm.title', { date: confirmingDate })}
        description={t('backups.confirm.description')}
        confirmLabel={t('backups.confirm.confirm')}
        onConfirm={() => {
          if (confirming) void restore(confirming)
        }}
        onCancel={() => setConfirming(null)}
      />
    </div>
  )
}

interface BackupRowProps {
  entry: BackupEntry
  /** Fecha y hora ya formateadas. */
  date: string
  /** Tipo, versión y tamaño ya formateados. */
  details: string
  loading: boolean
  onRestore: () => void
}

/**
 * Una copia: fecha como dato principal, el resto debajo y "Restaurar…" con un
 * nombre accesible que incluye la fecha (todas las filas tienen el mismo texto
 * visible). Si no se puede restaurar, el botón está desactivado y el motivo se
 * ve en la fila (y lo describe).
 */
function BackupRow({
  entry,
  date,
  details,
  loading,
  onRestore
}: BackupRowProps): React.JSX.Element {
  const { t } = useTranslation('settings')
  const reasonId = useId()
  return (
    <ListRow
      primary={<span className="font-strong">{date}</span>}
      meta={
        <>
          <span className="block">{details}</span>
          {!entry.restorable && (
            <span id={reasonId} className="block">
              {t('backups.notRestorable')}
            </span>
          )}
        </>
      }
      actions={
        <Button
          disabled={!entry.restorable}
          aria-describedby={entry.restorable ? undefined : reasonId}
          loading={loading}
          onClick={onRestore}
        >
          {/* Visible: "Restaurar…"; nombre accesible: "Restaurar la copia del …" (contiene el visible, WCAG 2.5.3). */}
          <span aria-hidden="true">{t('backups.restore')}</span>
          <span className="sr-only">{t('backups.restoreName', { date })}</span>
        </Button>
      }
    />
  )
}
