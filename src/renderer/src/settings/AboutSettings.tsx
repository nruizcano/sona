import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { IpcError } from '@shared/ipc/errors'
import { useErrorMessage } from '../lib/errorMessages'
import symbolUrl from '../../../../assets/logo/sona-symbol.svg'
import { APP_NAME } from '../appInfo'
import { Card } from '../ui/Card'
import { ExternalLink } from '../ui/ExternalLink'
import {
  DATA_SOURCES,
  FONT_LICENSE_URL,
  PIANO_LICENSE_URL,
  WIKIPEDIA_LICENSE_URL
} from './dataSources'

type VersionState =
  | { status: 'loading' }
  | { status: 'ready'; version: string }
  /** `error: null` si el puente rechazó la promesa. */
  | { status: 'error'; error: IpcError | null }

/**
 * Ajustes › Acerca de (P7, H-072): identidad (nombre, eslogan, descripción y
 * versión), créditos de las fuentes de datos con su enlace visible (CA1) y el
 * aviso de que las letras son solo para uso personal (CA2).
 */
export function AboutSettings(): React.JSX.Element {
  const { t } = useTranslation()
  const { t: tSettings } = useTranslation('settings')
  const errorMessage = useErrorMessage()
  const [version, setVersion] = useState<VersionState>({ status: 'loading' })
  const sourcesHeadingId = useId()
  const lyricsHeadingId = useId()
  const fontsHeadingId = useId()
  const pianoHeadingId = useId()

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
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          {/* Decorativa: el nombre de la app está en el encabezado de al lado. */}
          <img src={symbolUrl} alt="" className="size-16 flex-none" />
          <div className="flex flex-col gap-1">
            <h2 className="text-xl">{APP_NAME}</h2>
            <p className="text-muted">{tSettings('about.tagline')}</p>
          </div>
        </div>
        <p>{tSettings('about.description')}</p>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt>{t('version')}</dt>
          <dd>
            {version.status === 'ready'
              ? version.version
              : version.status === 'error'
                ? errorMessage(version.error).text
                : t('loading')}
          </dd>
        </dl>
      </Card>

      <section aria-labelledby={sourcesHeadingId} className="flex flex-col gap-2">
        <h2 id={sourcesHeadingId} className="text-xl">
          {tSettings('about.sources.title')}
        </h2>
        <p>{tSettings('about.sources.intro')}</p>
        <Card>
          <ul className="flex flex-col gap-3">
            {DATA_SOURCES.map((source) => (
              <li key={source.id} className="flex flex-col gap-1">
                <ExternalLink href={source.url} className="self-start font-strong">
                  {source.name}
                </ExternalLink>
                <p className="text-muted">{tSettings(`about.sources.uses.${source.id}`)}</p>
                {source.id === 'wikipedia' && (
                  <>
                    <p className="text-muted">{tSettings('about.sources.wikipediaLicense')}</p>
                    <ExternalLink href={WIKIPEDIA_LICENSE_URL} className="self-start">
                      {tSettings('about.sources.wikipediaLicenseLink')}
                    </ExternalLink>
                  </>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <section aria-labelledby={lyricsHeadingId} className="flex flex-col gap-2">
        <h2 id={lyricsHeadingId} className="text-xl">
          {tSettings('about.lyrics.title')}
        </h2>
        <p>{tSettings('about.lyrics.notice')}</p>
      </section>

      <section aria-labelledby={fontsHeadingId} className="flex flex-col gap-2">
        <h2 id={fontsHeadingId} className="text-xl">
          {tSettings('about.fonts.title')}
        </h2>
        <p>{tSettings('about.fonts.notice')}</p>
        <ExternalLink href={FONT_LICENSE_URL} className="self-start">
          {tSettings('about.fonts.license')}
        </ExternalLink>
      </section>

      <section aria-labelledby={pianoHeadingId} className="flex flex-col gap-2">
        <h2 id={pianoHeadingId} className="text-xl">
          {tSettings('about.piano.title')}
        </h2>
        <p>{tSettings('about.piano.notice')}</p>
        <ExternalLink href={PIANO_LICENSE_URL} className="self-start">
          {tSettings('about.piano.license')}
        </ExternalLink>
      </section>
    </div>
  )
}
