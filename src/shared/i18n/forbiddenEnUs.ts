/**
 * Ortografía y terminología del inglés americano prohibidas en los textos
 * `en-GB` (ADR 0012 D11). La usan los tests de ortografía británica del
 * renderer, de `main` y de las tablas del formateador musical.
 *
 * La lista se mantiene a mano. Incluye la columna "en-US (evitar)" de
 * `docs/musica/terminologia.md` §7. Si un texto británico correcto choca con
 * una regla, añade la palabra a `IZE_EXCEPTIONS` (o afina la regla) en lugar de
 * cambiar el texto.
 */

export interface ForbiddenRule {
  /** Expresión que detecta la forma prohibida (con `g` e `i`). */
  pattern: RegExp
  /** Qué usar en su lugar. */
  hint: string
}

export interface ForbiddenMatch {
  /** Texto encontrado, tal cual. */
  match: string
  hint: string
}

/** Terminación -ize/-yze (ADR 0012 D11: Sona usa -ise/-yse). */
const IZE_PATTERN = /\b\w+iz(?:e|es|ed|ing|er|ers|ation|ations)\b/gi
const YZE_PATTERN = /\b\w+yz(?:e|es|ed|ing|er|ers)\b/gi

/**
 * Palabras con "-iz…" que son correctas en inglés británico. Se comparan en
 * minúscula; también vale cualquier palabra terminada en `size`/`sized`/
 * `sizes`/`sizing` (resize, oversized, downsizing…).
 */
export const IZE_EXCEPTIONS: ReadonlySet<string> = new Set([
  'prize',
  'prizes',
  'prized',
  'seize',
  'seizes',
  'seized',
  'seizing',
  'maize',
  'baize'
])

const SIZE_ENDING = /(?:size|sizes|sized|sizing|sizer|sizers)$/

/** Palabras y expresiones prohibidas (la forma británica va en `hint`). */
export const FORBIDDEN_EN_US: readonly ForbiddenRule[] = [
  // Ortografía general.
  { pattern: /\bcolor(?:s|ed|ing|ful|less)?\b/gi, hint: 'colour' },
  { pattern: /\bbehavior(?:s|al)?\b/gi, hint: 'behaviour' },
  { pattern: /\bfavorite(?:s|d)?\b/gi, hint: 'favourite' },
  { pattern: /\bcenter(?:s|ed|ing)?\b/gi, hint: 'centre' },
  { pattern: /\bcatalog(?:s|ed|ing)?\b/gi, hint: 'catalogue' },
  { pattern: /\bgray(?:s|ed|ing|ish)?\b/gi, hint: 'grey' },
  { pattern: /\bcancel(?:ed|ing)\b/gi, hint: 'cancelled / cancelling' },
  { pattern: /\btravel(?:ed|ing|er|ers)\b/gi, hint: 'travelled / travelling / traveller' },
  { pattern: /\bdialogs?\b/gi, hint: 'dialogue' },
  // "program" solo se admite para un programa de ordenador ("computer program").
  { pattern: /(?<!\bcomputer )\bprograms?\b/gi, hint: 'programme (o "computer program")' },
  // "license" es el verbo; el sustantivo es "licence".
  {
    pattern:
      /\blicense(?=\s+(?:key|agreement|terms|file|holder)\b)|(?<=\b(?:a|the|your|this) )license\b/gi,
    hint: 'licence (sustantivo)'
  },
  // Terminología musical en-US (terminologia.md §7).
  { pattern: /\bmeasures?\b/gi, hint: 'bar' },
  { pattern: /\bstaff\b/gi, hint: 'stave / grand stave' },
  {
    pattern:
      /\b(?:double whole|whole|half|quarter|eighth|sixteenth|thirty-second|sixty-fourth) notes?\b/gi,
    hint: 'breve, semibreve, minim, crotchet, quaver…'
  },
  { pattern: /\bwhole rests?\b/gi, hint: 'whole-bar rest' },
  { pattern: /\bpickups?\b|\bpick-ups?\b/gi, hint: 'anacrusis' },
  { pattern: /\bleading tones?\b/gi, hint: 'leading note' },
  { pattern: /\b(?:half|whole) steps?\b/gi, hint: 'semitone / tone' },
  { pattern: /\bcut time\b/gi, hint: 'alla breve' },
  { pattern: /\bauthentic cadences?\b/gi, hint: 'perfect cadence' },
  { pattern: /\bdeceptive cadences?\b/gi, hint: 'interrupted cadence' },
  { pattern: /\bhalf cadences?\b/gi, hint: 'imperfect cadence' },
  { pattern: /\brolled chords?\b/gi, hint: 'spread chord' },
  { pattern: /\bpedal(?:ed|ing)\b/gi, hint: 'pedalled / pedalling' },
  {
    pattern: /\b(?:simple|compound) meters?\b|\bmeter signatures?\b/gi,
    hint: 'simple / compound time'
  }
]

/**
 * Busca formas del inglés americano en un texto `en-GB`. Devuelve lo que
 * encuentra (vacío si está bien). No mira dentro de los placeholders
 * (`{{measure}}` no es un texto visible).
 */
export function findForbiddenEnUs(text: string): ForbiddenMatch[] {
  const visible = text.replace(/\{\{[^}]*\}\}/g, ' ')
  const found: ForbiddenMatch[] = []

  for (const match of visible.matchAll(IZE_PATTERN)) {
    const word = match[0].toLowerCase()
    if (IZE_EXCEPTIONS.has(word) || SIZE_ENDING.test(word)) continue
    found.push({ match: match[0], hint: '-ise / -isation (quantise, organise…)' })
  }
  for (const match of visible.matchAll(YZE_PATTERN)) {
    found.push({ match: match[0], hint: '-yse (analyse, paralyse…)' })
  }
  for (const rule of FORBIDDEN_EN_US) {
    for (const match of visible.matchAll(rule.pattern)) {
      found.push({ match: match[0], hint: rule.hint })
    }
  }
  return found
}
