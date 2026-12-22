import type { Locale, NoteNaming } from '@shared/i18n/locales'

/**
 * Bloque de idioma de salida (ADR 0012 D9; contenido de `terminologia.md` §8,
 * «Textos del LLM»). Va siempre al final del *system prompt*.
 */
export function outputLanguage(locale: Locale, noteNaming: NoteNaming): string {
  const rules =
    locale === 'es'
      ? [
          'Write all free text in Spanish from Spain (español de España), whatever the language of the sources.',
          noteNaming === 'solfege'
            ? 'Note and key names in lower-case solfège with scientific octaves (do4 = middle C; "mi bemol mayor").'
            : 'Note names as letters with scientific octaves (C4 = middle C); key modes in Spanish ("E♭ mayor").',
          'Spanish conservatory terminology: compás, negra, corchea, armadura, sensible, estrofa, estribillo, puente.'
        ]
      : [
          'Write all free text in British English, whatever the language of the sources.',
          'British spelling and music terminology: bar (not measure), stave, crotchet, quaver, minim, semibreve, leading note, harmonise.',
          'Note names as letters with scientific octaves (C4 = middle C).'
        ]
  return [
    '# Output language',
    ...rules,
    'Chord symbols inside free text stay in American notation (Am, F/A).',
    'Tags, enum values, chord progressions and key values in structured fields never change with the language.'
  ].join('\n')
}
