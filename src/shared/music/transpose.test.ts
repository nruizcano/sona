import { describe, expect, it } from 'vitest'
import { chordDegree } from './degrees'
import { analyseChord } from './format/chord'
import { midiOf, type KeyValue, type Mode } from './format'
import {
  keysOfMode,
  spellInKey,
  transposeChord,
  transposeChords,
  transposeKey,
  transposeProgression,
  transposeRange,
  transpositionBetween,
  transpositionSemitones,
  type Transposition
} from './index'
import { asciiNote, hasRealSignature, noteFifths, pitchClassOfFifths } from './spelling'

const major = (tonic: string): KeyValue => ({ tonic, mode: 'major' })
const minor = (tonic: string): KeyValue => ({ tonic, mode: 'minor' })

function between(from: KeyValue, to: KeyValue): Transposition {
  const transposition = transpositionBetween(from, to)
  if (!transposition) throw new Error('Sin transporte')
  return transposition
}

/** Clases de altura de la fundamental y del bajo. */
function sound(symbol: string): (number | null)[] {
  const chord = analyseChord(symbol)
  if (chord?.kind !== 'chord') throw new Error(`No es un acorde: ${symbol}`)
  return [chord.root, chord.bass].map((note) => note && pitchClassOfFifths(noteFifths(note)))
}

describe('transpositionSemitones', () => {
  it('va por el sentido más corto', () => {
    expect(transpositionSemitones('E', 'Eb')).toBe(-1)
    expect(transpositionSemitones('F', 'D')).toBe(-3)
    expect(transpositionSemitones('C', 'F')).toBe(5)
    expect(transpositionSemitones('C', 'G')).toBe(-5)
    expect(transpositionSemitones('C#', 'Db')).toBe(0)
  })

  it('el tritono, siempre hacia arriba', () => {
    expect(transpositionSemitones('C', 'F#')).toBe(6)
    expect(transpositionSemitones('F#', 'C')).toBe(6)
    expect(transpositionSemitones('C', 'Gb')).toBe(6)
  })

  it('null si una tónica no es válida', () => {
    expect(transpositionSemitones('H', 'C')).toBeNull()
  })
})

describe('transpositionBetween', () => {
  it('no transporta a otro modo; mayor y jónico son el mismo', () => {
    expect(transpositionBetween(major('C'), minor('C'))).toBeNull()
    expect(transpositionBetween(major('C'), { tonic: 'D', mode: 'ionian' })?.semitones).toBe(2)
  })
})

describe('transposeChord', () => {
  it.each([
    // El ejemplo de ficha.md §6.2: mi mayor → mi♭ mayor.
    [major('E'), major('Eb'), 'E B C#m A', 'Eb Bb Cm Ab'],
    [major('C'), major('D'), 'Am7 F/A G7 Bb Fm6 Bm7b5', 'Bm7 G/B A7 C Gm6 C#m7b5'],
    // Dominante secundaria y préstamos: conservan su grado.
    [major('C'), major('Eb'), 'E7 D7/F# Ab', 'G7 F7/A B'],
    [major('C'), major('E'), 'E7/G# Ab', 'G#7/B# C'],
    [major('C'), major('Ab'), 'Ab', 'Fb'],
    [major('C'), major('A'), 'E/G#', 'C#/E#'],
    // Dobles alteraciones: la enarmónica sencilla, también en el bajo.
    [major('C'), major('Db'), 'Ab Ab/C', 'A A/C#'],
    // La sensible de fa♯ menor es mi♯.
    [minor('A'), minor('F#'), 'G#dim7 E7/G#', 'E#dim7 C#7/E#'],
    // Mal escrito en origen (la♯ en fa mayor): en destino, el nombre de la escala.
    [major('F'), major('Eb'), 'A# A#/D', 'Ab Ab/C'],
    [major('C'), major('D'), 'N.C. C6/9 Cm(maj7)', 'N.C. D6/9 Dm(maj7)']
  ])('%o → %o: %s', (from, to, input, expected) => {
    const symbols = input.split(' ').filter((symbol) => analyseChord(symbol) !== null)
    const wanted = expected.split(' ').filter((symbol) => analyseChord(symbol) !== null)
    expect(symbols.map((symbol) => transposeChord(symbol, between(from, to)))).toEqual(wanted)
  })

  it('un tipo que empieza por alteración no se pega a la fundamental nueva', () => {
    const result = transposeChord('C#b9sus', between(major('C#'), major('D')))
    expect(sound(result)[0]).toBe(2)
  })

  it('lo que no es un acorde se queda igual', () => {
    expect(transposeChord('Hm7', between(major('C'), major('D')))).toBe('Hm7')
  })
})

