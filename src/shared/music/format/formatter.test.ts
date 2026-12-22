import { describe, expect, it } from 'vitest'
import { InvalidChordSymbolError } from './chord'
import { createMusicFormatter } from './formatter'
import { midiOf } from './pitch'
import type { PitchSpelling } from './types'

/**
 * Casos de `docs/musica/terminologia.md` §8 (tabla de operaciones y casos
 * límite). El texto esperado está escrito a mano en cada idioma.
 */

const es = createMusicFormatter({ locale: 'es', noteNaming: 'solfege', chordNaming: 'american' })
const esLetters = createMusicFormatter({
  locale: 'es',
  noteNaming: 'letters',
  chordNaming: 'american'
})
const esLatin = createMusicFormatter({ locale: 'es', noteNaming: 'solfege', chordNaming: 'latin' })
// En en-GB las preferencias se ignoran: siempre letras y cifrado americano.
const en = createMusicFormatter({ locale: 'en-GB', noteNaming: 'solfege', chordNaming: 'latin' })

const fSharp4: PitchSpelling = { step: 'F', alter: 1, octave: 4 }

describe('pitch', () => {
  it.each([
    ['label', 'Fa♯4', 'F♯4'],
    ['inline', 'fa♯4', 'F♯4'],
    ['long', 'fa sostenido 4', 'F sharp 4']
  ] as const)('{F, +1, 4} en contexto %s', (context, expectedEs, expectedEn) => {
    expect(es.pitch(fSharp4, { context })).toBe(expectedEs)
    expect(en.pitch(fSharp4, { context })).toBe(expectedEn)
  })

  it('nota sin octava', () => {
    expect(es.pitch({ step: 'B', alter: -1 }, { context: 'inline' })).toBe('si♭')
    expect(en.pitch({ step: 'B', alter: -1 })).toBe('B♭')
    expect(es.pitch(fSharp4, { context: 'inline', octave: false })).toBe('fa♯')
  })

  it('becuadro solo si es explícito', () => {
    const f4: PitchSpelling = { step: 'F', alter: 0, octave: 4 }
    expect(es.pitch(f4, { context: 'inline' })).toBe('fa4')
    expect(es.pitch(f4, { context: 'inline', explicitNatural: true })).toBe('fa♮4')
    expect(en.pitch(f4, { explicitNatural: true })).toBe('F♮4')
    expect(es.pitch(f4, { context: 'long', explicitNatural: true })).toBe('fa becuadro 4')
    expect(en.pitch(f4, { context: 'long', explicitNatural: true })).toBe('F natural 4')
  })

  it('con noteNaming = letters en español, letras en las formas cortas y solfeo en la larga', () => {
    expect(esLetters.pitch(fSharp4)).toBe('F♯4')
    expect(esLetters.pitch(fSharp4, { context: 'inline' })).toBe('F♯4')
    expect(esLetters.pitch(fSharp4, { context: 'long' })).toBe('fa sostenido 4')
    expect(esLetters.pitch({ step: 'B', alter: -1 }, { context: 'long' })).toBe('si bemol')
  })

  describe('casos límite: la octava pertenece a la letra', () => {
    it.each([
      [{ step: 'B', alter: 1, octave: 3 }, 60, 'si♯3', 'B♯3'],
      [{ step: 'C', alter: -1, octave: 4 }, 59, 'do♭4', 'C♭4'],
      [{ step: 'B', alter: 2, octave: 3 }, 61, 'si𝄪3', 'B𝄪3'],
      [{ step: 'C', alter: -2, octave: 4 }, 58, 'do𝄫4', 'C𝄫4'],
      [{ step: 'C', alter: 0, octave: -1 }, 0, 'do-1', 'C-1'],
      [{ step: 'C', alter: 0, octave: 4 }, 60, 'do4', 'C4'],
      [{ step: 'G', alter: 0, octave: 9 }, 127, 'sol9', 'G9']
    ] satisfies [PitchSpelling, number, string, string][])(
      '%o (MIDI %i) → %s / %s',
      (spelling, midi, expectedEs, expectedEn) => {
        expect(midiOf(spelling)).toBe(midi)
        expect(es.pitch(spelling, { context: 'inline' })).toBe(expectedEs)
        expect(en.pitch(spelling, { context: 'inline' })).toBe(expectedEn)
      }
    )
  })

  it('alternativa en texto si falta el glifo 𝄪 / 𝄫', () => {
    const fallbackEs = createMusicFormatter({
      locale: 'es',
      noteNaming: 'solfege',
      chordNaming: 'american',
      asciiFallback: true
    })
    const fallbackEn = createMusicFormatter({
      locale: 'en-GB',
      noteNaming: 'letters',
      chordNaming: 'american',
      asciiFallback: true
    })
    const fDoubleSharp4: PitchSpelling = { step: 'F', alter: 2, octave: 4 }
    expect(fallbackEs.pitch(fDoubleSharp4, { context: 'inline' })).toBe('fa♯♯4')
    expect(fallbackEn.pitch(fDoubleSharp4)).toBe('F♯♯4')
    expect(fallbackEn.pitch({ step: 'B', alter: -2, octave: 3 })).toBe('B♭♭3')
    // ♯ y ♭ sencillos no cambian.
    expect(fallbackEs.pitch(fSharp4, { context: 'inline' })).toBe('fa♯4')
  })
})

