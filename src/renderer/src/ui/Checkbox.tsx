import { clsx } from 'clsx'
import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'

export interface CheckboxProps extends Omit<ComponentPropsWithRef<'input'>, 'type' | 'id'> {
  label: ReactNode
  description?: ReactNode
}

/**
 * Casilla (ADR 0014 D2): `<input type="checkbox">` nativo con estilo. La
 * etiqueta forma parte de la zona clicable, que nunca baja de 24 × 24 px.
 */
export function Checkbox({
  label,
  description,
  className,
  ...rest
}: CheckboxProps): React.JSX.Element {
  const id = useId()
  const descriptionId = description ? `${id}-description` : undefined
  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      <label
        htmlFor={id}
        className="inline-flex min-h-target cursor-pointer items-center gap-control-gap has-disabled:cursor-not-allowed has-disabled:opacity-60"
      >
        <input
          {...rest}
          id={id}
          type="checkbox"
          aria-describedby={descriptionId}
          className="size-icon cursor-[inherit] accent-accent"
        />
        <span>{label}</span>
      </label>
      {description && (
        <p id={descriptionId} className="text-sm text-muted">
          {description}
        </p>
      )}
    </div>
  )
}
