import type { StaveNote } from 'vexflow/core'
import { GhostNote, Stem } from 'vexflow/core'
import { beforeAll, describe, expect, it } from 'vitest'
import { composeView } from '@shared/domain/view'
import { parseScore, type MeasureSource } from '../dev/score/scoreText'
import { stubTextMeasurement } from '../test/vexflow'
import { buildMeasure, type BuiltMeasure } from './buildMeasure'

beforeAll(stubTextMeasurement)

const HEADER = {
  key: { tonic: 'C', mode: 'major' },
  time: { beats: 4, beatType: 4 },
  tempo: { bpm: 90, beatUnit: { base: 4, dots: 0 } }
} as const

/** Construye el último compás de los que se dan. */
function build(...sources: Partial<MeasureSource>[]): BuiltMeasure {
  const { measures } = composeView(
    parseScore(
      sources.map((source, index) => ({
        ...(index === 0 ? HEADER : {}),
        right: ['R'],
        left: ['R'],
        ...source
      }))
    )
  )
  return buildMeasure(measures.at(-1)!, measures.at(-2))
}

const right = (built: BuiltMeasure): StaveNote[] =>
  built.events.filter(({ staff }) => staff === 0).map(({ note }) => note)
const modifiers = (note: StaveNote, category: string): number =>
  note.getModifiersByType(category).length

describe('plicas y barras', () => {
  it('con dos voces, la 1 hacia arriba y la 2 hacia abajo, esté donde esté la nota', () => {
    const built = build({ right: ['c6:4 c6:4 c6:2', 'c4:2 c4:2'] })
    const stems = built.events
      .filter(({ staff }) => staff === 0)
      .map(({ voice, note }) => [voice, note.getStemDirection()])
    expect(stems.every(([voice, stem]) => stem === (voice === 0 ? Stem.UP : Stem.DOWN))).toBe(true)
  })

  it('con una voz, la plica depende de la altura', () => {
    const built = build({ right: ['c4:2 c6:2'] })
    expect(right(built).map((note) => note.getStemDirection())).toEqual([Stem.UP, Stem.DOWN])
  })

  it('cada voz lleva sus propias barras', () => {
    const built = build({ right: ['c5:8 d5:8 e5:4 c5:2', 'e4:2 e4:8 f4:8 g4:4'] })
    expect(built.beams.map((beam) => beam.getNotes().length)).toEqual([2, 2])
  })
})

describe('silencios', () => {
  it('un compás vacío es un silencio de redonda centrado, también en 3/4', () => {
    for (const beats of [4, 3]) {
      const built = build({ time: { beats, beatType: 4 } })
      expect(built.events).toHaveLength(2)
      expect(right(built)[0]!.getDuration()).toBe('1')
      expect(right(built)[0]!.isCenterAligned()).toBe(true)
    }
  })

  it('una anacrusa en silencio enseña lo que dura', () => {
    const built = build({ pickup: { n: 1, d: 4 } })
    expect(right(built)[0]!.getDuration()).toBe('4')
    expect(right(built)[0]!.isCenterAligned()).toBe(false)
  })

  it('una voz 2 sin notas no se dibuja', () => {
    const built = build({ right: ['c5:1', 'R'] })
    expect(built.voices[0]).toHaveLength(1)
  })

  it('los de cada voz van a su lado', () => {
    const built = build({ right: ['r:4 c5:4 c5:2', 'e4:2 r:4 e4:4'] })
    const rests = built.events.filter(({ isRest, staff }) => isRest && staff === 0)
    const [first, second] = rests.map(({ note }) => note.getKeyProps()[0]!.line)
    expect(first).toBeGreaterThan(3)
    expect(second).toBeLessThan(3)
  })

  it('si coinciden en las dos voces, se dibuja uno', () => {
    const built = build({ right: ['c5:2 r:2', 'e4:2 r:2'] })
    expect(built.events.filter(({ isRest, staff }) => isRest && staff === 0)).toHaveLength(1)
    expect(built.voices[0][1]!.getTickables()[1]).toBeInstanceOf(GhostNote)
  })

  it('uno oculto ocupa su sitio sin verse', () => {
    const built = build({ right: ['c5:1', 'x:2 e4:2'] })
    expect(built.voices[0][1]!.getTickables()[0]).toBeInstanceOf(GhostNote)
  })
})

describe('notas', () => {
  it('lleva las alteraciones que tocan, también las dobles', () => {
    const built = build({ right: ['f#5:4 f#5:4 bb4:4 f##5:4'] })
    expect(right(built).map((note) => modifiers(note, 'Accidental'))).toEqual([1, 0, 1, 1])
  })

  it('recuerda la alteración del compás anterior', () => {
    const built = build({ right: ['f#5:1'] }, { right: ['f5:1'] })
    expect(modifiers(right(built)[0]!, 'Accidental')).toBe(1)
  })

  it('un puntillo por cada nota del acorde, y dos si es doble', () => {
    const built = build({ right: ['c5+e5:2. c5:4'] })
    expect(modifiers(right(built)[0]!, 'Dot')).toBe(2)
    expect(modifiers(right(build({ right: ['c5:2.. c5:8'] }))[0]!, 'Dot')).toBe(2)
  })

  it('guarda qué cabeza es cada nota, de grave a aguda', () => {
    const { notes } = build({ right: ['g5+c5:1'] })
    expect(notes.get('m1-right-v1-e0-n0')!.index).toBe(1)
    expect(notes.get('m1-right-v1-e0-n1')!.index).toBe(0)
  })

  it('agrupa los tresillos', () => {
    const built = build({ right: ['(c5:8 d5:8 e5:8) c5:4 (c5:4 d5:4 e5:4)'] })
    expect(built.tuplets.map((tuplet) => tuplet.getNotes().length)).toEqual([3, 3])
  })
})