describe('key', () => {
  it.each([
    [{ tonic: 'Eb', mode: 'major' }, 'label', 'Mi♭ mayor', 'E♭ major'],
    [{ tonic: 'C#', mode: 'minor' }, 'long', 'do sostenido menor', 'C sharp minor'],
    [{ tonic: 'D', mode: 'dorian' }, 'label', 'Re dórico', 'D Dorian'],
    [{ tonic: 'F#', mode: 'major' }, 'label', 'Fa♯ mayor', 'F♯ major'],
    [{ tonic: 'F#', mode: 'major' }, 'inline', 'fa♯ mayor', 'F♯ major'],
    [{ tonic: 'G', mode: 'mixolydian' }, 'inline', 'sol mixolidio', 'G Mixolydian']
  ] as const)('%o en %s', (key, context, expectedEs, expectedEn) => {
    expect(es.key(key, context)).toBe(expectedEs)
    expect(en.key(key, context)).toBe(expectedEn)
  })

  it('en texto corrido se compone con la preposición del catálogo', () => {
    // El formateador da la tonalidad; "en" / "in" lo pone la frase del catálogo.
    expect(`en ${es.key({ tonic: 'F#', mode: 'major' }, 'inline')}`).toBe('en fa♯ mayor')
    expect(`in ${en.key({ tonic: 'F#', mode: 'major' }, 'inline')}`).toBe('in F♯ major')
  })

  it('con noteNaming = letters: "E♭ mayor", y en forma larga, solfeo', () => {
    expect(esLetters.key({ tonic: 'Eb', mode: 'major' })).toBe('E♭ mayor')
    expect(esLetters.key({ tonic: 'Eb', mode: 'major' }, 'long')).toBe('mi bemol mayor')
  })

  it('tónica no válida → error', () => {
    expect(() => es.key({ tonic: 'H', mode: 'major' })).toThrow()
  })
})

