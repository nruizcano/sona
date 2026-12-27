import * as z from 'zod'
import { describe, expect, it } from 'vitest'
import type { AiCostEstimate, AiSpend, AiSpendSettings } from '../ai/spend'
import type { BackupEntry } from '../backups/schema'
import type { CreateArrangementInput } from '../domain/arrangementInput'
import { createEmptyScore } from '../domain/createScore'
import type { LibraryArrangement, LibrarySong } from '../domain/library'
import type { OpenArrangement } from '../domain/openArrangement'
import type {
  CreateCoverFromRecordingInput,
  CreateOriginalInput,
  RecordingSearchResult,
  SongSummary
} from '../domain/song'
import type { SongSheet } from '../domain/songSheet'
import { MIDI_PORT_FIELD_MAX_LENGTH, type PreferredMidiInput } from '../midi/preferredInput'
import type { Appearance } from '../ui/appearance'
import type { IpcEventPayload, IpcInput, IpcOutput } from './api'
import { ALL_IPC_CHANNELS, ALL_IPC_EVENTS, type IpcChannel, type IpcEvent } from './channels'
import { ipcContract, ipcEvents } from './contract'
import { IPC_ERROR_CODES, isIpcErrorCode } from './errors'

/**
 * Ejemplos válidos e inválidos de cada canal (ADR 0008 D8). El tipo obliga a
 * añadir ejemplos al crear un canal nuevo. Los inválidos son `unknown`: es lo
 * que podría llegar de un renderer con un bug.
 */
interface ChannelFixtures<C extends IpcChannel> {
  validInputs: IpcInput<C>[]
  invalidInputs: unknown[]
  validOutputs: IpcOutput<C>[]
  invalidOutputs: unknown[]
}

const DEFAULT_APPEARANCE_EXAMPLE: Appearance = {
  theme: 'system',
  contrast: 'system',
  textSize: '100',
  textWeight: 'normal',
  font: 'segoe',
  controlSize: 'normal',
  motion: 'system',
  textSpacing: 'normal'
}

const HIGH_CONTRAST_EXAMPLE: Appearance = {
  theme: 'dark',
  contrast: 'high',
  textSize: '175',
  textWeight: 'bold',
  font: 'atkinson',
  controlSize: 'large',
  motion: 'reduce',
  textSpacing: 'wide'
}

/** Piano de ejemplo (SONA-48): `id` y `name` de un `MIDIInput` de Web MIDI. */
const PIANO_INPUT: PreferredMidiInput = { id: 'input-0-1234567890', name: 'Roland Digital Piano' }

const SONG_ID = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'

const COVER_SUMMARY: SongSummary = {
  id: SONG_ID,
  kind: 'cover',
  title: 'Clair de lune',
  artist: 'Claude Debussy',
  key: null,
  timeSignature: null,
  tempo: null,
  createdAt: '2026-12-07T10:00:00.000Z',
  updatedAt: '2026-12-07T10:00:00.000Z'
}

const ORIGINAL_SUMMARY: SongSummary = {
  id: SONG_ID,
  kind: 'original',
  title: 'Nana para Lúa',
  artist: null,
  key: { tonic: 'Eb', mode: 'major' },
  timeSignature: { beats: 6, beatType: 8 },
  tempo: { bpm: 72 },
  createdAt: '2026-12-07T10:00:00.000Z',
  updatedAt: '2026-12-07T10:00:00.000Z'
}

const ARRANGEMENT_ID = '7d1e2f3a-4b5c-4d6e-8f70-819a2b3c4d5e'

const OPEN_ARRANGEMENT: OpenArrangement = {
  id: ARRANGEMENT_ID,
  name: 'Sencillo',
  song: { id: SONG_ID, title: 'Clair de lune' },
  revision: 0,
  document: createEmptyScore({
    key: { tonic: 'Db', mode: 'major' },
    time: { beats: 9, beatType: 8 },
    bpm: 60,
    measureCount: 1,
    newId: () => 'id'
  })
}

const LIBRARY_SONG_ONLY_SHEET: LibrarySong = {
  id: SONG_ID,
  kind: 'original',
  title: 'Nana para Lúa',
  artist: null,
  key: { tonic: 'Eb', mode: 'major' },
  arrangementCount: 0,
  lastEditedAt: '2026-12-07T10:00:00.000Z',
  arrangements: []
}

const LIBRARY_SONG_WITH_ARRANGEMENT: LibrarySong = {
  id: SONG_ID,
  kind: 'cover',
  title: 'Clair de lune',
  artist: 'Claude Debussy',
  key: null,
  arrangementCount: 1,
  lastEditedAt: '2026-12-08T09:30:00.000Z',
  arrangements: [
    {
      id: ARRANGEMENT_ID,
      name: 'Sencillo',
      origin: 'imported',
      key: { tonic: 'Db', mode: 'major' },
      updatedAt: '2026-12-08T09:30:00.000Z'
    }
  ]
}

const ORIGINAL_INPUT: CreateOriginalInput = {
  title: 'Nana',
  key: { tonic: 'C', mode: 'major' },
  timeSignature: { beats: 4, beatType: 4 },
  tempo: { bpm: 90 }
}

/** Clave de prueba (no es real). */
const MBID = 'b1a9c0e9-d987-4042-ae91-78d6a3267d69'

const RECORDING_INPUT: CreateCoverFromRecordingInput = {
  mbid: MBID,
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: 'A Night at the Opera',
  year: 1975,
  durationMs: 354_000
}

const RECORDING_NEW: RecordingSearchResult = {
  ...RECORDING_INPUT,
  disambiguation: null,
  existingSongId: null
}

const RECORDING_IN_LIBRARY: RecordingSearchResult = {
  mbid: '3a8c1e2f-0000-4000-8000-000000000001',
  title: 'Bohemian Rhapsody',
  artist: 'Queen',
  album: null,
  year: null,
  durationMs: null,
  disambiguation: 'live, 1986-07-12: Wembley Stadium',
  existingSongId: SONG_ID
}

