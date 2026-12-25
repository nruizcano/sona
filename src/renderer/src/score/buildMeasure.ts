import {
  Accidental,
  Beam,
  Dot,
  Formatter,
  Fraction as VexFraction,
  GhostNote,
  StaveNote,
  Stem,
  Tuplet,
  Voice as VexVoice,
  type StemmableNote
} from 'vexflow/core'
import { add, compare, equals, ZERO, type Fraction } from '@shared/domain/fraction'
import {
  durationOf,
  timeSignatureDuration,
  voiceDuration,
  type Clef,
  type Id,
  type NoteValue,
  type StaffPair,
  type Voice,
  type VoiceEvent
} from '@shared/domain/score'
import type { ViewMeasure } from '@shared/domain/view'
import { accidentalsToDisplay, beamGroups } from '@shared/music'
import { diatonicIndex } from '@shared/music/format/pitch'

/**
 * Un compás convertido en notas de VexFlow (ADR 0003 D1), con las reglas de
 * `docs/musica/notacion-mvp.md` §3 y §4. No dibuja: sirve para medir y para
 * dibujar. VexFlow cambia estos objetos al darles formato, así que se construyen
 * cada vez.
 */

/** 0 = mano derecha, 1 = mano izquierda. */
export const STAFFS = [0, 1] as const
export type StaffIndex = (typeof STAFFS)[number]

type RestPlace = 'single' | 'upper' | 'lower'

/**
 * Altura de los silencios: centrados con una voz, separados con dos. El de
 * redonda cuelga de su línea, así que va una línea más arriba.
 */
const REST_KEY: Record<Clef, Record<RestPlace, string>> = {
  treble: { single: 'b/4', upper: 'f/5', lower: 'e/4' },
  bass: { single: 'd/3', upper: 'a/3', lower: 'g/2' }
}
const WHOLE_REST_KEY: typeof REST_KEY = {
  treble: { single: 'd/5', upper: 'f/5', lower: 'g/4' },
  bass: { single: 'f/3', upper: 'a/3', lower: 'b/2' }
}

const SIGNS = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: '##' } as const

/** *Ticks* de VexFlow en una redonda. */
const VEX_WHOLE = 16384

export interface PlacedNote {
  note: StaveNote
  /** Posición en el acorde, de grave a aguda. */
  index: number
  eventId: Id
  voice: number
  /** Hay dos voces en su pentagrama. */
  shared: boolean
}

export interface BuiltEvent {
  note: StaveNote
  staff: StaffIndex
  voice: number
  start: Fraction
  value: NoteValue
  isRest: boolean
  /** Lleva un corchete o un número de tresillo. */
  inTuplet: boolean
}

export interface BuiltMeasure {
  voices: [VexVoice[], VexVoice[]]
  beams: Beam[]
  tuplets: Tuplet[]
  events: BuiltEvent[]
  notes: Map<Id, PlacedNote>
}

export function allVoices(built: BuiltMeasure): VexVoice[] {
  return built.voices.flat()
}

/** Prepara las voces de los dos pentagramas para alinearlas entre sí. */
export function joinedFormatter(built: BuiltMeasure): Formatter {
  const formatter = new Formatter()
  for (const staff of STAFFS) formatter.joinVoices(built.voices[staff])
  return formatter
}

function startsOf(voice: Voice): Fraction[] {
  let position = ZERO
  return voice.events.map((event) => {
    const start = position
    position = add(position, durationOf(event.value))
    return start
  })
}

const isSilent = (voice: Voice): boolean => voice.events.every((event) => event.kind === 'rest')

/** Dos silencios visibles que coinciden en las dos voces: se dibuja uno, centrado. */
function hasSameRest(event: VoiceEvent, start: Fraction, other: Voice | undefined): boolean {
  if (event.kind !== 'rest' || event.hidden || !other) return false
  const starts = startsOf(other)
  return other.events.some(
    (candidate, index) =>
      candidate.kind === 'rest' &&
      !candidate.hidden &&
      equals(starts[index]!, start) &&
      equals(durationOf(candidate.value), durationOf(event.value))
  )
}