describe('chord', () => {
  it.each([
    ['F#m7', 'F♯m7'],
    ['E7#9', 'E7♯9'],
    ['Cm7b5', 'Cm7♭5'],
    ['C', 'C'],
    ['Cm', 'Cm'],
    ['C7', 'C7'],
    ['Cmaj7', 'Cmaj7'],
    ['CM7', 'Cmaj7'],
    ['CmMaj7', 'Cm(maj7)'],
    ['Cdim', 'C°'],
    ['Cdim7', 'C°7'],
    ['Caug', 'C+'],
    ['Csus4', 'Csus4'],
    ['Csus2', 'Csus2'],
    ['C6', 'C6'],
    ['Cadd9', 'Cadd9'],
    ['C9', 'C9'],
    ['C/E', 'C/E'],
    ['Bb/D', 'B♭/D'],
    ['N.C.', 'N.C.']
  ])('%s → %s (cifrado americano, igual en los dos idiomas)', (symbol, expected) => {
    expect(es.chord(symbol)).toBe(expected)
    expect(en.chord(symbol)).toBe(expected)
  })

  it('cifrado latino (solo en español)', () => {
    expect(esLatin.chord('F#m7')).toBe('Fa♯m7')
    expect(esLatin.chord('C/E')).toBe('Do/Mi')
    expect(esLatin.chord('Bb/D')).toBe('Si♭/Re')
    expect(esLatin.chord('Am')).toBe('Lam')
    expect(esLatin.chord('G7')).toBe('Sol7')
    // En en-GB se ignora la preferencia latina.
    expect(en.chord('Bb/D')).toBe('B♭/D')
  })

  it('forma larga', () => {
    expect(es.chord('Bbmaj7', 'long')).toBe('si bemol séptima mayor')
    expect(en.chord('Bbmaj7', 'long')).toBe('B flat major seventh')
    expect(es.chord('Cm7b5', 'long')).toBe('do semidisminuido')
    expect(en.chord('Cm7b5', 'long')).toBe('C half-diminished')
    expect(es.chord('C', 'long')).toBe('do mayor')
    expect(en.chord('C', 'long')).toBe('C major')
    expect(es.chord('N.C.', 'long')).toBe('sin acorde')
    expect(en.chord('N.C.', 'long')).toBe('no chord')
  })

  it('forma larga con bajo: la tríada mayor no dice "mayor"', () => {
    expect(es.chord('C/E', 'long')).toBe('do con bajo en mi')
    expect(en.chord('C/E', 'long')).toBe('C over E')
    expect(es.chord('Am/C', 'long')).toBe('la menor con bajo en do')
    expect(en.chord('Am/C', 'long')).toBe('A minor over C')
    expect(es.chord('G7/B', 'long')).toBe('sol séptima con bajo en si')
    expect(en.chord('G7/B', 'long')).toBe('G seventh over B')
  })

  it('forma larga con noteNaming = letters en español: solfeo', () => {
    expect(esLetters.chord('Bbmaj7', 'long')).toBe('si bemol séptima mayor')
    expect(esLetters.chord('Am/C', 'long')).toBe('la menor con bajo en do')
    // El cifrado (etiqueta) no cambia.
    expect(esLetters.chord('Bbmaj7')).toBe('B♭maj7')
  })

  it.each(['Hm', 'C/X', 'xyz', ''])('un acorde que Tonal no analiza (%s) es un error', (symbol) => {
    expect(() => es.chord(symbol)).toThrow(InvalidChordSymbolError)
  })
})

describe('duration', () => {
  it.each([
    [{ base: 4, dots: 1 }, {}, 'negra con puntillo', 'dotted crotchet'],
    [{ base: 8, dots: 0 }, { rest: true }, 'silencio de corchea', 'quaver rest'],
    [
      { base: 8, dots: 0, tuplet: { actual: 3, normal: 2 } },
      {},
      'corchea de tresillo',
      'triplet quaver'
    ],
    [{ base: 2, dots: 2 }, {}, 'blanca con doble puntillo', 'double-dotted minim'],
    [
      { base: 4, dots: 1 },
      { rest: true },
      'silencio de negra con puntillo',
      'dotted crotchet rest'
    ],
    [{ base: 1, dots: 0 }, {}, 'redonda', 'semibreve'],
    [{ base: 16, dots: 0 }, {}, 'semicorchea', 'semiquaver'],
    [{ base: 32, dots: 0 }, {}, 'fusa', 'demisemiquaver'],
    [{ base: 0.5, dots: 0 }, {}, 'cuadrada', 'breve']
  ] as const)('%o %o', (d, opts, expectedEs, expectedEn) => {
    expect(es.duration(d, opts)).toBe(expectedEs)
    expect(en.duration(d, opts)).toBe(expectedEn)
  })

  it('silencio de compás en 3/4 (término propio, no el de redonda)', () => {
    expect(es.term('rest.wholeBar')).toBe('silencio de compás')
    expect(en.term('rest.wholeBar')).toBe('whole-bar rest')
  })
})

