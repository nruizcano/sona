import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IpcError } from '@shared/ipc/errors'
import { APP_NAME } from './appInfo'
import { UI_CATALOG_HASH } from './dev/route'
import { useErrorMessage } from './lib/errorMessages'
import { isMidiSupported } from './midi/access'
import { LanguageSettings } from './settings/LanguageSettings'
import { Card } from './ui/Card'

type VersionState =
  | { status: 'loading' }
  | { status: 'ready'; version: string }
  /** `error: null` si el puente rechazó la promesa. */
  | { status: 'error'; error: IpcError | null }

/**
 * Pantalla mínima del andamiaje: comprueba el puente `window.sona` y si
 * Web MIDI está disponible, y monta el selector de idioma (ADR 0012) para
 * poder probarlo a mano hasta que exista la pantalla de Ajustes.
 */
export function App(): React.JSX.Element {
  const { t } = useTranslation()
  const errorMessage = useErrorMessage()
  const [version, setVersion] = useState<VersionState>({ status: 'loading' })
  const midiAvailable = isMidiSupported()

  useEffect(() => {
    let cancelled = false
    window.sona.app.getVersion().then(
      (result) => {
        if (cancelled) return
        setVersion(
          result.ok
            ? { status: 'ready', version: result.value }
            : { status: 'error', error: result.error }
        )
      },
      (error: unknown) => {
        // El preload no lanza por errores de la operación (ADR 0008 D5): si la
        // promesa se rechaza es un fallo del puente.
        console.error('[ipc] app:getVersion rechazada', error)
        if (!cancelled) setVersion({ status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-8">
      <h1 className="text-2xl">{APP_NAME}</h1>
      <Card>
        <dl className="grid grid-cols-[max-content_auto] gap-x-4 gap-y-2">
          <dt>{t('version')}</dt>
          <dd>
            {version.status === 'ready'
              ? version.version
              : version.status === 'error'
                ? errorMessage(version.error).text
                : t('loading')}
          </dd>
          <dt>{t('webMidi')}</dt>
          <dd>{midiAvailable ? t('midiAvailable') : t('midiUnavailable')}</dd>
        </dl>
      </Card>
      <Card as="section">
        <LanguageSettings />
      </Card>
      {import.meta.env.DEV && (
        <p>
          <a href={UI_CATALOG_HASH} className="text-accent underline">
            {t('uiCatalogLink')}
          </a>
        </p>
      )}
    </main>
  )
}
