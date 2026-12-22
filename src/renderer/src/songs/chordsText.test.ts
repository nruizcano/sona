import { describe, expect, it } from 'vitest'
import { parseProgression, PROGRESSION_MAX_LENGTH, type Progression } from '@shared/music'
import { createMusicFormatter } from '@shared/music/format'
import {
  editableProgression,
  progressionChunks,
  readProgressionField,
  spokenProgression,
  type SpokenProgressionTexts
} from './chordsText'

const es = createMusicFormatter({ locale: 'es', noteNaming: 'solfege', chordNaming: 'american' })
const latin = createMusicFormatter({ locale: 'es', noteNaming: 'solfege', chordNaming: 'latin' })
const en = createMusicFormatter({
  locale: 'en-GB',
  noteNaming: 'letters',
  chordNaming: 'american'
})

function read(text: string): Progression {
  const result = parseProgression(text)
  if (!result.ok) throw new Error(result.error.code)
  return result.progression
}

const TEXTS: SpokenProgressionTexts = {
  bar: (bar, chords) => `${bar}: ${chords}.`,
  repeat: (bar) => `${bar}: igual.`,
  block: (bars, times) => `${bars} x${times}:`,
  blockEnd: 'Fin.',
  hold: 'sigue',
  beats: (chord, count) => `${chord} (${count})`
}

describe('progressionChunks', () => {
  it('un trozo por compás, con el cifrado del formateador', () => {
    expect(progressionChunks(read('| C | Bb/D F#m7 | % |'), es)).toEqual([
      '| C',
      '| B♭/D F♯m7',
      '| % |'
    ])
    expect(progressionChunks(read('| Am |'), latin)).toEqual(['| Lam |'])
  })

  it('no separa los corchetes de sus compases', () => {
    expect(progressionChunks(read('| Am | [ | C | G | ] x2 [ | F | ] x3 | C |'), es)).toEqual([
      '| Am |',
      '[ | C',
      '| G | ] x2',
      '[ | F | ] x3',
      '| C |'
    ])
  })
})

describe('spokenProgression', () => {
  it('lee cada compás con los acordes en su forma larga', () => {
    expect(spokenProgression(read('| C | Am G | % | N.C. |'), es, TEXTS)).toBe(
      'compás 1: do mayor. compás 2: la menor; sol mayor. compás 3: igual. compás 4: sin acorde.'
    )
  })

  it('dice los pulsos solo si el reparto no es igual, y si sigue el acorde anterior', () => {
    expect(spokenProgression(read('| C . G . | F . . G | . G |'), es, TEXTS)).toBe(
      'compás 1: do mayor; sol mayor. compás 2: fa mayor (3); sol mayor (1). compás 3: sigue; sol mayor.'
    )
  })

  it('un bloque repetido cuenta todas sus vueltas', () => {
    expect(spokenProgression(read('[ | C | G | ] x2 | F |'), es, TEXTS)).toBe(
      'compases 1–2 x2: compás 1: do mayor. compás 2: sol mayor. Fin. compás 5: fa mayor.'
    )
  })
})

describe('editar una progresión', () => {
  const STORED =
    '| C . Am7 . | Bb/D F#m7b5 | Fadd9 Ebdim7 | [ | E7#9 | Dm | ] x2 | % | N.C. | C6/9 Gsus4 |'

  it.each([
    ['es, americano', es],
    ['es, latino', latin],
    ['en-GB', en]
  ])('%s: guardar sin tocar nada no cambia los acordes', (_name, fmt) => {
    const stored = readProgressionField(STORED, en)
    if (!stored.ok || stored.progression === null) throw new Error('ejemplo no válido')
    const text = editableProgression(stored.progression, fmt)
    expect(readProgressionField(text, fmt)).toEqual(stored)
  })

  it('con el cifrado latino se edita en latino, con signos que se teclean', () => {
    expect(editableProgression('| Am | Bb/D |', latin)).toBe('| Lam | Sib/Re |')
    expect(editableProgression('| Am | Bb/D |', es)).toBe('| Am | Bb/D |')
  })

  it('vacío es «no los sé»; lo demás se guarda normalizado', () => {
    expect(readProgressionField('  \n ', es)).toEqual({ ok: true, progression: null })
    expect(readProgressionField('C|Lam\nSi♭', es)).toEqual({
      ok: true,
      progression: '| C | Am Bb |'
    })
  })

  it('los errores dicen qué no se entiende y el máximo que toca', () => {
    expect(readProgressionField('| C | Hm |', es)).toEqual({
      ok: false,
      error: { code: 'invalidChord', token: 'Hm', max: 32 }
    })
    // Cabe tal como se escribe, pero no al guardarla con espacios.
    const tight = 'C|'.repeat(PROGRESSION_MAX_LENGTH / 2)
    expect(readProgressionField(tight, es)).toMatchObject({
      ok: false,
      error: { code: 'tooLong', max: PROGRESSION_MAX_LENGTH }
    })
  })
})