/** Ficha de un cover con valores de fuentes que no coinciden (SONA-35). */
const VALUE_ID = '5f0c2d1e-8a7b-4c3d-9e1f-2a3b4c5d6e7f'
const OTHER_VALUE_ID = '6a1d3e2f-9b8c-4d4e-8f20-3b4c5d6e7f80'
const SHEET_KEY_VALUE: SongSheet['fields']['key'][number] = {
  id: VALUE_ID,
  value: { tonic: 'Bb', mode: 'major' },
  provenance: {
    kind: 'source',
    sourceName: 'GetSongBPM',
    sourceUrl: 'https://getsongbpm.com/song/bohemian-rhapsody/o2r0L'
  },
  citations: null,
  confidence: null,
  locale: null,
  isSelected: true,
  verifiedAt: null,
  obtainedAt: '2026-12-07T10:00:00.000Z'
}
const SHEET: SongSheet = {
  song: {
    id: SONG_ID,
    kind: 'cover',
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    album: 'A Night at the Opera',
    year: 1975,
    durationMs: 354_000,
    mbid: MBID,
    musicBrainzUrl: `https://musicbrainz.org/recording/${MBID}`,
    createdAt: '2026-12-07T10:00:00.000Z',
    updatedAt: '2026-12-07T10:00:00.000Z'
  },
  fields: {
    key: [
      SHEET_KEY_VALUE,
      {
        ...SHEET_KEY_VALUE,
        id: OTHER_VALUE_ID,
        value: { tonic: 'Eb', mode: 'major' },
        provenance: { kind: 'ai', model: 'claude-sonnet-5-5' },
        confidence: 0.4,
        isSelected: false,
        verifiedAt: '2026-12-08T10:00:00.000Z'
      }
    ],
    tempo: [{ ...SHEET_KEY_VALUE, value: { bpm: 72 }, provenance: { kind: 'user' } }],
    timeSignature: [],
    melodyRange: [
      {
        ...SHEET_KEY_VALUE,
        value: { lowest: 57, highest: 76 },
        provenance: { kind: 'ai', model: 'claude-sonnet-5-5' },
        confidence: 0.3
      }
    ],
    chords: [
      {
        ...SHEET_KEY_VALUE,
        value: {
          sections: [
            {
              type: 'verse',
              occurrence: 1,
              key: null,
              progression: '| Bb . Gm . | [ | Cm | F7 | ] x2',
              confidence: 'medium'
            },
            {
              type: 'solo',
              occurrence: 1,
              key: { tonic: 'Eb', mode: 'major' },
              progression: null,
              confidence: 'low'
            }
          ]
        },
        provenance: { kind: 'ai', model: 'claude-sonnet-5-5' },
        confidence: 0.6
      }
    ],
    lyrics: [
      {
        ...SHEET_KEY_VALUE,
        value: { plain: 'Is this the real life?', synced: null, instrumental: false },
        provenance: { kind: 'source', sourceName: 'LRCLIB', sourceUrl: null }
      }
    ],
    'context.about': [
      {
        ...SHEET_KEY_VALUE,
        value: {
          text: 'Canción de Queen.',
          articleTitle: 'Bohemian Rhapsody',
          description: null,
          license: 'CC BY-SA 4.0',
          licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/'
        },
        provenance: {
          kind: 'source',
          sourceName: 'Wikipedia',
          sourceUrl: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody'
        },
        citations: [
          { url: 'https://es.wikipedia.org/wiki/Bohemian_Rhapsody', title: 'Bohemian Rhapsody' }
        ],
        locale: 'es'
      }
    ],
    'context.composition': [],
    'context.trivia': []
  },
  arrangements: [],
  sourceFetch: {
    status: 'done',
    completedAt: '2026-12-07T10:00:05.000Z',
    failures: [{ source: 'GetSongBPM', code: 'NO_API_KEY', retryAfterMs: null }]
  },
  aiGenerations: []
}

const SHEET_ORIGINAL: SongSheet = {
  song: {
    ...SHEET.song,
    kind: 'original',
    artist: null,
    album: null,
    year: null,
    durationMs: null,
    mbid: null,
    musicBrainzUrl: null
  },
  fields: {
    key: [],
    tempo: [],
    timeSignature: [],
    melodyRange: [],
    chords: [],
    lyrics: [],
    'context.about': [],
    'context.composition': [],
    'context.trivia': []
  },
  arrangements: [
    {
      id: ARRANGEMENT_ID,
      name: 'Sencillo',
      origin: 'created',
      key: { tonic: 'Db', mode: 'major' },
      updatedAt: '2026-12-08T09:30:00.000Z'
    }
  ],
  sourceFetch: { status: 'notApplicable' },
  aiGenerations: []
}

const SHEET_FETCHING: SongSheet = {
  ...SHEET,
  aiGenerations: [{ kind: 'context', startedAt: '2026-12-07T10:00:00.000Z' }],
  sourceFetch: {
    status: 'fetching',
    startedAt: '2026-12-07T10:00:00.000Z',
    pendingSources: ['LRCLIB'],
    failures: [{ source: 'Wikipedia', code: 'RATE_LIMITED', retryAfterMs: 2000 }]
  }
}

/** Arreglo nuevo de una canción (SONA-27). */
const NEW_ARRANGEMENT: CreateArrangementInput = {
  songId: SONG_ID,
  name: 'Arreglo 1',
  key: { tonic: 'Eb', mode: 'major' },
  timeSignature: { beats: 6, beatType: 8 },
  tempo: { bpm: 72 }
}

const ARRANGEMENT: LibraryArrangement = {
  id: SONG_ID,
  name: 'Arreglo 1',
  origin: 'created',
  key: { tonic: 'Eb', mode: 'major' },
  updatedAt: '2026-12-25T10:00:00.000Z'
}

/** Renombrar y duplicar un arreglo tienen la misma entrada y salida (SONA-27). */
const namedArrangement = () => ({
  validInputs: [{ id: SONG_ID, name: 'Versión fácil' }],
  invalidInputs: [
    undefined,
    { id: SONG_ID },
    { id: 'abc', name: 'Versión fácil' },
    { id: SONG_ID, name: '' },
    { id: SONG_ID, name: 'x'.repeat(201) }
  ],
  validOutputs: [ARRANGEMENT],
  invalidOutputs: [undefined, null, { ...ARRANGEMENT, origin: 'copied' }]
})

/** Los tres canales que piden algo a la IA tienen la misma entrada y salida (SONA-38). */
const generateWithAi = () => ({
  validInputs: [
    { songId: SONG_ID },
    { songId: SONG_ID, confirmedExpensive: true },
    { songId: SONG_ID, confirmedExpensive: false }
  ],
  invalidInputs: [
    undefined,
    {},
    { songId: 'abc' },
    { id: SONG_ID },
    { songId: SONG_ID, confirmedExpensive: 'true' },
    { songId: SONG_ID, model: 'claude-opus-5-5' }
  ],
  validOutputs: [SHEET, SHEET_FETCHING],
  invalidOutputs: SHEET_INVALID
})

/** Fichas que main nunca debe devolver. */
const SHEET_INVALID: unknown[] = [
  undefined,
  null,
  {},
  { ...SHEET, sourceFetch: { status: 'pending' } },
  { ...SHEET, aiGenerations: undefined },
  { ...SHEET, aiGenerations: [{ kind: 'lyrics', startedAt: '2026-12-07T10:00:00.000Z' }] },
  // Progresión que no cumple la gramática.
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      chords: [
        {
          ...SHEET.fields.chords[0],
          value: {
            sections: [
              { type: 'verse', occurrence: 1, key: null, progression: '| Hm |', confidence: null }
            ]
          }
        }
      ]
    }
  },
  { ...SHEET, sourceFetch: { status: 'done', completedAt: '7/12/2026', failures: [] } },
  {
    ...SHEET,
    sourceFetch: {
      status: 'done',
      completedAt: '2026-12-07T10:00:05.000Z',
      failures: [{ source: 'Spotify', code: 'NOT_FOUND', retryAfterMs: null }]
    }
  },
  {
    ...SHEET,
    sourceFetch: {
      status: 'fetching',
      startedAt: '2026-12-07T10:00:00.000Z',
      pendingSources: ['MusicBrainz'],
      failures: []
    }
  },
  // Dos valores elegidos en el mismo dato.
  {
    ...SHEET,
    fields: { ...SHEET.fields, key: [SHEET_KEY_VALUE, { ...SHEET_KEY_VALUE, id: OTHER_VALUE_ID }] }
  },
  // Valor que no cumple el esquema de su dato.
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      key: [{ ...SHEET_KEY_VALUE, value: { tonic: 'Mib', mode: 'major' } }]
    }
  },
  { ...SHEET, fields: { ...SHEET.fields, tempo: [{ ...SHEET_KEY_VALUE, value: { bpm: 0 } }] } },
  // Letra vacía (ni texto ni instrumental).
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      lyrics: [{ ...SHEET_KEY_VALUE, value: { plain: null, synced: null, instrumental: false } }]
    }
  },
  // Procedencia incoherente o enlaces que no son https.
  {
    ...SHEET,
    fields: { ...SHEET.fields, key: [{ ...SHEET_KEY_VALUE, provenance: { kind: 'source' } }] }
  },
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      key: [{ ...SHEET_KEY_VALUE, provenance: { kind: 'ai', model: '' } }]
    }
  },
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      key: [
        {
          ...SHEET_KEY_VALUE,
          provenance: { kind: 'source', sourceName: 'GetSongBPM', sourceUrl: 'javascript:alert(1)' }
        }
      ]
    }
  },
  {
    ...SHEET,
    fields: {
      ...SHEET.fields,
      key: [{ ...SHEET_KEY_VALUE, citations: [{ url: 'http://example.com', title: 'x' }] }]
    }
  },
  { ...SHEET, fields: { ...SHEET.fields, key: [{ ...SHEET_KEY_VALUE, locale: 'en-US' }] } },
  { ...SHEET, fields: { ...SHEET.fields, key: [{ ...SHEET_KEY_VALUE, confidence: 2 }] } },
  // Ámbito de la melodía invertido o fuera del piano (H-037).
  ...[
    { lowest: 76, highest: 57 },
    { lowest: 20, highest: 57 },
    { lowest: 57, highest: 109 }
  ].map((value) => ({
    ...SHEET,
    fields: { ...SHEET.fields, melodyRange: [{ ...SHEET_KEY_VALUE, value }] }
  })),
  // Falta un dato.
  { ...SHEET, fields: { key: [], tempo: [], timeSignature: [], lyrics: [] } },
  { ...SHEET, song: { ...SHEET.song, musicBrainzUrl: 'ftp://musicbrainz.org/x' } },
  { ...SHEET, arrangements: undefined }
]

