import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { clsx } from 'clsx'
import { useId, type ReactNode } from 'react'

export interface SwitchProps {
  label: ReactNode
  description?: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  className?: string
}

/**
 * Interruptor (ADR 0014 D2): Base UI `Switch` (`role="switch"`), para ajustes
 * que se aplican al momento. El estado no depende solo del color: la bolita
 * cambia de lado y de relleno, y el control tiene borde.
 */
export function Switch({ label, description, className, ...rest }: SwitchProps): React.JSX.Element {
  const id = useId()
  const labelId = `${id}-label`
  const descriptionId = description ? `${id}-description` : undefined
  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      <div className="inline-flex min-h-target items-center gap-control-gap">
        <BaseSwitch.Root
          {...rest}
          id={id}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          className="group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-thin border-border-control bg-surface-sunken transition data-checked:border-accent data-checked:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-60"
        >
          <BaseSwitch.Thumb className="ms-0.5 block size-4 rounded-full border-thin border-border-control bg-surface shadow-raised transition-transform data-checked:translate-x-5 data-checked:border-on-accent data-checked:bg-on-accent" />
        </BaseSwitch.Root>
        <label id={labelId} htmlFor={id} className="cursor-pointer">
          {label}
        </label>
      </div>
      {description && (
        <p id={descriptionId} className="text-sm text-muted">
          {description}
        </p>
      )}
    </div>
  )
}
