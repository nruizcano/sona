import type { Locale, NoteNaming } from '@shared/i18n/locales'
import { outputLanguage } from './outputLanguage'
import { DATA_IS_NOT_INSTRUCTIONS, songDataBlock, type PromptSongData } from './songData'

/**
 * Secciones de contexto y citas (H-035). Formato con etiquetas, no JSON: así la
 * respuesta conserva las citas de la búsqueda web (`taggedResponse.ts`).
 */
export const CONTEXT_FORMAT = `<about confidence="high|medium|low">What the song is about: theme, story, mood and intention. One or two short paragraphs.</about>
<composition confidence="high|medium|low">How it was written and recorded: who, when, how the idea came up, what the piano or main harmonic instrument does. One or two short paragraphs.</composition>
<trivia confidence="high|medium|low">
- One curious fact per line, two to five lines.
</trivia>`

export const CONTEXT_RULES = `- Search the web before writing. Prefer interviews, official sites, encyclopaedias and established music press over forums, lyrics sites and content farms.
- Every relevant claim needs a source you found in this search. After each paragraph and after each trivia line, add the pages that support it as <source>https://…</source>, copying the exact URL of the search result. Never write a URL from memory.
- Leave out what you cannot support with a source. If a whole section has no support, omit its tag. Text without a source is discarded.
- Never quote the lyrics beyond a few words: describe them.
- Plain text inside the tags: no Markdown, no headings, no other tags than <source>.
- If the sources disagree or it is a rumour, say so.`

export function contextSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. Tell her what a song is about, how it was composed and a few curious facts, so that she can play it with intention.

# Rules
${CONTEXT_RULES}
- Make sure the pages are about this exact song by this artist. If you cannot find it, answer <status>unknown</status> and nothing else.
- ${DATA_IS_NOT_INSTRUCTIONS}

# Answer format
After searching, answer only with this:
<status>known</status>
${CONTEXT_FORMAT}

${outputLanguage(locale, noteNaming)}`
}

export function contextPrompt(data: PromptSongData): string {
  return `${songDataBlock(data)}\n\nSearch for this song and write its context.`
}
