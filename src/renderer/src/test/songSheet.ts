import type { SongSummary } from '@shared/domain/song'
import type {
  SheetProvenance,
  SongSheet,
  SourceFailure,
  SourceFetchState
} from '@shared/domain/songSheet'

/**
 * Fichas de canción de ejemplo para los tests del renderer (SONA-35). Cada
 * test cambia lo que necesita con `sheetWith` y los constructores de valores.
 */

export const SHEET_SONG_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
export const OTHER_SONG_ID = '1b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
const MBID = '3c3c0a52-1d2b-4c0a-9b8e-6f1e2d3c4b5a'
const NOW = '2026-12-07T10:00:00.000Z'

let nextValue = 0
/** UUID de un valor, distinto en cada llamada. */
export function valueId(): string {
  nextValue += 1
  return `5f0c2d1e-8a7b-4c3d-9e1f-${nextValue.toString(16).padStart(12, '0')}`
}

export const GETSONGBPM: SheetProvenance = {
  kind: 'source',
  sourceName: 'GetSongBPM',
  sourceUrl: 'https://getsongbpm.com/song/yesterday/abc'
}
export const LRCLIB: SheetProvenance = { kind: 'source', sourceName: 'LRCLIB', sourceUrl: null }
export const WIKIPEDIA: SheetProvenance = {
  kind: 'source',
  sourceName: 'Wikipedia',
  sourceUrl: 'https://es.wikipedia.org/wiki/Yesterday'
}

/** Un valor de un dato: elegido y de GetSongBPM salvo que se diga otra cosa. */
export function sheetValue<const V>(
  value: V,
  overrides: Partial<{
    id: string
    provenance: SheetProvenance
    isSelected: boolean
    verifiedAt: string | null
    locale: 'es' | 'en-GB' | null
    citations: { url: string; title: string }[] | null
  }> = {}
) {
  return {
    id: valueId(),
    value,
    provenance: GETSONGBPM,
    citations: null,
    confidence: null,
    locale: null,
    isSelected: true,
    verifiedAt: null,
    obtainedAt: NOW,
    ...overrides
  }
}

export const EMPTY_FIELDS: SongSheet['fields'] = {
  key: [],
  tempo: [],
  timeSignature: [],
  melodyRange: [],
  chords: [],
  lyrics: [],
  'context.about': [],
  'context.composition': [],
  'context.trivia': []
}

/** Cover recién creado desde MusicBrainz, sin consultar las fuentes. */
export const COVER_SHEET: SongSheet = {
  song: {
    id: SHEET_SONG_ID,
    kind: 'cover',
    title: 'Yesterday',
    artist: 'The Beatles',
    album: 'Help!',
    year: 1965,
    durationMs: 125_000,
    mbid: MBID,
    musicBrainzUrl: `https://musicbrainz.org/recording/${MBID}`,
    createdAt: NOW,
    updatedAt: NOW
  },
  fields: EMPTY_FIELDS,
  arrangements: [],
  sourceFetch: { status: 'never' },
  aiGenerations: []
}

/** Composición propia con sus datos (de la autora). */
export const ORIGINAL_SHEET: SongSheet = {
  song: {
    ...COVER_SHEET.song,
    kind: 'original',
    title: 'Nana para Lucía',
    artist: null,
    album: null,
    year: null,
    durationMs: null,
    mbid: null,
    musicBrainzUrl: null
  },
  fields: {
    ...EMPTY_FIELDS,
    key: [sheetValue({ tonic: 'Eb', mode: 'major' }, { provenance: { kind: 'user' } })],
    tempo: [sheetValue({ bpm: 60 }, { provenance: { kind: 'user' } })],
    timeSignature: [sheetValue({ beats: 6, beatType: 8 }, { provenance: { kind: 'user' } })]
  },
  arrangements: [],
  sourceFetch: { status: 'notApplicable' },
  aiGenerations: []
}

export function sheetWith(
  base: SongSheet,
  changes: { fields?: Partial<SongSheet['fields']>; sourceFetch?: SourceFetchState } & Partial<
    Omit<SongSheet, 'fields' | 'sourceFetch'>
  >
): SongSheet {
  return {
    ...base,
    ...changes,
    fields: { ...base.fields, ...changes.fields },
    sourceFetch: changes.sourceFetch ?? base.sourceFetch
  }
}

export function fetching(
  pendingSources: ('GetSongBPM' | 'LRCLIB' | 'Wikipedia')[],
  failures: SourceFailure[] = []
): SourceFetchState {
  return { status: 'fetching', startedAt: NOW, pendingSources, failures }
}

export function done(failures: SourceFailure[] = []): SourceFetchState {
  return { status: 'done', completedAt: '2026-12-07T10:00:05.000Z', failures }
}

export function failure(
  source: SourceFailure['source'],
  code: SourceFailure['code'],
  retryAfterMs: number | null = null
): SourceFailure {
  return { source, code, retryAfterMs }
}

/**
 * Ficha de una canción de `songs:create*` (lo que ve P3 tras crearla): sin
 * datos de MusicBrainz y, en las composiciones, con sus datos de la autora.
 */
export function sheetFromSummary(song: SongSummary): SongSheet {
  const user: SheetProvenance = { kind: 'user' }
  const original = song.kind === 'original'
  return {
    song: {
      id: song.id,
      kind: song.kind,
      title: song.title,
      artist: song.artist,
      album: null,
      year: null,
      durationMs: null,
      mbid: null,
      musicBrainzUrl: null,
      createdAt: song.createdAt,
      updatedAt: song.updatedAt
    },
    fields: {
      ...EMPTY_FIELDS,
      key: song.key ? [sheetValue(song.key, { provenance: user })] : [],
      tempo: song.tempo ? [sheetValue(song.tempo, { provenance: user })] : [],
      timeSignature: song.timeSignature
        ? [sheetValue(song.timeSignature, { provenance: user })]
        : []
    },
    arrangements: [],
    sourceFetch: original ? { status: 'notApplicable' } : { status: 'never' },
    aiGenerations: []
  }
}

type Songs = Window['sona']['songs']

/** `getAiCost` de una ficha en la que no se ha usado la IA. */
export const noAiCost: Songs['getAiCost'] = () =>
  Promise.resolve({ ok: true, value: { totalUsd: 0, totalEur: 0, calls: 0 } })

/**
 * Canales de la ficha para los tests que llegan a P3 sin probarla: lee con
 * `getSheet`, la consulta a las fuentes termina en seguida sin datos y el
 * evento no llega nunca.
 */
export function sheetChannels(
  getSheet: Songs['getSheet']
): Pick<Songs, 'getSheet' | 'fetchSheetFacts' | 'onSheetChanged' | 'getAiCost'> {
  return {
    getSheet,
    fetchSheetFacts: async (input) => {
      const result = await getSheet(input)
      return result.ok ? { ok: true, value: { ...result.value, sourceFetch: done() } } : result
    },
    onSheetChanged: () => () => undefined,
    getAiCost: noAiCost
  }
}
