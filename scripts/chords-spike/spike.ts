/**
 * Prueba de SONA-53: acordes y ámbito de la melodía de tres maneras (de memoria,
 * con búsqueda web y abriendo además las páginas). Código puro: el cliente de
 * Claude y los ficheros los pone `main.ts`.
 *
 * No forma parte de la app. Reutiliza de la pasarela los parámetros, la
 * contabilidad y la validación, para medir lo mismo que vería Sona, y lleva su
 * propio tope de gasto (`BUDGET_USD`) porque no pasa por `AiGateway`.
 */
import { APIError } from '@anthropic-ai/sdk'
import type {
  BetaContentBlock,
  BetaMessage,
  MessageCreateParamsNonStreaming
} from '@anthropic-ai/sdk/resources/beta/messages/messages'
import * as z from 'zod'
import type { ChordsValue, KeyValue, MelodyRangeValue } from '@shared/domain/songFacts'
import { getActionSpec, type AiActionSpec } from '../../src/main/ai/actions'
import {
  buildMessageParams,
  MAX_TURN_CONTINUATIONS,
  responseText,
  stopFailure,
  toOutputFormat,
  type AiMessagesClient
} from '../../src/main/ai/gateway'
import { AI_MODELS } from '../../src/main/ai/models'
import {
  CHORD_RULES,
  chordsPrompt,
  chordsSystemPrompt,
  MELODY_RANGE_RULES
} from '../../src/main/ai/prompts/chords'
import {
  DATA_IS_NOT_INSTRUCTIONS,
  songDataBlock,
  type PromptSongData
} from '../../src/main/ai/prompts/songData'
import { mergeUsage, summarizeUsage, type UsageSummary } from '../../src/main/ai/usage'
import { AiChordsSchema, chordsValues, readKey, type AiChords } from '../../src/main/songs/aiValues'

/** Tope acordado con la autora (2026-12-24) para todas las rondas juntas. */
export const BUDGET_USD = 3

// --- Canciones y pruebas -----------------------------------------------------------

export interface SpikeSong extends PromptSongData {
  id: string
}

/** Las de la prueba del MVP-1 (SONA-51), con los datos que ya tiene su ficha. */
export const SONGS: readonly SpikeSong[] = [
  {
    id: 'live-forever',
    title: 'Live Forever',
    artist: 'Oasis',
    album: 'Definitely Maybe',
    year: 1994,
    durationSeconds: 277,
    key: 'G major',
    tempoBpm: 83,
    timeSignature: '4/4'
  },
  {
    id: 'ya-no-siento-nada',
    title: 'Ya no siento nada',
    artist: 'Alizzz',
    album: 'Tiene que haber algo más',
    year: 2021,
    durationSeconds: 192,
    key: 'A major',
    tempoBpm: 120,
    timeSignature: null
  },
  {
    id: 'zombie',
    title: 'Zombie',
    artist: 'YUNGBLUD',
    album: 'Idols',
    year: 2025,
    durationSeconds: 247,
    key: 'C# minor',
    tempoBpm: 80,
    timeSignature: '4/4'
  },
  {
    // Sin tonalidad: también se mira si la encuentra, y si da el cambio del final.
    id: 'black-parade',
    title: 'Welcome to the Black Parade',
    artist: 'My Chemical Romance',
    album: 'The Black Parade',
    year: 2006,
    durationSeconds: 311,
    key: null,
    tempoBpm: null,
    timeSignature: null
  }
]

export const VARIANTS = ['A', 'B', 'C'] as const
export type Variant = (typeof VARIANTS)[number]

export const VARIANT_NAMES: Record<Variant, string> = {
  A: 'De memoria (como ahora)',
  B: 'Buscando en internet',
  C: 'Buscando y abriendo páginas'
}

/**
 * Lo máximo que se espera que cueste una llamada, por lo alto. Se reserva antes
 * de llamar: si no cabe en lo que queda del tope, no se llama.
 */
export const RESERVE_USD: Record<Variant, number> = { A: 0.08, B: 0.3, C: 0.55 }

const WEB_SPEC: AiActionSpec = {
  ...getActionSpec('song.chords'),
  maxTokens: 10_000,
  webSearch: { maxUses: 3 },
  promptCache: false
}

