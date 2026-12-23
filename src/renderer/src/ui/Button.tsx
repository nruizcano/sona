import { Tooltip } from '@base-ui/react/tooltip'
import { clsx } from 'clsx'
import type { ComponentPropsWithRef } from 'react'
import { useTranslation } from 'react-i18next'
import { BASE, VARIANT, type ButtonVariant } from './buttonStyles'
import { Icon, type IconComponent } from './Icon'
import { TOOLTIP_POPUP_CLASSES } from './Tooltip'

export type { ButtonVariant } from './buttonStyles'

type NativeProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label'>

interface CommonProps extends NativeProps {
  variant?: ButtonVariant
  /** Icono que acompaña al texto (decorativo). */
  icon?: IconComponent
  /** Muestra "Cargando…" y `aria-busy` (el texto se mantiene: no solo un *spinner*). */
  loading?: boolean
  /**
   * Borde de luz, que gira al pasar el ratón o llegar con el teclado (SONA-51): solo para los botones que piden algo a
   * la IA, y solo si se pueden usar o ya están en marcha. Es decorativa.
   */
  light?: boolean
}

interface TextButtonProps extends CommonProps {
  children: React.ReactNode
  iconOnly?: false
  label?: never
}

interface IconOnlyButtonProps extends CommonProps {
  /** Botón de solo icono: `label` es obligatorio (nombre accesible y *tooltip*, D2). */
  iconOnly: true
  icon: IconComponent
  label: string
  children?: never
}

export type ButtonProps = TextButtonProps | IconOnlyButtonProps

/**
 * Botón base (ADR 0014 D2): `<button>` nativo con las variantes principal,
 * secundario, peligro y discreto. `type="button"` por defecto.
 */
export function Button(props: ButtonProps): React.JSX.Element {
  const { t } = useTranslation('ui')
  const {
    variant = 'secondary',
    icon,
    loading = false,
    light = false,
    iconOnly = false,
    label,
    children,
    className,
    type = 'button',
    disabled,
    ...rest
  } = props

  const classes = clsx(
    BASE,
    VARIANT[variant],
    iconOnly ? 'px-2' : 'px-control-x',
    light && 'relative',
    className
  )

  if (iconOnly && icon && label) {
    return (
      <Tooltip.Root>
        <Tooltip.Trigger
          {...rest}
          type={type}
          disabled={disabled}
          aria-label={label}
          aria-busy={loading || undefined}
          className={classes}
        >
          <Icon icon={icon} />
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Positioner sideOffset={6} className="z-(--sona-z-tooltip)">
            <Tooltip.Popup className={TOOLTIP_POPUP_CLASSES}>{label}</Tooltip.Popup>
          </Tooltip.Positioner>
        </Tooltip.Portal>
      </Tooltip.Root>
    )
  }

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      className={classes}
    >
      {light && <LightBorder />}
      {icon && <Icon icon={icon} />}
      {loading ? t('loading') : children}
    </button>
  )
}

/** El color del borde y, desenfocado, su resplandor. */
function LightBorder(): React.JSX.Element {
  return (
    <span aria-hidden="true" data-light-border className="light-border">
      <span className="light-border-trail" />
      <span className="light-border-halo">
        <span className="light-border-trail" />
      </span>
    </span>
  )
}
