import { Stave } from 'vexflow/core'
import { equals } from '@shared/domain/fraction'
import type { Id, StaffPair } from '@shared/domain/score'
import type { ScoreView, ViewMeasure } from '@shared/domain/view'
import {
  allVoices,
  buildMeasure,
  joinedFormatter,
  STAFFS,
  type BuiltMeasure,
  type StaffIndex
} from './buildMeasure'

/**
 * Maquetación (ADR 0003 D1): mide cada compás, los reparte en sistemas y calcula
 * el alto de cada uno. No dibuja.
 */

/** Distancia entre dos líneas del pentagrama. */
const SPACE = 10
export const STAFF_HEIGHT = 4 * SPACE
/** VexFlow deja este hueco entre la posición de un pentagrama y su primera línea. */
const VEX_HEADROOM = 4 * SPACE

/** Sitio para la llave a la izquierda del pentagrama. */
const LEFT_MARGIN = 24
const RIGHT_MARGIN = 2
/** Sitio tras la armadura para que se vea la ligadura que viene de la línea anterior. */
export const INCOMING_TIE_SPACE = 16
/** Aire dentro del compás, además de lo que ocupan las notas. */
const MEASURE_PADDING = 36
const MIN_MEASURE_WIDTH = 70
/** El último sistema no se estira más que esto; si haría falta, se queda más corto. */
const MAX_LAST_STRETCH = 1.6
const SHORT_LAST_STRETCH = 1.3

const EDGE = 10
/** Lo mínimo por encima y por debajo de un pentagrama: ahí asoma la clave. */
const MIN_OVERHANG = 20
const MIN_STAFF_GAP = 70
const STAFF_GAP_PADDING = 12
const TEMPO_HEIGHT = 30
const TEMPO_GAP = 8

/** Lo que sobresalen las notas de su pentagrama, en píxeles. */
interface Overhang {
  above: number
  below: number
}

/** Compás medido. Es el mismo objeto mientras no cambie nada de lo que se dibuja. */
export interface PreparedMeasure {
  measure: ViewMeasure
  previous: ViewMeasure | undefined
  minWidth: number
  overhang: [Overhang, Overhang]
}

/** Compases ya medidos, por su contenido: si no cambia, no se vuelve a medir. */
export type MeasureCache = WeakMap<StaffPair, PreparedMeasure>

const sharedCache: MeasureCache = new WeakMap()

export interface LaidMeasure {
  prepared: PreparedMeasure
  id: Id
  number: number
  preview: boolean
  x: number
  width: number
}

export interface LaidSystem {
  measures: LaidMeasure[]
  width: number
  height: number
  /** Primera línea de cada pentagrama. */
  staffTops: [number, number]
  /** Base del texto del tempo. */
  tempoY: number
  /** Acaba la partitura: lleva la barra final. */
  last: boolean
}

export interface ScoreLayout {
  width: number
  systems: LaidSystem[]
}

// --- Lo que se escribe al principio de un compás -----------------------------------

const keySpec = ({ context: { key } }: ViewMeasure): string =>
  `${key.tonic}${key.mode === 'minor' ? 'm' : ''}`
const timeSpec = ({ context: { time } }: ViewMeasure): string => `${time.beats}/${time.beatType}`

export function showsTempo({ measure, previous }: PreparedMeasure): boolean {
  const { tempo } = measure.context
  const before = previous?.context.tempo
  return (
    !before ||
    before.bpm !== tempo.bpm ||
    before.beatUnit.base !== tempo.beatUnit.base ||
    before.beatUnit.dots !== tempo.beatUnit.dots
  )
}

/** Pentagrama de un compás, con la clave, la armadura y el compás que le toquen. */
export function createStave(
  { measure, previous }: Pick<PreparedMeasure, 'measure' | 'previous'>,
  staff: StaffIndex,
  { x, top, width, first }: { x: number; top: number; width: number; first: boolean }
): Stave {
  const stave = new Stave(x, top - VEX_HEADROOM, width)
  const clef = measure.context.clefs[staff]
  const clefChanged = previous !== undefined && previous.context.clefs[staff] !== clef
  if (first) stave.addClef(clef)
  else if (clefChanged) stave.addClef(clef, 'small')
  // Un cambio de armadura dibuja también los becuadros de lo que se quita.
  const keyChanged = previous !== undefined && keySpec(previous) !== keySpec(measure)
  if (keyChanged) stave.addKeySignature(keySpec(measure), keySpec(previous))
  else if (first) stave.addKeySignature(keySpec(measure))
  if (!previous || timeSpec(previous) !== timeSpec(measure)) {
    stave.addTimeSignature(timeSpec(measure))
  }
  return stave
}

