import type { Id, ScoreDocument } from '@shared/domain/score'
import { createTimeline } from '@shared/domain/timeline'
import { add } from '@shared/domain/fraction'
import { toPlaybackNotes } from '@shared/music/playback'
import type { MidiEvent } from '../midi/messages'
import type { KeyHand } from '../piano/keyColor'
import { soundingKeys, VISIBLE_SECONDS, type StageNote, type StageScene } from './stage'

/** Lo que se toca ahora mismo en el piano, fuera de React (`hotState`, ADR 0003 D4). */
export interface LiveNotes {
  readonly notes: () => readonly StageNote[]
  readonly keys: () => ReadonlyMap<number, KeyHand>
  /** Teclas ya sueltas que el pedal mantiene sonando. */
  readonly sustained: () => ReadonlySet<number>
  /** `time`: segundos de `performance.now()`, los del mensaje MIDI. */
  readonly handle: (event: MidiEvent, time: number) => void
  /** Suelta todo (p. ej. al desconectar el piano). */
  readonly release: (time: number) => void
}

/**
 * Lo tocado va sin mano: el reparto llega con SONA-70. La longitud es lo que se
 * mantiene la tecla, sin contar el pedal.
 */
export function createLiveNotes(): LiveNotes {
  let notes: readonly StageNote[] = []
  let keys: ReadonlyMap<number, KeyHand> = new Map()
  let pedal = false
  const sustained = new Set<number>()

  const end = (time: number, midi?: number): void => {
    notes = notes
      .map((note) =>
        note.end === null && (midi === undefined || note.midi === midi)
          ? { ...note, end: time }
          : note
      )
      .filter((note) => note.end === null || time - note.end < VISIBLE_SECONDS)
    keys = new Map([...keys].filter(([key]) => midi !== undefined && key !== midi))
  }

  return {
    notes: () => notes,
    keys: () => keys,
    sustained: () => sustained,
    handle: (event, time) => {
      switch (event.type) {
        case 'noteOn':
          // Un piano que repite sin soltar: la anterior acaba aquí.
          end(time, event.note)
          notes = [
            ...notes,
            { midi: event.note, hand: 'none', start: time, end: null, velocity: event.velocity }
          ]
          keys = new Map([...keys, [event.note, 'none']])
          sustained.delete(event.note)
          break
        case 'noteOff':
          if (pedal && keys.has(event.note)) sustained.add(event.note)
          end(time, event.note)
          break
        case 'allNotesOff':
          sustained.clear()
          end(time)
          break
        case 'sustain':
          pedal = event.down
          if (!pedal) sustained.clear()
          break
      }
    },
    release: (time) => {
      pedal = false
      sustained.clear()
      end(time)
    }
  }
}

/** Tocar/Grabar: lo que se toca nace en su tecla y sube. */
export function liveScene(live: LiveNotes): StageScene {
  return {
    frame: (now) => ({
      direction: 'up',
      time: now,
      notes: live.notes(),
      keys: live.keys(),
      sustained: live.sustained()
    }),
    moving: (now) => live.notes().some(({ end }) => end === null || now - end < VISIBLE_SECONDS)
  }
}

/** Las notas de la partitura con su mano, en segundos, y dónde empieza cada compás. */
export interface ScoreNotes {
  readonly notes: readonly StageNote[]
  readonly measureStarts: ReadonlyMap<Id, number>
  /** Lo que dura la partitura. */
  readonly duration: number
  /** Dónde está ese segundo. */
  readonly positionAt: (seconds: number) => ScorePosition
}

/** Un punto de la partitura. */
export interface ScorePosition {
  readonly measureId: Id | null
  /** Redondas desde el principio del compás. */
  readonly offset: number
}

export function scoreNotes({ measures }: Pick<ScoreDocument, 'measures'>): ScoreNotes {
  const { toSeconds, toPosition, measureStarts, duration } = createTimeline(measures)
  return {
    notes: toPlaybackNotes({ measures }).map(
      ({ midi, staff, start, duration: length, velocity }) => ({
        midi,
        hand: staff === 0 ? 'right' : 'left',
        start: toSeconds(start),
        end: toSeconds(add(start, length)),
        ...(velocity !== undefined && { velocity })
      })
    ),
    measureStarts: new Map(measures.map(({ id }, index) => [id, measureStarts[index]!])),
    duration,
    positionAt: (seconds) => {
      const { measureIndex, offset } = toPosition(seconds)
      return { measureId: measures[measureIndex]?.id ?? null, offset }
    }
  }
}

/**
 * Reproducir, en pausa: lo que viene desde `time`. Se iluminan las teclas que se
 * toquen en el piano.
 */
export function pausedScene(
  notes: readonly StageNote[],
  time: number,
  live: LiveNotes
): StageScene {
  return {
    frame: () => ({ direction: 'down', time, notes, keys: live.keys() }),
    moving: () => false
  }
}

/**
 * Reproducir, en marcha (SONA-68): caen todas las notas, pero solo se iluminan las
 * que suenan (con una sola mano, la otra se ve para tocarla) y lo que se toque.
 */
export function playingScene(
  notes: readonly StageNote[],
  { position, sounds }: { position: () => number; sounds: (note: StageNote) => boolean },
  live: LiveNotes
): StageScene {
  const audible = notes.filter(sounds)
  return {
    frame: () => {
      const time = position()
      return {
        direction: 'down',
        time,
        notes,
        keys: new Map([...live.keys(), ...soundingKeys(audible, time)])
      }
    },
    moving: () => true
  }
}
