/**
 * Términos musicales en español de España (`docs/musica/terminologia.md`).
 * Catálogo de referencia del formateador (ADR 0012 D8): `en-GB.ts` tiene las
 * mismas claves y los mismos placeholders (lo comprueban el typecheck y
 * `terms.test.ts`).
 *
 * Formato de i18next (`{{nombre}}`, plurales `_one`/`_many`/`_other`), para
 * poder usar `checkCatalogParity`. No se usa i18next: lo rellena `fill()`.
 * Las claves de `terms.technique` y `terms.boldness` son los identificadores
 * cerrados de `docs/musica/sugerencias-ia.md` §4, tal cual.
 */
export const es = {
  steps: { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' },
  accidentals: {
    doubleFlat: 'doble bemol',
    flat: 'bemol',
    natural: 'becuadro',
    sharp: 'sostenido',
    doubleSharp: 'doble sostenido'
  },
  modes: {
    major: 'mayor',
    minor: 'menor',
    ionian: 'jónico',
    dorian: 'dórico',
    phrygian: 'frigio',
    lydian: 'lidio',
    mixolydian: 'mixolidio',
    aeolian: 'eolio',
    locrian: 'locrio'
  },
  key: '{{tonic}} {{mode}}',
  durations: {
    breve: 'cuadrada',
    whole: 'redonda',
    half: 'blanca',
    quarter: 'negra',
    eighth: 'corchea',
    '16th': 'semicorchea',
    '32nd': 'fusa',
    '64th': 'semifusa',
    '128th': 'garrapatea'
  },
  durationPatterns: {
    dotted: '{{figure}} con puntillo',
    doubleDotted: '{{figure}} con doble puntillo',
    tuplet: '{{figure}} de {{tuplet}}',
    rest: 'silencio de {{figure}}'
  },
  tuplets: {
    generic: 'grupo de valoración especial',
    duplet: 'dosillo',
    triplet: 'tresillo',
    quadruplet: 'cuatrillo',
    quintuplet: 'quintillo',
    sextuplet: 'seisillo'
  },
  tempoText: '{{unit}} = {{bpm}}',
  bar: 'compás {{number}}',
  barRange: 'compases {{from}}–{{to}}',
  counts: {
    bars_one: '{{count}} compás',
    bars_many: '{{count}} de compases',
    bars_other: '{{count}} compases',
    notes_one: '{{count}} nota',
    notes_many: '{{count}} de notas',
    notes_other: '{{count}} notas',
    takes_one: '{{count}} toma',
    takes_many: '{{count}} de tomas',
    takes_other: '{{count}} tomas'
  },
  range: '{{low}} – {{high}} ({{span}})',
  /** El ámbito leído en voz alta: sin el guion, que cada lector lee a su manera. */
  rangeLong: 'de {{low}} a {{high}} ({{span}})',
  /** Ámbito entre dos notas de la misma letra y octava (do4–do♯4). */
  semitones: {
    n1: 'un semitono',
    n2: 'dos semitonos',
    n3: 'tres semitonos',
    n4: 'cuatro semitonos'
  },
  intervals: {
    pattern: '{{number}} {{quality}}',
    // "unísono" es masculino: sus calidades no siguen el patrón (femenino) del resto.
    augmentedUnison: 'unísono aumentado',
    doublyAugmentedUnison: 'unísono doble aumentado',
    /** Más allá de la decimocuarta: "segunda mayor más dos octavas". */
    plusOctaves: '{{interval}} más {{octaves}}',
    /** Octavas en palabra: intervalos de 7·k + 1 justos, ámbitos y "más N octavas". */
    octaves: {
      n1: 'una octava',
      n2: 'dos octavas',
      n3: 'tres octavas',
      n4: 'cuatro octavas',
      n5: 'cinco octavas',
      n6: 'seis octavas',
      n7: 'siete octavas',
      n8: 'ocho octavas',
      n9: 'nueve octavas',
      n10: 'diez octavas'
    },
    qualities: {
      perfect: 'justa',
      major: 'mayor',
      minor: 'menor',
      augmented: 'aumentada',
      diminished: 'disminuida',
      doublyAugmented: 'doble aumentada',
      doublyDiminished: 'doble disminuida'
    },
    numbers: {
      n1: 'unísono',
      n2: 'segunda',
      n3: 'tercera',
      n4: 'cuarta',
      n5: 'quinta',
      n6: 'sexta',
      n7: 'séptima',
      n8: 'octava',
      n9: 'novena',
      n10: 'décima',
      n11: 'undécima',
      n12: 'duodécima',
      n13: 'decimotercera',
      n14: 'decimocuarta'
    }
  },
  chords: {
    long: '{{root}} {{quality}}',
    withBass: '{{chord}} con bajo en {{bass}}',
    noChord: 'sin acorde',
    qualities: {
      major: 'mayor',
      minor: 'menor',
      dominantSeventh: 'séptima',
      majorSeventh: 'séptima mayor',
      minorSeventh: 'menor séptima',
      minorMajorSeventh: 'menor con séptima mayor',
      halfDiminished: 'semidisminuido',
      diminished: 'disminuido',
      diminishedSeventh: 'séptima disminuida',
      augmented: 'aumentado',
      suspendedFourth: 'con cuarta suspendida',
      suspendedSecond: 'con segunda suspendida',
      sixth: 'sexta',
      addNine: 'con novena añadida',
      ninth: 'novena',
      dominantSharpNinth: 'séptima con novena aumentada'
    }
  },
  sections: {
    intro: 'Intro',
    verse: 'Estrofa',
    prechorus: 'Preestribillo',
    chorus: 'Estribillo',
    postchorus: 'Posestribillo',
    bridge: 'Puente',
    interlude: 'Interludio',
    solo: 'Solo',
    breakdown: 'Breakdown',
    outro: 'Outro',
    other: 'Otra sección'
  },
  sectionNumbered: '{{section}} {{occurrence}}',
  hands: {
    right: 'mano derecha',
    left: 'mano izquierda',
    rightShort: 'MD',
    leftShort: 'MI'
  },
  terms: {
    middleC: 'do central',
    rest: { wholeBar: 'silencio de compás', hidden: 'silencio oculto' },
    pedal: {
      sustain: 'pedal de resonancia',
      withPedal: 'Con pedal',
      soft: 'pedal celeste',
      sostenuto: 'pedal tonal',
      pedalling: 'pedaleo'
    },
    technique: {
      block_chords: 'acordes en bloque',
      broken_8ths: 'arpegio en corcheas',
      alberti: 'bajo Alberti',
      ballad_arpeggio: 'arpegio de balada',
      pop_syncopated: 'pop sincopado',
      stride: 'stride',
      waltz: 'vals',
      bossa: 'bossa nova',
      shuffle: 'shuffle',
      diatonic_substitution: 'sustitución diatónica',
      secondary_dominant: 'dominante secundaria',
      ii_v: 'preparación con ii–V',
      tritone_substitution: 'sustitución tritonal',
      modal_interchange: 'préstamo modal',
      passing_diminished: 'disminuido de paso',
      pedal_point: 'bajo pedal',
      chromatic_bass_line: 'bajo cromático',
      line_cliche: 'línea cromática interior (cliché)',
      sus_resolution: 'resolución de suspensión',
      extensions: 'tensiones añadidas',
      acciaccatura: 'acciaccatura',
      mordent: 'mordente',
      trill: 'trino',
      turn: 'grupeto',
      arpeggio_roll: 'acorde arpegiado',
      glissando: 'glisando',
      pentatonic_fill: 'relleno pentatónico',
      arpeggio_fill: 'relleno arpegiado',
      scale_run: 'escala rápida',
      octave_doubling: 'doblar a la octava',
      thirds_sixths_doubling: 'en terceras o sextas'
    },
    boldness: { conservative: 'prudente', moderate: 'moderada', bold: 'atrevida' }
  }
} as const
