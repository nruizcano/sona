/**
 * Respuesta de la IA → valores de la ficha listos para guardar (SONA-38).
 * Funciones puras. Cada dato se valida por separado: uno que no sirve se
 * descarta sin tirar los demás.
 */
import type { BetaContentBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { Note } from 'tonal'
import * as z from 'zod'
import type { Citation, MusicalFactField, SheetFieldName } from '@shared/domain/songSheet'
import {
  CONFIDENCE_LEVELS,
  CONFIDENCE_VALUES,
  KeySignatureInputSchema,
  KeyValueSchema,
  MAX_CHORD_SECTIONS,
  MelodyRangeValueSchema,
  TempoValueSchema,
  TimeSignatureValueSchema,
  withOccurrences,
  type ChordSection,
  type ChordsValue,
  type ConfidenceLevel,
  type ContextTextValue,
  type KeyValue,
  type MelodyRangeValue
} from '@shared/domain/songFacts'
import type { Locale } from '@shared/i18n/locales'
import { hasChords, parseProgressionInput, stringifyProgression } from '@shared/music'
import { MODES, SECTION_TYPES, type MusicFormatOptions } from '@shared/music/format'
import {
  readConfidence,
  readTaggedResponse,
  type TaggedResponse,
  type TaggedSection
} from '../ai/taggedResponse'

/** Un valor de la IA (el modelo, el uso y la fecha los pone el servicio). */
export interface AiFieldValue {
  field: SheetFieldName
  value: unknown
  confidence: number
  citations: Citation[] | null
  /** Idioma de los textos; `null` en datos sin idioma. */
  locale: Locale | null
}

/** Por qué no hay nada que guardar. */
export type AiValuesFailure = 'unknownSong' | 'noSources'
export type AiValuesResult =
  { ok: true; values: AiFieldValue[] } | { ok: false; reason: AiValuesFailure }

// --- Acordes ------------------------------------------------------------------------

/** Salida estructurada de `song.chords`. Permisiva en los textos: se validan uno a uno. */
export const AiChordsSchema = z.object({
  status: z.enum(['known', 'unknown']),
  sections: z.array(
    z.object({
      type: z.enum(SECTION_TYPES),
      occurrence: z.int(),
      /** «Eb major», solo si la sección modula. */
      key: z.string().nullable(),
      progression: z.string().nullable(),
      confidence: z.enum(CONFIDENCE_LEVELS)
    })
  ),
  /** Ámbito de la melodía (H-037), o `null` si no lo sabe. Notas como «A3». */
  melodyRange: z
    .object({
      lowest: z.string(),
      highest: z.string(),
      confidence: z.enum(CONFIDENCE_LEVELS)
    })
    .nullable()
})
export type AiChords = z.infer<typeof AiChordsSchema>

/** Lo que ya sabe la ficha y hace falta para leer los acordes. */
export interface SheetFacts {
  /** Tonalidad elegida, o `null`. */
  songKey: KeyValue | null
  /** La IA ya dio acordes para esta canción. */
  hasAiChords: boolean
}

type RawSection = Omit<AiChords['sections'][number], 'occurrence'>

/** La IA escribe en cifrado americano; se toleran ♯ y ♭. */
const AMERICAN: MusicFormatOptions = {
  locale: 'en-GB',
  noteNaming: 'letters',
  chordNaming: 'american'
}

/** «Eb major», «F# minor», «D dorian» → tonalidad con armadura real, o `null`. */
export function readKey(text: string): KeyValue | null {
  const [tonicText = '', modeText = '', ...rest] = text.trim().split(/\s+/)
  const tonic = tonicText.replaceAll('♯', '#').replaceAll('♭', 'b')
  const mode = MODES.find((name) => name === modeText.toLowerCase())
  if (!mode || rest.length > 0) return null
  const schema = mode === 'major' || mode === 'minor' ? KeySignatureInputSchema : KeyValueSchema
  const parsed = schema.safeParse({ tonic, mode })
  return parsed.success ? parsed.data : null
}

function readProgression(text: string | null): { text: string; hasChords: boolean } | null {
  if (!text) return null
  const result = parseProgressionInput(text, AMERICAN)
  if (!result.ok) return null
  return {
    text: stringifyProgression(result.progression),
    hasChords: hasChords(result.progression)
  }
}

/**
 * Secciones de la IA → valor de `chords`, o `null` si no aportan nada. Una sección
 * cuya progresión no se puede leer se conserva con `progression: null`: la
 * sección existe, sus acordes no se saben.
 *
 * Sin ningún acorde, varias secciones valen como estructura (H-036), salvo que
 * la IA ya hubiera dado acordes (`hasAiChords`): no se cambian por una lista sin
 * ellos.
 */
function toChords(
  sections: readonly RawSection[],
  { songKey, hasAiChords }: SheetFacts
): AiFieldValue | null {
  let anyChord = false
  const read = sections.slice(0, MAX_CHORD_SECTIONS).map((section) => {
    const progression = readProgression(section.progression)
    if (progression?.hasChords) anyChord = true
    const key = section.key ? readKey(section.key) : null
    const modulates = key && !(key.tonic === songKey?.tonic && key.mode === songKey.mode)
    return {
      type: section.type,
      key: modulates ? key : null,
      progression: progression?.text ?? null,
      confidence: section.confidence
    } satisfies Omit<ChordSection, 'occurrence'>
  })
  if (!anyChord && (hasAiChords || read.length < 2)) return null
  // La aparición se calcula: no puede contradecir el orden de la lista.
  const value: ChordsValue = { sections: withOccurrences(read) }
  // Confianza del conjunto: la media de las secciones con acordes (o de todas, si no hay).
  const levels = read.filter((s) => !anyChord || s.progression !== null).map((s) => s.confidence)
  const mean = levels.reduce((sum, level) => sum + CONFIDENCE_VALUES[level], 0) / levels.length
  return {
    field: 'chords',
    value,
    confidence: Math.round(mean * 100) / 100,
    citations: null,
    locale: null
  }
}

// --- Ámbito de la melodía (H-037) -------------------------------------------------------

/**
 * Ámbito más ancho que se acepta de la IA: tres octavas. Una melodía vocal suele
 * caber en dos (a partir de ahí `ficha.md` §6.1 ya avisa) y las más extensas del
 * pop rondan las dos y media; más de tres delata una octava equivocada o que se
 * han mezclado coros o instrumentos. Solo limita a la IA, no a la autora.
 */
export const MAX_AI_RANGE_SEMITONES = 36

/** «A3», «Bb4», «F♯5» (octava científica, C4 = do central) → MIDI, o `null`. */
function readPitch(text: string): number | null {
  const name = text.trim().replaceAll('♯', '#').replaceAll('♭', 'b')
  return /^[A-G](?:#{1,2}|b{1,2})?\d$/.test(name) ? Note.midi(name) : null
}

/** `null` si una nota no se lee o está fuera del piano, si el orden está invertido o si es absurdo. */
function readMelodyRange(lowest: string, highest: string): MelodyRangeValue | null {
  const range = parsedOrNull(MelodyRangeValueSchema, {
    lowest: readPitch(lowest),
    highest: readPitch(highest)
  })
  return range && range.highest - range.lowest <= MAX_AI_RANGE_SEMITONES ? range : null
}

/** «A3 - E5», el formato de «rellenar». */
function readMelodyRangeText(text: string): MelodyRangeValue | null {
  const [lowest = '', highest = '', ...rest] = text.split(/[-–—]/)
  return rest.length === 0 ? readMelodyRange(lowest, highest) : null
}

/**
 * Acordes y ámbito, cada uno por su lado: se guarda lo que haya. `unknownSong` si
 * la IA dice que no conoce la canción (aunque dé algún dato) o si no queda ninguno.
 */
export function chordsValues(response: AiChords, facts: SheetFacts): AiValuesResult {
  if (response.status === 'unknown') return { ok: false, reason: 'unknownSong' }
  const values: AiFieldValue[] = []
  const chords = toChords(response.sections, facts)
  if (chords) values.push(chords)
  const { melodyRange } = response
  const range = melodyRange && readMelodyRange(melodyRange.lowest, melodyRange.highest)
  if (range) {
    values.push({
      field: 'melodyRange',
      value: range,
      confidence: CONFIDENCE_VALUES[melodyRange.confidence],
      citations: null,
      locale: null
    })
  }
  return values.length > 0 ? { ok: true, values } : { ok: false, reason: 'unknownSong' }
}

// --- Contexto -------------------------------------------------------------------------

const CONTEXT_TAGS = [
  ['about', 'context.about'],
  ['composition', 'context.composition'],
  ['trivia', 'context.trivia']
] as const satisfies readonly (readonly [string, SheetFieldName])[]

function isUnknown(response: TaggedResponse): boolean {
  const status = response.section('status')
  return status !== null && response.cited(status).text.toLowerCase() === 'unknown'
}

/** «Curiosidades»: cada línea es una afirmación suelta; las que no tienen fuente se quitan. */
function readTrivia(response: TaggedResponse, section: TaggedSection) {
  const lines = response.citedLines(section).filter((line) => line.citations.length > 0)
  const citations = new Map(
    lines.flatMap((line) => line.citations.map((citation) => [citation.url, citation] as const))
  )
  return {
    text: lines.map((line) => line.text.replace(/^[-•*]\s*/, '')).join('\n'),
    citations: [...citations.values()]
  }
}

/** Textos de contexto con alguna fuente comprobada. `discarded`: había texto, pero sin fuente. */
function readContext(response: TaggedResponse, locale: Locale) {
  const values: AiFieldValue[] = []
  let discarded = false
  for (const [tag, field] of CONTEXT_TAGS) {
    const section = response.section(tag)
    if (!section || response.cited(section).text === '') continue
    const { text, citations } =
      tag === 'trivia' ? readTrivia(response, section) : response.cited(section)
    if (text === '' || citations.length === 0) {
      discarded = true
      continue
    }
    const value: ContextTextValue = {
      text,
      articleTitle: null,
      description: null,
      license: null,
      licenseUrl: null
    }
    const confidence = CONFIDENCE_VALUES[readConfidence(section)]
    values.push({ field, value, confidence, citations, locale })
  }
  return { values, discarded }
}

/** `null` si la respuesta no tiene el formato pedido. */
export function contextValues(
  content: readonly BetaContentBlock[],
  locale: Locale
): AiValuesResult | null {
  const response = readTaggedResponse(content)
  if (isUnknown(response)) return { ok: false, reason: 'unknownSong' }
  const { values, discarded } = readContext(response, locale)
  if (values.length > 0) return { ok: true, values }
  if (discarded) return { ok: false, reason: 'noSources' }
  // `<status>known</status>` y nada más: no ha podido apoyar ninguna sección.
  return response.section('status') ? { ok: false, reason: 'noSources' } : null
}

// --- Tonalidad, tempo y compás ----------------------------------------------------------

function readFact(
  response: TaggedResponse,
  tag: string,
  field: SheetFieldName,
  read: (text: string) => unknown
): AiFieldValue[] {
  const section = response.section(tag)
  if (!section) return []
  const { text, citations } = response.cited(section)
  const value = read(text)
  if (value === null) return []
  return [
    {
      field,
      value,
      confidence: CONFIDENCE_VALUES[readConfidence(section)],
      citations: citations.length > 0 ? citations : null,
      locale: null
    }
  ]
}

function parsedOrNull<T>(schema: z.ZodType<T>, value: unknown): T | null {
  const parsed = schema.safeParse(value)
  return parsed.success ? parsed.data : null
}

function readTempo(text: string): unknown {
  const match = /^(\d{1,3}(?:\.\d+)?)(?:\s*bpm)?$/i.exec(text)
  return match ? parsedOrNull(TempoValueSchema, { bpm: Number(match[1]) }) : null
}

function readTimeSignature(text: string): unknown {
  const match = /^(\d{1,2})\s*\/\s*(\d{1,2})$/.exec(text)
  if (!match) return null
  return parsedOrNull(TimeSignatureValueSchema, {
    beats: Number(match[1]),
    beatType: Number(match[2])
  })
}

const FACT_READERS = {
  key: { tag: 'key', read: readKey },
  tempo: { tag: 'tempo', read: readTempo },
  timeSignature: { tag: 'time', read: readTimeSignature }
} as const satisfies Record<MusicalFactField, { tag: string; read: (text: string) => unknown }>

function readMusicalFact(response: TaggedResponse, field: MusicalFactField): AiFieldValue[] {
  const { tag, read } = FACT_READERS[field]
  return readFact(response, tag, field, read)
}

/** Solo los datos pedidos, aunque la IA dé más. `null` si no tiene el formato pedido. */
export function factsValues(
  content: readonly BetaContentBlock[],
  requested: readonly MusicalFactField[]
): AiValuesResult | null {
  const response = readTaggedResponse(content)
  if (isUnknown(response)) return { ok: false, reason: 'unknownSong' }
  const values = requested.flatMap((field) => readMusicalFact(response, field))
  if (values.length > 0) return { ok: true, values }
  return response.section('status') ? { ok: false, reason: 'unknownSong' } : null
}

// --- Rellenar la ficha -----------------------------------------------------------------

function readChordSections(response: TaggedResponse): RawSection[] {
  const chords = response.section('chords')
  if (!chords) return []
  return response.sectionsIn(chords, 'section').map((section) => {
    const type = section.attributes['type']?.toLowerCase()
    const confidence: ConfidenceLevel = readConfidence(section)
    return {
      type: SECTION_TYPES.find((name) => name === type) ?? 'other',
      key: section.attributes['key'] || null,
      progression: response.cited(section).text || null,
      confidence
    }
  })
}

/** `null` si la respuesta no tiene el formato pedido. */
export function fillValues(
  content: readonly BetaContentBlock[],
  locale: Locale,
  facts: SheetFacts
): AiValuesResult | null {
  const response = readTaggedResponse(content)
  if (isUnknown(response)) return { ok: false, reason: 'unknownSong' }
  const key = readMusicalFact(response, 'key')
  const chords = toChords(readChordSections(response), {
    ...facts,
    songKey: facts.songKey ?? (key[0]?.value as KeyValue | undefined) ?? null
  })
  const context = readContext(response, locale)
  const values = [
    ...key,
    ...readMusicalFact(response, 'tempo'),
    ...readMusicalFact(response, 'timeSignature'),
    ...readFact(response, 'range', 'melodyRange', readMelodyRangeText),
    ...(chords ? [chords] : []),
    ...context.values
  ]
  if (values.length > 0) return { ok: true, values }
  if (context.discarded) return { ok: false, reason: 'noSources' }
  return response.section('status') ? { ok: false, reason: 'unknownSong' } : null
}
