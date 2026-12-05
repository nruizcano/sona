import { NO_CHORD, analyseChord } from './chord'
import { accidentalGlyphsToAscii, alterFromAscii, alterToAscii } from './pitch'
import { MUSIC_TERMS } from './terms'
import { STEPS, type Alter, type MusicFormatOptions, type PitchSpelling, type Step } from './types'

/**
 * Entrada de texto → datos neutros (ADR 0012 D8, `terminologia.md` §1.2). Es
 * el camino inverso del formateador: lo que escribe la usuaria ("sib", "Fa#",
 * "Lam", "B♭") se convierte en ASCII del modelo, y Tonal valida los acordes.
 * Tonal nunca ve "fa♯" ni "Lam".
 */

const ACCIDENTAL = '(##|bb|#|b|x)?'

/** Sílabas de solfeo → letra ("sol" antes que "so…" no hace falta: no hay ambigüedad). */
const SOLFEGE_TO_STEP: ReadonlyMap<string, Step> = new Map(
  STEPS.map((step) => [MUSIC_TERMS.es.steps[step], step])
)
const SOLFEGE = `(${[...SOLFEGE_TO_STEP.keys()].join('|')})`

/**
 * Admite solfeo en la entrada: en español, siempre, sea cual sea la preferencia
 * de nombres (`terminologia.md` §1.2, regla 4). En en-GB, nunca.
 */
function acceptsSolfege(options: MusicFormatOptions): boolean {
  return options.locale === 'es'
}

interface ParsedNote {
  step: Step
  alter: Alter
  rest: string
}

/** Lee una nota al principio del texto (ya en ASCII), en solfeo o en letras. */
function readNote(text: string, solfege: boolean): ParsedNote | null {
  const pattern = solfege
    ? new RegExp(`^${SOLFEGE}${ACCIDENTAL}(.*)$`, 'i')
    : new RegExp(`^([A-Ga-g])${ACCIDENTAL}(.*)$`)
  const match = pattern.exec(text)
  if (!match?.[1]) return null
  const name = match[1]
  // En solfeo no se distinguen mayúsculas ("SIB"). En letras, el primer carácter es
  // siempre la nota, en cualquier caja, y las alteraciones van en minúscula: "bb" = si♭,
  // "bbb" = si𝄫, y "EB" no es válido.
  const accidental = solfege ? (match[2] ?? '').toLowerCase() : (match[2] ?? '')
  const step = solfege ? SOLFEGE_TO_STEP.get(name.toLowerCase()) : (name.toUpperCase() as Step)
  const alter = alterFromAscii(accidental)
  if (!step || alter === null) return null
  return { step, alter, rest: match[3] ?? '' }
}

/**
 * Prueba primero el solfeo (si se admite) y después las letras. Si una entrada
 * se puede leer de las dos formas, gana el solfeo: "Do7" es C7, no D°7.
 */
function* noteReadings(text: string, solfege: boolean): Generator<ParsedNote> {
  if (solfege) {
    const reading = readNote(text, true)
    if (reading) yield reading
  }
  const reading = readNote(text, false)
  if (reading) yield reading
}

/**
 * Nota tecleada → ortografía, o `null` si no es válida. Acepta ♯ ♭ 𝄪 𝄫 y `#`
 * `b` `x` en los dos idiomas; en español, también solfeo ("do#", "sib", "Fa#",
 * sin distinguir mayúsculas) además de letras ("Bb", "bb"). La octava es
 * opcional y científica ("fa#4", "C-1").
 */
export function parsePitchInput(text: string, options: MusicFormatOptions): PitchSpelling | null {
  const input = accidentalGlyphsToAscii(text.trim()).replace(/\s+/g, '')
  if (input === '') return null
  for (const reading of noteReadings(input, acceptsSolfege(options))) {
    if (reading.rest === '') return { step: reading.step, alter: reading.alter }
    if (/^-?\d+$/.test(reading.rest)) {
      return { step: reading.step, alter: reading.alter, octave: Number(reading.rest) }
    }
  }
  return null
}

/**
 * Signos de cifrado que se escriben distinto en pantalla y en los datos. La `o`
 * de Tonal (`Do7` = D°7 en letras) también se guarda como `dim` (`Ddim7`).
 */
function normaliseChordSuffix(suffix: string): string {
  return suffix
    .replace(/^o(?=7?$)/, 'dim')
    .replaceAll('°', 'dim')
    .replaceAll('ø', 'm7b5')
    .replaceAll('Δ', 'maj7')
}

/**
 * Acorde tecleado → símbolo ASCII del modelo, validado por Tonal, o `null`.
 * "F♯m7" → "F#m7"; en español, también "Lam" → "Am", "Si♭/Re" → "Bb/D" y
 * "Do7" → "C7". "N.C." (o "NC") es "sin acorde".
 */
export function parseChordInput(text: string, options: MusicFormatOptions): string | null {
  const input = accidentalGlyphsToAscii(text.trim()).replace(/\s+/g, '')
  if (/^n\.?c\.?$/i.test(input)) return NO_CHORD
  const [main = '', bassText, ...extra] = input.split('/')
  if (extra.length > 0 || main === '') return null
  const solfege = acceptsSolfege(options)

  for (const root of noteReadings(main, solfege)) {
    const suffix = normaliseChordSuffix(root.rest)
    let bass = ''
    if (bassText !== undefined) {
      const reading = [...noteReadings(bassText, solfege)].find((note) => note.rest === '')
      if (!reading) continue
      bass = `/${reading.step}${alterToAscii(reading.alter)}`
    }
    const symbol = `${root.step}${alterToAscii(root.alter)}${suffix}${bass}`
    if (analyseChord(symbol)) return symbol
  }
  return null
}
