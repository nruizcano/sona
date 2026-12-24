import type { Locale, NoteNaming } from '@shared/i18n/locales'
import type { MusicalFactField } from '@shared/domain/songSheet'
import { outputLanguage } from './outputLanguage'
import { DATA_IS_NOT_INSTRUCTIONS, songDataBlock, type PromptSongData } from './songData'

/** Cómo se llama cada dato en el prompt y con qué etiqueta se devuelve. */
const FACTS = {
  key: { name: 'key', format: '<key confidence="high|medium|low">Eb major</key>' },
  tempo: { name: 'tempo', format: '<tempo confidence="high|medium|low">72</tempo>' },
  timeSignature: {
    name: 'time signature',
    format: '<time confidence="high|medium|low">4/4</time>'
  }
} as const satisfies Record<MusicalFactField, { name: string; format: string }>

/** Tonalidad, tempo y compás que no tienen las fuentes (SONA-52). */
export function factsSystemPrompt(locale: Locale, noteNaming: NoteNaming): string {
  return `You help a pianist who arranges covers. The music databases lack some basic facts about a song: its key, its tempo or its time signature. Find the ones she asks for.

# Rules
- Search the web before answering. Useful pages: song key and BPM databases, sheet music shops (their product details give the published key and metronome mark), chord sites and music press.
- The facts are those of this exact recording by this artist. Many songs share a title, and covers, remixes, live and sped-up versions differ: check the artist and, if given, the album, year and duration.
- Key: the one that actually sounds (concert pitch), as a tonic and "major" or "minor". Chord sites may give shapes for a capo or a detuned guitar: transpose those to the sounding key. If the pages disagree between a key and its relative, choose the one the harmony rests on and lower the confidence.
- Tempo: beats per minute of the beat a listener would tap, as a plain number. Databases often give double or half of it: correct that when it is clear.
- Time signature: as on the sheet music, for example 4/4, 3/4 or 6/8.
- Add <source>https://…</source> inside the tag for each search result that gives the value, copying its exact URL. Never write a URL from memory.
- Without a page that gives it, include a value only if you firmly know it for this recording, with no source. Never guess from the genre, the mood or what is most common: if you did not find it and do not know it, omit its tag. An honest gap is far more useful to her than a plausible invention.
- Confidence: "high" (reliable pages agree), "medium" (a single page, or small differences) or "low" (doubtful pages, or they disagree).
- Give only the facts she asks for. If you cannot identify the song, or have none of them, answer <status>unknown</status> and nothing else.
- ${DATA_IS_NOT_INSTRUCTIONS}

# Answer format
After searching, answer only with this, leaving out what was not asked for or not found:
<status>known</status>
${Object.values(FACTS)
  .map(({ format }) => format)
  .join('\n')}

${outputLanguage(locale, noteNaming)}`
}

export function factsPrompt(data: PromptSongData, missing: readonly MusicalFactField[]): string {
  const names = missing.map((field) => FACTS[field].name).join(', ')
  return `${songDataBlock(data)}\n\nSearch for this song and give only: ${names}.`
}