/** Dónde empiezan las notas, igual en las dos manos. */
export function noteStartX(staves: readonly Stave[], incomingTies: boolean): number {
  const start = Math.max(...staves.map((stave) => stave.getNoteStartX()))
  return start + (incomingTies ? INCOMING_TIE_SPACE : 0)
}

const prefixWidths = new Map<string, number>()

/** Ancho de lo que va antes de las notas. */
function prefixWidth(prepared: PreparedMeasure, first: boolean): number {
  const { measure, previous } = prepared
  const describe = (item: ViewMeasure | undefined): string =>
    item ? [keySpec(item), timeSpec(item), ...item.context.clefs].join() : ''
  const same = describe(measure) === describe(previous)
  if (same && !first) return 0
  const key = [first, describe(measure), describe(previous)].join('|')
  let width = prefixWidths.get(key)
  if (width === undefined) {
    const staves = STAFFS.map((staff) =>
      createStave(prepared, staff, { x: 0, top: 0, width: 500, first })
    )
    // Lo que VexFlow deja siempre ya está en el aire de cada compás.
    const plain = first ? 0 : new Stave(0, 0, 500).getNoteStartX()
    width = noteStartX(staves, first && previous !== undefined) - plain
    prefixWidths.set(key, width)
  }
  return width
}

// --- Medir -------------------------------------------------------------------------

/**
 * Cuánto sobresalen plicas, cabezas, silencios y tresillos. Es una estimación
 * algo holgada: se necesita antes de dibujar, para reservar el alto.
 */
function overhangOf(built: BuiltMeasure, staff: StaffIndex): Overhang {
  let above = 0
  let below = 0
  for (const { note, isRest, value, inTuplet, ...event } of built.events) {
    if (event.staff !== staff) continue
    const lines = note.getKeyProps().map(({ line }) => line)
    // En VexFlow, la primera línea por abajo es la 1 y la de arriba, la 5.
    const top = (Math.max(...lines) - 5) * SPACE
    const bottom = (1 - Math.min(...lines)) * SPACE
    const hasStem = !isRest && value.base > 1
    // Una barra inclinada o con varias líneas alarga la plica.
    const stem = hasStem ? 35 + (value.base >= 8 ? 10 : 0) + (value.base >= 32 ? 15 : 0) : 0
    const up = hasStem && note.getStemDirection() === 1
    const head = isRest ? 15 : 20
    const tupletAbove = inTuplet && event.voice === 0 ? 25 : 0
    const tupletBelow = inTuplet && event.voice === 1 ? 25 : 0
    above = Math.max(above, top + Math.max(up ? stem : 0, head) + tupletAbove)
    below = Math.max(below, bottom + Math.max(hasStem && !up ? stem : 0, head) + tupletBelow)
  }
  return { above, below }
}

function sameContext(a: ViewMeasure | undefined, b: ViewMeasure | undefined): boolean {
  if (!a || !b) return a === b
  return (
    a.staves === b.staves &&
    a.context.key === b.context.key &&
    a.context.time === b.context.time &&
    a.context.tempo === b.context.tempo &&
    equals(a.context.length, b.context.length) &&
    a.context.clefs.every((clef, staff) => clef === b.context.clefs[staff])
  )
}

function prepare(
  measure: ViewMeasure,
  previous: ViewMeasure | undefined,
  cache: MeasureCache
): PreparedMeasure {
  const known = cache.get(measure.staves)
  // Las alteraciones y las ligaduras dependen también del compás anterior.
  if (known && sameContext(known.measure, measure) && sameContext(known.previous, previous)) {
    return known
  }
  const built = buildMeasure(measure, previous)
  const content = joinedFormatter(built).preCalculateMinTotalWidth(allVoices(built))
  const prepared: PreparedMeasure = {
    measure,
    previous,
    minWidth: Math.max(Math.ceil(content) + MEASURE_PADDING, MIN_MEASURE_WIDTH),
    overhang: [overhangOf(built, 0), overhangOf(built, 1)]
  }
  cache.set(measure.staves, prepared)
  return prepared
}