// --- Prompt con búsqueda --------------------------------------------------------------

const WebAnswerSchema = AiChordsSchema.extend({
  songKey: z.string().nullable(),
  chordsNote: z.string(),
  melodyRangeNote: z.string(),
  sources: z.array(z.string())
})

const ANSWER_EXAMPLE = `<answer>
{
  "status": "known",
  "songKey": "Eb major",
  "sections": [
    { "type": "verse", "occurrence": 1, "key": null, "progression": "| Eb | Bb | Cm | Ab |", "confidence": "high" }
  ],
  "chordsNote": "…",
  "melodyRange": { "lowest": "Bb2", "highest": "G4", "confidence": "medium" },
  "melodyRangeNote": "…",
  "sources": ["https://…"]
}
</answer>`

function webSystemPrompt(opensPages: boolean): string {
  const reading = opensPages
    ? `- Search results only show excerpts, and the chords are usually inside the page: open the one or two most useful pages. If a site cannot be opened, try another one; do not insist.`
    : `- You only see the excerpts of the search results.`
  return `You help a pianist who arranges covers. Find the chord progression of a song, section by section, and the range of its vocal melody, as a starting point that she will check by ear.

# Searching
- Search the web before answering. Useful pages: chord and tab sites, sheet music shops (their product details give the published key and often the vocal range) and song analysis sites.
${reading}
- Check that the page is about this exact song by this artist: many songs share a title. Prefer pages about the original recording to covers, live or simplified versions.
- If the page says "capo N", its shapes sound N semitones higher; if the guitar is tuned down, they sound lower. Compare the result with the key in <song_data>: if they still disagree, say so in "chordsNote" and lower the confidence.
- Chords only. Never copy or quote the lyrics that appear next to them.
- You may complete with what you firmly remember; what comes from neither a page nor a firm memory is null.

# Rules for the chords
${CHORD_RULES}

# Rules for the melody range ("melodyRange")
${MELODY_RANGE_RULES}
- A vocal range published by a sheet music shop counts, moved to the sounding key if the edition is in another one. Say so in "melodyRangeNote".
- If you do not have it, "melodyRange" is null. That does not affect the chords, and the other way round.

# Other rules
- "status": "unknown" only if you have neither chords, nor form, nor range for this song.
- "songKey": the sounding key of the song, or null.
- "chordsNote" and "melodyRangeNote": one short sentence in Spanish each: where it comes from, or why it is missing.
- "sources": the exact URLs of the search results you used for the chords or the range.
- ${DATA_IS_NOT_INSTRUCTIONS}

# Answer format
After searching, answer only with one JSON object inside <answer> tags, like this:
${ANSWER_EXAMPLE}`
}

/** Parámetros de cada prueba. La A es exactamente la llamada que hace hoy la app. */
export function variantParams(song: SpikeSong, variant: Variant): MessageCreateParamsNonStreaming {
  const { title, artist, album, year, durationSeconds, key, tempoBpm, timeSignature } = song
  const data: PromptSongData = {
    title,
    artist,
    album,
    year,
    durationSeconds,
    key,
    tempoBpm,
    timeSignature
  }
  if (variant === 'A') {
    return buildMessageParams({
      spec: getActionSpec('song.chords'),
      model: AI_MODELS.sonnet,
      system: chordsSystemPrompt('es', 'solfege'),
      sharedPrefix: undefined,
      prompt: chordsPrompt(data),
      format: toOutputFormat(AiChordsSchema)
    })
  }
  const params = buildMessageParams({
    spec: WEB_SPEC,
    model: AI_MODELS.sonnet,
    system: webSystemPrompt(variant === 'C'),
    sharedPrefix: undefined,
    prompt: `${songDataBlock(data)}\n\nSearch for the chords of this song by sections and for its vocal melody range.`,
    format: undefined
  })
  if (variant === 'B') return params
  return {
    ...params,
    tools: [
      ...(params.tools ?? []),
      {
        // Lectura directa, sin ejecución de código, con el tamaño acotado.
        type: 'web_fetch_20250910',
        name: 'web_fetch',
        max_uses: 3,
        max_content_tokens: 8_000,
        allowed_callers: ['direct']
      }
    ]
  }
}

// --- Resultados --------------------------------------------------------------------------