const TEST_API_KEY = 'sk-ant-api03-test-0123456789abcdef'

/** Estados de la clave que main nunca debe devolver. */
const AI_KEY_STATUS_INVALID: unknown[] = [
  undefined,
  null,
  {},
  // La de Claude nunca va incluida en el build (ADR 0016 D2).
  { configured: true, source: 'bundled' },
  // `configured` y `source` deben cuadrar.
  { configured: true, source: null },
  { configured: false, source: 'stored' },
  { configured: 'yes', source: 'stored' }
]

/** Gasto sin límite ni saldo, con el tipo del BCE. */
const SPEND_BASIC: AiSpend = {
  monthUsd: 1.25,
  monthEur: 1.157,
  monthStart: '2026-12-01T00:00:00.000Z',
  limitEur: null,
  limitUsd: null,
  limitReached: false,
  byFeature: { 'song.chords': 0.5, 'song.context': 0.75 },
  expensiveThresholdUsd: 0.05,
  expensiveThresholdEur: 0.0463,
  pricingVersion: '2026-12-04',
  fx: { usdPerEur: 1.0801, source: 'ECB', date: '2026-12-04' },
  estimatedBalanceUsd: null,
  estimatedBalanceEur: null
}

/** Límite alcanzado, saldo negativo y tipo manual. */
const SPEND_LIMIT_REACHED: AiSpend = {
  monthUsd: 6,
  monthEur: 5,
  monthStart: '2026-12-01T00:00:00.000Z',
  limitEur: 5,
  limitUsd: 6,
  limitReached: true,
  byFeature: {},
  expensiveThresholdUsd: 0,
  expensiveThresholdEur: 0,
  pricingVersion: '2026-12-04',
  fx: { usdPerEur: 1.2, source: 'manual', date: '2026-12-05T08:00:00.000Z' },
  estimatedBalanceUsd: -0.5,
  estimatedBalanceEur: -0.4167
}

/** Sin conexión nunca: el tipo por defecto, sin fecha. */
const SPEND_DEFAULT_FX: AiSpend = {
  ...SPEND_BASIC,
  monthUsd: 0,
  monthEur: 0,
  byFeature: {},
  fx: { usdPerEur: 1.08, source: 'default', date: null }
}

const SPEND_INVALID: unknown[] = [
  undefined,
  null,
  {},
  { ...SPEND_BASIC, monthUsd: -1 },
  { ...SPEND_BASIC, monthEur: Number.NaN },
  { ...SPEND_BASIC, limitEur: 0 },
  { ...SPEND_BASIC, limitReached: undefined },
  { ...SPEND_BASIC, monthStart: '1/12/2026' },
  { ...SPEND_BASIC, byFeature: { 'song.lyrics': 1 } },
  { ...SPEND_BASIC, byFeature: { 'song.chords': -1 } },
  { ...SPEND_BASIC, fx: { usdPerEur: 1.08, source: 'BCE', date: null } },
  { ...SPEND_BASIC, fx: { usdPerEur: 10, source: 'ECB', date: '2026-12-04' } },
  { ...SPEND_BASIC, fx: { usdPerEur: 1.08, source: 'default', date: '2026-12-04' } },
  { ...SPEND_BASIC, fx: { usdPerEur: 1.08, source: 'ECB', date: '04/12/2026' } },
  { ...SPEND_BASIC, pricingVersion: '' },
  { ...SPEND_BASIC, expensiveThresholdEur: undefined },
  { ...SPEND_BASIC, expensiveThresholdUsd: -0.05 },
  { ...SPEND_BASIC, estimatedBalanceUsd: undefined }
]

const SPEND_SETTINGS_DEFAULT: AiSpendSettings = {
  monthlyLimitEur: null,
  warnExpensive: true,
  expensiveThresholdUsd: 0.05,
  creditLoadedUsd: null,
  creditLoadedAt: null,
  manualUsdPerEur: null,
  manualSetAt: null
}

const SPEND_SETTINGS_FULL: AiSpendSettings = {
  monthlyLimitEur: 5,
  warnExpensive: false,
  expensiveThresholdUsd: 0.1,
  creditLoadedUsd: 10,
  creditLoadedAt: '2026-12-07T10:00:00.000Z',
  manualUsdPerEur: 1.1,
  manualSetAt: '2026-12-07T10:00:00.000Z'
}

const SPEND_SETTINGS_INVALID: unknown[] = [
  undefined,
  {},
  { ...SPEND_SETTINGS_DEFAULT, monthlyLimitEur: 0 },
  { ...SPEND_SETTINGS_DEFAULT, warnExpensive: 'true' },
  { ...SPEND_SETTINGS_DEFAULT, expensiveThresholdUsd: -0.01 },
  { ...SPEND_SETTINGS_DEFAULT, manualUsdPerEur: 108 },
  { ...SPEND_SETTINGS_FULL, creditLoadedAt: '7/12/2026' }
]

const ESTIMATE_EXPENSIVE: AiCostEstimate = {
  typicalUsd: 0.12,
  typicalEur: 0.111,
  worstCaseUsd: 0.3,
  worstCaseEur: 0.278,
  expensive: true,
  calibrated: false,
  warnExpensive: true
}

const PERIODIC_BACKUP: BackupEntry = {
  id: 'periodic/sona-20261207-091500-v0.4.0-0003_x.db',
  kind: 'periodic',
  createdAt: '2026-12-07T09:15:00.000Z',
  appVersion: '0.4.0',
  schemaTag: '0003_x',
  sizeBytes: 1_048_576,
  restorable: true
}

const PREVIOUS_BACKUP_NEWER: BackupEntry = {
  id: 'previous/sona-20261101-080000-v0.9.0-0009_future-2.db',
  kind: 'previous',
  createdAt: '2026-11-01T08:00:00.000Z',
  appVersion: '0.9.0',
  schemaTag: '0009_future',
  sizeBytes: 0,
  restorable: false
}

