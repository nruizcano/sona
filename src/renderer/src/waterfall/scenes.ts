import type { Id, ScoreDocument } from '@shared/domain/score'
import { createTimeline } from '@shared/domain/timeline'
import { add } from '@shared/domain/fraction'
import { toPlaybackNotes } from '@shared/music/playback'
import type { MidiEvent } from '../midi/messages'
import type { KeyHand } from '../piano/keyColor'
import { VISIBLE_SECONDS, type StageNote, type StageScene } from './stage'

/** Lo que se toca ahora mismo en el piano, fuera de React (`hotState`, ADR 0003 D4). */
export interface LiveNotes {
  readonly notes: () => readonly StageNote[]
  readonly keys: () => ReadonlyMap<number, KeyHand>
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
    handle: (event, time) => {
      switch (event.type) {
        case 'noteOn':
          // Un piano que repite sin soltar: la anterior acaba aquí.
          end(time, event.note)
          notes = [...notes, { midi: event.note, hand: 'none', start: time, end: null }]
          keys = new Map([...keys, [event.note, 'none']])
          break
        case 'noteOff':
          end(time, event.note)
          break
        case 'allNotesOff':
          end(time)
          break
        case 'sustain':
          break
      }
    },
    release: (time) => end(time)
  }
}

/** Tocar/Grabar: lo que se toca nace en su tecla y sube. */
export function liveScene(live: LiveNotes): StageScene {
  return {
    frame: (now) => ({ direction: 'up', time: now, notes: live.notes(), keys: live.keys() }),
    moving: (now) => live.notes().some(({ end }) => end === null || now - end < VISIBLE_SECONDS)
  }
}

/** Las notas de la partitura con su mano, en segundos, y dónde empieza cada compás. */
export interface ScoreNotes {
  readonly notes: readonly StageNote[]
  readonly measureStarts: ReadonlyMap<Id, number>
}

export function scoreNotes({ measures }: Pick<ScoreDocument, 'measures'>): ScoreNotes {
  const { toSeconds, measureStarts } = createTimeline(measures)
  return {
    notes: toPlaybackNotes({ measures }).map(({ midi, staff, start, duration }) => ({
      midi,
      hand: staff === 0 ? 'right' : 'left',
      start: toSeconds(start),
      end: toSeconds(add(start, duration))
    })),
    measureStarts: new Map(measures.map(({ id }, index) => [id, measureStarts[index]!]))
  }
}

/**
 * Reproducir, en pausa: lo que viene desde `time`. Se iluminan las teclas que se
 * toquen en el piano. La puesta en marcha llega con la reproducción (SONA-68).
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
