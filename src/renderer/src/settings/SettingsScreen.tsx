import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'
import { Navigate, useParams } from 'react-router'
import {
  DEFAULT_SETTINGS_SECTION,
  isSettingsSection,
  paths,
  SETTINGS_SECTIONS,
  type SettingsSection
} from '../router/paths'
import { usePageTitle } from '../router/usePageTitle'
import { NavItemLink } from '../shell/NavItemLink'
import { useNarrowLayout } from '../shell/narrowLayout'
import { AboutSettings } from './AboutSettings'
import { AiSettings } from './AiSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { BackupSettings } from './BackupSettings'
import { LanguageSettings } from './LanguageSettings'
import { PianoSettings } from './PianoSettings'

function SectionContent({ section }: { section: SettingsSection }): React.JSX.Element {
  switch (section) {
    case 'piano':
      return <PianoSettings />
    case 'language':
      return <LanguageSettings />
    case 'ai':
      return <AiSettings />
    case 'about':
      return <AboutSettings />
    case 'appearance':
      return <AppearanceSettings />
    case 'backups':
      return <BackupSettings />
  }
}

function SettingsSectionPage({ section }: { section: SettingsSection }): React.JSX.Element {
  const { t } = useTranslation('settings')
  const narrow = useNarrowLayout()
  const title = t(`sections.${section}`)
  usePageTitle(t('pageTitle', { section: title }))

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-wrap items-start gap-x-8 gap-y-6 p-6">
      <nav aria-label={t('sectionsLabel')} className="flex flex-none flex-col gap-2">
        <p className="text-sm font-strong text-muted">{t('title')}</p>
        <ul className={clsx('flex gap-1', narrow ? 'flex-row flex-wrap' : 'flex-col')}>
          {SETTINGS_SECTIONS.map((item) => (
            <li key={item}>
              <NavItemLink to={paths.settings(item)} label={t(`sections.${item}`)} />
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex min-w-0 grow basis-80 flex-col gap-6">
        <h1 tabIndex={-1} className="text-2xl">
          {title}
        </h1>
        <SectionContent section={section} />
      </div>
    </div>
  )
}

/**
 * P7 Ajustes (ADR 0015 D3): una subpágina por sección (`/settings/:section`)
 * con la lista de secciones al lado. Una sección desconocida redirige a la de
 * por defecto (Piano).
 */
export function SettingsScreen(): React.JSX.Element {
  const { section } = useParams()
  if (!isSettingsSection(section)) {
    return <Navigate to={paths.settings(DEFAULT_SETTINGS_SECTION)} replace />
  }
  return <SettingsSectionPage section={section} />
}