/** Acordes por modo, escritos en do (mayor) y la (menor): diatónicos y cromáticos habituales. */
const CASES = {
  major: {
    home: major('C'),
    tonics: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'],
    diatonic: ['C', 'Dm7', 'Em', 'Fmaj7', 'G7', 'Am', 'Bm7b5', 'C/E', 'G/B'],
    chromatic: ['D7/F#', 'E7', 'A7', 'B7', 'Bb', 'Eb', 'Ab', 'Db', 'Fm', 'F#dim7', 'C#dim7']
  },
  minor: {
    home: minor('A'),
    tonics: ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'],
    diatonic: ['Am', 'Bm7b5', 'C', 'Dm7', 'E7', 'F', 'G', 'G#dim7', 'E7/G#', 'D/F#'],
    chromatic: ['Bb', 'A7', 'B7', 'C#dim7', 'D#dim7']
  }
} as const satisfies Partial<Record<Mode, unknown>>

describe.each(['major', 'minor'] as const)('propiedades del transporte en %s', (mode) => {
  const { home, tonics, diatonic, chromatic } = CASES[mode]
  const originals = tonics.map((tonic) => ({ tonic, mode }))
  const targets = keysOfMode(mode)

  it('los grados de los acordes de la escala no cambian, en las 12 tónicas', () => {
    for (const from of originals) {
      for (const to of targets) {
        for (const chord of diatonic) {
          const original = transposeChord(chord, between(home, from))
          const moved = transposeChord(original, between(from, to))
          expect(chordDegree(moved, to), `${original} de ${from.tonic} a ${to.tonic}`).toBe(
            chordDegree(chord, home)
          )
        }
      }
    }
  })

  it('los de los cromáticos, tampoco, salvo para evitar una doble alteración o un nombre raro', () => {
    for (const to of targets) {
      for (const chord of chromatic) {
        const moved = transposeChord(chord, between(home, to))
        if (chordDegree(moved, to) === chordDegree(chord, home)) continue
        // Lo que saldría conservando el grado: se comprueba que era de verdad ilegible.
        const [root] = [analyseChord(chord)].map((item) => {
          if (item?.kind !== 'chord') throw new Error(chord)
          return noteFifths(item.root) + noteOfKey(to) - noteOfKey(home)
        })
        expect(isHardToRead(root ?? 0), `${chord} → ${moved} en ${to.tonic}`).toBe(true)
        expect(moved).not.toMatch(/##|bb|^(E#|B#|Cb|Fb)/)
      }
    }
  })

  it('transportar e invertir da el mismo sonido, y todo se puede volver a leer', () => {
    for (const to of targets) {
      const there = between(home, to)
      for (const chord of [...diatonic, ...chromatic]) {
        const moved = transposeChord(chord, there)
        const [root] = sound(chord)
        expect(sound(moved)[0]).toBe(((root ?? 0) + there.semitones + 12) % 12)
        expect(sound(transposeChord(moved, between(to, home)))).toEqual(sound(chord))
      }
      const range = { lowest: 57, highest: 76 }
      const back = { ...there, semitones: -there.semitones }
      expect(transposeRange(transposeRange(range, there), back)).toEqual(range)
    }
  })
})

function noteOfKey({ tonic }: KeyValue): number {
  const chord = analyseChord(tonic)
  if (chord?.kind !== 'chord') throw new Error(tonic)
  return noteFifths(chord.root)
}
/** Doble alteración (fa𝄪 = 13, si𝄫 = −9) o mi♯, si♯, do♭ y fa♭. */
function isHardToRead(fifths: number): boolean {
  return fifths >= 11 || fifths <= -7
}

describe('transposeProgression y transposeChords', () => {
  const toEFlat = between(major('E'), major('Eb'))

  it('conserva compases, pulsos, silencios de acorde y repeticiones', () => {
    expect(transposeProgression('| E . B . | % | [ | C#m | N.C. | ] x2', toEFlat)).toBe(
      '| Eb . Bb . | % | [ | Cm | N.C. | ] x2'
    )
  })

  it('una progresión que no se entiende se queda igual', () => {
    expect(transposeProgression('| E | ??? |', toEFlat)).toBe('| E | ??? |')
  })

  it('las secciones que modulan van el mismo intervalo, con su propia ortografía', () => {
    const value = {
      sections: [
        { type: 'verse', key: null, progression: '| C | F |' },
        { type: 'bridge', key: major('Eb'), progression: '| Eb | Bb7 |' },
        { type: 'outro', key: null, progression: null }
      ]
    }
    // De do a re♭, mi♭ mayor sería fa♭ mayor (8 bemoles): se escribe mi mayor.
    expect(transposeChords(value, between(major('C'), major('Db')))).toEqual({
      sections: [
        { type: 'verse', key: null, progression: '| Db | Gb |' },
        { type: 'bridge', key: major('E'), progression: '| E | B7 |' },
        { type: 'outro', key: null, progression: null }
      ]
    })
    expect(value.sections[1]?.key).toEqual(major('Eb'))
  })

  it('la tonalidad de una sección tiene siempre una armadura real', () => {
    for (const mode of ['major', 'minor', 'dorian'] as const) {
      for (const key of keysOfMode(mode)) {
        for (const to of keysOfMode('major')) {
          const moved = transposeKey(key, between(major('C'), to))
          expect(hasRealSignature(moved), `${key.tonic} ${mode} a ${to.tonic}`).toBe(true)
        }
      }
    }
  })
})

describe('keysOfMode', () => {
  it('15 por modo, desde do', () => {
    const tonics = keysOfMode('major').map(({ tonic }) => tonic)
    expect(tonics).toHaveLength(15)
    expect(tonics.slice(0, 3)).toEqual(['C', 'C#', 'Db'])
    expect(keysOfMode('minor')).toHaveLength(15)
    expect(keysOfMode('dorian')).toHaveLength(15)
  })
})

describe('spellInKey', () => {
  const name = (midi: number, key: KeyValue): string => {
    const note = spellInKey(midi, key)
    return note ? `${asciiNote(note)}${note.octave}` : 'null'
  }

  it('reglas 1, 4 y 5 de ortografia.md', () => {
    expect(name(66, major('D'))).toBe('F#4')
    expect(name(68, minor('A'))).toBe('G#4')
    expect(name(65, major('F#'))).toBe('E#4')
    expect(name(65, major('C'))).toBe('F4')
    // Cromáticas: ♭3, ♯4, ♭6 y ♭7; ♯1 en mayor y ♭2 en menor.
    expect([61, 63, 66, 68, 70].map((midi) => name(midi, major('C')))).toEqual([
      'C#4',
      'Eb4',
      'F#4',
      'Ab4',
      'Bb4'
    ])
    expect(name(70, minor('A'))).toBe('Bb4')
    // ♭6 de la♭ mayor: sin acorde y con 4 bemoles, mi y no fa♭.
    expect(name(64, major('Ab'))).toBe('E4')
  })

  it('la octava es de la letra: si♯3 suena como do4, y do♭5 como si4', () => {
    expect(name(60, major('C#'))).toBe('B#3')
    expect(name(71, major('Gb'))).toBe('Cb5')
  })

  it('el nombre suena siempre como la nota, en todas las tonalidades', () => {
    for (const mode of ['major', 'minor', 'dorian', 'lydian', 'phrygian', 'locrian'] as const) {
      for (const key of keysOfMode(mode)) {
        for (let midi = 21; midi <= 108; midi += 1) {
          const note = spellInKey(midi, key)
          expect(note && midiOf(note)).toBe(midi)
        }
      }
    }
  })

  it('null si la tónica no es válida', () => {
    expect(spellInKey(60, major('H'))).toBeNull()
  })
})
