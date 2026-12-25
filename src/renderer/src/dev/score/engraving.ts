import {
  Accidental,
  Beam,
  Dot,
  Formatter,
  Fraction,
  GhostNote,
  Renderer,
  Stave,
  StaveConnector,
  StaveNote,
  StaveTie,
  Stem,
  Tuplet,
  Voice,
  type RenderContext,
  type StemmableNote
} from 'vexflow/core'
import type { ScoreColors } from '../../theme/colors'
import type { NoteBox, SystemGeometry } from './hitTest'
import {
  beamGroups,
  findTies,
  visibleAccidentals,
  WHOLE,
  type SampleEvent,
  type SampleMeasure,
  type SampleScore,
  type SampleTie,
  type SampleVoice,
  type Staff
} from './sampleScore'

/**
 * Dibujo de la partitura con VexFlow para la prueba S1 (SONA-12, ADR 0003 D5):
 * medir compases → repartir en sistemas → dibujar un `<svg>` por sistema. Es
 * código de prueba; el motor real saldrá de aquí con el modelo de SONA-58.
 */

const STAFFS = ['right', 'left'] as const
const CLEF: Record<Staff, 'treble' | 'bass'> = { right: 'treble', left: 'bass' }
const STAFF_Y: Record<Staff, number> = { right: 66, left: 176 }
export const SYSTEM_HEIGHT = 316
/** Sube el tempo por encima de plicas y tresillos. */
const TEMPO_SHIFT = -52
/** Sitio para la llave a la izquierda del pentagrama. */
const LEFT_MARGIN = 24
const RIGHT_MARGIN = 2
/** Sitio tras la armadura para que se vea la ligadura que viene de la línea anterior. */
const INCOMING_TIE_SPACE = 16
/** Aire dentro del compás, además de lo que ocupan las notas. */
const MEASURE_PADDING = 36

/**
 * Altura de los silencios: centrados con una voz, separados con dos. El de
 * redonda cuelga de su línea, así que va una línea más arriba.
 */
const REST_KEY: Record<Staff, Record<'single' | 'upper' | 'lower', string>> = {
  right: { single: 'b/4', upper: 'f/5', lower: 'e/4' },
  left: { single: 'd/3', upper: 'a/3', lower: 'g/2' }
}

const WHOLE_REST_KEY: typeof REST_KEY = {
  right: { single: 'd/5', upper: 'f/5', lower: 'g/4' },
  left: { single: 'f/3', upper: 'a/3', lower: 'b/2' }
}

interface BuiltMeasure {
  voices: Record<Staff, Voice[]>
  all: Voice[]
  beams: Beam[]
  tuplets: Tuplet[]
  /** Dónde está cada nota: su `StaveNote`, su posición en el acorde y su voz. */
  notes: Map<string, { note: StaveNote; index: number; voice: number; voiceCount: number }>
  events: { event: SampleEvent; note: StaveNote; staff: Staff; voice: number }[]
  /** Puntillos de la voz 2, que bajan al espacio de abajo. */
  lowerDots: { note: StaveNote; index: number; dot: Dot }[]
}

const SIGN = { [-1]: 'b', 0: '', 1: '#' } as const

function sameRest(a: SampleEvent, b: SampleEvent): boolean {
  return (
    a.notes.length === 0 &&
    b.notes.length === 0 &&
    !a.hidden &&
    !b.hidden &&
    a.start === b.start &&
    a.length === b.length
  )
}