interface VoiceInput {
  measure: ViewMeasure
  staff: StaffIndex
  voices: readonly Voice[]
  voiceIndex: number
  accidentals: ReturnType<typeof accidentalsToDisplay>
}

/** Silencio de compás: uno de redonda centrado, dure lo que dure el compás. */
function measureRest(
  { measure, staff, voices, voiceIndex }: VoiceInput,
  hidden: boolean
): StemmableNote {
  const { length, clefs } = measure.context
  const durationOverride = new VexFraction(length.n * VEX_WHOLE, length.d)
  if (hidden) return new GhostNote({ duration: '1', durationOverride })
  const place = voices.length === 1 ? 'single' : voiceIndex === 0 ? 'upper' : 'lower'
  return new StaveNote({
    clef: clefs[staff],
    keys: [WHOLE_REST_KEY[clefs[staff]][place]],
    duration: '1r',
    alignCenter: true,
    durationOverride
  })
}

function buildVoice(input: VoiceInput, built: BuiltMeasure): void {
  const { measure, staff, voices, voiceIndex, accidentals } = input
  const { time, clefs, length } = measure.context
  const clef = clefs[staff]
  const voice = voices[voiceIndex]!
  const other = voices[1 - voiceIndex]
  const shared = voices.length > 1
  const starts = startsOf(voice)

  const place = (tickables: StemmableNote[]): void => {
    const vexVoice = new VexVoice({ numBeats: time.beats, beatValue: time.beatType })
    vexVoice.setStrict(false)
    vexVoice.addTickables(tickables)
    built.voices[staff].push(vexVoice)
  }

  // Una anacrusa en silencio enseña lo que dura: lleva sus silencios normales.
  if (isSilent(voice) && equals(length, timeSignatureDuration(time))) {
    const note = measureRest(
      input,
      voice.events.every((e) => e.kind === 'rest' && e.hidden)
    )
    if (note instanceof StaveNote) {
      built.events.push({
        note,
        staff,
        voice: voiceIndex,
        start: ZERO,
        value: { base: 1, dots: 0 },
        isRest: true,
        inTuplet: false
      })
    }
    place([note])
    return
  }

  const notes = voice.events.map((event, eventIndex): StemmableNote => {
    const start = starts[eventIndex]!
    const { base, dots, tuplet } = event.value
    const merged = hasSameRest(event, start, other)
    if (event.kind === 'rest' && (event.hidden || (merged && voiceIndex === 1))) {
      return new GhostNote({ duration: `${base}`, dots })
    }
    const isRest = event.kind === 'rest'
    const restPlace = !shared || merged ? 'single' : voiceIndex === 0 ? 'upper' : 'lower'
    // VexFlow quiere las notas de grave a aguda, por su sitio en el pentagrama.
    const pitches = isRest
      ? []
      : [...event.notes].sort(
          (a, b) => diatonicIndex(a.spelling) - diatonicIndex(b.spelling) || a.midi - b.midi
        )
    const note = new StaveNote({
      clef,
      keys: isRest
        ? [(base === 1 ? WHOLE_REST_KEY : REST_KEY)[clef][restPlace]]
        : pitches.map(
            ({ spelling: { step, alter, octave } }) =>
              `${step.toLowerCase()}${SIGNS[alter]}/${octave}`
          ),
      duration: `${base}${isRest ? 'r' : ''}`,
      dots,
      ...(shared ? { stemDirection: voiceIndex === 0 ? Stem.UP : Stem.DOWN } : { autoStem: true })
    })
    pitches.forEach((pitch, index) => {
      if (accidentals.has(pitch.id)) {
        note.addModifier(new Accidental(SIGNS[pitch.spelling.alter] || 'n'), index)
      }
      built.notes.set(pitch.id, { note, index, eventId: event.id, voice: voiceIndex, shared })
    })
    for (let dot = 0; dot < dots; dot++) Dot.buildAndAttach([note], { all: true })
    built.events.push({
      note,
      staff,
      voice: voiceIndex,
      start,
      value: event.value,
      isRest,
      inTuplet: tuplet !== undefined
    })
    return note
  })

  // Un borrador puede pasarse de un compás que cambió después: sin barras, pero se ve.
  const fits = compare(voiceDuration(voice), timeSignatureDuration(time)) <= 0
  const groups = fits ? beamGroups(voice, time) : []
  for (const group of groups) {
    built.beams.push(
      new Beam(
        group.map((index) => notes[index]!),
        !shared
      )
    )
  }
  addTuplets(input, notes, groups, built)
  place(notes)
}