const fixtures: { [C in IpcChannel]: ChannelFixtures<C> } = {
  'app:getVersion': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'x', 1],
    validOutputs: ['0.1.0', '1.2.3-beta.1'],
    invalidOutputs: [undefined, null, 1, { version: '0.1.0' }]
  },
  'i18n:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'es', 1],
    validOutputs: [
      {
        localePreference: 'system',
        effectiveLocale: 'es',
        systemLanguages: ['es-ES', 'en-GB', 'de-DE'],
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      {
        localePreference: 'en-GB',
        effectiveLocale: 'en-GB',
        systemLanguages: [],
        noteNaming: 'letters',
        chordNaming: 'latin'
      }
    ],
    invalidOutputs: [
      undefined,
      'es',
      // El idioma efectivo nunca es 'system'.
      {
        localePreference: 'system',
        effectiveLocale: 'system',
        systemLanguages: [],
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      // Falta systemLanguages.
      {
        localePreference: 'es',
        effectiveLocale: 'es',
        noteNaming: 'solfege',
        chordNaming: 'american'
      },
      {
        localePreference: 'en',
        effectiveLocale: 'en-GB',
        systemLanguages: [],
        noteNaming: 'solfege',
        chordNaming: 'american'
      }
    ]
  },
  'i18n:setSettings': {
    validInputs: [
      {},
      { localePreference: 'system' },
      { localePreference: 'en-GB' },
      { noteNaming: 'letters' },
      { localePreference: 'es', noteNaming: 'solfege', chordNaming: 'latin' }
    ],
    invalidInputs: [
      undefined,
      null,
      'en-GB',
      { localePreference: 'en' },
      { localePreference: 'en-US' },
      { localePreference: 'de' },
      { noteNaming: 'german' },
      { chordNaming: 'roman' },
      // Solo main decide el idioma efectivo: el renderer no puede fijarlo.
      { effectiveLocale: 'es' },
      { systemLanguages: ['es-ES'] }
    ],
    validOutputs: [
      {
        localePreference: 'es',
        effectiveLocale: 'es',
        systemLanguages: ['en-US'],
        noteNaming: 'solfege',
        chordNaming: 'american'
      }
    ],
    invalidOutputs: [undefined, {}, { localePreference: 'es' }]
  },
  'appearance:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'dark', 1],
    validOutputs: [DEFAULT_APPEARANCE_EXAMPLE, HIGH_CONTRAST_EXAMPLE],
    invalidOutputs: [
      undefined,
      'dark',
      {},
      { ...DEFAULT_APPEARANCE_EXAMPLE, textSize: 150 },
      { ...DEFAULT_APPEARANCE_EXAMPLE, textSize: '110' },
      { ...DEFAULT_APPEARANCE_EXAMPLE, theme: 'auto' },
      { ...DEFAULT_APPEARANCE_EXAMPLE, font: 'opendyslexic' }
    ]
  },
  'appearance:setSettings': {
    validInputs: [
      {},
      { theme: 'dark' },
      { contrast: 'high', motion: 'reduce' },
      { textSpacing: 'wide' },
      { textSize: '200', textWeight: 'bold', font: 'lexend', controlSize: 'large' },
      DEFAULT_APPEARANCE_EXAMPLE
    ],
    invalidInputs: [
      undefined,
      null,
      'dark',
      { theme: 'Dark' },
      { textSize: 150 },
      { textSize: '90' },
      { textWeight: 'light' },
      { font: 'opendyslexic' },
      { controlSize: 'huge' },
      { motion: 'off' },
      { textSpacing: 'extra' },
      { textSpacing: 1.5 },
      { contrast: 'more' },
      { theme: 'dark', extra: true }
    ],
    validOutputs: [HIGH_CONTRAST_EXAMPLE],
    invalidOutputs: [undefined, {}, { theme: 'dark' }]
  },
  'ai:getKeyStatus': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { name: 'anthropicApiKey' }, 1],
    validOutputs: [
      { configured: false, source: null },
      { configured: true, source: 'stored' },
      { configured: true, source: 'environment' }
    ],
    invalidOutputs: AI_KEY_STATUS_INVALID
  },
  'ai:setKey': {
    validInputs: [
      { apiKey: TEST_API_KEY },
      // Los espacios al principio y al final se admiten: main los quita al guardar.
      { apiKey: `  ${TEST_API_KEY}  ` },
      { apiKey: 'x'.repeat(1024) }
    ],
    invalidInputs: [
      undefined,
      null,
      TEST_API_KEY,
      {},
      { apiKey: '' },
      { apiKey: '   ' },
      { apiKey: 'x'.repeat(1025) },
      { apiKey: 'sk-ant\n-123' },
      { apiKey: 'sk-ant\u0000123' },
      { apiKey: 42 },
      { apiKey: null },
      // Solo la de Claude: no se pueden guardar otros secretos por este canal.
      { apiKey: TEST_API_KEY, name: 'getSongBpmApiKey' }
    ],
    validOutputs: [{ configured: true, source: 'stored' }],
    invalidOutputs: AI_KEY_STATUS_INVALID
  },
  'ai:deleteKey': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { name: 'anthropicApiKey' }],
    validOutputs: [
      { configured: false, source: null },
      { configured: true, source: 'environment' }
    ],
    invalidOutputs: AI_KEY_STATUS_INVALID
  },
  'ai:testKey': {
    validInputs: [{}, { apiKey: TEST_API_KEY }, { apiKey: ` ${TEST_API_KEY} ` }],
    invalidInputs: [
      undefined,
      null,
      TEST_API_KEY,
      { apiKey: '' },
      { apiKey: ' ' },
      { apiKey: 'a\tb' },
      { apiKey: 'x'.repeat(1025) },
      { apiKey: TEST_API_KEY, save: true }
    ],
    validOutputs: [null],
    invalidOutputs: [undefined, {}, true, { ok: true }, { apiKey: TEST_API_KEY }]
  },
  'ai:getSpend': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { month: '2026-12' }],
    validOutputs: [SPEND_BASIC, SPEND_LIMIT_REACHED, SPEND_DEFAULT_FX],
    invalidOutputs: SPEND_INVALID
  },
  'ai:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'ai'],
    validOutputs: [SPEND_SETTINGS_DEFAULT, SPEND_SETTINGS_FULL],
    invalidOutputs: SPEND_SETTINGS_INVALID
  },
  'ai:setSettings': {
    validInputs: [
      {},
      // CA2: fijar y quitar el límite.
      { monthlyLimitEur: 5 },
      { monthlyLimitEur: null },
      // CA3: desactivar los avisos.
      { warnExpensive: false },
      { expensiveThresholdUsd: 0 },
      { creditLoadedUsd: 10, manualUsdPerEur: 1.1 },
      { creditLoadedUsd: null, manualUsdPerEur: null }
    ],
    invalidInputs: [
      undefined,
      null,
      { monthlyLimitEur: 0 },
      { monthlyLimitEur: -1 },
      { monthlyLimitEur: '5' },
      { monthlyLimitEur: Number.POSITIVE_INFINITY },
      { monthlyLimitEur: 100_001 },
      { warnExpensive: 'no' },
      { expensiveThresholdUsd: null },
      { expensiveThresholdUsd: -0.05 },
      { creditLoadedUsd: -10 },
      { manualUsdPerEur: 0.4 },
      { manualUsdPerEur: 3.5 },
      // Las fechas las pone main.
      { creditLoadedAt: '2026-12-07T10:00:00.000Z' },
      { manualSetAt: '2026-12-07T10:00:00.000Z' },
      { monthlyLimitEur: 5, currency: 'EUR' }
    ],
    validOutputs: [SPEND_SETTINGS_FULL],
    invalidOutputs: SPEND_SETTINGS_INVALID
  },
  'ai:estimate': {
    validInputs: [
      { feature: 'song.context' },
      { feature: 'normalize', promptChars: 0 },
      { feature: 'suggestion', promptChars: 12_000, model: 'claude-opus-5-5' }
    ],
    invalidInputs: [
      undefined,
      null,
      {},
      { feature: 'song.lyrics' },
      { feature: 'song.context', promptChars: -1 },
      { feature: 'song.context', promptChars: 1.5 },
      { feature: 'song.context', promptChars: 2_000_001 },
      { feature: 'song.context', model: 'claude-opus-4-1' },
      { feature: 'song.context', model: 'gpt-5' },
      { feature: 'song.context', songId: SONG_ID }
    ],
    validOutputs: [
      ESTIMATE_EXPENSIVE,
      { ...ESTIMATE_EXPENSIVE, typicalUsd: 0, typicalEur: 0, expensive: false, calibrated: true }
    ],
    invalidOutputs: [
      undefined,
      {},
      { ...ESTIMATE_EXPENSIVE, typicalEur: -1 },
      { ...ESTIMATE_EXPENSIVE, warnExpensive: undefined },
      { typicalUsd: 0.12, worstCaseUsd: 0.3, expensive: true }
    ]
  },
  'songs:createCover': {
    validInputs: [
      { title: 'Clair de lune', artist: 'Claude Debussy' },
      { title: '  Bohemian Rhapsody  ', artist: 'Queen' },
      { title: 'x'.repeat(200), artist: 'Ñandú & Café' }
    ],
    invalidInputs: [
      undefined,
      null,
      'Clair de lune',
      {},
      { title: 'Clair de lune' },
      { artist: 'Queen' },
      { title: '', artist: 'Queen' },
      { title: '   ', artist: 'Queen' },
      { title: 'Song', artist: '\t ' },
      { title: 'x'.repeat(201), artist: 'Queen' },
      { title: 'Dos\nlíneas', artist: 'Queen' },
      { title: 42, artist: 'Queen' },
      { title: 'Song', artist: null },
      // Un cover a mano no lleva MBID ni otros campos.
      { title: 'Song', artist: 'Queen', mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69' },
      { title: 'Song', artist: 'Queen', kind: 'cover' }
    ],
    validOutputs: [COVER_SUMMARY],
    invalidOutputs: [
      undefined,
      {},
      { ...COVER_SUMMARY, id: 'no-es-un-uuid' },
      { ...COVER_SUMMARY, kind: 'arrangement' },
      { ...COVER_SUMMARY, title: '' },
      { ...COVER_SUMMARY, createdAt: '7/12/2026' }
    ]
  },
  'songs:createOriginal': {
    validInputs: [
      ORIGINAL_INPUT,
      {
        title: 'Vals',
        key: { tonic: 'F#', mode: 'minor' },
        timeSignature: { beats: 3, beatType: 4 },
        tempo: { bpm: 152.5 }
      },
      {
        title: 'Límites',
        key: { tonic: 'Cb', mode: 'major' },
        timeSignature: { beats: 12, beatType: 8 },
        tempo: { bpm: 20 }
      },
      {
        title: 'Límites',
        key: { tonic: 'A#', mode: 'minor' },
        timeSignature: { beats: 32, beatType: 16 },
        tempo: { bpm: 400 }
      }
    ],
    invalidInputs: [
      undefined,
      {},
      { ...ORIGINAL_INPUT, title: ' ' },
      { title: 'Sin tonalidad', timeSignature: { beats: 4, beatType: 4 }, tempo: { bpm: 90 } },
      // Composición: sin artista.
      { ...ORIGINAL_INPUT, artist: 'Yo' },
      // Tónica en solfeo, en minúscula, con glifos o con modo no admitido al crear.
      { ...ORIGINAL_INPUT, key: { tonic: 'Do', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'c', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'E♭', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'H', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'D', mode: 'dorian' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'C', mode: 'major', fifths: 0 } },
      // Tonalidades teóricas (más de 7 alteraciones).
      { ...ORIGINAL_INPUT, key: { tonic: 'G#', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'Fb', mode: 'major' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'Db', mode: 'minor' } },
      { ...ORIGINAL_INPUT, key: { tonic: 'C##', mode: 'major' } },
      { ...ORIGINAL_INPUT, timeSignature: { beats: 0, beatType: 4 } },
      { ...ORIGINAL_INPUT, timeSignature: { beats: 33, beatType: 4 } },
      { ...ORIGINAL_INPUT, timeSignature: { beats: 3.5, beatType: 4 } },
      { ...ORIGINAL_INPUT, timeSignature: { beats: 4, beatType: 3 } },
      { ...ORIGINAL_INPUT, timeSignature: { beats: 4, beatType: '4' } },
      { ...ORIGINAL_INPUT, tempo: { bpm: 19 } },
      { ...ORIGINAL_INPUT, tempo: { bpm: 401 } },
      { ...ORIGINAL_INPUT, tempo: { bpm: Number.NaN } },
      { ...ORIGINAL_INPUT, tempo: { bpm: '90' } },
      { ...ORIGINAL_INPUT, tempo: { bpm: 90, beatUnit: 4 } }
    ],
    validOutputs: [ORIGINAL_SUMMARY],
    invalidOutputs: [
      undefined,
      { ...ORIGINAL_SUMMARY, key: { tonic: 'Mib', mode: 'major' } },
      { ...ORIGINAL_SUMMARY, timeSignature: { beats: 6, beatType: 6 } },
      { ...ORIGINAL_SUMMARY, tempo: { bpm: 0 } },
      { ...ORIGINAL_SUMMARY, artist: '' }
    ]
  },
  'songs:searchRecordings': {
    validInputs: [
      { title: 'Bohemian Rhapsody' },
      { title: '  Bohemian Rhapsody ', artist: 'Queen' },
      { title: 'x'.repeat(200), artist: 'Ñandú & Café' }
    ],
    invalidInputs: [
      undefined,
      null,
      'Bohemian Rhapsody',
      {},
      { artist: 'Queen' },
      { title: '   ' },
      { title: 'x'.repeat(201) },
      { title: 'Dos\nlíneas' },
      // Sin artista se omite la clave: ni vacío ni null.
      { title: 'Song', artist: '' },
      { title: 'Song', artist: null },
      { title: 'Song', limit: 25 }
    ],
    validOutputs: [{ recordings: [] }, { recordings: [RECORDING_NEW, RECORDING_IN_LIBRARY] }],
    invalidOutputs: [
      undefined,
      [],
      [RECORDING_NEW],
      { recordings: [{ ...RECORDING_NEW, mbid: 'no-es-un-mbid' }] },
      { recordings: [{ ...RECORDING_NEW, mbid: MBID.toUpperCase() }] },
      { recordings: [{ ...RECORDING_NEW, artist: '' }] },
      { recordings: [{ ...RECORDING_NEW, album: '' }] },
      { recordings: [{ ...RECORDING_NEW, year: 75 }] },
      { recordings: [{ ...RECORDING_NEW, durationMs: -1 }] },
      { recordings: [{ ...RECORDING_NEW, disambiguation: '' }] },
      { recordings: [{ ...RECORDING_NEW, existingSongId: 'abc' }] },
      { recordings: [{ ...RECORDING_NEW, existingSongId: undefined }] }
    ]
  },
  'songs:createCoverFromRecording': {
    validInputs: [
      RECORDING_INPUT,
      { ...RECORDING_INPUT, album: null, year: null, durationMs: null },
      { ...RECORDING_INPUT, year: 1000, durationMs: 0 },
      { ...RECORDING_INPUT, year: 9999, durationMs: 86_400_000 }
    ],
    invalidInputs: [
      undefined,
      {},
      { title: 'Bohemian Rhapsody', artist: 'Queen' },
      { ...RECORDING_INPUT, mbid: 'no-es-un-mbid' },
      { ...RECORDING_INPUT, mbid: MBID.toUpperCase() },
      { ...RECORDING_INPUT, title: ' ' },
      { ...RECORDING_INPUT, artist: null },
      { ...RECORDING_INPUT, album: '' },
      { ...RECORDING_INPUT, album: 'x'.repeat(201) },
      { ...RECORDING_INPUT, year: 999 },
      { ...RECORDING_INPUT, year: 1975.5 },
      { ...RECORDING_INPUT, year: '1975' },
      { ...RECORDING_INPUT, durationMs: -1 },
      { ...RECORDING_INPUT, durationMs: 86_400_001 },
      // Los opcionales son nullables, no se pueden omitir.
      { mbid: MBID, title: 'Bohemian Rhapsody', artist: 'Queen' },
      // Lo que no se guarda no viaja.
      { ...RECORDING_INPUT, disambiguation: null },
      { ...RECORDING_INPUT, existingSongId: null },
      { ...RECORDING_INPUT, kind: 'cover' }
    ],
    validOutputs: [COVER_SUMMARY],
    invalidOutputs: [undefined, null, { ...COVER_SUMMARY, title: '' }]
  },
  'songs:list': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { sort: 'title' }, 'all', 1],
    validOutputs: [
      { songs: [] },
      { songs: [LIBRARY_SONG_WITH_ARRANGEMENT, LIBRARY_SONG_ONLY_SHEET] }
    ],
    invalidOutputs: [
      undefined,
      [],
      [LIBRARY_SONG_ONLY_SHEET],
      { songs: [{ ...LIBRARY_SONG_ONLY_SHEET, lastEditedAt: '7/12/2026' }] },
      { songs: [{ ...LIBRARY_SONG_ONLY_SHEET, arrangementCount: -1 }] },
      // El número de arreglos debe coincidir con la lista.
      { songs: [{ ...LIBRARY_SONG_ONLY_SHEET, arrangementCount: 1 }] },
      { songs: [{ ...LIBRARY_SONG_ONLY_SHEET, arrangements: undefined }] },
      {
        songs: [
          {
            ...LIBRARY_SONG_WITH_ARRANGEMENT,
            arrangements: [{ ...LIBRARY_SONG_WITH_ARRANGEMENT.arrangements[0], origin: 'edited' }]
          }
        ]
      },
      {
        songs: [
          {
            ...LIBRARY_SONG_WITH_ARRANGEMENT,
            arrangements: [{ ...LIBRARY_SONG_WITH_ARRANGEMENT.arrangements[0], name: '' }]
          }
        ]
      }
    ]
  },
  'songs:getSheet': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }, SONG_ID, { id: SONG_ID, refresh: true }],
    validOutputs: [SHEET, SHEET_ORIGINAL, SHEET_FETCHING],
    invalidOutputs: SHEET_INVALID
  },
  'songs:fetchSheetFacts': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [
      undefined,
      {},
      { id: 'abc' },
      { id: SONG_ID, refresh: true },
      { songId: SONG_ID }
    ],
    validOutputs: [SHEET, SHEET_ORIGINAL],
    invalidOutputs: SHEET_INVALID
  },
  'songs:selectFieldValue': {
    validInputs: [{ songId: SONG_ID, valueId: VALUE_ID }],
    invalidInputs: [
      undefined,
      {},
      { songId: SONG_ID },
      { valueId: VALUE_ID },
      { songId: 'abc', valueId: VALUE_ID },
      { songId: SONG_ID, valueId: 'abc' },
      { songId: SONG_ID, valueId: VALUE_ID, field: 'key' }
    ],
    validOutputs: [SHEET],
    invalidOutputs: SHEET_INVALID
  },
  'songs:editFieldValue': {
    validInputs: [
      { songId: SONG_ID, field: 'key', value: { tonic: 'Eb', mode: 'major' } },
      { songId: SONG_ID, field: 'key', value: { tonic: 'C#', mode: 'minor' } },
      { songId: SONG_ID, field: 'tempo', value: { bpm: 72 } },
      { songId: SONG_ID, field: 'tempo', value: { bpm: 20 } },
      { songId: SONG_ID, field: 'tempo', value: { bpm: 400 } },
      { songId: SONG_ID, field: 'timeSignature', value: { beats: 6, beatType: 8 } },
      { songId: SONG_ID, field: 'melodyRange', value: { lowest: 57, highest: 76 } },
      { songId: SONG_ID, field: 'melodyRange', value: { lowest: 21, highest: 108 } },
      { songId: SONG_ID, field: 'melodyRange', value: { lowest: 60, highest: 60 } },
      { songId: SONG_ID, field: 'context.about', value: { text: 'Trata de…\n\nOtro párrafo.' } },
      { songId: SONG_ID, field: 'context.about', value: { text: 'x'.repeat(20_000) } },
      { songId: SONG_ID, field: 'context.composition', value: { text: 'La escribió en…' } },
      { songId: SONG_ID, field: 'context.trivia', value: { text: 'Una\nOtra' } },
      {
        songId: SONG_ID,
        field: 'chords',
        value: {
          sections: [
            { type: 'verse', key: null, progression: '| C . G . | % |' },
            { type: 'bridge', key: { tonic: 'D', mode: 'major' }, progression: null }
          ]
        }
      },
      // Letra pegada (SONA-37): texto plano con saltos de línea (CRLF se normaliza) o instrumental.
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: 'La la la' } },
      {
        songId: SONG_ID,
        field: 'lyrics',
        value: { instrumental: false, text: 'Verso 1\r\nVerso 2\n\nEstribillo\r' }
      },
      {
        songId: SONG_ID,
        field: 'lyrics',
        value: { instrumental: false, text: 'x'.repeat(50_000) }
      },
      {
        songId: SONG_ID,
        field: 'lyrics',
        // Los CRLF cuentan como un carácter: 25 000 líneas de 1 letra = 49 999 tras normalizar.
        value: { instrumental: false, text: Array(25_000).fill('x').join('\r\n') }
      },
      // Los tabuladores se cambian por espacios (no se rechazan).
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: 'a\tb\t' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: true } }
    ],
    invalidInputs: [
      undefined,
      {},
      { songId: SONG_ID, field: 'tempo' },
      { field: 'tempo', value: { bpm: 72 } },
      { songId: 'abc', field: 'tempo', value: { bpm: 72 } },
      // Dato desconocido o que aún no se edita aquí.
      { songId: SONG_ID, field: 'mood', value: { bpm: 72 } },
      { songId: SONG_ID, field: 'chords', value: { text: 'C G Am F' } },
      { songId: SONG_ID, field: 'chords', value: { sections: [] } },
      ...[
        { type: 'verse', key: null, progression: '| Lam |' },
        { type: 'verse', key: null, progression: '' },
        { type: 'estrofa', key: null, progression: '| C |' },
        { type: 'verse', key: { tonic: 'G#', mode: 'major' }, progression: '| C |' },
        { type: 'verse', progression: '| C |' },
        // Los pone main.
        { type: 'verse', key: null, progression: '| C |', occurrence: 1 },
        { type: 'verse', key: null, progression: '| C |', confidence: 'high' }
      ].map((section) => ({ songId: SONG_ID, field: 'chords', value: { sections: [section] } })),
      // Letra: falta el discriminante, vacía, demasiado larga, control, claves de más.
      { songId: SONG_ID, field: 'lyrics', value: { text: 'La la la' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: 'false', text: 'La' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: ' \r\n\n ' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: '\t\t\n\t' } },
      {
        songId: SONG_ID,
        field: 'lyrics',
        value: { instrumental: false, text: 'x'.repeat(50_001) }
      },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: 'nulo\u0000' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: false, text: 'esc\u001b[0m' } },
      { songId: SONG_ID, field: 'lyrics', value: { instrumental: true, text: 'La la la' } },
      {
        songId: SONG_ID,
        field: 'lyrics',
        value: { instrumental: false, text: 'La', synced: '[00:01.00] La' }
      },
      {
        songId: SONG_ID,
        field: 'lyrics',
        value: { plain: 'La', synced: null, instrumental: false }
      },
      // Valor que no es del dato.
      { songId: SONG_ID, field: 'tempo', value: { tonic: 'C', mode: 'major' } },
      { songId: SONG_ID, field: 'key', value: { bpm: 72 } },
      { songId: SONG_ID, field: 'context.about', value: { beats: 4, beatType: 4 } },
      // Valores fuera de límites (como al crear).
      { songId: SONG_ID, field: 'tempo', value: { bpm: 19 } },
      { songId: SONG_ID, field: 'tempo', value: { bpm: 401 } },
      { songId: SONG_ID, field: 'tempo', value: { bpm: '72' } },
      { songId: SONG_ID, field: 'key', value: { tonic: 'G#', mode: 'major' } },
      { songId: SONG_ID, field: 'key', value: { tonic: 'D', mode: 'dorian' } },
      { songId: SONG_ID, field: 'key', value: { tonic: 'Mib', mode: 'major' } },
      { songId: SONG_ID, field: 'timeSignature', value: { beats: 4, beatType: 3 } },
      { songId: SONG_ID, field: 'timeSignature', value: { beats: 0, beatType: 4 } },
      ...[
        { lowest: 76, highest: 57 },
        { lowest: 20, highest: 57 },
        { lowest: 57, highest: 109 },
        { lowest: 57.5, highest: 76 },
        { lowest: 'A3', highest: 'E5' },
        { lowest: 57 },
        { lowest: 57, highest: 76, confidence: 'low' }
      ].map((value) => ({ songId: SONG_ID, field: 'melodyRange', value })),
      { songId: SONG_ID, field: 'context.about', value: { text: '   ' } },
      { songId: SONG_ID, field: 'context.about', value: { text: 'x'.repeat(20_001) } },
      { songId: SONG_ID, field: 'context.about', value: { text: 'nulo\u0000' } },
      // Sin claves de más: ni en la entrada ni en el valor (la procedencia la pone main).
      { songId: SONG_ID, field: 'tempo', value: { bpm: 72 }, provenance: 'source' },
      { songId: SONG_ID, field: 'tempo', value: { bpm: 72, verified: true } },
      {
        songId: SONG_ID,
        field: 'context.about',
        value: { text: 'Texto', license: 'CC BY-SA 4.0' }
      }
    ],
    validOutputs: [SHEET, SHEET_ORIGINAL, SHEET_FETCHING],
    invalidOutputs: SHEET_INVALID
  },
  'songs:removeFieldEdit': {
    validInputs: [
      { songId: SONG_ID, field: 'key' },
      { songId: SONG_ID, field: 'lyrics' },
      { songId: SONG_ID, field: 'chords' },
      { songId: SONG_ID, field: 'melodyRange' },
      { songId: SONG_ID, field: 'context.about' },
      { songId: SONG_ID, field: 'context.trivia' }
    ],
    invalidInputs: [
      undefined,
      {},
      { songId: SONG_ID },
      { songId: SONG_ID, field: 'structure' },
      { songId: SONG_ID, field: 'mood' },
      { songId: 'abc', field: 'key' },
      { songId: SONG_ID, field: 'key', valueId: VALUE_ID }
    ],
    validOutputs: [SHEET],
    invalidOutputs: SHEET_INVALID
  },
  'songs:setFieldValueVerified': {
    validInputs: [
      { songId: SONG_ID, valueId: VALUE_ID, verified: true },
      { songId: SONG_ID, valueId: VALUE_ID, verified: false }
    ],
    invalidInputs: [
      undefined,
      {},
      { songId: SONG_ID, valueId: VALUE_ID },
      { songId: SONG_ID, valueId: VALUE_ID, verified: 'true' },
      { songId: SONG_ID, valueId: VALUE_ID, verified: 1 },
      { songId: SONG_ID, valueId: 'abc', verified: true },
      { songId: 'abc', valueId: VALUE_ID, verified: true },
      { songId: SONG_ID, valueId: VALUE_ID, verified: true, verifiedAt: '2026-12-10T10:00:00Z' }
    ],
    validOutputs: [SHEET],
    invalidOutputs: SHEET_INVALID
  },
  'songs:updateHeader': {
    validInputs: [
      { id: SONG_ID, title: 'Bohemian Rhapsody', artist: 'Queen', album: null, year: 1975 },
      { id: SONG_ID, title: '  Nana ', artist: null, album: 'Mis canciones', year: null },
      { id: SONG_ID, title: 'x'.repeat(200), artist: 'y'.repeat(200), album: null, year: 9999 }
    ],
    invalidInputs: [
      undefined,
      {},
      { id: SONG_ID, title: 'Song' },
      { id: SONG_ID, title: 'Song', artist: null, album: null },
      { id: 'abc', title: 'Song', artist: null, album: null, year: null },
      { id: SONG_ID, title: '   ', artist: null, album: null, year: null },
      { id: SONG_ID, title: 'x'.repeat(201), artist: null, album: null, year: null },
      { id: SONG_ID, title: 'Dos\nlíneas', artist: null, album: null, year: null },
      { id: SONG_ID, title: 'Song', artist: '', album: null, year: null },
      { id: SONG_ID, title: 'Song', artist: null, album: '', year: null },
      { id: SONG_ID, title: 'Song', artist: null, album: null, year: 75 },
      { id: SONG_ID, title: 'Song', artist: null, album: null, year: 1975.5 },
      // La duración y el MBID no se editan.
      { id: SONG_ID, title: 'Song', artist: null, album: null, year: null, durationMs: 1000 },
      { id: SONG_ID, title: 'Song', artist: null, album: null, year: null, mbid: MBID }
    ],
    validOutputs: [SHEET, SHEET_ORIGINAL],
    invalidOutputs: SHEET_INVALID
  },
  'songs:generateChords': generateWithAi(),
  'songs:generateContext': generateWithAi(),
  'songs:fillWithAi': generateWithAi(),
  'songs:findFactsWithAi': generateWithAi(),
  'songs:delete': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }, { songId: SONG_ID }],
    validOutputs: [null],
    invalidOutputs: [undefined, {}, true]
  },
  'songs:getAiCost': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }, { songId: SONG_ID }],
    validOutputs: [
      { totalUsd: 0, totalEur: 0, calls: 0 },
      { totalUsd: 0.12, totalEur: 0.11, calls: 2 }
    ],
    invalidOutputs: [
      undefined,
      {},
      { totalUsd: 0.1, calls: 1 },
      { totalUsd: -1, totalEur: 0, calls: 0 }
    ]
  },
  'arrangements:create': {
    validInputs: [NEW_ARRANGEMENT, { ...NEW_ARRANGEMENT, tempo: { bpm: 72.5 } }],
    invalidInputs: [
      undefined,
      { ...NEW_ARRANGEMENT, songId: 'abc' },
      { ...NEW_ARRANGEMENT, name: '  ' },
      { ...NEW_ARRANGEMENT, key: { tonic: 'D', mode: 'dorian' } },
      { ...NEW_ARRANGEMENT, tempo: { bpm: 5 } },
      { ...NEW_ARRANGEMENT, origin: 'imported' }
    ],
    validOutputs: [ARRANGEMENT],
    invalidOutputs: [undefined, null, { ...ARRANGEMENT, name: '' }]
  },
  'arrangements:get': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }],
    validOutputs: [OPEN_ARRANGEMENT],
    invalidOutputs: [
      null,
      { ...OPEN_ARRANGEMENT, revision: -1 },
      { ...OPEN_ARRANGEMENT, document: { ...OPEN_ARRANGEMENT.document, measures: [] } }
    ]
  },
  'arrangements:saveDocument': {
    validInputs: [{ id: SONG_ID, document: OPEN_ARRANGEMENT.document, baseRevision: 0 }],
    invalidInputs: [
      undefined,
      { id: SONG_ID, document: OPEN_ARRANGEMENT.document },
      { id: SONG_ID, document: OPEN_ARRANGEMENT.document, baseRevision: -1 },
      { id: SONG_ID, document: { schemaVersion: 1, measures: [], drafts: [] }, baseRevision: 0 }
    ],
    validOutputs: [{ revision: 1 }],
    invalidOutputs: [null, {}, { revision: 0 }]
  },
  'arrangements:rename': namedArrangement(),
  'arrangements:duplicate': namedArrangement(),
  'arrangements:delete': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }, { songId: SONG_ID }],
    validOutputs: [null],
    invalidOutputs: [undefined, {}, true]
  },
  'backups:list': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { kind: 'periodic' }, 'all'],
    validOutputs: [{ backups: [] }, { backups: [PERIODIC_BACKUP, PREVIOUS_BACKUP_NEWER] }],
    invalidOutputs: [
      undefined,
      [],
      [PERIODIC_BACKUP],
      { backups: [{ ...PERIODIC_BACKUP, kind: 'damaged' }] },
      { backups: [{ ...PERIODIC_BACKUP, createdAt: '7/12/2026' }] },
      { backups: [{ ...PERIODIC_BACKUP, sizeBytes: -1 }] },
      { backups: [{ ...PERIODIC_BACKUP, sizeBytes: 1.5 }] },
      { backups: [{ ...PERIODIC_BACKUP, id: '' }] },
      { backups: [{ ...PERIODIC_BACKUP, restorable: undefined }] }
    ]
  },
  'backups:restore': {
    validInputs: [{ id: PERIODIC_BACKUP.id }, { id: 'x' }, { id: 'x'.repeat(200) }],
    invalidInputs: [
      undefined,
      null,
      {},
      PERIODIC_BACKUP.id,
      { id: '' },
      { id: 'x'.repeat(201) },
      { id: 42 },
      // Nunca rutas ni otros campos.
      { id: PERIODIC_BACKUP.id, path: 'C:/Users/x/sona.db' }
    ],
    validOutputs: [{ restarting: true }],
    invalidOutputs: [undefined, null, {}, { restarting: false }, true]
  },
  'backups:openFolder': {
    validInputs: [undefined],
    invalidInputs: [null, {}, { path: 'C:/' }, 'backups'],
    validOutputs: [null],
    invalidOutputs: [undefined, {}, '', 'C:/Users']
  },
  'midi:getPreferredInput': {
    validInputs: [undefined],
    invalidInputs: [null, {}, 'piano', 1],
    validOutputs: [null, PIANO_INPUT, { id: 'input-1', name: '' }],
    invalidOutputs: [
      undefined,
      {},
      'Roland',
      { id: '', name: 'Roland' },
      { id: 'input-1' },
      { id: 'input-1', name: null },
      { id: 'x'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1), name: 'Roland' }
    ]
  },
  'midi:setPreferredInput': {
    validInputs: [
      { input: PIANO_INPUT },
      { input: { id: 'input-1', name: '' } },
      { input: { id: 'x'.repeat(MIDI_PORT_FIELD_MAX_LENGTH), name: 'y'.repeat(256) } },
      { input: null }
    ],
    invalidInputs: [
      undefined,
      null,
      {},
      PIANO_INPUT,
      { input: undefined },
      { input: { id: '', name: 'Roland' } },
      { input: { id: 'input-1' } },
      { input: { id: 'input-1', name: null } },
      { input: { id: 1, name: 'Roland' } },
      { input: { id: 'x'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1), name: 'Roland' } },
      { input: { id: 'input-1', name: 'y'.repeat(MIDI_PORT_FIELD_MAX_LENGTH + 1) } },
      { input: { ...PIANO_INPUT, manufacturer: 'Roland' } },
      { input: PIANO_INPUT, extra: true }
    ],
    validOutputs: [null, PIANO_INPUT],
    invalidOutputs: [undefined, {}, { id: '', name: 'Roland' }, { input: PIANO_INPUT }]
  },
  'workspace:getSettings': {
    validInputs: [undefined],
    invalidInputs: [null, {}],
    validOutputs: [
      { waterfallMode: 'simple', noteSound: true },
      { waterfallMode: 'magic', noteSound: false },
      { waterfallMode: 'none', noteSound: true }
    ],
    invalidOutputs: [
      undefined,
      null,
      {},
      { waterfallMode: 'simple' },
      { waterfallMode: 'otra', noteSound: true }
    ]
  },
  'workspace:setSettings': {
    validInputs: [{}, { waterfallMode: 'none' }, { noteSound: false }],
    invalidInputs: [
      undefined,
      null,
      { waterfallMode: 'otra' },
      { noteSound: 'false' },
      { mode: 'none' }
    ],
    validOutputs: [{ waterfallMode: 'none', noteSound: false }],
    invalidOutputs: [undefined, {}, { waterfallMode: null }]
  }
}

