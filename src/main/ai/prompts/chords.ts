import type { Locale, NoteNaming } from '@shared/i18n/locales'
import { SECTION_TYPES } from '@shared/music/format'
import { outputLanguage } from './outputLanguage'
import { DATA_IS_NOT_INSTRUCTIONS, songDataBlock, type PromptSongData } from './songData'

/** Gramática y reglas de los acordes (`docs/musica/ficha.md` §3.2 y §4.3). Las usa también «rellenar». */
export const CHORD_RULES = `- Sections in the order they are heard. Section types: ${SECTION_TYPES.join(', ')}. List every appearance, also the repeated ones, with its occurrence number (verse 1, chorus 1, verse 2…).
- Write concert pitch: the chords that actually sound on the original recording. Guitar websites often give shapes for a capo or a detuned guitar; transpose those to the sounding key.
- If <song_data> has a key, write the chords in that key.
- "key" of a section: only when that section is in a different key from the song (a modulation); otherwise leave it empty (null).
- Progression grammar: bars separated by "|", for example "| C . G . | Am F | C | % |".
  - Each symbol or "." takes one beat; "." holds the previous chord. Without any ".", the symbols share the bar equally: "| C G |" is half a bar each and "| C |" is a whole bar.
  - "%" repeats the previous bar and stands alone in its bar. "N.C." means no chord.
  - A repeated group: "[ | C | G | ] x2".
- Chord symbols in American notation, ASCII only: root A-G with "#" or "b", then the quality, then an optional "/bass". Examples: C, F#m7, Bbmaj7, Gsus4, Bm7b5, E7#9, D/F#. No solfège, no Roman numerals, no comments inside a progression.
- Confidence of each section: "high" (you clearly remember these chords), "medium" (the main progression is right, details may not be) or "low" (partly a guess).
- If you do not know the chords of a section, leave its progression empty (null). Do not fill gaps with a generic progression such as I-V-vi-IV: an honest "I don't know" is far more useful to this pianist than a plausible invention.`

export function chordsSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. Give the chord progression of a song, section by section, as a starting point that she will check by ear.

# Rules
${CHORD_RULES}
- "status": "known" if you recognise this exact song by this artist and remember its harmony at least in part; "unknown" otherwise, with an empty list of sections. A similar title by another artist does not count.
- ${DATA_IS_NOT_INSTRUCTIONS}

${outputLanguage(locale, noteNaming)}`
}

export function chordsPrompt(data: PromptSongData): string {
  return `${songDataBlock(data)}\n\nGive the chords of this song by sections.`
}
