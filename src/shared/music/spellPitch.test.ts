import { describe, expect, it } from 'vitest'
import type { KeySignature, Measure, Note, NoteValue, Spelling } from '../domain/score'
import { chord, measure, note, score, voice } from '../domain/testScore'
import { validateDocument } from '../domain/validateDocument'
import { alterToAscii } from './format/pitch'
import { spellInKey } from './spelling'
import { spellMeasures, spellPitch } from './spellPitch'

const C: KeySignature = { tonic: 'C', mode: 'major' }
const Am: KeySignature = { tonic: 'A', mode: 'minor' }
const E: KeySignature = { tonic: 'E', mode: 'major' }

const ascii = ({ step, alter }: Spelling): string => `${step}${alterToAscii(alter)}`

/** Nota sin nombre decidido: el que tenga no cuenta. */
function raw(midi: number, extra: Partial<Note> = {}): Note {
  return { ...note(60), midi, spelling: spellInKey(midi, C)!, ...extra }
}

/** Compás con acordes de la misma figura en la mano derecha. */
function bar(base: NoteValue['base'], ...chords: number[][]): Measure {
  return measure(voice(...chords.map((midis) => chord(base, ...midis.map((m) => raw(m))))))
}

function names(key: KeySignature, ...measures: Measure[]): string[] {
  const doc = score(...measures)
  doc.measures[0]!.key = key
  const spelled = spellMeasures(doc.measures)
  expect(
    validateDocument({ ...doc, measures: spelled }).filter((p) => p.code === 'spelling')
  ).toEqual([])
  return spelled.flatMap((m) =>
    m.staves[0].voices[0].events.flatMap((event) =>
      event.kind === 'chord' ? event.notes.map((n) => ascii(n.spelling)) : []
    )
  )
}

describe('casos de ortografia.md §6', () => {
  it.each<[string, KeySignature, number[][], string]>([
    ['do mayor, mi mayor', C, [[64, 68, 71]], 'E G# B'],
    ['do mayor, la♭ mayor', C, [[68, 72, 75]], 'Ab C Eb'],
    ['la menor, sensible', Am, [[64], [65], [68], [69]], 'E F G# A'],
    ['do mayor, bajando', C, [[62], [61], [60]], 'D Db C'],
    ['do mayor, subiendo', C, [[60], [61], [62]], 'C C# D'],
    ['fa♯ mayor, mi♯', { tonic: 'F#', mode: 'major' }, [[65]], 'E#'],
    ['mi7♯9', C, [[64, 68, 74, 79]], 'E G# D G']
  ])('%s', (_, key, chords, expected) => {
    expect(names(key, bar(4, ...chords)).join(' ')).toBe(expected)
  })
})

describe('acordes', () => {
  it.each<[string, KeySignature, number[][], string]>([
    ['V/V en do', C, [[62, 66, 69]], 'D F# A'],
    ['♭VII en do', C, [[58, 62, 65]], 'Bb D F'],
    ['re♭ mayor en do', C, [[61, 65, 68]], 'Db F Ab'],
    ['sol♯7 en mi mayor lleva si♯', E, [[56, 60, 63, 66]], 'G# B# D# F#'],
    ['la♭ mayor en la menor', Am, [[56, 60, 63]], 'Ab C Eb'],
    ['fa menor en la menor', Am, [[53, 56, 60]], 'F Ab C'],
    ['mi7 en la menor', Am, [[52, 56, 59, 62]], 'E G# B D'],
    [
      'si disminuido, resuelve en do',
      C,
      [
        [59, 62, 65, 68],
        [60, 64, 67]
      ],
      'B D F Ab C E G'
    ],
    [
      'do♯ disminuido, resuelve en re menor',
      C,
      [
        [64, 67, 70, 73],
        [62, 65, 69]
      ],
      'E G Bb C# D F A'
    ]
  ])('%s', (_, key, chords, expected) => {
    expect(names(key, bar(2, ...chords)).join(' ')).toBe(expected)
  })

  it('usa las dos manos si una sola no forma acorde', () => {
    const both = bar(1, [68])
    both.staves[1].voices = [voice(chord(1, raw(52), raw(59)))]
    expect(names(C, both)).toEqual(['G#'])
  })
})

describe('resto de reglas', () => {
  it('sin contexto, usa la tabla; dentro del compás repite el primer nombre', () => {
    expect(ascii(spellPitch(61, C))).toBe('C#')
    expect(names(C, bar(4, [62], [61], [60], [73]))).toEqual(['D', 'Db', 'C', 'Db'])
    // En otro compás se empieza de nuevo.
    expect(names(C, bar(2, [61], [60]), bar(1, [73]))).toEqual(['Db', 'C', 'C#'])
  })

  it('do y do♯ a la vez se escriben do y re♭', () => {
    expect(names(C, bar(1, [60, 61]))).toEqual(['C', 'Db'])
  })

  it('respeta la que fijó la autora', () => {
    const locked = raw(61, {
      spelling: { step: 'D', alter: -1, octave: 4 },
      spellingLocked: true
    })
    expect(names(C, measure(voice(chord(2, locked), chord(2, raw(62)))))).toEqual(['Db', 'D'])
  })

  it('una nota ligada se llama igual al otro lado de la barra', () => {
    const tied = measure(voice(chord(2, raw(62)), chord(2, raw(61, { tieToNext: true }))))
    // Sola sería do♯, porque sube a re; ligada sigue a la anterior.
    const next = bar(2, [61], [60])
    expect(names(C, tied, next)).toEqual(['D', 'C#', 'C#', 'C'])
  })

  it('usa la tonalidad de cada compás', () => {
    const second = bar(1, [65])
    second.key = { tonic: 'F#', mode: 'major' }
    expect(names(C, bar(1, [65]), second)).toEqual(['F', 'E#'])
  })

  it('devuelve los mismos compases si no cambia nada', () => {
    const doc = score(bar(1, [60]), bar(1, [64]))
    const spelled = spellMeasures(doc.measures)
    expect(spelled[0]).toBe(doc.measures[0])
    expect(spelled[1]).toBe(doc.measures[1])
  })
})
