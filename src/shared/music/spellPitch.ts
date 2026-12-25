import { add, compare, ZERO, type Fraction } from '../domain/fraction'
import {
  durationOf,
  measureContexts,
  type ChordEvent,
  type KeySignature,
  type Measure,
  type Note,
  type Spelling,
  type VoiceEvent
} from '../domain/score'
import { chordRoot, spellChord } from './chordSpelling'
import {
  noteFifths,
  RARE_NOTE_SIGNATURE,
  scaleNameOf,
  settle,
  signatureAlter,
  spellingFromFifths,
  spellingKey,
  spellInKey
} from './spelling'

/**
 * Elegir el nombre de cada nota según la tonalidad y lo que la rodea
 * (`docs/musica/ortografia.md` §3).
 */

/** Alteraciones desde las que se admiten mi♯, si♯, do♭ y fa♭ en un acorde. */
const RARE_CHORD_SIGNATURE = 4

export interface SpellingContext {
  /** Todas las notas que suenan a la vez, esta incluida. */
  chord?: readonly number[]
  /** Fundamental a la que resuelve el acorde (do = 0). */
  resolution?: number
  /** Notas siguientes de la misma voz. */
  next?: readonly number[]
  /** Nombre que ya tiene esa nota en el compás, en cualquier octava. */
  earlier?: Spelling
}

/** Nombre de una nota: decide la primera regla que puede. */
export function spellPitch(
  midi: number,
  key: KeySignature,
  { chord = [], resolution, next = [], earlier }: SpellingContext = {}
): Spelling {
  const scale = spellingKey(key)
  const fallback = spellInKey(midi, key)
  if (!scale || !fallback) throw new RangeError(`Tónica no válida: ${key.tonic}`)
  const pitchClass = ((midi % 12) + 12) % 12

  // 1. La escala. El 6.º y el 7.º elevados del menor ceden ante un acorde: la♭ mayor en la menor.
  const inScale = scaleNameOf(pitchClass, scale)
  if (inScale !== null) {
    const name = spellingFromFifths(inScale, midi)
    if (name.alter === signatureAlter(name.step, scale.signature)) return name
  }
  // 2. El acorde.
  const inChord = spellChord(chord, scale, resolution)?.get(pitchClass)
  if (inChord !== undefined) {
    return spellingFromFifths(settle(inChord, scale, RARE_CHORD_SIGNATURE), midi)
  }
  if (inScale !== null) return spellingFromFifths(inScale, midi)
  // 3. La melodía: si resuelve subiendo un semitono, sostenido; si baja, bemol.
  const rises = next.includes(midi + 1)
  if (rises !== next.includes(midi - 1)) {
    const target = scaleNameOf((pitchClass + (rises ? 1 : 11)) % 12, scale)
    if (target !== null) {
      const name = settle(target + (rises ? 5 : -5), scale, RARE_NOTE_SIGNATURE)
      return spellingFromFifths(name, midi)
    }
  }
  // 5. Como la primera vez que sale en el compás. 4. La tabla por defecto.
  return earlier ? spellingFromFifths(noteFifths(earlier), midi) : fallback
}

interface PlacedChord {
  event: ChordEvent
  start: Fraction
  end: Fraction
  /** Lo que viene detrás en su voz. */
  next: VoiceEvent | undefined
  /** Notas que siguen ligadas desde el evento anterior. */
  tiedFrom: ChordEvent | undefined
}

/** Acordes de cada compás y pentagrama, por orden de ataque. */
function placeChords(measures: readonly Measure[]): PlacedChord[][][] {
  return measures.map((measure, measureIndex) =>
    measure.staves.map((staff, staffIndex) =>
      staff.voices
        .flatMap((voice, voiceIndex) => {
          const eventsOf = (index: number): VoiceEvent[] =>
            measures[index]?.staves[staffIndex]?.voices[voiceIndex]?.events ?? []
          let position = ZERO
          return voice.events.flatMap((event, index): PlacedChord[] => {
            const start = position
            position = add(position, durationOf(event.value))
            if (event.kind === 'rest') return []
            const previous = voice.events[index - 1] ?? eventsOf(measureIndex - 1).at(-1)
            return [
              {
                event,
                start,
                end: position,
                next: voice.events[index + 1] ?? eventsOf(measureIndex + 1)[0],
                tiedFrom: asChord(previous)
              }
            ]
          })
        })
        .sort((a, b) => compare(a.start, b.start))
    )
  )
}

function asChord(event: VoiceEvent | undefined): ChordEvent | undefined {
  return event?.kind === 'chord' ? event : undefined
}

const midisOf = (event: VoiceEvent | undefined): number[] =>
  event?.kind === 'chord' ? event.notes.map((note) => note.midi) : []

/** Notas que suenan en un instante. */
function soundingAt(placed: readonly PlacedChord[], at: Fraction): number[] {
  return placed
    .filter(({ start, end }) => compare(start, at) <= 0 && compare(end, at) > 0)
    .flatMap(({ event }) => midisOf(event))
}

