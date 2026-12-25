import { add, compare, equals, subtract, ZERO, type Fraction } from '../domain/fraction'
import {
  durationOf,
  timeSignatureDuration,
  voiceDuration,
  type TimeSignature,
  type Voice,
  type VoiceEvent
} from '../domain/score'
import { fromTicks, meterOf, TICKS_PER_WHOLE } from './meter'

/** Barras de corcheas y figuras menores (`docs/musica/notacion-mvp.md` §2.4). */

/** Dónde empieza cada grupo de barras del compás. */
function beamStarts(time: TimeSignature): Fraction[] {
  const { groups, length, unit, compound } = meterOf(time)
  // Por pulso; con denominador 8 o 16 el pulso es muy corto y se usan los grupos: 3/8, 2+2+3.
  if (compound || unit <= TICKS_PER_WHOLE / 8) return groups.slice(0, -1).map(fromTicks)
  return Array.from({ length: length / unit }, (_, index) => fromTicks(index * unit))
}

function isBeamable(event: VoiceEvent): boolean {
  return event.kind === 'chord' && event.value.base >= 8
}

function isPlainEighth({ value }: VoiceEvent): boolean {
  return value.base === 8 && value.dots === 0 && !value.tuplet
}

/**
 * Grupos de figuras unidas con una barra, como índices de `voice.events`. Los
 * silencios la cortan. Las figuras sueltas, con corchete, no salen.
 */
export function beamGroups(voice: Voice, time: TimeSignature): number[][] {
  const starts = beamStarts(time)
  // Una anacrusa ocupa el final de un compás completo.
  let position = subtract(timeSignatureDuration(time), voiceDuration(voice))
  if (compare(position, ZERO) < 0) throw new RangeError('La voz no cabe en el compás')

  interface Beam {
    slot: number
    start: Fraction
    end: Fraction
    events: number[]
  }
  const beams: Beam[] = []
  let current: Beam | undefined
  let tuplet: { group: string; slot: number } | undefined
  voice.events.forEach((event, index) => {
    const start = position
    position = add(position, durationOf(event.value))
    let slot = starts.findLastIndex((limit) => compare(limit, start) <= 0)
    // Un grupo de valoración especial no se parte, aunque dure más de un pulso.
    const group = event.value.tuplet?.group
    if (group === undefined) tuplet = undefined
    else if (tuplet?.group === group) slot = tuplet.slot
    else tuplet = { group, slot }

    if (!isBeamable(event)) {
      current = undefined
    } else if (current?.slot === slot) {
      current.events.push(index)
      current.end = position
    } else {
      current = { slot, start, end: position, events: [index] }
      beams.push(current)
    }
  })

  // En 4/4 y 2/4, cuatro corcheas que llenan una mitad van juntas.
  const joinsPairs = time.beatType === 4 && (time.beats === 4 || time.beats === 2)
  const isPair = (beam: Beam | undefined): beam is Beam =>
    beam?.events.length === 2 && beam.events.every((index) => isPlainEighth(voice.events[index]!))
  const groups: number[][] = []
  for (let i = 0; i < beams.length; i++) {
    const beam = beams[i]!
    const next = beams[i + 1]
    const joins =
      joinsPairs &&
      beam.slot % 2 === 0 &&
      next?.slot === beam.slot + 1 &&
      isPair(beam) &&
      isPair(next) &&
      equals(beam.end, next.start)
    if (joins) i++
    const events = joins ? [...beam.events, ...next.events] : beam.events
    if (events.length > 1) groups.push(events)
  }
  return groups
}
