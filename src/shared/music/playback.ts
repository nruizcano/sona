import { add, compare, ZERO, type Fraction } from '../domain/fraction'
import { durationOf, measureContexts, type Id, type ScoreDocument } from '../domain/score'

/** Una nota tal como suena, con las ligaduras unidas. */
export interface PlaybackNote {
  midi: number
  /** Desde el principio de la partitura, en redondas. */
  start: Fraction
  duration: Fraction
  /** 0 = mano derecha, 1 = mano izquierda. */
  staff: 0 | 1
  velocity?: number
  /** Notas escritas que la forman. */
  noteIds: Id[]
}

/**
 * Notas que suenan, para reproducir y exportar a MIDI. Une las ligaduras y funde
 * los unísonos entre voces: misma mano, altura y ataque suena una vez, con la
 * duración mayor (`docs/musica/notacion-mvp.md` §4.2). Los borradores no suenan.
 */
export function toPlaybackNotes(doc: Pick<ScoreDocument, 'measures'>): PlaybackNote[] {
  const contexts = measureContexts(doc.measures)
  const starts: Fraction[] = []
  let total = ZERO
  for (const { length } of contexts) {
    starts.push(total)
    total = add(total, length)
  }

  const notes: PlaybackNote[] = []
  for (const staff of [0, 1] as const) {
    for (const voiceIndex of [0, 1] as const) {
      /** Notas del evento anterior que siguen ligadas, por altura. */
      let open = new Map<number, PlaybackNote>()
      doc.measures.forEach((measure, measureIndex) => {
        let position = starts[measureIndex]!
        const voice = measure.staves[staff].voices[voiceIndex]
        if (!voice) open = new Map()
        for (const event of voice?.events ?? []) {
          const duration = durationOf(event.value)
          const stillOpen = new Map<number, PlaybackNote>()
          for (const written of event.kind === 'chord' ? event.notes : []) {
            let note = open.get(written.midi)
            if (note) {
              note.duration = add(note.duration, duration)
              note.noteIds.push(written.id)
            } else {
              note = {
                midi: written.midi,
                start: position,
                duration,
                staff,
                ...(written.velocity === undefined ? {} : { velocity: written.velocity }),
                noteIds: [written.id]
              }
              notes.push(note)
            }
            if (written.tieToNext) stillOpen.set(written.midi, note)
          }
          open = stillOpen
          position = add(position, duration)
        }
      })
    }
  }

  notes.sort((a, b) => compare(a.start, b.start) || a.staff - b.staff || a.midi - b.midi)
  const merged: PlaybackNote[] = []
  for (const note of notes) {
    const last = merged.at(-1)
    const unison =
      last?.staff === note.staff && last.midi === note.midi && compare(last.start, note.start) === 0
    if (!unison) {
      merged.push(note)
      continue
    }
    if (compare(note.duration, last.duration) > 0) last.duration = note.duration
    if (note.velocity !== undefined) last.velocity = Math.max(note.velocity, last.velocity ?? 0)
    last.noteIds.push(...note.noteIds)
  }
  return merged
}
