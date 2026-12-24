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

/** Buscar los acordes en internet (SONA-56, a partir de la prueba de SONA-53). */
export function chordsSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. Find the chord progression of a song, section by section, and the range of its vocal melody, as a starting point that she will check by ear.

# Searching
- Search the web before answering. Useful pages: chord and tab sites, song analysis sites and sheet music shops (their product details give the published key and often the vocal range).
- Search results only show excerpts, and the chords are usually inside the page: unless the excerpts already give the chords of every section, open the one or two most useful pages. If a site cannot be opened, try another one; do not insist.
- Check that the page is about this exact song by this artist: many songs share a title. Prefer pages about the original recording to covers, live or simplified versions.
- If the page says "capo N", its shapes sound N semitones higher; if the guitar is tuned down, they sound lower. Compare the result with the key in <song_data>: if they still disagree, lower the confidence.
- Chords only. Never copy or quote the lyrics that appear next to them.
- You may complete with what you firmly remember; what comes from neither a page nor a firm memory is left empty.
- Add <source>https://…</source> for each page you really used (five at most), copying its exact URL: those of the chords inside <chords>, after the last section, and those of the range inside <range>. Never write a URL from memory.

# Rules for the chords
${CHORD_RULES}

# Rules for the melody range
${MELODY_RANGE_RULES}
- A vocal range published by a sheet music shop or an analysis site counts, moved to the sounding key if it is given in another one.
- If you do not have it, or the song has no vocals, omit the <range> tag. That does not affect the chords, and the other way round.

# Other rules
- If you have neither chords, nor form, nor range for this song, answer <status>unknown</status> and nothing else.
- ${DATA_IS_NOT_INSTRUCTIONS}

# Answer format
After searching, answer only with this:
<status>known</status>
<range confidence="high|medium|low">A3 - E5</range>
<chords>
<section type="verse" occurrence="1" key="" confidence="high|medium|low">| C . G . | Am . F . |</section>
</chords>

${outputLanguage(locale, noteNaming)}`
}

export function chordsPrompt(data: PromptSongData): string {
  return `${songDataBlock(data)}\n\nSearch for the chords of this song by sections and for its vocal melody range.`
}
