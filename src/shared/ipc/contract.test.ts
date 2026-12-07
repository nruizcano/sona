import * as z from 'zod'
import { describe, expect, it } from 'vitest'
import type { LibrarySong } from '../domain/library'
import type { CreateOriginalInput, SongSummary } from '../domain/song'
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
  motion: 'system'
}

const HIGH_CONTRAST_EXAMPLE: Appearance = {
  theme: 'dark',
  contrast: 'high',
  textSize: '175',
  textWeight: 'bold',
  font: 'atkinson',
  controlSize: 'large',
  motion: 'reduce'
}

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
  'songs:get': {
    validInputs: [{ id: SONG_ID }],
    invalidInputs: [undefined, {}, { id: 'abc' }, { id: 1 }, SONG_ID, { id: SONG_ID, extra: 1 }],
    validOutputs: [COVER_SUMMARY, ORIGINAL_SUMMARY],
    invalidOutputs: [undefined, null, { id: SONG_ID }]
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
  }
}

/** Ejemplos de eventos válidos e inválidos (ADR 0008 D8). */
const eventFixtures: { [E in IpcEvent]: { valid: IpcEventPayload<E>[]; invalid: unknown[] } } = {
  'appearance:settingsChanged': {
    valid: [DEFAULT_APPEARANCE_EXAMPLE, HIGH_CONTRAST_EXAMPLE],
    invalid: [undefined, {}, { theme: 'dark' }, { ...HIGH_CONTRAST_EXAMPLE, motion: 'none' }]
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

  it.each(channels)('%s recibe nada o un objeto estricto', (channel) => {
    const input: z.ZodType = ipcContract[channel].input
    const isVoid = input instanceof z.ZodVoid
    const isStrictObject =
      input instanceof z.ZodObject && input._zod.def.catchall instanceof z.ZodNever
    expect(isVoid || isStrictObject).toBe(true)
  })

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