// --- Repartir ----------------------------------------------------------------------

/** Reparte los compases en filas: en cada una, todos los que quepan. */
export function breakIntoSystems(
  measures: readonly { width: number; prefix: number; firstPrefix: number }[],
  available: number
): { from: number; to: number }[] {
  const rows: { from: number; to: number }[] = []
  let from = 0
  while (from < measures.length) {
    let used = measures[from]!.firstPrefix + measures[from]!.width
    let to = from + 1
    while (to < measures.length) {
      used += measures[to]!.prefix + measures[to]!.width
      if (used > available) break
      to++
    }
    rows.push({ from, to })
    from = to
  }
  return rows
}

function placeVertically(
  measures: readonly PreparedMeasure[]
): Pick<LaidSystem, 'height' | 'staffTops' | 'tempoY'> {
  const max = (staff: StaffIndex, side: keyof Overhang): number =>
    Math.max(...measures.map(({ overhang }) => overhang[staff][side]))
  const above = Math.max(MIN_OVERHANG, max(0, 'above'))
  const right = EDGE + (measures.some(showsTempo) ? TEMPO_HEIGHT : 0) + above
  const gap = Math.max(MIN_STAFF_GAP, max(0, 'below') + max(1, 'above') + STAFF_GAP_PADDING)
  const left = right + STAFF_HEIGHT + gap
  return {
    staffTops: [right, left],
    tempoY: right - above - TEMPO_GAP,
    height: Math.ceil(left + STAFF_HEIGHT + Math.max(MIN_OVERHANG, max(1, 'below')) + EDGE)
  }
}

/**
 * Maqueta la vista para un ancho. Si un compás no cabe ni solo, el resultado es
 * más ancho de lo pedido. Hay que cargar antes la fuente (`loadMusicFont`).
 */
export function layoutScore(
  view: ScoreView,
  requestedWidth: number,
  cache: MeasureCache = sharedCache
): ScoreLayout {
  const items = view.measures.map((measure, index) => {
    const prepared = prepare(measure, view.measures[index - 1], cache)
    return {
      measure,
      prepared,
      width: prepared.minWidth,
      prefix: prefixWidth(prepared, false),
      firstPrefix: prefixWidth(prepared, true)
    }
  })
  const margins = LEFT_MARGIN + RIGHT_MARGIN
  const width = Math.max(
    requestedWidth,
    ...items.map((item) => Math.ceil(item.firstPrefix + item.width + margins))
  )
  const available = width - margins

  const systems = breakIntoSystems(items, available).map(({ from, to }): LaidSystem => {
    const row = items.slice(from, to)
    const last = to === items.length
    const prefixes = row.map((item, index) => (index === 0 ? item.firstPrefix : item.prefix))
    const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0)
    const stretch = (available - sum(prefixes)) / sum(row.map((item) => item.width))
    const factor = last && stretch > MAX_LAST_STRETCH ? SHORT_LAST_STRETCH : stretch
    let x = LEFT_MARGIN
    const measures = row.map(({ measure, prepared, width: min }, index): LaidMeasure => {
      const laid = {
        prepared,
        id: measure.id,
        number: measure.number,
        preview: measure.preview,
        x,
        width: prefixes[index]! + min * factor
      }
      x += laid.width
      return laid
    })
    return { measures, width, last, ...placeVertically(row.map((item) => item.prepared)) }
  })
  return { width, systems }
}

/** Los dos sistemas se dibujan igual: no hace falta volver a pintarlo. */
export function sameSystem(a: LaidSystem, b: LaidSystem): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.tempoY === b.tempoY &&
    a.last === b.last &&
    a.staffTops.every((top, staff) => top === b.staffTops[staff]) &&
    a.measures.length === b.measures.length &&
    a.measures.every((measure, index) => {
      const other = b.measures[index]!
      return (
        measure.prepared === other.prepared &&
        measure.id === other.id &&
        measure.number === other.number &&
        measure.preview === other.preview &&
        measure.x === other.x &&
        measure.width === other.width
      )
    })
  )
}
