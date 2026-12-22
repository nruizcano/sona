import type { Locale } from '../../i18n/locales'
import { InvalidChordSymbolError, analyseChord, type ChordNote } from './chord'
import { accidentalGlyph, accidentalName, diatonicIndex, midiOf, parseAsciiNote } from './pitch'
import { MUSIC_TERMS, fill, lookupTerm, type MusicTermId, type MusicTerms } from './terms'
import type {
  CountUnit,
  DurationBase,
  DurationValue,
  Hand,
  KeyValue,
  MusicFormatOptions,
  PitchSpelling,
  SectionType,
  TextContext,
  Tuplet
} from './types'

/**
 * Formateador musical (ADR 0012 D8): convierte los datos neutros del modelo en
 * texto según el idioma y las preferencias de nombres. Lo que no depende del
 * idioma (la partitura dibujada por VexFlow) no pasa por aquí.
 */
export interface MusicFormatter {
  readonly options: Readonly<MusicFormatOptions>
  /**
   * Nota: "Fa♯4" (`label`), "fa♯4" (`inline`), "fa sostenido 4" (`long`).
   * `octave` (por defecto, si la nota la tiene) y `explicitNatural` (♮, solo
   * cuando es información, p. ej. en el inspector).
   */
  pitch(
    spelling: PitchSpelling,
    opts?: { context?: TextContext; octave?: boolean; explicitNatural?: boolean }
  ): string
  /** Tonalidad: "Mi♭ mayor" (`label`), "mi♭ mayor" (`inline`), "mi bemol mayor" (`long`). */
  key(key: KeyValue, context?: TextContext): string
  /**
   * Acorde a partir del símbolo ASCII del modelo: "F♯m7", "Cm7♭5", "Si♭/Re"
   * (latino), "B flat major seventh" (`long`). Lanza `InvalidChordSymbolError`
   * si Tonal no lo reconoce: los datos se validan al entrar (`parseChordInput`).
   */
  chord(symbol: string, context?: TextContext): string
  /** Figura: "negra con puntillo", "corchea de tresillo", "silencio de corchea". */
  duration(d: DurationValue, opts?: { rest?: boolean }): string
  /** Tempo: `♩ = 90` en la partitura (`score`) y "negra = 90" en texto (`text`). */
  tempo(t: { bpm: number; beatUnit: DurationValue }, context: 'score' | 'text'): string
  /** "compás 12" / "bar 12". */
  bar(n: number): string
  /** "compases 9–12" / "bars 9–12" (si `from === to`, como `bar`). */
  barRange(from: number, to: number): string
  /**
   * Ámbito: "la3 – mi5 (una 12.ª)" / "A3 – E5 (a 12th)". Octavas exactas con
   * palabra ("do4 – do5 (una octava)"); una sola nota, solo la nota ("do4");
   * misma letra y octava, en semitonos ("do4 – do♯4 (un semitono)").
   * En `long`, para lectores de pantalla: "de la 3 a mi 5 (una 12.ª)".
   */
  range(low: PitchSpelling, high: PitchSpelling, context?: 'inline' | 'long'): string
  /**
   * Intervalo por su ortografía: "quinta justa" / "perfect 5th". Hasta la
   * decimocuarta, por su nombre; después, "dos octavas" o el intervalo simple
   * "más N octavas" ("segunda mayor más dos octavas" / "major 2nd plus two octaves").
   */
  interval(from: PitchSpelling, to: PitchSpelling): string
  /**
   * Etiqueta de sección generada: "Estribillo 2" / "Chorus 2". Sin `occurrence`,
   * solo el tipo ("Intro"). Para decidir si se numera hace falta la canción
   * entera: ver `sectionLabels`.
   */
  section(s: { type: SectionType; occurrence?: number }): string
  /**
   * Etiquetas de todas las secciones de una canción, en orden (`terminologia.md`
   * §6): un tipo se numera solo si aparece más de una vez, y entonces todas sus
   * apariciones ("Intro, Estrofa 1, Estribillo 1, Estrofa 2, Estribillo 2,
   * Puente, Estribillo 3, Outro"). Un `label` editado se muestra tal cual, pero
   * cuenta como aparición de su tipo.
   */
  sectionLabels(sections: readonly SectionInput[]): string[]
  /** "mano izquierda" / "left hand"; corto: "MI" / "LH". En `label`, con mayúscula inicial. */
  hand(h: Hand, short?: boolean, context?: TextContext): string
  /** Términos sueltos: técnicas, patrones, pedal, silencios… */
  term(id: MusicTermId): string
  /** Cantidad con plural: "1 compás", "2 compases", "1.000.000 de compases". */
  count(unit: CountUnit, n: number): string
}