describe('tempo', () => {
  it('en la partitura, igual en los dos idiomas', () => {
    expect(es.tempo({ bpm: 90, beatUnit: { base: 4, dots: 0 } }, 'score')).toBe('♩ = 90')
    expect(en.tempo({ bpm: 90, beatUnit: { base: 4, dots: 0 } }, 'score')).toBe('♩ = 90')
    expect(es.tempo({ bpm: 60, beatUnit: { base: 4, dots: 1 } }, 'score')).toBe('♩. = 60')
  })

  it('en texto', () => {
    const t = { bpm: 60, beatUnit: { base: 4, dots: 1 } } as const
    expect(es.tempo(t, 'text')).toBe('negra con puntillo = 60')
    expect(en.tempo(t, 'text')).toBe('dotted crotchet = 60')
  })
})

describe('compases', () => {
  it('número y rango', () => {
    expect(es.bar(12)).toBe('compás 12')
    expect(en.bar(12)).toBe('bar 12')
    expect(es.barRange(9, 12)).toBe('compases 9–12')
    expect(en.barRange(9, 12)).toBe('bars 9–12')
    expect(es.barRange(4, 4)).toBe('compás 4')
    // Sin separador de miles en los números de compás.
    expect(en.bar(1234)).toBe('bar 1234')
  })

  it('plurales con Intl.PluralRules', () => {
    expect(es.count('bars', 1)).toBe('1 compás')
    expect(es.count('bars', 2)).toBe('2 compases')
    expect(es.count('bars', 1_000_000)).toBe('1.000.000 de compases')
    expect(en.count('bars', 1)).toBe('1 bar')
    expect(en.count('bars', 2)).toBe('2 bars')
    expect(en.count('bars', 1_000_000)).toBe('1,000,000 bars')
    expect(es.count('notes', 3)).toBe('3 notas')
    expect(en.count('takes', 1)).toBe('1 take')
  })
})

