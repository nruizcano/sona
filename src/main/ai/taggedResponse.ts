/**
 * Lee una respuesta con búsqueda web escrita en secciones con etiquetas
 * (`<about confidence="high">…</about>`), con las fuentes de cada parte.
 *
 * Por qué no salida estructurada: con `output_config.format` la respuesta no
 * lleva citas (SONA-38, ADR 0006). En texto, la API parte la respuesta en
 * bloques y cada uno trae las páginas que cita.
 *
 * Una fuente solo vale si es `https` y está entre los **resultados reales** de
 * la búsqueda de esta respuesta (`web_search_tool_result`) o es una página que
 * se ha abierto de verdad (`web_fetch_tool_result`). Vale tanto la cita de
 * la API como la que escribe el modelo (`<source>URL</source>`): así una URL
 * inventada nunca pasa.
 */
import type { BetaContentBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { CitationSchema, type Citation } from '@shared/domain/songSheet'
import { CONFIDENCE_LEVELS, type ConfidenceLevel } from '@shared/domain/songFacts'

/** Trozo del texto de la respuesta con las páginas que lo apoyan. */
interface CitedSpan {
  start: number
  end: number
  url: string
}

export interface TaggedSection {
  attributes: Readonly<Record<string, string>>
  /** Contenido tal cual, con sus `<source>`. */
  raw: string
  /** Posición de `raw` en el texto completo. */
  start: number
}

export interface CitedText {
  text: string
  citations: Citation[]
}

export interface TaggedResponse {
  /** Última sección con esa etiqueta (la definitiva), o `null`. */
  section(tag: string): TaggedSection | null
  /** Secciones con esa etiqueta dentro de otra, en orden. */
  sectionsIn(parent: TaggedSection, tag: string): TaggedSection[]
  /** Texto limpio de una sección y sus fuentes comprobadas. */
  cited(section: TaggedSection): CitedText
  /** Como `cited`, línea a línea. Una línea que solo tiene fuentes se suma a la anterior. */
  citedLines(section: TaggedSection): CitedText[]
}

const SOURCE_TAG = /<source>\s*([^<\s]*)\s*<\/source>/gi
/** Caracteres de control salvo el salto de línea. */
const CONTROL_CHARACTERS = /[^\P{Cc}\n]/gu

/** Páginas que ha devuelto la búsqueda web o que se han abierto, por URL. */
function realPages(content: readonly BetaContentBlock[]): Map<string, Citation> {
  const results = new Map<string, Citation>()
  const add = (url: string, title: string | null): void => {
    const citation = CitationSchema.safeParse({ url, title: title?.trim() || url })
    if (citation.success && !results.has(url)) results.set(url, citation.data)
  }
  for (const block of content) {
    if (block.type === 'web_fetch_tool_result' && block.content.type === 'web_fetch_result') {
      add(block.content.url, block.content.content.title)
    }
    if (block.type !== 'web_search_tool_result' || !Array.isArray(block.content)) continue
    for (const { url, title } of block.content) add(url, title)
  }
  return results
}

function readAttributes(text: string): Record<string, string> {
  return Object.fromEntries(
    [...text.matchAll(/([a-z]+)\s*=\s*"([^"]*)"/gi)].map(([, name = '', value = '']) => [
      name.toLowerCase(),
      value.trim()
    ])
  )
}

function findSections(text: string, tag: string, offset: number): TaggedSection[] {
  const pattern = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'gi')
  return [...text.matchAll(pattern)].map((match) => {
    const raw = match[2] ?? ''
    return {
      attributes: readAttributes(match[1] ?? ''),
      raw,
      start: offset + match.index + match[0].length - `</${tag}>`.length - raw.length
    }
  })
}

/**
 * Quita las `<source>` y cualquier otra etiqueta. Repite hasta que no cambia
 * nada: al quitar una, los restos pueden formar otra (`<scr<b>ipt>`).
 */
function stripTags(raw: string): string {
  let text = raw
  let previous: string
  do {
    previous = text
    text = text.replace(SOURCE_TAG, '').replace(/<\/?[a-z][^<>]*>/gi, '')
  } while (text !== previous)
  return text
}

function cleanText(raw: string): string {
  return stripTags(raw)
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(CONTROL_CHARACTERS, '')
    .replace(/ +$/gm, '')
    .replace(/ {2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** Nivel de confianza de un atributo; si falta o no es válido, el más bajo. */
export function readConfidence(section: TaggedSection): ConfidenceLevel {
  const value = section.attributes['confidence']?.toLowerCase()
  return CONFIDENCE_LEVELS.find((level) => level === value) ?? 'low'
}

export function readTaggedResponse(content: readonly BetaContentBlock[]): TaggedResponse {
  const results = realPages(content)
  const spans: CitedSpan[] = []
  let text = ''
  for (const block of content) {
    if (block.type !== 'text') continue
    // Sin los blancos ni la viñeta de los extremos: un bloque que acaba en el
    // salto de línea no cita también la línea siguiente.
    const lead = /^[\s\-•*]*/.exec(block.text)?.[0].length ?? 0
    const start = text.length + lead
    const end = text.length + block.text.replace(/[\s\-•*]+$/, '').length
    for (const citation of block.citations ?? []) {
      if (citation.type === 'web_search_result_location' && start < end) {
        spans.push({ start, end, url: citation.url })
      }
    }
    text += block.text
  }
  for (const match of text.matchAll(SOURCE_TAG)) {
    spans.push({ start: match.index, end: match.index + match[0].length, url: match[1] ?? '' })
  }

  const citedRange = (raw: string, start: number): CitedText => {
    const end = start + raw.length
    const citations = new Map<string, Citation>()
    for (const span of [...spans].sort((a, b) => a.start - b.start)) {
      const page = results.get(span.url)
      if (page && span.start < end && span.end > start) citations.set(page.url, page)
    }
    return { text: cleanText(raw), citations: [...citations.values()] }
  }

  return {
    section: (tag) => findSections(text, tag, 0).at(-1) ?? null,
    sectionsIn: (parent, tag) => findSections(parent.raw, tag, parent.start),
    cited: ({ raw, start }) => citedRange(raw, start),
    citedLines: ({ raw, start }) => {
      const lines: CitedText[] = []
      let position = start
      for (const line of raw.split('\n')) {
        const cited = citedRange(line, position)
        position += line.length + 1
        if (cited.text !== '') lines.push(cited)
        else lines.at(-1)?.citations.push(...cited.citations)
      }
      return lines
    }
  }
}