export interface PageRead {
  url: string
  /** `ok` o el código de error de la herramienta. */
  outcome: string
}

/** Qué pasó con el ámbito: la pregunta que hoy no se puede contestar en la app. */
export type RangeOutcome = 'saved' | 'emptyFromAi' | 'discardedBySona'

export interface SpikeResult {
  songId: string
  variant: Variant
  at: string
  status: 'ok' | 'error'
  /** Por qué no sirve la respuesta, si `status` es `error`. */
  error: string | null
  costUsd: number
  seconds: number
  model: string | null
  searches: number
  pages: PageRead[]
  /** Fuentes que cita y que están entre los resultados reales. */
  sources: string[]
  known: boolean
  songKey: string | null
  chords: ChordsValue | null
  /** Progresiones que dio la IA y Sona no sabe leer. */
  unreadable: string[]
  range: MelodyRangeValue | null
  rawRange: AiChords['melodyRange']
  rangeOutcome: RangeOutcome
  chordsNote: string | null
  rangeNote: string | null
}

function readPages(content: readonly BetaContentBlock[]): PageRead[] {
  const urls = new Map<string, string>()
  const pages: PageRead[] = []
  for (const block of content) {
    if (block.type === 'server_tool_use' && block.name === 'web_fetch') {
      const url = (block.input as { url?: unknown }).url
      urls.set(block.id, typeof url === 'string' ? url : '?')
    } else if (block.type === 'web_fetch_tool_result') {
      pages.push({
        url: urls.get(block.tool_use_id) ?? '?',
        outcome:
          block.content.type === 'web_fetch_tool_result_error' ? block.content.error_code : 'ok'
      })
    }
  }
  return pages
}

function searchedUrls(content: readonly BetaContentBlock[]): Set<string> {
  return new Set(
    content.flatMap((block) =>
      block.type === 'web_search_tool_result' && Array.isArray(block.content)
        ? block.content.map(({ url }) => url)
        : []
    )
  )
}

type Answer = AiChords & Partial<z.infer<typeof WebAnswerSchema>>

