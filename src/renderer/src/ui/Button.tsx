import { Tooltip } from '@base-ui/react/tooltip'
import { clsx } from 'clsx'
import type { ComponentPropsWithRef } from 'react'
import { useTranslation } from 'react-i18next'
import { BASE, VARIANT, type ButtonVariant } from './buttonStyles'
import { Icon, type IconComponent } from './Icon'

export type { ButtonVariant } from './buttonStyles'

type NativeProps = Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label'>

interface CommonProps extends NativeProps {
  variant?: ButtonVariant
  /** Icono que acompaña al texto (decorativo). */
  icon?: IconComponent
  /** Muestra "Cargando…" y `aria-busy` (el texto se mantiene: no solo un *spinner*). */
  loading?: boolean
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
    iconOnly = false,
    label,
    children,
    className,
    type = 'button',
    disabled,
    ...rest
  } = props

  const classes = clsx(BASE, VARIANT[variant], iconOnly ? 'px-2' : 'px-control-x', className)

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
            <Tooltip.Popup className="rounded-sm border-thin border-border bg-surface-raised px-2 py-1 text-sm text-text shadow-overlay transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0">
              {label}
            </Tooltip.Popup>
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
      {icon && <Icon icon={icon} />}
      {loading ? t('loading') : children}
    </button>
  )
}