function buildVoice(
  score: SampleScore,
  staff: Staff,
  voices: readonly SampleVoice[],
  voiceIndex: number,
  accidentals: ReturnType<typeof visibleAccidentals>,
  built: BuiltMeasure
): void {
  const events = voices[voiceIndex]!
  const other = voices[1 - voiceIndex]
  const shared = voices.length > 1
  const direction = voiceIndex === 0 ? Stem.UP : Stem.DOWN

  const notes = events.map((event): StemmableNote => {
    const isRest = event.notes.length === 0
    // Dos silencios iguales a la vez: uno solo, centrado (lo pone la voz 1).
    const merged = isRest && (other?.some((candidate) => sameRest(event, candidate)) ?? false)
    const duration = `${event.base}${isRest ? 'r' : ''}`
    if (event.hidden || (merged && voiceIndex === 1)) {
      return new GhostNote({ duration, dots: event.dots })
    }
    const place = !shared || merged ? 'single' : voiceIndex === 0 ? 'upper' : 'lower'
    const note = new StaveNote({
      clef: CLEF[staff],
      keys: isRest
        ? [(event.base === 1 ? WHOLE_REST_KEY : REST_KEY)[staff][place]]
        : event.notes.map(({ step, alter, octave }) => `${step}${SIGN[alter]}/${octave}`),
      duration,
      dots: event.dots,
      ...(shared ? { stemDirection: direction } : { autoStem: true }),
      ...(event.wholeMeasure
        ? { alignCenter: true, durationOverride: new Fraction(event.length * 4096, WHOLE / 4) }
        : {})
    })
    event.notes.forEach((source, index) => {
      const sign = accidentals.get(source.id)
      if (sign) note.addModifier(new Accidental(sign), index)
      built.notes.set(source.id, { note, index, voice: voiceIndex, voiceCount: voices.length })
    })
    if (event.dots) {
      Dot.buildAndAttach([note], { all: true })
      if (shared && voiceIndex === 1 && !isRest) {
        for (const dot of Dot.getDots(note)) {
          built.lowerDots.push({ note, index: dot.getIndex() ?? 0, dot })
        }
      }
    }
    built.events.push({ event, note, staff, voice: voiceIndex })
    return note
  })

  const groups = beamGroups(events, score.beats, score.beatValue)
  for (const group of groups) {
    built.beams.push(
      new Beam(
        group.map((index) => notes[index]!),
        !shared
      )
    )
  }

  const triplets = new Set(events.map((event) => event.triplet).filter((id) => id !== null))
  for (const id of triplets) {
    const members = events.flatMap((event, index) => (event.triplet === id ? [index] : []))
    const beamed = groups.some((group) => members.every((index) => group.includes(index)))
    built.tuplets.push(
      new Tuplet(
        members.map((index) => notes[index]!),
        {
          numNotes: 3,
          notesOccupied: 2,
          bracketed: !beamed,
          location: shared && voiceIndex === 1 ? Tuplet.LOCATION_BOTTOM : Tuplet.LOCATION_TOP
        }
      )
    )
  }

  const voice = new Voice({ numBeats: score.beats, beatValue: score.beatValue })
  voice.setStrict(false)
  voice.addTickables(notes)
  built.voices[staff].push(voice)
  built.all.push(voice)
}

function buildMeasure(
  score: SampleScore,
  measure: SampleMeasure,
  tiedInto: ReadonlySet<string>
): BuiltMeasure {
  const built: BuiltMeasure = {
    voices: { right: [], left: [] },
    all: [],
    beams: [],
    tuplets: [],
    notes: new Map(),
    events: [],
    lowerDots: []
  }
  for (const staff of STAFFS) {
    const voices = measure[staff]
    const accidentals = visibleAccidentals(voices, score.key, tiedInto)
    voices.forEach((_, index) => buildVoice(score, staff, voices, index, accidentals, built))
  }
  return built
}

function joinedFormatter(built: BuiltMeasure): Formatter {
  const formatter = new Formatter()
  for (const staff of STAFFS) formatter.joinVoices(built.voices[staff])
  return formatter
}

