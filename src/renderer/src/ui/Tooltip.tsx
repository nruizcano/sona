import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import type { ReactElement } from 'react'

/** Aspecto de la burbuja (compartido con el botón de solo icono). */
export const TOOLTIP_POPUP_CLASSES =
  'rounded-sm border-thin border-border bg-surface-raised px-2 py-1 text-sm text-text shadow-overlay transition-opacity data-ending-style:opacity-0 data-starting-style:opacity-0'

export interface TooltipProps {
  /** Texto de la burbuja: el mismo que el nombre accesible del disparador. */
  label: string
  /**
   * Desactiva la burbuja sin desmontar el disparador (así no se pierde el
   * foco al cambiar, p. ej. al plegar la barra lateral).
   */
  disabled?: boolean
  side?: 'top' | 'right' | 'bottom' | 'left'
  /**
   * Disparador: un enlace o un botón que ya tiene su nombre accesible. Recibe
   * la *ref* y los eventos de la burbuja (debe aceptar `className` en texto).
   */
  children: ReactElement
}

/**
 * Burbuja de ayuda (ADR 0014 D2) para controles que solo muestran un icono:
 * aparece al pasar el ratón o al enfocar, se cierra con `Escape` y no tapa lo
 * enfocado (WCAG 1.4.13). Es decorativa: el nombre lo lleva el disparador.
 */
export function Tooltip({
  label,
  disabled = false,
  side = 'top',
  children
}: TooltipProps): React.JSX.Element {
  return (
    <BaseTooltip.Root disabled={disabled}>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        <BaseTooltip.Positioner side={side} sideOffset={6} className="z-(--sona-z-tooltip)">
          <BaseTooltip.Popup className={TOOLTIP_POPUP_CLASSES}>{label}</BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  )
}
