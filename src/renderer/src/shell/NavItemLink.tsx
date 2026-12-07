import { clsx } from 'clsx'
import { NavLink } from 'react-router'
import { Icon, type IconComponent } from '../ui/Icon'
import { Tooltip } from '../ui/Tooltip'

export interface NavItemLinkProps {
  to: string
  label: string
  icon?: IconComponent
  /** Solo el icono: el texto pasa a `aria-label` y a la burbuja (ADR 0015 D5). */
  collapsed?: boolean
}

/**
 * Entrada de una lista de navegación (barra lateral, secciones de Ajustes).
 * `NavLink` pone `aria-current="page"` en la activa (ADR 0015 D5), que además
 * del fondo lleva texto en negrita y una marca con borde: un borde se sigue
 * viendo con los temas de contraste de Windows, el fondo no (ADR 0014 D5).
 */
export function NavItemLink({
  to,
  label,
  icon,
  collapsed = false
}: NavItemLinkProps): React.JSX.Element {
  return (
    <Tooltip label={label} disabled={!collapsed} side="right">
      <NavLink
        to={to}
        aria-label={collapsed ? label : undefined}
        className={clsx(
          'flex min-h-control min-w-target items-center gap-control-gap rounded-md py-1 pe-3 text-text transition hover:bg-selection aria-[current=page]:bg-selection aria-[current=page]:font-strong',
          collapsed ? 'justify-center ps-1' : 'ps-1'
        )}
      >
        {({ isActive }) => (
          <>
            <span
              aria-hidden="true"
              className={clsx(
                'w-1 flex-none self-stretch rounded-full',
                isActive && 'border-s-4 border-accent'
              )}
            />
            {icon && <Icon icon={icon} />}
            {!collapsed && <span className="min-w-0 break-words">{label}</span>}
          </>
        )}
      </NavLink>
    </Tooltip>
  )
}