describe('ámbito e intervalos', () => {
  const a3: PitchSpelling = { step: 'A', alter: 0, octave: 3 }
  const e5: PitchSpelling = { step: 'E', alter: 0, octave: 5 }
  const c4: PitchSpelling = { step: 'C', alter: 0, octave: 4 }

  it('ámbito {57, 76}', () => {
    expect(es.range(a3, e5)).toBe('la3 – mi5 (una 12.ª)')
    expect(en.range(a3, e5)).toBe('A3 – E5 (a 12th)')
    // Lectura en voz alta: sin guion y con la forma larga de las notas.
    expect(es.range(a3, e5, 'long')).toBe('de la 3 a mi 5 (una 12.ª)')
    expect(en.range(a3, e5, 'long')).toBe('from A 3 to E 5 (a 12th)')
  })

  it('artículo inglés delante de 11th y 18th', () => {
    expect(en.range(c4, { step: 'F', alter: 0, octave: 5 })).toBe('C4 – F5 (an 11th)')
    expect(en.range(c4, { step: 'F', alter: 0, octave: 6 })).toBe('C4 – F6 (an 18th)')
    expect(en.range(c4, { step: 'E', alter: 0, octave: 5 })).toBe('C4 – E5 (a 10th)')
  })

  it.each([
    [c4, { step: 'C', alter: 0, octave: 5 }, 'do4 – do5 (una octava)', 'C4 – C5 (an octave)'],
    [c4, { step: 'C', alter: 0, octave: 6 }, 'do4 – do6 (dos octavas)', 'C4 – C6 (two octaves)'],
    [c4, { step: 'C', alter: 0, octave: 7 }, 'do4 – do7 (tres octavas)', 'C4 – C7 (three octaves)'],
    [c4, { step: 'D', alter: 0, octave: 6 }, 'do4 – re6 (una 16.ª)', 'C4 – D6 (a 16th)'],
    [c4, { step: 'C', alter: 1, octave: 4 }, 'do4 – do♯4 (un semitono)', 'C4 – C♯4 (a semitone)'],
    [
      c4,
      { step: 'C', alter: 2, octave: 4 },
      'do4 – do𝄪4 (dos semitonos)',
      'C4 – C𝄪4 (two semitones)'
    ],
    [c4, c4, 'do4', 'C4']
  ] satisfies [PitchSpelling, PitchSpelling, string, string][])(
    'ámbito %o–%o',
    (low, high, expectedEs, expectedEn) => {
      expect(es.range(low, high)).toBe(expectedEs)
      expect(en.range(low, high)).toBe(expectedEn)
    }
  )

  it.each([
    [c4, { step: 'G', alter: 0, octave: 4 }, 'quinta justa', 'perfect 5th'],
    [c4, { step: 'E', alter: -1, octave: 4 }, 'tercera menor', 'minor 3rd'],
    [c4, { step: 'G', alter: 1, octave: 4 }, 'quinta aumentada', 'augmented 5th'],
    [c4, { step: 'A', alter: -1, octave: 4 }, 'sexta menor', 'minor 6th'],
    [c4, { step: 'F', alter: 1, octave: 4 }, 'cuarta aumentada', 'augmented 4th'],
    [c4, { step: 'G', alter: -1, octave: 4 }, 'quinta disminuida', 'diminished 5th'],
    [c4, { step: 'C', alter: 0, octave: 5 }, 'octava', 'octave'],
    [c4, c4, 'unísono', 'unison'],
    [c4, { step: 'C', alter: 1, octave: 4 }, 'unísono aumentado', 'augmented unison'],
    [a3, e5, 'duodécima justa', 'perfect 12th'],
    [{ step: 'B', alter: 1, octave: 3 }, c4, 'segunda disminuida', 'diminished 2nd'],
    [c4, { step: 'C', alter: 2, octave: 4 }, 'unísono doble aumentado', 'doubly augmented unison'],
    [c4, { step: 'C', alter: 1, octave: 5 }, 'octava aumentada', 'augmented octave'],
    [c4, { step: 'B', alter: 0, octave: 5 }, 'decimocuarta mayor', 'major 14th'],
    [c4, { step: 'C', alter: 0, octave: 6 }, 'dos octavas', 'two octaves'],
    [c4, { step: 'C', alter: 0, octave: 7 }, 'tres octavas', 'three octaves'],
    [
      c4,
      { step: 'D', alter: 0, octave: 6 },
      'segunda mayor más dos octavas',
      'major 2nd plus two octaves'
    ],
    [
      c4,
      { step: 'C', alter: 1, octave: 6 },
      'octava aumentada más una octava',
      'augmented octave plus an octave'
    ],
    [
      { step: 'C', alter: 0, octave: 2 },
      { step: 'E', alter: 0, octave: 5 },
      'tercera mayor más tres octavas',
      'major 3rd plus three octaves'
    ],
    [
      { step: 'C', alter: 0, octave: -1 },
      { step: 'G', alter: 0, octave: 9 },
      'quinta justa más diez octavas',
      'perfect 5th plus ten octaves'
    ]
  ] satisfies [PitchSpelling, PitchSpelling, string, string][])(
    'intervalo %o–%o',
    (from, to, expectedEs, expectedEn) => {
      expect(es.interval(from, to)).toBe(expectedEs)
      expect(en.interval(from, to)).toBe(expectedEn)
      // El orden de los argumentos no cambia el nombre.
      expect(es.interval(to, from)).toBe(expectedEs)
    }
  )
})

