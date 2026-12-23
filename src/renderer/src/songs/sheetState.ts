import type { LyricsValue } from '@shared/domain/songFacts'
import {
  AI_GENERATION_FIELDS,
  type AiGenerationKind,
  type EditableSheetField,
  type SheetFieldName,
  type SheetSourceName,
  type SongSheet,
  type SourceFailure,
  type SourceFetchState
} from '@shared/domain/songSheet'

/**
 * Lógica pura de la ficha (P3, SONA-35): qué sección depende de qué fuente,
 * en qué estado está cada una, qué anunciar a los lectores de pantalla y cómo
 * se muestra la letra. Sin React, para probarla sola.
 */

/** Secciones de la ficha, en el orden de P3 (`pantallas.md`). */
export const SHEET_SECTIONS = [
  'musicalData',
  'chords',
  'range',
  'lyrics',
  'context',
  'arrangements'
] as const
export type SheetSectionId = (typeof SHEET_SECTIONS)[number]

/**
 * Secciones que hoy llenan las fuentes, con sus datos y la fuente de la que
 * salen (`SHEET_SOURCE_FIELDS`). Los acordes y el ámbito no tienen fuente: los
 * da la IA o la autora (SONA-38, SONA-39). La estructura va con los acordes
 * (SONA-40); los arreglos llegan con M2.
 */
export const SOURCED_SECTIONS = {
  musicalData: { source: 'GetSongBPM', fields: ['key', 'tempo', 'timeSignature'] },
  lyrics: { source: 'LRCLIB', fields: ['lyrics'] },
  context: { source: 'Wikipedia', fields: ['context.about'] }
} as const satisfies Partial<
  Record<SheetSectionId, { source: SheetSourceName; fields: readonly SheetFieldName[] }>
>
export type SourcedSectionId = keyof typeof SOURCED_SECTIONS

/** Estado de una fuente en la última consulta (o en la que está en marcha). */
export interface SourceStatus {
  /** La fuente aún no ha respondido en la consulta en marcha. */
  pending: boolean
  /** Por qué no ha dado sus datos, o `null`. */
  failure: SourceFailure | null
}

export function sourceStatus(fetch: SourceFetchState, source: SheetSourceName): SourceStatus {
  if (fetch.status !== 'fetching' && fetch.status !== 'done') {
    return { pending: false, failure: null }
  }
  return {
    pending: fetch.status === 'fetching' && fetch.pendingSources.includes(source),
    failure: fetch.failures.find((failure) => failure.source === source) ?? null
  }
}

/** La sección tiene algún valor. */
export function sectionHasData(sheet: SongSheet, section: SourcedSectionId): boolean {
  return SOURCED_SECTIONS[section].fields.some((field) => sheet.fields[field].length > 0)
}

/**
 * Sin conexión: todas las fuentes que han fallado lo han hecho por la red (y
 * alguna ha fallado). Se ve lo guardado y cada sección explica su fallo.
 */
export function isOffline(fetch: SourceFetchState): boolean {
  return (
    (fetch.status === 'fetching' || fetch.status === 'done') &&
    fetch.failures.length > 0 &&
    fetch.failures.every((failure) => failure.code === 'NETWORK_ERROR')
  )
}

/** Generaciones con IA que estaban en marcha en `previous` y ya no lo están. */
export function endedGenerations(previous: SongSheet, next: SongSheet): AiGenerationKind[] {
  return previous.aiGenerations
    .map(({ kind }) => kind)
    .filter((kind) => !next.aiGenerations.some((generation) => generation.kind === kind))
}

/** Qué anunciar cuando cambia la ficha (región viva educada, sin saturar). */
export interface SheetChange {
  /** Secciones que han pasado de vacías a tener datos. */
  arrived: SourcedSectionId[]
  /** Ha terminado la consulta a las fuentes. */
  finished: boolean
  /** Fuentes que han fallado, si ha terminado. */
  failures: number
}

/**
 * Cambio entre dos fichas que merece un anuncio: llegan datos a una sección
 * vacía o termina la consulta. Elegir un valor, o un evento que no cambia
 * nada visible, no se anuncia (`null`). Lo que llega de la IA tampoco: lo
 * anuncia el final de su generación (`describeAiChanges`).
 */
export function describeSheetChange(previous: SongSheet, next: SongSheet): SheetChange | null {
  const fromAi = new Set<SheetFieldName>(
    endedGenerations(previous, next).flatMap((kind) => [...AI_GENERATION_FIELDS[kind]])
  )
  const arrived = (Object.keys(SOURCED_SECTIONS) as SourcedSectionId[]).filter(
    (section) =>
      !sectionHasData(previous, section) &&
      sectionHasData(next, section) &&
      !SOURCED_SECTIONS[section].fields.some((field) => fromAi.has(field))
  )
  const finished = previous.sourceFetch.status === 'fetching' && next.sourceFetch.status === 'done'
  if (arrived.length === 0 && !finished) return null
  const failures = next.sourceFetch.status === 'done' ? next.sourceFetch.failures.length : 0
  return { arrived, finished, failures }
}

/** Marcas de tiempo (`[01:02.03]`) al principio de una línea LRC. */
const LRC_TIMESTAMPS = /^(?:\s*\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\])+\s?/
/** Etiquetas de metadatos LRC (`[ar: Queen]`, `[length: 3:05]`). */
const LRC_TAG = /^\s*\[[a-z]+:[^\]]*\]\s*$/i

/**
 * Texto de la letra para leerla: la letra sin marcas de tiempo o, si solo
 * hay la sincronizada, esa sin las marcas. `null` si es instrumental.
 */
export function lyricsText(lyrics: LyricsValue): string | null {
  if (lyrics.plain !== null) return lyrics.plain
  if (lyrics.synced !== null) {
    return lyrics.synced
      .split(/\r?\n/)
      .filter((line) => !LRC_TAG.test(line))
      .map((line) => line.replace(LRC_TIMESTAMPS, ''))
      .join('\n')
      .trim()
  }
  return null
}

/** Una URL `https:` con el tipo que pide `ExternalLink`, o `null`. */
export function httpsUrl(url: string | null): `https://${string}` | null {
  return url?.startsWith('https://') ? (url as `https://${string}`) : null
}

/**
 * Título de una fuente para leerlo: algunas webs lo dan con códigos de URL
 * ("Rock %27n%27 Roll Star"). Si no se puede descodificar ("100 % real"), tal cual.
 */
export function readableTitle(title: string): string {
  try {
    return decodeURIComponent(title)
  } catch {
    return title
  }
}

/** Nombre del dato en los textos (`song.fields`, `song.edit.*`); `context.about` no vale como clave de i18next. */
export const FIELD_TEXT_ID = {
  key: 'key',
  tempo: 'tempo',
  timeSignature: 'timeSignature',
  melodyRange: 'melodyRange',
  chords: 'chords',
  lyrics: 'lyrics',
  'context.about': 'about',
  'context.composition': 'composition',
  'context.trivia': 'trivia'
} as const satisfies Record<EditableSheetField, string>
