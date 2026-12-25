import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id } from '@shared/domain/score'
import type { ScoreView } from '@shared/domain/view'
import { useThemeColors, type ScoreColors } from '../theme/colors'
import { Alert } from '../ui/Alert'
import { drawSystem } from './drawSystem'
import { hitTestNote, type SystemGeometry } from './hitTest'
import { layoutScore, sameSystem, type LaidSystem } from './layout'
import { useMusicFont } from './useMusicFont'

interface SystemProps {
  system: LaidSystem
  /** Desde 1. */
  number: number
  colors: ScoreColors
  onNoteClick: ((noteId: Id | null) => void) | undefined
}

/**
 * Un sistema. Solo se dibuja si está a la vista o cerca (uno por arriba y otro por
 * abajo); si no, queda su hueco. Lo de dentro lo pinta VexFlow, no React.
 */
const System = memo(
  function System({ system, number, colors, onNoteClick }: SystemProps): React.JSX.Element {
    const { t } = useTranslation('score')
    const frame = useRef<HTMLDivElement>(null)
    const host = useRef<HTMLDivElement>(null)
    const geometry = useRef<SystemGeometry | null>(null)
    const [near, setNear] = useState(false)

    useEffect(() => {
      if (!frame.current) return
      const margin = `${system.height}px 0px`
      const observer = new IntersectionObserver(
        (entries) => setNear(entries.at(-1)?.isIntersecting ?? false),
        // `scrollMargin` es para la zona con desplazamiento que contenga la partitura.
        { rootMargin: margin, scrollMargin: margin }
      )
      observer.observe(frame.current)
      return () => observer.disconnect()
    }, [system.height])

    useLayoutEffect(() => {
      const target = host.current
      if (!near || !target) return
      geometry.current = drawSystem(system, target, colors)
      return () => {
        geometry.current = null
        target.replaceChildren()
      }
    }, [near, system, colors])

    const click = (event: React.MouseEvent<HTMLDivElement>): void => {
      const bounds = event.currentTarget.getBoundingClientRect()
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      onNoteClick?.(hitTestNote(geometry.current?.notes ?? [], x, y)?.noteId ?? null)
    }

    const from = system.measures[0]?.number ?? 0
    const to = system.measures.at(-1)?.number ?? from
    return (
      // El manejo con teclado llega con la edición (H-048); el clic solo dice qué nota es.
      // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions
      <div
        ref={frame}
        role="img"
        aria-label={
          from === to ? t('systemOneBar', { number, bar: from }) : t('system', { number, from, to })
        }
        className="relative"
        style={{ width: system.width, height: system.height }}
        onClick={onNoteClick && click}
      >
        {system.measures.map(({ id, preview, x, width }) =>
          preview ? (
            <div
              key={id}
              data-testid="preview"
              className="absolute inset-y-1"
              style={{ left: x, width, backgroundColor: colors.draftBg }}
            />
          ) : null
        )}
        <div ref={host} className="absolute inset-0" />
      </div>
    )
  },
  (before, after) =>
    before.number === after.number &&
    before.colors === after.colors &&
    before.onNoteClick === after.onNoteClick &&
    sameSystem(before.system, after.system)
)

/** Partitura de piano, en tantos sistemas como hagan falta para el ancho que tenga. */
export function Score({
  view,
  label,
  onNoteClick
}: {
  view: ScoreView
  label: string
  /** Nota sobre la que se hace clic, o `null` si no hay ninguna cerca. */
  onNoteClick?: (noteId: Id | null) => void
}): React.JSX.Element {
  const { t } = useTranslation('score')
  const font = useMusicFont()
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const colors = useThemeColors(container).score
  const [width, setWidth] = useState(0)

  useEffect(() => {
    if (!container) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width))
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [container])

  const layout = useMemo(
    () => (font === 'ready' && width > 0 ? layoutScore(view, width) : null),
    [font, view, width]
  )

  return (
    <div ref={setContainer} role="group" aria-label={label} className="w-full overflow-x-auto">
      {font === 'failed' ? <Alert tone="danger">{t('fontError')}</Alert> : null}
      {font === 'loading' ? <p role="status">{t('loading')}</p> : null}
      {layout?.systems.map((system, index) => (
        <System
          key={index}
          system={system}
          number={index + 1}
          colors={colors}
          onNoteClick={onNoteClick}
        />
      ))}
    </div>
  )
}
