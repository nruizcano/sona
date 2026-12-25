import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useThemeColors } from '../../theme/colors'
import { drawSystem, layoutScore, SYSTEM_HEIGHT } from './engraving'
import { hitTestNote, type Box, type NoteBox, type SystemGeometry } from './hitTest'
import type { SampleScore } from './sampleScore'

/** Una pasada por encima de la cabeza, para que la caja se vea alrededor. */
const SELECTION_MARGIN = 4

interface Selection {
  systemIndex: number
  note: NoteBox
}

function boxStyle(box: Box, margin = 0): React.CSSProperties {
  return {
    left: box.x - margin,
    top: box.y - margin,
    width: box.width + margin * 2,
    height: box.height + margin * 2
  }
}

/**
 * Partitura dibujada con VexFlow (prueba S1). React solo pone un contenedor
 * por sistema: lo de dentro lo pinta VexFlow. Debajo del dibujo van la vista
 * previa y la caja de selección; encima, la franja HTML del borrador.
 */
export function ScoreView({
  score,
  label,
  previewMeasureId,
  onSelect
}: {
  score: SampleScore
  label: string
  previewMeasureId?: string
  onSelect?: (noteId: string | null) => void
}): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const colors = useThemeColors(container).score
  const [width, setWidth] = useState(0)
  const hosts = useRef<(HTMLDivElement | null)[]>([])
  const [geometry, setGeometry] = useState<SystemGeometry[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)

  useEffect(() => {
    if (!container) return
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width))
    })
    observer.observe(container)
    return () => observer.disconnect()
  }, [container])

  const layout = useMemo(() => (width > 0 ? layoutScore(score, width) : null), [score, width])

  const draw = useCallback(() => {
    if (!layout) return
    setGeometry(
      layout.systems.map((_, index) => drawSystem(layout, index, hosts.current[index]!, colors))
    )
  }, [layout, colors])
  useEffect(() => {
    // La geometría sale de dibujar: se guarda en el siguiente fotograma.
    const frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [draw])

  const select = (systemIndex: number, event: React.MouseEvent<HTMLDivElement>): void => {
    const bounds = event.currentTarget.getBoundingClientRect()
    const note = hitTestNote(
      geometry[systemIndex]?.notes ?? [],
      event.clientX - bounds.left,
      event.clientY - bounds.top
    )
    setSelection(note ? { systemIndex, note } : null)
    onSelect?.(note?.noteId ?? null)
  }

  return (
    <div ref={setContainer} className="w-full">
      {layout?.systems.map((_, index) => {
        const system = geometry[index]
        const preview = system?.measures.find((item) => item.measureId === previewMeasureId)
        // La caja se busca en la geometría actual: sigue a la nota si se recoloca.
        const selected = system?.notes.find((item) => item.noteId === selection?.note.noteId)
        return (
          // Prueba del clic: el manejo con teclado es de la edición real, no de esta muestra.
          // eslint-disable-next-line jsx-a11y-x/click-events-have-key-events, jsx-a11y-x/no-noninteractive-element-interactions
          <div
            key={index}
            role="img"
            aria-label={label}
            className="relative"
            style={{ height: SYSTEM_HEIGHT }}
            onClick={(event) => select(index, event)}
          >
            {system && preview ? (
              <>
                <div
                  className="absolute"
                  style={{
                    ...boxStyle({
                      x: preview.x,
                      y: system.top - 34,
                      width: preview.width,
                      height: system.bottom - system.top + 68
                    }),
                    backgroundColor: colors.draftBg
                  }}
                />
                <div
                  className="absolute rounded-sm border-thin border-border bg-surface px-2 text-sm text-text"
                  style={{ left: preview.x, width: preview.width, top: 0 }}
                >
                  {t('scoreSample.draftMark')}
                </div>
              </>
            ) : null}
            {selected ? (
              <div
                className="absolute rounded-sm"
                style={{
                  ...boxStyle(selected, SELECTION_MARGIN),
                  backgroundColor: colors.selection,
                  outline: `1px solid ${colors.cursor}`
                }}
              />
            ) : null}
            <div
              ref={(element) => {
                hosts.current[index] = element
              }}
              className="absolute inset-0"
            />
          </div>
        )
      })}
    </div>
  )
}
