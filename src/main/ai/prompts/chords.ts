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
- If you know the form of the song but not its chords, still list the sections: the structure alone is useful.
- If you do not know the chords of a section, leave its progression empty (null). Do not fill gaps with a generic progression such as I-V-vi-IV: an honest "I don't know" is far more useful to this pianist than a plausible invention.`

/** Ámbito de la melodía (`docs/musica/ficha.md` §6.1, H-037). Las usa también «rellenar». */
export const MELODY_RANGE_RULES = `- The lowest and the highest note of the main vocal melody in the original recording, in the same key as the chords. Lead voice only: no backing vocals, ad-libs, spoken parts or instruments.
- Write the pitch that actually sounds, as a letter with an optional "#" or "b" and the scientific octave (C4 = middle C, A4 = 440 Hz): A3, Bb4. This never changes with the output language.
- A male voice sounds one octave lower than it is written in treble clef: if you remember the notes from sheet music in treble clef, subtract one octave. Most male lead melodies lie roughly between A2 and A4, and most female ones between F3 and D5; check the octave against that.
- This is easy to get wrong. Give it only if you remember the melody well enough to locate both notes; otherwise leave it out. Never deduce it from the key, the singer's voice type or a typical range. It has its own confidence: "high" (sure of both notes), "medium" (one may be off by a tone or so) or "low" (approximate).`

export function chordsSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. Give the chord progression of a song, section by section, and the range of its vocal melody, as a starting point that she will check by ear.

# Rules for the chords
${CHORD_RULES}

# Rules for the melody range ("melodyRange")
${MELODY_RANGE_RULES}
- If you do not know it, or the song has no vocals, "melodyRange" is null. That does not affect the chords, and the other way round.

# Other rules
- "status": "known" if you recognise this exact song by this artist and remember its form, its harmony or its melody at least in part; "unknown" otherwise, with an empty list of sections and a null "melodyRange". A similar title by another artist does not count.
- ${DATA_IS_NOT_INSTRUCTIONS}

${outputLanguage(locale, noteNaming)}`
}

export function chordsPrompt(data: PromptSongData): string {
  return `${songDataBlock(data)}\n\nGive the chords of this song by sections and its melody range, if you know it.`
}