/** Las notas de la mano si forman un acorde; si no, las de las dos. */
function chordAt(staves: readonly PlacedChord[][], staff: number, at: Fraction): number[] {
  const hand = soundingAt(staves[staff] ?? [], at)
  return chordRoot(hand) !== null ? hand : staves.flatMap((placed) => soundingAt(placed, at))
}

function resolutionOf(next: VoiceEvent | undefined): number | undefined {
  const midis = midisOf(next)
  if (midis.length === 0) return undefined
  return chordRoot(midis) ?? Math.min(...midis) % 12
}

function sameSpelling(a: Spelling, b: Spelling): boolean {
  return a.step === b.step && a.alter === b.alter && a.octave === b.octave
}

/** La otra forma sencilla de escribir una nota alterada: do♯ ↔ re♭. */
function enharmonic(spelling: Spelling, midi: number): Spelling | null {
  if (spelling.alter === 0) return null
  const other = spellingFromFifths(noteFifths(spelling) + (spelling.alter > 0 ? -12 : 12), midi)
  return Math.abs(other.alter) <= 1 ? other : null
}

/**
 * Pone nombre a todas las notas, salvo a las que fijó la autora. Una nota ligada se
 * llama igual que la anterior. Los compases que no cambian se devuelven tal cual.
 */
export function spellMeasures(measures: readonly Measure[]): Measure[] {
  const keys = measureContexts(measures).map((context) => context.key)
  const placed = placeChords(measures)
  const spelled = new Map<Note, Spelling>()
  const nameOf = (note: Note): Spelling => spelled.get(note) ?? note.spelling

  placed.forEach((staves, measureIndex) => {
    const key = keys[measureIndex]!
    staves.forEach((chords, staffIndex) => {
      const earlier = new Map<number, Spelling>()
      for (let i = 0; i < chords.length;) {
        const at = chords[i]!.start
        const attack: PlacedChord[] = []
        while (chords[i] && compare(chords[i]!.start, at) === 0) attack.push(chords[i++]!)

        const chord = chordAt(staves, staffIndex, at)
        const isChord = chordRoot(chord) !== null
        const free: Note[] = []
        for (const { event, next, tiedFrom } of attack) {
          for (const note of event.notes) {
            const origin = tiedFrom?.notes.find((n) => n.tieToNext && n.midi === note.midi)
            if (note.spellingLocked) continue
            if (origin) {
              spelled.set(note, nameOf(origin))
              continue
            }
            const resolution = resolutionOf(next)
            const first = earlier.get(note.midi % 12)
            spelled.set(
              note,
              spellPitch(note.midi, key, {
                chord,
                next: midisOf(next),
                ...(resolution === undefined ? {} : { resolution }),
                ...(first ? { earlier: first } : {})
              })
            )
            free.push(note)
          }
        }

        const together = attack.flatMap(({ event }) => event.notes)
        if (!isChord) separateLetters(free, together, key, spelled, nameOf)
        for (const note of together) {
          if (!earlier.has(note.midi % 12)) earlier.set(note.midi % 12, nameOf(note))
        }
      }
    })
  })

  return measures.map((measure) => applySpelling(measure, spelled))
}

/** Dos notas a la vez no llevan la misma letra con distinta alteración: do y do♯ → do y re♭. */
function separateLetters(
  free: readonly Note[],
  together: readonly Note[],
  key: KeySignature,
  spelled: Map<Note, Spelling>,
  nameOf: (note: Note) => Spelling
): void {
  const signature = spellingKey(key)?.signature ?? 0
  for (const note of free) {
    const name = nameOf(note)
    if (name.alter === signatureAlter(name.step, signature)) continue
    const clashes = ({ step, alter }: Spelling): boolean =>
      together.some((other) => {
        const otherName = nameOf(other)
        return other !== note && otherName.step === step && otherName.alter !== alter
      })
    const other = clashes(name) ? enharmonic(name, note.midi) : null
    if (other && !clashes(other)) spelled.set(note, other)
  }
}

function applySpelling(measure: Measure, spelled: ReadonlyMap<Note, Spelling>): Measure {
  const changes = (note: Note): boolean => {
    const spelling = spelled.get(note)
    return spelling !== undefined && !sameSpelling(spelling, note.spelling)
  }
  const mapEvent = (event: VoiceEvent): VoiceEvent =>
    event.kind === 'chord' && event.notes.some(changes)
      ? {
          ...event,
          notes: event.notes.map((note) =>
            changes(note) ? { ...note, spelling: spelled.get(note)! } : note
          )
        }
      : event
  const voices = measure.staves.flatMap((staff) => staff.voices)
  const touched = voices.some((voice) => voice.events.some((e) => mapEvent(e) !== e))
  if (!touched) return measure
  const [right, left] = measure.staves
  const mapStaff = (staff: typeof right): typeof right => ({
    ...staff,
    voices: staff.voices.map((voice) => ({
      events: voice.events.map(mapEvent)
    })) as typeof staff.voices
  })
  return { ...measure, staves: [mapStaff(right), mapStaff(left)] }
}
