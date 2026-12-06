import { clsx } from 'clsx'
import { CircleAlert } from 'lucide-react'
import { useId, type ComponentPropsWithRef, type ReactNode } from 'react'
import { Icon } from './Icon'

/** Ids y atributos que un campo comparte con su etiqueta, descripción y error. */
export interface FieldControlProps {
  id: string
  'aria-describedby': string | undefined
  'aria-invalid': true | undefined
}

export interface FieldProps {
  /** Etiqueta visible (obligatoria: WCAG 3.3.2). */
  label: ReactNode
  /** Ayuda que explica el campo. */
  description?: ReactNode
  /** Error: dice qué pasa y cómo arreglarlo (WCAG 3.3.1 y 3.3.3). */
  error?: ReactNode
  className?: string
  /** Pinta el control con los atributos que lo enlazan con la etiqueta y los textos. */
  children: (control: FieldControlProps) => ReactNode
}

/**
 * Estructura común de los campos (ADR 0014 D2): etiqueta, descripción y error
 * enlazados con `useId` y `aria-describedby`. El error lleva icono y texto, no
 * solo color, y marca el control con `aria-invalid`.
 */
export function Field({
  label,
  description,
  error,
  className,
  children
}: FieldProps): React.JSX.Element {
  const id = useId()
  const descriptionId = description ? `${id}-description` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [descriptionId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className={clsx('flex flex-col gap-1', className)}>
      <label htmlFor={id} className="font-strong text-text">
        {label}
      </label>
      {description && (
        <p id={descriptionId} className="text-sm text-muted">
          {description}
        </p>
      )}
      {children({
        id,
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined
      })}
      {error && (
        <p id={errorId} className="flex items-start gap-1 text-sm text-danger">
          <Icon icon={CircleAlert} size="inline" className="mt-1" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}

/** Clases comunes de los controles de texto (campo y selector). */
export const CONTROL_CLASSES =
  'min-h-control w-full rounded-md border-thin border-border-control bg-surface-sunken px-3 text-base text-text transition disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger'

export interface TextFieldProps extends Omit<
  ComponentPropsWithRef<'input'>,
  'id' | 'aria-describedby' | 'aria-invalid' | 'children'
> {
  label: ReactNode
  description?: ReactNode
  error?: ReactNode
}

/** Campo de texto (`<input>` nativo). Sin validación nativa: la app usa `noValidate` (ADR 0012 D2). */
export function TextField({
  label,
  description,
  error,
  className,
  type = 'text',
  ...rest
}: TextFieldProps): React.JSX.Element {
  return (
    <Field label={label} description={description} error={error} className={className}>
      {(control) => <input {...rest} {...control} type={type} className={CONTROL_CLASSES} />}
    </Field>
  )
}
