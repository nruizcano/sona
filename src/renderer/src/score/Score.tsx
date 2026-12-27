import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Id } from '@shared/domain/score'
import type { ScoreView } from '@shared/domain/view'
import { useThemeColors, type ScoreColors } from '../theme/colors'
import { Alert } from '../ui/Alert'
import { drawSystem } from './drawSystem'
import { hitTestNote, type SystemGeometry } from './hitTest'
import { layoutScore, sameSystem, type LaidSystem } from './layout'
import { eventOnsets, playheadX } from './playhead'
import { useMusicFont } from './useMusicFont'

/** Lo que suena ahora mismo; `null` si no se reproduce nada. */
export type Playhead = () => { readonly measureId: Id | null; readonly offset: number } | null

/** Lo que sobresale la línea de la reproducción de los pentagramas. */
const PLAYHEAD_OVERHANG = 12

interface SystemProps {
  system: LaidSystem
  /** Desde 1. */
  number: number
  colors: ScoreColors
  onNoteClick: ((noteId: Id | null) => void) | undefined
  /** Compás del cursor, solo si está en este sistema. */
  cursorMeasureId: Id | undefined
  onMeasureClick: ((measureId: Id) => void) | undefined
  /** Solo mientras se reproduce y si el cursor está en este sistema. */
  playhead: Playhead | undefined
}

/**
 * Un sistema. Solo se dibuja si está a la vista o cerca (uno por arriba y otro por
 * abajo); si no, queda su hueco. Lo de dentro lo pinta VexFlow, no React.
 */
const System = memo(
  function System({
    system,
    number,
    colors,
    onNoteClick,
    cursorMeasureId,
    onMeasureClick,
    playhead
  }: SystemProps): React.JSX.Element {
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

    // La línea de la reproducción se mueve por fuera de React (ADR 0003 D4).
    const line = useRef<HTMLDivElement>(null)
    useEffect(() => {
      if (!playhead) return
      const onsets = new Map(
        system.measures.map(({ id, prepared }) => [id, eventOnsets(prepared.measure.staves)])
      )
      let request = 0
      const move = (): void => {
        request = requestAnimationFrame(move)
        const target = line.current
        if (!target) return
        const position = playhead()
        const measureOnsets = position?.measureId ? onsets.get(position.measureId) : undefined
        const drawn = geometry.current
        const x =
          drawn && position?.measureId && measureOnsets
            ? playheadX(drawn, measureOnsets, position.measureId, position.offset)
            : null
        target.hidden = x === null
        if (x === null || !drawn) return
        target.style.left = `${x}px`
        target.style.top = `${drawn.top - PLAYHEAD_OVERHANG}px`
        target.style.height = `${drawn.bottom - drawn.top + 2 * PLAYHEAD_OVERHANG}px`
      }
      move()
      return () => cancelAnimationFrame(request)
    }, [playhead, system])

    const click = (event: React.MouseEvent<HTMLDivElement>): void => {
      const bounds = event.currentTarget.getBoundingClientRect()
      const x = event.clientX - bounds.left
      const y = event.clientY - bounds.top
      onNoteClick?.(hitTestNote(geometry.current?.notes ?? [], x, y)?.noteId ?? null)
      const measure = system.measures.find((box) => x >= box.x && x < box.x + box.width)
      if (measure) onMeasureClick?.(measure.id)
    }

    const from = system.measures[0]?.number ?? 0
    const to = system.measures.at(-1)?.number ?? from
    return (
      // Con el teclado, el cursor se mueve desde la barra de transporte; las notas, con la edición (H-048).
      // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions
      <div
        ref={frame}
        role="img"
        aria-label={
          from === to ? t('systemOneBar', { number, bar: from }) : t('system', { number, from, to })
        }
        className="relative"
        style={{ width: system.width, height: system.height }}
        onClick={onNoteClick || onMeasureClick ? click : undefined}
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
        {system.measures.map(({ id, x, width }) =>
          id === cursorMeasureId ? (
            <div
              key={id}
              data-cursor
              className="absolute inset-y-1 rounded-sm border-2"
              style={{ left: x, width, borderColor: colors.cursor }}
            />
          ) : null
        )}
        <div ref={host} className="absolute inset-0" />
        {playhead && (
          <div
            ref={line}
            hidden
            data-playhead
            className="absolute border-l-3"
            style={{ borderColor: colors.cursor }}
          />
        )}
      </div>
    )
  },
  (before, after) =>
    before.number === after.number &&
    before.colors === after.colors &&
    before.onNoteClick === after.onNoteClick &&
    before.cursorMeasureId === after.cursorMeasureId &&
    before.onMeasureClick === after.onMeasureClick &&
    before.playhead === after.playhead &&
    sameSystem(before.system, after.system)
)

/** Partitura de piano, en tantos sistemas como hagan falta para el ancho que tenga. */
export function Score({
  view,
  label,
  onNoteClick,
  cursorMeasureId,
  onMeasureClick,
  playhead
}: {
  view: ScoreView
  label: string
  /** Nota sobre la que se hace clic, o `null` si no hay ninguna cerca. */
  onNoteClick?: ((noteId: Id | null) => void) | undefined
  /** Compás en el que está el cursor: se marca con un recuadro. */
  cursorMeasureId?: Id | null
  onMeasureClick?: (measureId: Id) => void
  /** Mientras se reproduce: una línea señala la nota que suena. */
  playhead?: Playhead | undefined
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
      {layout?.systems.map((system, index) => {
        const cursor = system.measures.find(({ id }) => id === cursorMeasureId)?.id
        return (
          <System
            key={index}
            system={system}
            number={index + 1}
            colors={colors}
            onNoteClick={onNoteClick}
            cursorMeasureId={cursor}
            onMeasureClick={onMeasureClick}
            playhead={cursor === undefined ? undefined : playhead}
          />
        )
      })}
    </div>
  )
}
