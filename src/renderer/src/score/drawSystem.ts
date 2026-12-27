import {
  Barline,
  Renderer,
  Stave,
  StaveConnector,
  StaveTie,
  type RenderContext,
  type StaveConnectorType
} from 'vexflow/core'
import type { NoteValue } from '@shared/domain/score'
import type { ScoreColors } from '../theme/colors'
import {
  adjustDots,
  allVoices,
  buildMeasure,
  joinedFormatter,
  STAFFS,
  type BuiltMeasure
} from './buildMeasure'
import type { NoteBox, SystemGeometry } from './hitTest'
import {
  createStave,
  noteStartX,
  showsTempo,
  STAFF_HEIGHT,
  type LaidMeasure,
  type LaidSystem
} from './layout'
import { tiesOf } from './ties'

/** Dibujo de un sistema en su propio `<svg>` (ADR 0003 D1). */

/** Figura del tempo como la llama VexFlow. */
const TEMPO_DURATIONS: Record<NoteValue['base'], string> = {
  1: 'w',
  2: 'h',
  4: 'q',
  8: '8',
  16: '16',
  32: '32',
  64: '64'
}

function drawTies(system: LaidSystem, context: RenderContext, notes: BuiltMeasure['notes']): void {
  const ties = tiesOf(
    system.measures.map(({ prepared }) => prepared.measure.staves),
    system.measures[0]?.prepared.previous?.staves,
    !system.last
  )
  for (const tie of ties) {
    const from = tie.from ? notes.get(tie.from) : undefined
    const to = tie.to ? notes.get(tie.to) : undefined
    const known = from ?? to
    if (!known) continue
    // Con un solo extremo, VexFlow dibuja media ligadura hasta el borde.
    const curve = new StaveTie({
      firstNote: from?.note ?? null,
      lastNote: to?.note ?? null,
      firstIndexes: [known.index],
      lastIndexes: [to?.index ?? known.index]
    })
    // En VexFlow, -1 curva hacia arriba y 1 hacia abajo.
    if (from?.shared || to?.shared) curve.setDirection(known.voice === 0 ? -1 : 1)
    curve.setContext(context).draw()
  }
}

function noteBoxes(built: BuiltMeasure, measureId: string): NoteBox[] {
  return [...built.notes].map(([noteId, { note, index, eventId }]) => {
    const head = note.getHeadInk()[index]!
    return {
      noteId,
      eventId,
      measureId,
      x: head.getX(),
      y: head.getY(),
      width: head.getW(),
      height: head.getH()
    }
  })
}

function drawMeasure(
  system: LaidSystem,
  laid: LaidMeasure,
  { first, last }: { first: boolean; last: boolean },
  context: RenderContext
): { built: BuiltMeasure; startX: number } {
  const { prepared, x, width } = laid
  const { measure, previous } = prepared
  const staves = STAFFS.map((staff) =>
    createStave(prepared, staff, { x, top: system.staffTops[staff], width, first })
  ) as [Stave, Stave]
  const startX = noteStartX(staves, first && previous !== undefined)
  if (showsTempo(prepared)) {
    const { bpm, beatUnit } = measure.context.tempo
    staves[0].setTempo(
      { duration: TEMPO_DURATIONS[beatUnit.base], dots: beatUnit.dots, bpm },
      system.tempoY - staves[0].getYForTopText(1)
    )
  }
  for (const stave of staves) {
    stave.setNoteStartX(startX)
    if (last) stave.setEndBarType(Barline.type.END)
    stave.setContext(context).draw()
  }
  const connect = (type: StaveConnectorType): void => {
    new StaveConnector(...staves).setType(type).setContext(context).draw()
  }
  if (first) {
    connect('brace')
    connect('singleLeft')
  }
  connect(last ? 'boldDoubleRight' : 'singleRight')

  const built = buildMeasure(measure, previous)
  for (const staff of STAFFS) {
    for (const voice of built.voices[staff]) voice.setStave(staves[staff])
  }
  const formatter = joinedFormatter(built)
  formatter.format(allVoices(built), staves[0].getNoteEndX() - startX - Stave.defaultPadding)
  for (const staff of STAFFS) {
    for (const voice of built.voices[staff]) {
      for (const note of voice.getTickables()) note.setStave(staves[staff])
    }
  }
  formatter.postFormat()
  adjustDots(built)
  for (const staff of STAFFS) {
    for (const voice of built.voices[staff]) voice.draw(context, staves[staff])
  }
  for (const beam of built.beams) beam.setContext(context).draw()
  for (const tuplet of built.tuplets) tuplet.setContext(context).draw()
  return { built, startX }
}

/** Dibuja un sistema en `host` (lo vacía antes) y devuelve dónde ha quedado cada nota. */
export function drawSystem(
  system: LaidSystem,
  host: HTMLDivElement,
  colors: Pick<ScoreColors, 'ink'>
): SystemGeometry {
  host.replaceChildren()
  const context = new Renderer(host, Renderer.Backends.SVG)
    .resize(system.width, system.height)
    .getContext()
  // Hacen falta los dos: el color del contexto y el estilo por defecto, que quita
  // el negro propio de plicas y líneas.
  context.setFillStyle(colors.ink)
  context.setStrokeStyle(colors.ink)
  context.setDefaultStyle({ fillStyle: colors.ink, strokeStyle: colors.ink })

  const notes: BuiltMeasure['notes'] = new Map()
  const geometry: SystemGeometry = {
    notes: [],
    measures: [],
    top: system.staffTops[0],
    bottom: system.staffTops[1] + STAFF_HEIGHT
  }
  system.measures.forEach((laid, index) => {
    const position = {
      first: index === 0,
      last: system.last && index === system.measures.length - 1
    }
    const { built, startX } = drawMeasure(system, laid, position, context)
    geometry.measures.push({ measureId: laid.id, x: laid.x, width: laid.width, startX })
    geometry.notes.push(...noteBoxes(built, laid.id))
    for (const [id, placed] of built.notes) notes.set(id, placed)
  })
  drawTies(system, context, notes)
  return geometry
}
