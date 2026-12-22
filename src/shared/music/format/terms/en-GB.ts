import type { CatalogShape } from '../../../i18n/catalog'
import type { es } from './es'

/**
 * Términos musicales en inglés británico (`docs/musica/terminologia.md`):
 * terminología británica (bar, stave, crotchet, quaver…) y ortografía -ise
 * (ADR 0012 D11). Mismas claves y placeholders que `es.ts`.
 */
export const enGB = {
  steps: { C: 'C', D: 'D', E: 'E', F: 'F', G: 'G', A: 'A', B: 'B' },
  accidentals: {
    doubleFlat: 'double flat',
    flat: 'flat',
    natural: 'natural',
    sharp: 'sharp',
    doubleSharp: 'double sharp'
  },
  modes: {
    major: 'major',
    minor: 'minor',
    ionian: 'Ionian',
    dorian: 'Dorian',
    phrygian: 'Phrygian',
    lydian: 'Lydian',
    mixolydian: 'Mixolydian',
    aeolian: 'Aeolian',
    locrian: 'Locrian'
  },
  key: '{{tonic}} {{mode}}',
  durations: {
    breve: 'breve',
    whole: 'semibreve',
    half: 'minim',
    quarter: 'crotchet',
    eighth: 'quaver',
    '16th': 'semiquaver',
    '32nd': 'demisemiquaver',
    '64th': 'hemidemisemiquaver',
    '128th': 'semihemidemisemiquaver'
  },
  durationPatterns: {
    dotted: 'dotted {{figure}}',
    doubleDotted: 'double-dotted {{figure}}',
    tuplet: '{{tuplet}} {{figure}}',
    rest: '{{figure}} rest'
  },
  tuplets: {
    generic: 'tuplet',
    duplet: 'duplet',
    triplet: 'triplet',
    quadruplet: 'quadruplet',
    quintuplet: 'quintuplet',
    sextuplet: 'sextuplet'
  },
  tempoText: '{{unit}} = {{bpm}}',
  bar: 'bar {{number}}',
  barRange: 'bars {{from}}–{{to}}',
  counts: {
    bars_one: '{{count}} bar',
    bars_other: '{{count}} bars',
    notes_one: '{{count}} note',
    notes_other: '{{count}} notes',
    takes_one: '{{count}} take',
    takes_other: '{{count}} takes'
  },
  range: '{{low}} – {{high}} ({{span}})',
  rangeLong: 'from {{low}} to {{high}} ({{span}})',
  semitones: {
    n1: 'a semitone',
    n2: 'two semitones',
    n3: 'three semitones',
    n4: 'four semitones'
  },
  intervals: {
    pattern: '{{quality}} {{number}}',
    augmentedUnison: 'augmented unison',
    doublyAugmentedUnison: 'doubly augmented unison',
    plusOctaves: '{{interval}} plus {{octaves}}',
    octaves: {
      n1: 'an octave',
      n2: 'two octaves',
      n3: 'three octaves',
      n4: 'four octaves',
      n5: 'five octaves',
      n6: 'six octaves',
      n7: 'seven octaves',
      n8: 'eight octaves',
      n9: 'nine octaves',
      n10: 'ten octaves'
    },
    qualities: {
      perfect: 'perfect',
      major: 'major',
      minor: 'minor',
      augmented: 'augmented',
      diminished: 'diminished',
      doublyAugmented: 'doubly augmented',
      doublyDiminished: 'doubly diminished'
    },
    numbers: {
      n1: 'unison',
      n2: '2nd',
      n3: '3rd',
      n4: '4th',
      n5: '5th',
      n6: '6th',
      n7: '7th',
      n8: 'octave',
      n9: '9th',
      n10: '10th',
      n11: '11th',
      n12: '12th',
      n13: '13th',
      n14: '14th'
    }
  },
  chords: {
    long: '{{root}} {{quality}}',
    withBass: '{{chord}} over {{bass}}',
    noChord: 'no chord',
    qualities: {
      major: 'major',
      minor: 'minor',
      dominantSeventh: 'seventh',
      majorSeventh: 'major seventh',
      minorSeventh: 'minor seventh',
      minorMajorSeventh: 'minor major seventh',
      halfDiminished: 'half-diminished',
      diminished: 'diminished',
      diminishedSeventh: 'diminished seventh',
      augmented: 'augmented',
      suspendedFourth: 'suspended fourth',
      suspendedSecond: 'suspended second',
      sixth: 'sixth',
      addNine: 'add nine',
      ninth: 'ninth',
      dominantSharpNinth: 'seventh sharp nine'
    }
  },
  sections: {
    intro: 'Intro',
    verse: 'Verse',
    prechorus: 'Pre-chorus',
    chorus: 'Chorus',
    postchorus: 'Post-chorus',
    bridge: 'Bridge',
    interlude: 'Interlude',
    solo: 'Solo',
    breakdown: 'Breakdown',
    outro: 'Outro',
    other: 'Other section'
  },
  sectionNumbered: '{{section}} {{occurrence}}',
  hands: {
    right: 'right hand',
    left: 'left hand',
    rightShort: 'RH',
    leftShort: 'LH'
  },
  terms: {
    middleC: 'middle C',
    rest: { wholeBar: 'whole-bar rest', hidden: 'hidden rest' },
    pedal: {
      sustain: 'sustain pedal',
      withPedal: 'With pedal',
      soft: 'soft pedal',
      sostenuto: 'sostenuto pedal',
      pedalling: 'pedalling'
    },
    technique: {
      block_chords: 'block chords',
      broken_8ths: 'broken chords in quavers',
      alberti: 'Alberti bass',
      ballad_arpeggio: 'ballad arpeggio',
      pop_syncopated: 'syncopated pop',
      stride: 'stride',
      waltz: 'waltz',
      bossa: 'bossa nova',
      shuffle: 'shuffle',
      diatonic_substitution: 'diatonic substitution',
      secondary_dominant: 'secondary dominant',
      ii_v: 'ii–V approach',
      tritone_substitution: 'tritone substitution',
      modal_interchange: 'borrowed chord',
      passing_diminished: 'passing diminished',
      pedal_point: 'pedal point',
      chromatic_bass_line: 'chromatic bass line',
      line_cliche: 'line cliché',
      sus_resolution: 'suspension resolution',
      extensions: 'chord extensions',
      acciaccatura: 'acciaccatura',
      mordent: 'mordent',
      trill: 'trill',
      turn: 'turn',
      arpeggio_roll: 'spread chord',
      glissando: 'glissando',
      pentatonic_fill: 'pentatonic fill',
      arpeggio_fill: 'arpeggio fill',
      scale_run: 'scale run',
      octave_doubling: 'octave doubling',
      thirds_sixths_doubling: 'in thirds or sixths'
    },
    boldness: { conservative: 'conservative', moderate: 'moderate', bold: 'bold' }
  }
} as const satisfies CatalogShape<typeof es>