describe('secciones, manos y términos', () => {
  it('sección {chorus, 2}', () => {
    expect(es.section({ type: 'chorus', occurrence: 2 })).toBe('Estribillo 2')
    expect(en.section({ type: 'chorus', occurrence: 2 })).toBe('Chorus 2')
    expect(es.section({ type: 'verse', occurrence: 1 })).toBe('Estrofa 1')
    expect(es.section({ type: 'outro' })).toBe('Outro')
    expect(en.section({ type: 'prechorus' })).toBe('Pre-chorus')
  })

  it('sección other sin etiqueta propia', () => {
    expect(es.section({ type: 'other' })).toBe('Otra sección')
    expect(en.section({ type: 'other' })).toBe('Other section')
  })

  it('etiquetas de la canción: se numera un tipo solo si se repite', () => {
    const song = [
      { type: 'intro' },
      { type: 'verse' },
      { type: 'chorus' },
      { type: 'verse' },
      { type: 'chorus' },
      { type: 'bridge' },
      { type: 'chorus' },
      { type: 'outro' }
    ] as const
    expect(es.sectionLabels(song)).toEqual([
      'Intro',
      'Estrofa 1',
      'Estribillo 1',
      'Estrofa 2',
      'Estribillo 2',
      'Puente',
      'Estribillo 3',
      'Outro'
    ])
    expect(en.sectionLabels(song)).toEqual([
      'Intro',
      'Verse 1',
      'Chorus 1',
      'Verse 2',
      'Chorus 2',
      'Bridge',
      'Chorus 3',
      'Outro'
    ])
    expect(es.sectionLabels([])).toEqual([])
  })

  it('una etiqueta editada se muestra tal cual y cuenta como aparición de su tipo', () => {
    const song = [
      { type: 'chorus' },
      { type: 'chorus', label: null },
      { type: 'chorus', label: 'Estribillo final' },
      { type: 'bridge', label: 'Puente instrumental' },
      { type: 'other' }
    ] as const
    expect(es.sectionLabels(song)).toEqual([
      'Estribillo 1',
      'Estribillo 2',
      'Estribillo final',
      'Puente instrumental',
      'Otra sección'
    ])
    expect(en.sectionLabels(song)).toEqual([
      'Chorus 1',
      'Chorus 2',
      'Estribillo final',
      'Puente instrumental',
      'Other section'
    ])
  })

  it('manos', () => {
    expect(es.hand('left', true)).toBe('MI')
    expect(en.hand('left', true)).toBe('LH')
    expect(es.hand('right')).toBe('mano derecha')
    expect(en.hand('right')).toBe('right hand')
    expect(es.hand('left', false, 'label')).toBe('Mano izquierda')
  })

  it('modo mixolydian: minúscula en español y mayúscula en inglés', () => {
    expect(es.key({ tonic: 'G', mode: 'mixolydian' }, 'inline')).toContain('mixolidio')
    expect(en.key({ tonic: 'G', mode: 'mixolydian' }, 'inline')).toContain('Mixolydian')
  })

  it('términos sueltos', () => {
    expect(es.term('pedal.withPedal')).toBe('Con pedal')
    expect(en.term('pedal.withPedal')).toBe('With pedal')
    expect(es.term('technique.alberti')).toBe('bajo Alberti')
    expect(en.term('technique.arpeggio_roll')).toBe('spread chord')
    expect(en.term('middleC')).toBe('middle C')
    expect(es.term('technique.broken_8ths')).toBe('arpegio en corcheas')
    expect(en.term('technique.broken_8ths')).toBe('broken chords in quavers')
    expect(es.term('technique.extensions')).toBe('tensiones añadidas')
    expect(en.term('technique.extensions')).toBe('chord extensions')
  })
})
