import { clsx } from 'clsx'
import type { ComponentPropsWithRef, ReactNode } from 'react'
import { CONTROL_CLASSES, Field } from './Field'

export interface SelectProps extends Omit<
  ComponentPropsWithRef<'select'>,
  'id' | 'aria-describedby' | 'aria-invalid'
> {
  label: ReactNode
  description?: ReactNode
  error?: ReactNode
  /**
   * Usa `appearance: base-select` (Chromium ≥ 135) para dar estilo también a
   * la lista desplegable. Pendiente de verificar en la página de muestra
   * (ADR 0014 D2, paso 8): hasta entonces, desactivado por defecto.
   */
  customPicker?: boolean
}

/**
 * Selector (ADR 0014 D2): `<select>` nativo, que funciona con el Narrador y el
 * teclado sin código. Para opciones con contenido rico o búsqueda, se creará
 * un `Combobox` de Base UI cuando lo pida una pantalla.
 */
export function Select({
  label,
  description,
  error,
  className,
  customPicker = false,
  children,
  ...rest
}: SelectProps): React.JSX.Element {
  return (
    <Field label={label} description={description} error={error} className={className}>
      {(control) => (
        <select
          {...rest}
          {...control}
          className={clsx(CONTROL_CLASSES, customPicker && 'appearance-base-select')}
        >
          {children}
        </select>
      )}
    </Field>
  )
}
