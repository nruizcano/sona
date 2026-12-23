import { clsx } from 'clsx'

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'quiet' | 'quiet-danger'

/**
 * Aspecto por variante. Clases completas (Tailwind las detecta leyendo el
 * código, D1). Todas llevan borde: con un tema de contraste de Windows un borde
 * `transparent` pasa a verse (D5).
 */
export const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover hover:shadow-glow-accent active:border-accent-active active:bg-accent-active',
  secondary:
    'border-border-control bg-surface text-text shadow-raised hover:border-accent hover:text-accent active:bg-surface-sunken',
  danger: 'border-danger bg-danger text-on-danger hover:brightness-110 active:brightness-95',
  quiet:
    'border-transparent bg-transparent text-accent hover:bg-selection active:bg-surface-sunken',
  /** Borrar algo que se confirma después o que aún no se ha guardado (SONA-51). */
  'quiet-danger':
    'border-transparent bg-transparent text-danger hover:border-danger hover:bg-danger-surface active:bg-danger-surface'
}

export const BASE =
  'inline-flex min-h-control min-w-target items-center justify-center gap-control-gap rounded-md border-thin text-base font-strong transition select-none disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none aria-busy:cursor-progress'

/** Clases de un botón de texto, para las primitivas de Base UI que pintan su propio `<button>`. */
export function buttonClasses(variant: ButtonVariant = 'secondary'): string {
  return clsx(BASE, VARIANT[variant], 'px-control-x')
}