/** Ejemplos de eventos válidos e inválidos (ADR 0008 D8). */
const eventFixtures: { [E in IpcEvent]: { valid: IpcEventPayload<E>[]; invalid: unknown[] } } = {
  'appearance:settingsChanged': {
    valid: [DEFAULT_APPEARANCE_EXAMPLE, HIGH_CONTRAST_EXAMPLE],
    invalid: [
      undefined,
      {},
      { theme: 'dark' },
      { ...HIGH_CONTRAST_EXAMPLE, motion: 'none' },
      { ...HIGH_CONTRAST_EXAMPLE, textSpacing: 'narrow' }
    ]
  },
  'ai:spendChanged': {
    valid: [SPEND_BASIC, SPEND_LIMIT_REACHED],
    invalid: SPEND_INVALID
  },
  'songs:sheetChanged': {
    valid: [SHEET, SHEET_ORIGINAL, SHEET_FETCHING],
    invalid: SHEET_INVALID
  }
}

const channels = Object.keys(ipcContract) as IpcChannel[]

describe('contrato IPC', () => {
  it('channels.ts y contract.ts declaran los mismos canales y eventos', () => {
    expect([...channels].sort()).toEqual([...ALL_IPC_CHANNELS].sort())
    expect(Object.keys(ipcEvents).sort()).toEqual([...ALL_IPC_EVENTS].sort())
  })

  it('los códigos de error no se repiten', () => {
    expect(new Set(IPC_ERROR_CODES).size).toBe(IPC_ERROR_CODES.length)
  })

  it.each(channels)('%s declara solo errores de dominio conocidos', (channel) => {
    const errors: readonly string[] = ipcContract[channel].errors
    for (const code of errors) {
      expect(isIpcErrorCode(code)).toBe(true)
      // Los genéricos los añade dispatch: no se declaran.
      expect(['INVALID_INPUT', 'INTERNAL']).not.toContain(code)
    }
  })

  it.each(channels)(
    '%s recibe nada, un objeto estricto o una unión discriminada de objetos estrictos',
    (channel) => {
      const input: z.ZodType = ipcContract[channel].input
      const isStrictObject = (schema: unknown) =>
        schema instanceof z.ZodObject && schema._zod.def.catchall instanceof z.ZodNever
      const isVoid = input instanceof z.ZodVoid
      // Unión discriminada (SONA-36, `songs:editFieldValue`): cada opción es un objeto estricto.
      const isStrictUnion =
        input instanceof z.ZodDiscriminatedUnion &&
        (input._zod.def.options as unknown[]).every(isStrictObject)
      expect(isVoid || isStrictObject(input) || isStrictUnion).toBe(true)
    }
  )

  describe.each(channels)('%s', (channel) => {
    const spec = ipcContract[channel]
    const examples = fixtures[channel]

    it('acepta las entradas válidas, que sobreviven a structuredClone', () => {
      for (const input of examples.validInputs) {
        expect(spec.input.safeParse(input).success).toBe(true)
        expect(structuredClone(input)).toEqual(input)
      }
    })

    it('rechaza las entradas inválidas', () => {
      for (const input of examples.invalidInputs) {
        expect(spec.input.safeParse(input).success).toBe(false)
      }
    })

    it('acepta las salidas válidas, que sobreviven a structuredClone', () => {
      for (const output of examples.validOutputs) {
        expect(spec.output.safeParse(output).success).toBe(true)
        expect(structuredClone(output)).toEqual(output)
      }
    })

    it('rechaza las salidas inválidas', () => {
      for (const output of examples.invalidOutputs) {
        expect(spec.output.safeParse(output).success).toBe(false)
      }
    })
  })

  describe.each(Object.keys(ipcEvents) as IpcEvent[])('evento %s', (event) => {
    const spec = ipcEvents[event]
    const examples = eventFixtures[event]

    it('acepta los payloads válidos, que sobreviven a structuredClone', () => {
      for (const payload of examples.valid) {
        expect(spec.payload.safeParse(payload).success).toBe(true)
        expect(structuredClone(payload)).toEqual(payload)
      }
    })

    it('rechaza los payloads inválidos', () => {
      for (const payload of examples.invalid) {
        expect(spec.payload.safeParse(payload).success).toBe(false)
      }
    })
  })
})