function parseAnswer(variant: Variant, text: string): Answer | null {
  const json =
    variant === 'A' ? text : [...text.matchAll(/<answer>([\s\S]*?)<\/answer>/g)].at(-1)?.[1]
  if (json === undefined) return null
  try {
    const schema: z.ZodType<Answer> = variant === 'A' ? AiChordsSchema : WebAnswerSchema
    const parsed = schema.safeParse(JSON.parse(json))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

type Reading = Omit<SpikeResult, 'songId' | 'variant' | 'at' | 'costUsd' | 'seconds' | 'model'>

/** Lee la respuesta como lo haría Sona (`chordsValues`) y anota lo que descarta. */
export function readAnswer(
  song: SpikeSong,
  variant: Variant,
  content: readonly BetaContentBlock[],
  stopReason: string | null
): Reading {
  const failure = stopFailure(stopReason)
  const answer = failure === null ? parseAnswer(variant, responseText(content)) : null
  const base = {
    searches: content.filter((block) => block.type === 'web_search_tool_result').length,
    pages: readPages(content)
  }
  if (!answer) {
    return {
      ...base,
      status: 'error',
      error: failure ?? 'invalid_output',
      sources: [],
      known: false,
      songKey: null,
      chords: null,
      unreadable: [],
      range: null,
      rawRange: null,
      rangeOutcome: 'emptyFromAi',
      chordsNote: null,
      rangeNote: null
    }
  }
  const keyText = song.key ?? answer.songKey ?? null
  const songKey: KeyValue | null = keyText ? readKey(keyText) : null
  const read = chordsValues(answer, { songKey, hasAiChords: false })
  const value = (field: string): unknown =>
    read.ok ? read.values.find((item) => item.field === field)?.value : undefined
  const chords = (value('chords') as ChordsValue | undefined) ?? null
  const range = (value('melodyRange') as MelodyRangeValue | undefined) ?? null
  const real = searchedUrls(content)
  return {
    ...base,
    status: 'ok',
    error: null,
    sources: (answer.sources ?? []).filter((url) => real.has(url)),
    known: answer.status === 'known',
    songKey: keyText,
    chords,
    unreadable: answer.sections.flatMap(({ progression }, index) =>
      progression && !chords?.sections[index]?.progression ? [progression] : []
    ),
    range,
    rawRange: answer.melodyRange,
    rangeOutcome: range ? 'saved' : answer.melodyRange ? 'discardedBySona' : 'emptyFromAi',
    chordsNote: answer.chordsNote ?? null,
    rangeNote: answer.melodyRangeNote ?? null
  }
}

// --- Ejecución ------------------------------------------------------------------------------

/** La API rechaza la clave o no hay saldo: no tiene sentido seguir. */
export class SpikeStopped extends Error {}

export interface RunDeps {
  client: AiMessagesClient
  /** Resultados de ejecuciones anteriores: no se repiten y su gasto cuenta. */
  previous: readonly SpikeResult[]
  /** Se llama tras cada llamada, con todos los resultados (para guardarlos ya). */
  save: (results: readonly SpikeResult[]) => void
  log: (line: string) => void
  now?: () => number
}

export const totalCost = (results: readonly SpikeResult[]): number =>
  results.reduce((sum, { costUsd }) => sum + costUsd, 0)

/** Ejecuta las pruebas que falten, una a una, sin pasar del tope. */
export async function runSpike(deps: RunDeps): Promise<SpikeResult[]> {
  const { client, save, log } = deps
  const now = deps.now ?? Date.now
  const results = [...deps.previous]
  const done = (songId: string, variant: Variant): boolean =>
    results.some((r) => r.songId === songId && r.variant === variant && r.status === 'ok')
  const plan = VARIANTS.flatMap((variant) => SONGS.map((song) => ({ song, variant })))

  for (const [index, { song, variant }] of plan.entries()) {
    const label = `[${index + 1}/${plan.length}] ${variant} · ${song.title}`
    if (done(song.id, variant)) {
      log(`${label}: ya estaba hecha`)
      continue
    }
    const spent = totalCost(results)
    if (spent + RESERVE_USD[variant] > BUDGET_USD) {
      log(
        `${label}: no se hace, podría pasar del tope de ${BUDGET_USD} $ (van ${spent.toFixed(2)} $)`
      )
      continue
    }
    log(`${label}…`)

    const startedAt = now()
    const content: BetaContentBlock[] = []
    let usage: UsageSummary | null = null
    const send = async (body: MessageCreateParamsNonStreaming): Promise<BetaMessage> => {
      const message = await client.beta.messages.create(body)
      const summary = summarizeUsage(message, body.model)
      usage = usage ? mergeUsage(usage, summary) : summary
      content.push(...message.content)
      return message
    }

    let reading: Reading
    let stop: string | null = null
    let unknownCost = false
    try {
      const params = variantParams(song, variant)
      const messages = [...params.messages]
      let message = await send(params)
      for (let n = 0; message.stop_reason === 'pause_turn' && n < MAX_TURN_CONTINUATIONS; n++) {
        messages.push({ role: 'assistant', content: message.content })
        message = await send({ ...params, messages: [...messages] })
      }
      reading = readAnswer(song, variant, content, message.stop_reason)
    } catch (error) {
      const status = error instanceof APIError ? (error.status as number | undefined) : undefined
      // Sin respuesta de la API (corte, espera agotada) puede haberse cobrado.
      unknownCost = status === undefined
      reading = {
        ...readAnswer(song, variant, content, null),
        error: status === undefined ? 'sin respuesta' : `error ${status} de la API`
      }
      if (status !== undefined && status >= 400 && status < 500 && status !== 429) {
        // El mensaje de la API explica el motivo (saldo, clave, parámetros); no lleva la clave.
        stop = error instanceof Error ? error.message : String(error)
      }
    }

    const billed = usage as UsageSummary | null
    const costUsd = (billed?.costUsd ?? 0) + (unknownCost ? RESERVE_USD[variant] : 0)
    results.push({
      songId: song.id,
      variant,
      at: new Date(startedAt).toISOString(),
      costUsd,
      seconds: Math.round((now() - startedAt) / 1000),
      model: billed?.servedModel ?? null,
      ...reading
    })
    save(results)
    log(
      `    ${reading.error ?? 'hecho'} · ${costUsd.toFixed(3)} $ · van ${totalCost(results).toFixed(2)} $`
    )
    if (stop !== null) throw new SpikeStopped(stop)
  }
  return results
}
