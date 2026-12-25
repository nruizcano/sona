import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'
import { paths } from '../router/paths'
import { Button } from '../ui/Button'
import {
  FilePlus,
  House,
  LibraryBig,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings
} from '../ui/icons'
import { MidiStatusLink } from './MidiStatusLink'
import { NavItemLink } from './NavItemLink'

export interface SidebarProps {
  /** Plegada a iconos (forzada en ventanas estrechas para el tamaño de texto; en P4, a mano). */
  collapsed: boolean
  /** Muestra el botón de plegar y desplegar. */
  onToggle?: (() => void) | undefined
}

/**
 * Barra lateral (P0, H-001): Inicio, Mi librería, Nueva y Ajustes, con el estado del
 * piano abajo. Descubrir (P8) no aparece hasta la F4. La página de muestra
 * solo aparece en desarrollo (ADR 0014 D7).
 */
export function Sidebar({ collapsed, onToggle }: SidebarProps): React.JSX.Element {
  const { t } = useTranslation('shell')
  return (
    <nav
      aria-label={t('nav.label')}
      className={clsx(
        'relative flex flex-none flex-col gap-4 overflow-y-auto border-e-thin border-border bg-surface p-2',
        !collapsed && 'w-56'
      )}
    >
      {onToggle && (
        <Button
          iconOnly
          variant="quiet"
          icon={collapsed ? PanelLeftOpen : PanelLeftClose}
          label={t(collapsed ? 'nav.unfold' : 'nav.fold')}
          className="self-start"
          onClick={onToggle}
        />
      )}
      <ul className="flex flex-col gap-1">
        <li>
          <NavItemLink to={paths.home()} label={t('nav.home')} icon={House} collapsed={collapsed} />
        </li>
        <li>
          <NavItemLink
            to={paths.library()}
            label={t('nav.library')}
            icon={LibraryBig}
            collapsed={collapsed}
          />
        </li>
        <li>
          <NavItemLink
            to={paths.newSong()}
            label={t('nav.newSong')}
            icon={FilePlus}
            collapsed={collapsed}
          />
        </li>
        <li>
          <NavItemLink
            to={paths.settings()}
            label={t('nav.settings')}
            icon={Settings}
            collapsed={collapsed}
          />
        </li>
        {import.meta.env.DEV && (
          <li>
            <NavItemLink
              to={paths.uiCatalog()}
              label={t('nav.uiCatalog')}
              icon={Palette}
              collapsed={collapsed}
            />
          </li>
        )}
      </ul>
      <div className="mt-auto border-t-thin border-border pt-2">
        <MidiStatusLink collapsed={collapsed} />
      </div>
    </nav>
  )
}
