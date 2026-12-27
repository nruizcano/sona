import { clsx } from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScoreDocument } from '@shared/domain/score'
import { WATERFALL_MODES } from '@shared/ui/workspace'
import { parseMidiMessage } from '../midi/messages'
import { useMidiConnection, useMidiMessages } from '../midi/useMidiConnection'
import { useEditorUi } from '../stores/editorUiStore'
import { isAudible, usePlayback } from '../stores/playbackStore'
import { useWorkspaceSettings } from '../stores/workspaceSettingsStore'
import { useThemeColors } from '../theme/colors'
import { Select } from '../ui/Select'
import { HandLegend, Stage } from '../ui/Stage'
import {
  createLiveNotes,
  liveScene,
  pausedScene,
  playingScene,
  scoreNotes
} from '../waterfall/scenes'
import { KEYBOARD } from '../waterfall/stage'
import { createStageRenderer, type StageRenderer } from '../waterfall/stageRenderer'

/**
 * La cascada y el piano (SONA-67, H-042). React solo pone los lienzos y los
 * controles: las notas van por fuera y las dibuja `createStageRenderer`.
 */
export function WorkspaceStage({ document }: { document: ScoreDocument }): React.JSX.Element {
  const { t } = useTranslation('workspace')
  const mode = useEditorUi((state) => state.mode)
  const playing = usePlayback((state) => state.status === 'playing')
  const position = usePlayback((state) => state.seconds)
  const hands = usePlayback((state) => state.hands)
  // En marcha el tiempo sale del audio: que el cursor avance no cambia la escena.
  const cursor = useEditorUi((state) => (playing ? null : state.cursorMeasureId))
  const waterfallMode = useWorkspaceSettings((state) => state.waterfallMode)
  const setWaterfallMode = useWorkspaceSettings((state) => state.setWaterfallMode)
  const saveFailed = useWorkspaceSettings((state) => state.saveFailed)

  const magicTooSlow = useWorkspaceSettings((state) => state.magicTooSlow)
  const reportMagicTooSlow = useWorkspaceSettings((state) => state.reportMagicTooSlow)

  const waterfallRef = useRef<HTMLCanvasElement>(null)
  const keyboardRef = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<StageRenderer>(null)
  const [stage, setStage] = useState<HTMLElement | null>(null)
  const { stage: colors, highContrast } = useThemeColors(stage)

  const [live] = useState(createLiveNotes)
  useMidiMessages(({ data, timeStamp }) => {
    const event = parseMidiMessage(data)
    if (!event) return
    live.handle(event, timeStamp / 1000)
    renderer.current?.invalidate()
  })

  // Si el piano se desconecta o se cambia por otro, no llegará el final de lo pulsado.
  const connection = useMidiConnection()
  const inputId = connection.status === 'ready' ? connection.selectedId : null
  useEffect(
    () => () => {
      live.release(performance.now() / 1000)
      renderer.current?.invalidate()
    },
    [inputId, live]
  )

  const playback = mode === 'playback'
  const score = useMemo(() => (playback ? scoreNotes(document) : null), [document, playback])
  const scene = useMemo(() => {
    if (!score) return liveScene(live)
    if (playing) {
      return playingScene(score.notes, { position, sounds: (note) => isAudible(note, hands) }, live)
    }
    return pausedScene(score.notes, score.measureStarts.get(cursor ?? '') ?? 0, live)
  }, [cursor, hands, live, playing, position, score])

  // Se dibuja la más sencilla que permitan los ajustes (ADR 0014 D13). La luz vale
  // 0 con movimiento reducido, alto contraste y colores del sistema.
  const magicAllowed = colors.fx.intensity > 0
  const magic = waterfallMode === 'magic' && !playback && magicAllowed && !magicTooSlow

  useEffect(() => {
    if (!keyboardRef.current) return
    const created = createStageRenderer({
      waterfall: waterfallRef.current,
      keyboard: keyboardRef.current,
      scene,
      colors,
      bold: highContrast,
      magic: magic ? { onSlow: reportMagicTooSlow } : null
    })
    renderer.current = created
    return () => {
      created.dispose()
      renderer.current = null
    }
  }, [scene, colors, highContrast, waterfallMode, magic, reportMagicTooSlow])

  // La mágica adorna lo que se toca: en Reproducir no se ofrece y se ve la simple. La
  // elección no se pierde: vuelve en Tocar/Grabar.
  const options = playback ? WATERFALL_MODES.filter((value) => value !== 'magic') : WATERFALL_MODES
  const shownMode = playback && waterfallMode === 'magic' ? 'simple' : waterfallMode

  const magicNotice =
    shownMode === 'magic' &&
    (!magicAllowed ? t('waterfall.magicOff') : magicTooSlow && t('waterfall.magicTooSlow'))
  const hidden = mode === 'edit' && 'hidden'
  return (
    <>
      {/* Sin hueco con el piano: las notas salen de sus teclas. */}
      <section
        aria-label={t('zones.waterfall')}
        className={clsx('-mb-2 flex min-h-0 flex-col', hidden)}
      >
        <Stage className="flex min-h-0 flex-1 flex-col rounded-t-md px-2 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pb-2">
            <Select
              label={t('waterfall.mode')}
              value={shownMode}
              className="flex-row! items-center gap-2!"
              onChange={(event) => {
                const next = WATERFALL_MODES.find((value) => value === event.target.value)
                if (next) void setWaterfallMode(next)
              }}
            >
              {options.map((value) => (
                <option key={value} value={value}>
                  {t(`waterfall.modes.${value}`)}
                </option>
              ))}
            </Select>
            <HandLegend />
            <p role="status" className="w-full text-sm empty:hidden">
              {saveFailed ? t('waterfall.saveFailed') : magicNotice}
            </p>
          </div>
          {waterfallMode !== 'none' && (
            <div
              role="img"
              aria-label={t(playback ? 'waterfall.falling' : 'waterfall.rising')}
              className="relative min-h-0 flex-1"
            >
              {/* Fuera del flujo: el lienzo no decide el alto de su hueco. */}
              <canvas ref={waterfallRef} className="absolute inset-0 size-full" />
            </div>
          )}
        </Stage>
      </section>
      <section ref={setStage} aria-label={t('zones.piano')} className={clsx(hidden)}>
        <Stage className="rounded-b-md px-2 pb-2">
          <div role="img" aria-label={t('zones.keyboard')}>
            <canvas
              ref={keyboardRef}
              className="block w-full"
              style={{ aspectRatio: `${KEYBOARD.width} / ${KEYBOARD.height}` }}
            />
          </div>
        </Stage>
      </section>
    </>
  )
}
