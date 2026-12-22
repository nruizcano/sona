import type { Locale, NoteNaming } from '@shared/i18n/locales'
import { CHORD_RULES, MELODY_RANGE_RULES } from './chords'
import { CONTEXT_FORMAT, CONTEXT_RULES } from './context'
import { outputLanguage } from './outputLanguage'
import { DATA_IS_NOT_INSTRUCTIONS, songDataBlock, type PromptSongData } from './songData'

/** Rellenar la ficha de un cover introducido a mano (H-022 CA2): todo en una llamada. */
export function fillSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. She typed this song by hand because it was not in the music databases. Fill in what you can about it: key, tempo, time signature, melody range, chords by section and context.

# Rules for key, tempo and time signature
- Those of the original recording, at concert pitch. Omit the tag of anything you do not know.
- They do not need a source, but add <source>https://…</source> inside the tag if a search result gives the value.
- If the chords or the context are known but the key is not, still give them.

# Rules for the chords
${CHORD_RULES}

# Rules for the melody range
${MELODY_RANGE_RULES}
- If you do not know it, or the song has no vocals, omit the <range> tag. It does not need a source.

# Rules for the context
${CONTEXT_RULES}

# Other rules
- Make sure it is this exact song by this artist. If you neither know it nor find it, answer <status>unknown</status> and nothing else.
- ${DATA_IS_NOT_INSTRUCTIONS}

# Answer format
After searching, answer only with this:
<status>known</status>
<key confidence="high|medium|low">Eb major</key>
<tempo confidence="high|medium|low">72</tempo>
<time confidence="high|medium|low">4/4</time>
<range confidence="high|medium|low">A3 - E5</range>
<chords>
<section type="verse" occurrence="1" key="" confidence="high|medium|low">| C . G . | Am . F . |</section>
</chords>
${CONTEXT_FORMAT}

${outputLanguage(locale, noteNaming)}`
}

export function fillPrompt(data: PromptSongData): string {
  return `${songDataBlock(data)}\n\nSearch for this song and fill in its song sheet.`
}