/** Retoques de los puntillos que VexFlow no hace. Tras dar formato, antes de dibujar. */
function adjustDots(built: BuiltMeasure): void {
  for (const { note, index, dot } of built.lowerDots) {
    // Solo si la cabeza está en una línea; en un espacio, el puntillo no se mueve.
    if (Number.isInteger(note.getKeyProps()[index]!.line)) dot.setDotShiftY(0.5)
  }
  // Si la cabeza de la voz 2 se aparta a la derecha, taparía el puntillo de la 1.
  for (const upper of built.events) {
    if (upper.voice !== 0 || upper.event.dots === 0 || upper.event.notes.length === 0) continue
    const lower = built.events.find(
      (other) =>
        other.voice === 1 && other.staff === upper.staff && other.event.start === upper.event.start
    )
    const shift = lower?.note.getXShift() ?? 0
    if (shift <= 0) continue
    for (const dot of Dot.getDots(upper.note)) dot.setXShift(dot.getXShift() + shift)
  }
}

function createStave(
  score: SampleScore,
  staff: Staff,
  x: number,
  width: number,
  position: { firstOfSystem: boolean; firstOfScore: boolean }
): Stave {
  const stave = new Stave(x, STAFF_Y[staff], width)
  if (position.firstOfSystem) stave.addClef(CLEF[staff]).addKeySignature(score.key)
  if (position.firstOfScore) stave.addTimeSignature(`${score.beats}/${score.beatValue}`)
  return stave
}

/** Lo que ocupan clave, armadura y compás al principio de un sistema. */
function prefixWidth(score: SampleScore, firstOfScore: boolean): number {
  return Math.max(
    ...STAFFS.map((staff) => {
      const stave = createStave(score, staff, 0, 500, { firstOfSystem: true, firstOfScore })
      return stave.getNoteStartX() + (firstOfScore ? 0 : INCOMING_TIE_SPACE)
    })
  )
}

export interface ScoreLayout {
  score: SampleScore
  width: number
  ties: SampleTie[]
  tiedInto: Set<string>
  systems: { from: number; widths: number[] }[]
}

/**
 * Anchos mínimos ya medidos. Se indexan por el objeto compás: si no cambia, no
 * se vuelve a medir (ADR 0003 D1).
 */
export type WidthCache = WeakMap<SampleMeasure, number>

/** Mide cada compás, reparte en sistemas y estira cada sistema hasta el ancho. */
export function layoutScore(
  score: SampleScore,
  width: number,
  cache: WidthCache = new WeakMap()
): ScoreLayout {
  const ties = findTies(score.measures)
  const tiedInto = new Set(ties.map((tie) => tie.to))
  const minimums = score.measures.map((measure) => {
    const known = cache.get(measure)
    if (known !== undefined) return known
    const built = buildMeasure(score, measure, tiedInto)
    const min =
      Math.ceil(joinedFormatter(built).preCalculateMinTotalWidth(built.all)) + MEASURE_PADDING
    cache.set(measure, min)
    return min
  })

  const available = width - LEFT_MARGIN - RIGHT_MARGIN
  const firstPrefix = prefixWidth(score, true)
  const otherPrefix = prefixWidth(score, false)
  const systems: ScoreLayout['systems'] = []
  let from = 0
  while (from < minimums.length) {
    const prefix = from === 0 ? firstPrefix : otherPrefix
    let used = prefix + minimums[from]!
    let to = from + 1
    while (to < minimums.length && used + minimums[to]! <= available) used += minimums[to++]!
    const row = minimums.slice(from, to)
    const content = row.reduce((sum, value) => sum + value, 0)
    // El último sistema no se estira si quedaría muy abierto.
    const stretch = (available - prefix) / content
    const factor = to === minimums.length && stretch > 1.6 ? 1.3 : stretch
    systems.push({
      from,
      widths: row.map((value, index) => value * factor + (index === 0 ? prefix : 0))
    })
    from = to
  }
  return { score, width, ties, tiedInto, systems }
}