function addTuplets(
  { voices, voiceIndex }: VoiceInput,
  notes: readonly StemmableNote[],
  beams: readonly number[][],
  built: BuiltMeasure
): void {
  const members = new Map<Id, number[]>()
  voices[voiceIndex]!.events.forEach(({ value: { tuplet } }, index) => {
    if (tuplet) members.set(tuplet.group, [...(members.get(tuplet.group) ?? []), index])
  })
  for (const indexes of members.values()) {
    const { actual, normal } = voices[voiceIndex]!.events[indexes[0]!]!.value.tuplet!
    // Si una barra ya une justo el grupo, basta el número.
    const beamed = beams.some(
      (group) => group.length === indexes.length && indexes.every((index) => group.includes(index))
    )
    const below = voices.length > 1 && voiceIndex === 1
    built.tuplets.push(
      new Tuplet(
        indexes.map((index) => notes[index]!),
        {
          numNotes: actual,
          notesOccupied: normal,
          ratioed: false,
          bracketed: !beamed,
          location: below ? Tuplet.LOCATION_BOTTOM : Tuplet.LOCATION_TOP
        }
      )
    )
  }
}

/** Construye el compás. `previous` es el anterior, para las alteraciones. */
export function buildMeasure(
  measure: ViewMeasure,
  previous: Pick<ViewMeasure, 'staves' | 'context'> | undefined
): BuiltMeasure {
  const built: BuiltMeasure = {
    voices: [[], []],
    beams: [],
    tuplets: [],
    events: [],
    notes: new Map()
  }
  for (const staff of STAFFS) {
    const content: StaffPair[number] = measure.staves[staff]
    const accidentals = accidentalsToDisplay(
      content,
      measure.context.key,
      previous && { staff: previous.staves[staff], key: previous.context.key }
    )
    const [first, second] = content.voices
    // Una voz 2 sin notas no se dibuja, ni siquiera sus silencios.
    const voices = second && !isSilent(second) ? [first, second] : [first]
    voices.forEach((_, voiceIndex) => {
      buildVoice({ measure, staff, voices, voiceIndex, accidentals }, built)
    })
  }
  return built
}

/** Retoques de los puntillos que VexFlow no hace. Tras dar formato, antes de dibujar. */
export function adjustDots(built: BuiltMeasure): void {
  for (const lower of built.events) {
    if (lower.voice !== 1) continue
    // El puntillo de la voz 2, si su cabeza está en una línea, baja al espacio de abajo.
    if (!lower.isRest) {
      for (const dot of Dot.getDots(lower.note)) {
        const { line } = lower.note.getKeyProps()[dot.getIndex() ?? 0]!
        if (Number.isInteger(line)) dot.setDotShiftY(0.5)
      }
    }
    // Si la cabeza de la voz 2 se aparta a la derecha, taparía el puntillo de la 1.
    const shift = lower.note.getXShift()
    const upper = built.events.find(
      (event) =>
        event.voice === 0 &&
        event.staff === lower.staff &&
        !event.isRest &&
        equals(event.start, lower.start)
    )
    if (!upper || shift <= 0) continue
    for (const dot of Dot.getDots(upper.note)) dot.setXShift(dot.getXShift() + shift)
  }
}
