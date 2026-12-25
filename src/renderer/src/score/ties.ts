import type { Id, StaffPair, VoiceEvent } from '@shared/domain/score'

/** Ligadura que se dibuja en un sistema. Sin un extremo, sigue en otro sistema. */
export interface Tie {
  from: Id | null
  to: Id | null
}

/**
 * Ligaduras de unos compases seguidos (los de un sistema). `before` es el compás
 * de delante y `continues` dice si hay otro detrás: las que cruzan salen a medias.
 */
export function tiesOf(
  measures: readonly StaffPair[],
  before: StaffPair | undefined,
  continues: boolean
): Tie[] {
  const ties: Tie[] = []
  const eventsOf = (staves: StaffPair | undefined, staff: 0 | 1, voice: 0 | 1): VoiceEvent[] =>
    staves?.[staff].voices[voice]?.events ?? []

  for (const staff of [0, 1] as const) {
    for (const voice of [0, 1] as const) {
      const link = (event: VoiceEvent | undefined, next: VoiceEvent | undefined): void => {
        if (event?.kind !== 'chord' || next?.kind !== 'chord') return
        for (const note of event.notes) {
          const target = note.tieToNext && next.notes.find((other) => other.midi === note.midi)
          if (target) ties.push({ from: note.id, to: target.id })
        }
      }
      const incoming = eventsOf(before, staff, voice).at(-1)
      const first = eventsOf(measures[0], staff, voice)[0]
      const start = ties.length
      link(incoming, first)
      for (const tie of ties.slice(start)) tie.from = null

      measures.forEach((staves, index) => {
        const events = eventsOf(staves, staff, voice)
        events.forEach((event, position) => {
          const next = events[position + 1] ?? eventsOf(measures[index + 1], staff, voice)[0]
          link(event, next)
        })
      })

      const outgoing = eventsOf(measures.at(-1), staff, voice).at(-1)
      if (!continues || outgoing?.kind !== 'chord') continue
      for (const note of outgoing.notes) if (note.tieToNext) ties.push({ from: note.id, to: null })
    }
  }
  return ties
}