function drawTies(
  layout: ScoreLayout,
  context: RenderContext,
  placed: BuiltMeasure['notes']
): void {
  for (const tie of layout.ties) {
    const from = placed.get(tie.from)
    const to = placed.get(tie.to)
    const known = from ?? to
    if (!known) continue
    // Si falta un extremo, está en otro sistema: VexFlow dibuja media ligadura.
    const curve = new StaveTie({
      firstNote: from?.note ?? null,
      lastNote: to?.note ?? null,
      firstIndexes: [known.index],
      lastIndexes: [to?.index ?? known.index]
    })
    // En VexFlow, -1 curva hacia arriba y 1 hacia abajo.
    if (known.voiceCount > 1) curve.setDirection(known.voice === 0 ? -1 : 1)
    curve.setContext(context).draw()
  }
}

/** Dibuja un sistema en `host` (lo vacía antes) y devuelve dónde ha quedado cada cosa. */
export function drawSystem(
  layout: ScoreLayout,
  systemIndex: number,
  host: HTMLDivElement,
  colors: ScoreColors
): SystemGeometry {
  const { score } = layout
  const system = layout.systems[systemIndex]!
  host.replaceChildren()
  const context = new Renderer(host, Renderer.Backends.SVG)
    .resize(layout.width, SYSTEM_HEIGHT)
    .getContext()
  // Hacen falta los dos: el color del contexto y el estilo por defecto, que quita
  // el negro propio de plicas y líneas.
  context.setFillStyle(colors.ink)
  context.setStrokeStyle(colors.ink)
  context.setDefaultStyle({ fillStyle: colors.ink, strokeStyle: colors.ink })

  const placed: BuiltMeasure['notes'] = new Map()
  const geometry: SystemGeometry = { notes: [], measures: [], top: 0, bottom: 0 }
  let x = LEFT_MARGIN

  system.widths.forEach((width, offset) => {
    const measure = score.measures[system.from + offset]!
    const position = {
      firstOfSystem: offset === 0,
      firstOfScore: system.from + offset === 0
    }
    const staves = {
      right: createStave(score, 'right', x, width, position),
      left: createStave(score, 'left', x, width, position)
    }
    const startX =
      Math.max(staves.right.getNoteStartX(), staves.left.getNoteStartX()) +
      (position.firstOfSystem && !position.firstOfScore ? INCOMING_TIE_SPACE : 0)
    for (const staff of STAFFS) {
      staves[staff].setNoteStartX(startX)
      if (position.firstOfScore && staff === 'right') {
        const compound = score.beatValue === 8 && score.beats % 3 === 0
        staves[staff].setTempo(
          { duration: 'q', dots: compound ? 1 : 0, bpm: score.bpm },
          TEMPO_SHIFT
        )
      }
      staves[staff].setContext(context).draw()
    }

    const connect = (type: 'brace' | 'singleLeft' | 'singleRight'): void => {
      new StaveConnector(staves.right, staves.left).setType(type).setContext(context).draw()
    }
    if (position.firstOfSystem) {
      connect('brace')
      connect('singleLeft')
    }
    connect('singleRight')

    const built = buildMeasure(score, measure, layout.tiedInto)
    for (const staff of STAFFS) {
      for (const voice of built.voices[staff]) voice.setStave(staves[staff])
    }
    const formatter = joinedFormatter(built)
    formatter.format(built.all, staves.right.getNoteEndX() - startX - Stave.defaultPadding)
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

    for (const { event, note } of built.events) {
      if (event.notes.length === 0) continue
      const heads = note.getHeadInk()
      event.notes.forEach((source, index) => {
        const head = heads[index]!
        const box: NoteBox = {
          noteId: source.id,
          eventId: event.id,
          measureId: measure.id,
          x: head.getX(),
          y: head.getY(),
          width: head.getW(),
          height: head.getH()
        }
        geometry.notes.push(box)
      })
    }
    for (const [id, place] of built.notes) placed.set(id, place)
    geometry.measures.push({ measureId: measure.id, x, width })
    geometry.top = staves.right.getYForLine(0)
    geometry.bottom = staves.left.getYForLine(4)
    x += width
  })

  drawTies(layout, context, placed)
  return geometry
}
