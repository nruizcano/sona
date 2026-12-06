import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { clsx } from 'clsx'
import type { ReactNode } from 'react'

export interface TabItem {
  value: string
  label: ReactNode
  content: ReactNode
}

export interface TabsProps {
  /** Nombre accesible de la lista de pestañas. */
  label: string
  items: readonly TabItem[]
  defaultValue?: string
  value?: string
  onValueChange?: (value: string) => void
  className?: string
}

/**
 * Pestañas (ADR 0014 D2): Base UI `Tabs`, con flechas, Inicio/Fin y
 * `aria-selected`. La pestaña activa se marca con un subrayado además del
 * color, para que se vea también con los temas de contraste de Windows.
 */
export function Tabs({
  label,
  items,
  defaultValue,
  value,
  onValueChange,
  className
}: TabsProps): React.JSX.Element {
  return (
    <BaseTabs.Root
      defaultValue={defaultValue ?? items[0]?.value}
      value={value}
      onValueChange={onValueChange ? (next) => onValueChange(String(next)) : undefined}
      className={clsx('flex flex-col gap-3', className)}
    >
      <BaseTabs.List
        aria-label={label}
        className="flex flex-wrap gap-1 border-b-thin border-border"
      >
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            value={item.value}
            className="-mb-px min-h-control min-w-target cursor-pointer rounded-t-md border-b-2 border-transparent px-control-x text-muted transition hover:text-text data-active:border-accent data-active:font-strong data-active:text-accent"
          >
            {item.label}
          </BaseTabs.Tab>
        ))}
      </BaseTabs.List>
      {items.map((item) => (
        <BaseTabs.Panel key={item.value} value={item.value} className="rounded-md">
          {item.content}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  )
}