/** Sección de una canción, para `sectionLabels`. `label` es el texto editado por la autora. */
export interface SectionInput {
  type: SectionType
  label?: string | null
}

/** Id de MusicXML de cada `base` (claves de `terms.durations`). */
const DURATION_IDS: Readonly<Record<DurationBase, keyof MusicTerms['durations']>> = {
  0.5: 'breve',
  1: 'whole',
  2: 'half',
  4: 'quarter',
  8: 'eighth',
  16: '16th',
  32: '32nd',
  64: '64th',
  128: '128th'
}

/** Figura que se escribe en la indicación de tempo de la partitura. */
const TEMPO_GLYPHS: Readonly<Partial<Record<DurationBase, string>>> = {
  1: '\u{1D15D}', // 𝅝
  2: '\u{1D15E}', // 𝅗𝅥
  4: '♩', // ♩
  8: '♪', // ♪
  16: '\u{1D161}' // 𝅘𝅥𝅯
}

type IntervalQualityKey = keyof MusicTerms['intervals']['qualities']

/** Calidad según la diferencia en semitonos con el intervalo justo (1, 4, 5, 8…). */
const PERFECT_QUALITIES: ReadonlyMap<number, IntervalQualityKey> = new Map([
  [-2, 'doublyDiminished'],
  [-1, 'diminished'],
  [0, 'perfect'],
  [1, 'augmented'],
  [2, 'doublyAugmented']
])

/** Calidad según la diferencia en semitonos con el intervalo mayor (2, 3, 6, 7…). */
const MAJOR_QUALITIES: ReadonlyMap<number, IntervalQualityKey> = new Map([
  [-3, 'doublyDiminished'],
  [-2, 'diminished'],
  [-1, 'minor'],
  [0, 'major'],
  [1, 'augmented'],
  [2, 'doublyAugmented']
])

/** Mayúscula inicial según el idioma ("mi♭ mayor" → "Mi♭ mayor"). */
export function capitalizeFirst(text: string, locale: Locale): string {
  const first = text.codePointAt(0)
  if (first === undefined) return text
  const char = String.fromCodePoint(first)
  return char.toLocaleUpperCase(locale) + text.slice(char.length)
}

