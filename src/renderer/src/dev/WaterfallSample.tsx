import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../i18n/format'
import type { KeyHand } from '../piano/keyColor'
import { useThemeColors } from '../theme/colors'
import { Button } from '../ui/Button'
import { HandLegend, Stage } from '../ui/Stage'
import { KEYBOARD, soundingKeys, type StageNote, type StageScene } from '../waterfall/stage'
import { createStageRenderer } from '../waterfall/stageRenderer'

const DEMOS = ['up', 'magic', 'magicFast', 'down', 'full'] as const
type Demo = (typeof DEMOS)[number]

const LOOP_SECONDS = 8
/** Fotogramas de cada medida: unos dos segundos a 60 por segundo. */
const MEASURED_FRAMES = 120

function pattern(demo: Demo): StageNote[] {
  if (demo === 'full') {
    // Las 88 teclas a la vez, dos veces por segundo.
    return Array.from({ length: LOOP_SECONDS * 2 }, (_, beat) =>
      KEYBOARD.keys.map(({ midi }): StageNote => {
        const hand: KeyHand = midi < 60 ? 'left' : 'right'
        return { midi, hand, start: beat / 2, end: beat / 2 + 0.45 }
      })
    ).flat()
  }
  if (demo === 'magicFast') {
    // La prueba de destellos (ADR 0014 D13): un trino de 10 notas por segundo y,
    // cada segundo, un acorde muy fuerte de 10 notas.
    const trill = Array.from({ length: LOOP_SECONDS * 10 }, (_, index): StageNote => {
      const start = index / 10
      return { midi: 72 + (index % 2), hand: 'none', start, end: start + 0.08, velocity: 100 }
    })
    const chords = Array.from({ length: LOOP_SECONDS }, (_, start) =>
      [36, 43, 48, 52, 55, 60, 64, 67, 76, 79].map((midi): StageNote => ({
        midi,
        hand: 'none',
        start,
        end: start + 0.4,
        velocity: 127
      }))
    ).flat()
    return [...trill, ...chords]
  }
  const chords = [48, 45, 41, 43]
  return chords.flatMap((root, chord) => {
    const at = chord * 2
    const bass: StageNote = {
      midi: root - 12,
      hand: demo === 'magic' ? 'none' : 'left',
      start: at,
      end: at + 1.9
    }
    const melody = [12, 16, 19, 18, 19, 24, 19, 16].map((step, index): StageNote => ({
      midi: root + step,
      // En directo aún no hay reparto entre manos.
      hand: demo === 'magic' || (demo === 'up' && index % 4 === 3) ? 'none' : 'right',
      start: at + index / 4,
      end: at + index / 4 + 0.22,
      velocity: 50 + index * 10
    }))
    return [bass, ...melody]
  })
}

function demoScene(demo: Demo): StageScene {
  const loop = pattern(demo)
  const falling = demo === 'down' || demo === 'full'
  // El tiempo no vuelve atrás: cada vuelta trae sus notas.
  let turn = -1
  let notes: (StageNote & { end: number })[] = []
  return {
    frame: (time) => {
      const current = Math.floor(time / LOOP_SECONDS)
      if (current !== turn) {
        turn = current
        notes = [turn - 1, turn, turn + 1].flatMap((index) =>
          loop.map((note) => ({
            ...note,
            start: note.start + index * LOOP_SECONDS,
            end: (note.end ?? 0) + index * LOOP_SECONDS
          }))
        )
      }
      return {
        direction: falling ? 'down' : 'up',
        time,
        notes: falling
          ? notes
          : notes
              .filter(({ start }) => start <= time)
              .map((note) => (note.end > time ? { ...note, end: null } : note)),
        keys: soundingKeys(notes, time)
      }
    },
    moving: () => true
  }
}

/** La cascada de P4 en marcha, y lo que tarda en dibujarse (SONA-67, ADR 0014 D13). */
export function WaterfallSample(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const fmt = useFormatters()
  const id = useId()
  const [demo, setDemo] = useState<Demo | null>(null)
  const [times, setTimes] = useState<{ median: number; worst: number } | null>(null)
  const { stage: colors, highContrast } = useThemeColors()
  const waterfall = useRef<HTMLCanvasElement>(null)
  const keyboard = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!demo || !keyboard.current) return
    let samples: number[] = []
    const renderer = createStageRenderer({
      waterfall: waterfall.current,
      keyboard: keyboard.current,
      scene: demoScene(demo),
      colors,
      bold: highContrast,
      magic: demo.startsWith('magic') && colors.fx.intensity > 0 ? { onSlow: () => {} } : null,
      onDraw: (milliseconds) => {
        samples.push(milliseconds)
        if (samples.length < MEASURED_FRAMES) return
        samples.sort((a, b) => a - b)
        setTimes({ median: samples[MEASURED_FRAMES / 2] ?? 0, worst: samples.at(-1) ?? 0 })
        samples = []
      }
    })
    return () => renderer.dispose()
  }, [demo, colors, highContrast])

  const number = (value: number): string => fmt.number(value, { maximumFractionDigits: 1 })
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="text-lg">
        {t('waterfall.title')}
      </h3>
      <p>{t('waterfall.text')}</p>
      <div className="flex flex-wrap gap-2">
        {DEMOS.map((value) => (
          <Button
            key={value}
            aria-pressed={demo === value}
            onClick={() => {
              setTimes(null)
              setDemo(demo === value ? null : value)
            }}
          >
            {t(`waterfall.demos.${value}`)}
          </Button>
        ))}
      </div>
      {demo && (
        <Stage className="flex flex-col rounded-lg p-2">
          <HandLegend className="self-end" />
          <div role="img" aria-label={t(`waterfall.demos.${demo}`)}>
            <canvas ref={waterfall} className="block h-80 w-full" />
            <canvas
              ref={keyboard}
              className="block w-full"
              style={{ aspectRatio: `${KEYBOARD.width} / ${KEYBOARD.height}` }}
            />
          </div>
        </Stage>
      )}
      {times && (
        <p>{t('waterfall.times', { median: number(times.median), worst: number(times.worst) })}</p>
      )}
    </section>
  )
}