/** Ordinal inglés con cifras: 1st, 2nd, 3rd, 11th, 12th, 21st… */
function englishOrdinal(n: number): string {
  const lastTwo = n % 100
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`
  switch (n % 10) {
    case 1:
      return `${n}st`
    case 2:
      return `${n}nd`
    case 3:
      return `${n}rd`
    default:
      return `${n}th`
  }
}

/** Artículo inglés delante de un ordinal en cifras: "an 8th", "an 11th", "an 18th", "a 12th". */
function englishArticle(n: number): 'a' | 'an' {
  const digits = String(n)
  return digits.startsWith('8') || /^1[18]$/.test(digits) ? 'an' : 'a'
}

/**
 * Extensión de un ámbito según el idioma: "una 12.ª" / "a 12th". Es gramática
 * de cada idioma (concordancia y artículo), por eso está en código y no en las
 * tablas.
 */
const RANGE_SPAN: Readonly<Record<Locale, (n: number) => string>> = {
  es: (n) => `una ${n}.ª`,
  'en-GB': (n) => `${englishArticle(n)} ${englishOrdinal(n)}`
}

export function createMusicFormatter(options: MusicFormatOptions): MusicFormatter {
  const { locale } = options
  const terms = MUSIC_TERMS[locale]
  const asciiFallback = options.asciiFallback ?? false
  // En en-GB siempre letras y cifrado americano (terminologia.md §9, decisiones 1 y 2).
  const solfege = locale === 'es' && options.noteNaming === 'solfege'
  const latinChords = locale === 'es' && options.chordNaming === 'latin'
  // En español, la forma larga va siempre en solfeo, también con `noteNaming = letters`
  // (terminologia.md §0.4 y §1.2): es la que se lee en voz alta.
  const longSolfege = locale === 'es'
  const pluralRules = new Intl.PluralRules(locale)
  const countFormat = new Intl.NumberFormat(locale)
  const plainNumber = new Intl.NumberFormat(locale, { useGrouping: false })
  const bpmFormat = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 1 })

  /** Nombre de la letra: "fa" (solfeo) o "F". */
  const stepName = (step: PitchSpelling['step'], useSolfege: boolean): string =>
    useSolfege ? MUSIC_TERMS.es.steps[step] : step

  /** Nota sin octava con glifo ("fa♯") o en forma larga ("fa sostenido"). */
  function noteName(
    note: ChordNote,
    {
      long = false,
      useSolfege,
      explicitNatural = false
    }: { long?: boolean; useSolfege?: boolean; explicitNatural?: boolean } = {}
  ): string {
    const name = stepName(note.step, useSolfege ?? (long ? longSolfege : solfege))
    const accidental = accidentalName(note.alter, explicitNatural)
    if (!long) return name + accidentalGlyph(accidental, asciiFallback)
    return accidental ? `${name} ${terms.accidentals[accidental]}` : name
  }

  /** Aplica el contexto: en español, mayúscula inicial en `label`. */
  function applyContext(text: string, context: TextContext): string {
    return context === 'label' ? capitalizeFirst(text, locale) : text
  }

  function pitch(
    spelling: PitchSpelling,
    {
      context = 'label',
      octave = spelling.octave !== undefined,
      explicitNatural = false
    }: { context?: TextContext; octave?: boolean; explicitNatural?: boolean } = {}
  ): string {
    const long = context === 'long'
    const name = noteName(spelling, { long, explicitNatural })
    if (!octave) return applyContext(name, context)
    if (spelling.octave === undefined) {
      throw new Error('pitch: se pide la octava de una nota que no la tiene')
    }
    const octaveText = String(spelling.octave)
    return applyContext(long ? `${name} ${octaveText}` : `${name}${octaveText}`, context)
  }

  function key({ tonic, mode }: KeyValue, context: TextContext = 'label'): string {
    const note = parseAsciiNote(tonic)
    if (!note) throw new Error(`key: tónica no válida "${tonic}"`)
    const text = fill(terms.key, {
      tonic: noteName(note, { long: context === 'long' }),
      mode: terms.modes[mode]
    })
    return applyContext(text, context)
  }

  function chord(symbol: string, context: TextContext = 'label'): string {
    const analysed = analyseChord(symbol)
    if (!analysed) throw new InvalidChordSymbolError(symbol)
    if (analysed.kind === 'noChord') {
      return context === 'long' ? applyContext(terms.chords.noChord, 'inline') : 'N.C.'
    }
    if (context === 'long') {
      const root = noteName(analysed.root, { long: true })
      // Con bajo, la tríada mayor no dice "mayor": "do con bajo en mi" / "C over E" (§5.2).
      const base =
        analysed.bass && analysed.quality === 'major'
          ? root
          : analysed.quality
            ? fill(terms.chords.long, { root, quality: terms.chords.qualities[analysed.quality] })
            : chord(symbol, 'label')
      return analysed.bass
        ? fill(terms.chords.withBass, {
            chord: base,
            bass: noteName(analysed.bass, { long: true })
          })
        : base
    }
    // Cifrado (etiqueta y texto corrido): letras, o solfeo con mayúscula si es latino.
    const chordNote = (note: ChordNote): string =>
      latinChords
        ? capitalizeFirst(noteName(note, { useSolfege: true }), locale)
        : noteName(note, { useSolfege: false })
    const bass = analysed.bass ? `/${chordNote(analysed.bass)}` : ''
    return `${chordNote(analysed.root)}${analysed.suffix}${bass}`
  }

  function tupletName({ actual, normal }: Tuplet): string {
    if (actual === 3 && normal === 2) return terms.tuplets.triplet
    if (actual === 2 && normal === 3) return terms.tuplets.duplet
    if (actual === 4 && normal === 3) return terms.tuplets.quadruplet
    if (actual === 5) return terms.tuplets.quintuplet
    if (actual === 6) return terms.tuplets.sextuplet
    return terms.tuplets.generic
  }

  function duration(d: DurationValue, { rest = false }: { rest?: boolean } = {}): string {
    let text: string = terms.durations[DURATION_IDS[d.base]]
    if (d.dots === 1) text = fill(terms.durationPatterns.dotted, { figure: text })
    if (d.dots === 2) text = fill(terms.durationPatterns.doubleDotted, { figure: text })
    if (d.tuplet) {
      text = fill(terms.durationPatterns.tuplet, { figure: text, tuplet: tupletName(d.tuplet) })
    }
    return rest ? fill(terms.durationPatterns.rest, { figure: text }) : text
  }

  function tempo(
    { bpm, beatUnit }: { bpm: number; beatUnit: DurationValue },
    context: 'score' | 'text'
  ): string {
    const bpmText = bpmFormat.format(bpm)
    const glyph = TEMPO_GLYPHS[beatUnit.base]
    if (context === 'score' && glyph && !beatUnit.tuplet) {
      return `${glyph}${'.'.repeat(beatUnit.dots)} = ${bpmText}`
    }
    return fill(terms.tempoText, { unit: duration(beatUnit), bpm: bpmText })
  }

  const bar = (n: number): string => fill(terms.bar, { number: plainNumber.format(n) })

  function barRange(from: number, to: number): string {
    if (from === to) return bar(from)
    return fill(terms.barRange, { from: plainNumber.format(from), to: plainNumber.format(to) })
  }

  /** Número de intervalo (1 = unísono) entre dos notas, sin signo. */
  const intervalNumber = (a: PitchSpelling, b: PitchSpelling): number =>
    Math.abs(diatonicIndex(b) - diatonicIndex(a)) + 1

  /** Texto de una tabla `{ n1, n2… }` de cantidades en palabra ("dos octavas"). */
  function countInWords(table: Readonly<Record<string, string>>, n: number): string {
    const text = table[`n${n}`]
    if (text === undefined) throw new Error(`Falta la cantidad ${n} en la tabla de términos`)
    return text
  }

  /** Octavas exactas (número 7·k + 1): k, o `null`. */
  const exactOctaves = (n: number): number | null =>
    n > 1 && (n - 1) % 7 === 0 ? (n - 1) / 7 : null

  function range(
    low: PitchSpelling,
    high: PitchSpelling,
    context: 'inline' | 'long' = 'inline'
  ): string {
    const lowText = pitch(low, { context })
    const n = intervalNumber(low, high)
    // Una sola nota: no hay intervalo (terminologia.md §5.5).
    if (n === 1 && low.alter === high.alter) return lowText
    const octaves = exactOctaves(n)
    let span: string
    if (n === 1) {
      span = countInWords(terms.semitones, Math.abs(midiOf(high) - midiOf(low)))
    } else if (octaves !== null) {
      span = countInWords(terms.intervals.octaves, octaves)
    } else {
      span = RANGE_SPAN[locale](n)
    }
    const template = context === 'long' ? terms.rangeLong : terms.range
    return fill(template, { low: lowText, high: pitch(high, { context }), span })
  }

  function interval(from: PitchSpelling, to: PitchSpelling): string {
    // Se ordena por la letra (no por el sonido): si♯3–do4 es una segunda disminuida.
    const [low, high] =
      diatonicIndex(from) < diatonicIndex(to) ||
      (diatonicIndex(from) === diatonicIndex(to) && midiOf(from) <= midiOf(to))
        ? [from, to]
        : [to, from]
    const n = intervalNumber(low, high)
    const simple = ((n - 1) % 7) + 1
    const octaves = Math.floor((n - 1) / 7)
    const perfectType = simple === 1 || simple === 4 || simple === 5
    const reference = [0, 2, 4, 5, 7, 9, 11][simple - 1] ?? 0
    const delta = midiOf(high) - midiOf(low) - (reference + 12 * octaves)

    const quality = (perfectType ? PERFECT_QUALITIES : MAJOR_QUALITIES).get(delta)
    if (!quality) throw new Error(`interval: intervalo fuera de rango (${n}, ${delta})`)

    if (n === 1 && quality === 'perfect') return terms.intervals.numbers.n1
    if (n === 1 && quality === 'augmented') return terms.intervals.augmentedUnison
    if (n === 1 && quality === 'doublyAugmented') return terms.intervals.doublyAugmentedUnison
    if (n === 8 && quality === 'perfect') return terms.intervals.numbers.n8

    const named = (number: number): string =>
      fill(terms.intervals.pattern, {
        number: countInWords(terms.intervals.numbers, number),
        quality: terms.intervals.qualities[quality]
      })
    if (n <= 14) return named(n)

    // Más allá de la decimocuarta (terminologia.md §5.5): las octavas justas, en
    // palabra ("dos octavas"); el resto, intervalo simple de 2.ª a 8.ª con la calidad
    // del intervalo completo, "más N octavas".
    const wholeOctaves = exactOctaves(n)
    if (wholeOctaves !== null && quality === 'perfect') {
      return countInWords(terms.intervals.octaves, wholeOctaves)
    }
    const simpleNumber = ((n - 2) % 7) + 2
    return fill(terms.intervals.plusOctaves, {
      interval: named(simpleNumber),
      octaves: countInWords(terms.intervals.octaves, (n - simpleNumber) / 7)
    })
  }

  function section({ type, occurrence }: { type: SectionType; occurrence?: number }): string {
    const name = terms.sections[type]
    if (occurrence === undefined) return name
    return fill(terms.sectionNumbered, {
      section: name,
      occurrence: plainNumber.format(occurrence)
    })
  }

  function sectionLabels(sections: readonly SectionInput[]): string[] {
    const totals = new Map<SectionType, number>()
    for (const { type } of sections) totals.set(type, (totals.get(type) ?? 0) + 1)
    const seen = new Map<SectionType, number>()
    return sections.map(({ type, label }) => {
      const occurrence = (seen.get(type) ?? 0) + 1
      seen.set(type, occurrence)
      if (label) return label
      return (totals.get(type) ?? 0) > 1 ? section({ type, occurrence }) : section({ type })
    })
  }

  function hand(h: Hand, short = false, context: TextContext = 'inline'): string {
    const keyName = short ? (h === 'left' ? 'leftShort' : 'rightShort') : h
    return applyContext(terms.hands[keyName], context)
  }

  function count(unit: CountUnit, n: number): string {
    const counts: Readonly<Record<string, string>> = terms.counts
    const template = counts[`${unit}_${pluralRules.select(n)}`] ?? counts[`${unit}_other`]
    if (template === undefined) throw new Error(`count: falta el plural de "${unit}"`)
    return fill(template, { count: countFormat.format(n) })
  }

  return {
    options: { ...options },
    pitch,
    key,
    chord,
    duration,
    tempo,
    bar,
    barRange,
    range,
    interval,
    section,
    sectionLabels,
    hand,
    term: (id) => lookupTerm(terms, id),
    count
  }
}
