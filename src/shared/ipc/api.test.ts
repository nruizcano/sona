import { describe, expectTypeOf, it } from 'vitest'
import type { ChordsInput } from '../domain/songFacts'
import type { AiResponseFailureReason } from './errors'
import type { IpcChannelResult, SonaApi, SonaApiShape, Unsubscribe } from './api'
import type { AiKeyStatus } from '../ai/apiKey'
import type {
  AiCostEstimate,
  AiFeature,
  AiModelId,
  AiSpend,
  AiSpendSettings,
  AiSpendSettingsPatch
} from '../ai/spend'
import type { BackupEntry, BackupList } from '../backups/schema'
import type { Library } from '../domain/library'
import type {
  CreateCoverFromRecordingInput,
  CreateCoverInput,
  CreateOriginalInput,
  RecordingSearchResults,
  SearchRecordingsInput,
  SongSummary,
  UpdateSongHeaderInput
} from '../domain/song'
import type {
  EditableSheetField,
  EditFieldValueInput,
  SongSheet,
  SourceFetchState
} from '../domain/songSheet'
import type { I18nSettings } from '../i18n/schema'
import type { Appearance, AppearancePatch } from '../ui/appearance'
import type { IpcError } from './errors'
import type { IpcResult } from './result'

// Tests de tipos (ADR 0008 D2): fijan la forma de `window.sona`. Fallan en el
// typecheck (`npm run typecheck:node`), no al ejecutar Vitest.

describe('SonaApi', () => {
  it('app.getVersion() no recibe argumentos y devuelve el sobre', () => {
    expectTypeOf<SonaApi['app']['getVersion']>().parameters.toEqualTypeOf<[]>()
    expectTypeOf<SonaApi['app']['getVersion']>().returns.toEqualTypeOf<
      Promise<IpcResult<string, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    expectTypeOf<IpcChannelResult<'app:getVersion'>>().toEqualTypeOf<
      IpcResult<string, 'INVALID_INPUT' | 'INTERNAL'>
    >()
  })

  it('i18n.getSettings() no recibe argumentos y devuelve los ajustes', () => {
    expectTypeOf<SonaApi['i18n']['getSettings']>().parameters.toEqualTypeOf<[]>()
    expectTypeOf<SonaApi['i18n']['getSettings']>().returns.toEqualTypeOf<
      Promise<IpcResult<I18nSettings, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
  })

  it('i18n.setSettings() recibe solo los campos que cambian (ADR 0012 D4)', () => {
    type Input = Parameters<SonaApi['i18n']['setSettings']>[0]
    expectTypeOf<Input>().toEqualTypeOf<{
      localePreference?: 'system' | 'es' | 'en-GB' | undefined
      noteNaming?: 'solfege' | 'letters' | undefined
      chordNaming?: 'american' | 'latin' | undefined
    }>()
    expectTypeOf<SonaApi['i18n']['setSettings']>().returns.toEqualTypeOf<
      Promise<IpcResult<I18nSettings, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    expectTypeOf<I18nSettings>().toEqualTypeOf<{
      localePreference: 'system' | 'es' | 'en-GB'
      effectiveLocale: 'es' | 'en-GB'
      systemLanguages: string[]
      noteNaming: 'solfege' | 'letters'
      chordNaming: 'american' | 'latin'
    }>()
  })

  it('solo tiene los dominios del contrato', () => {
    expectTypeOf<keyof SonaApi>().toEqualTypeOf<
      | 'app'
      | 'i18n'
      | 'appearance'
      | 'ai'
      | 'arrangements'
      | 'songs'
      | 'backups'
      | 'midi'
      | 'workspace'
    >()
    expectTypeOf<keyof SonaApi['app']>().toEqualTypeOf<'getVersion'>()
    expectTypeOf<keyof SonaApi['i18n']>().toEqualTypeOf<'getSettings' | 'setSettings'>()
    expectTypeOf<keyof SonaApi['appearance']>().toEqualTypeOf<
      'getSettings' | 'setSettings' | 'onSettingsChanged'
    >()
    expectTypeOf<keyof SonaApi['ai']>().toEqualTypeOf<
      | 'getKeyStatus'
      | 'setKey'
      | 'deleteKey'
      | 'testKey'
      | 'getSpend'
      | 'getSettings'
      | 'setSettings'
      | 'estimate'
      | 'onSpendChanged'
    >()
    expectTypeOf<keyof SonaApi['songs']>().toEqualTypeOf<
      | 'createCover'
      | 'createOriginal'
      | 'list'
      | 'searchRecordings'
      | 'createCoverFromRecording'
      | 'getSheet'
      | 'fetchSheetFacts'
      | 'selectFieldValue'
      | 'editFieldValue'
      | 'removeFieldEdit'
      | 'setFieldValueVerified'
      | 'updateHeader'
      | 'delete'
      | 'generateChords'
      | 'generateContext'
      | 'fillWithAi'
      | 'findFactsWithAi'
      | 'getAiCost'
      | 'onSheetChanged'
    >()
    expectTypeOf<keyof SonaApi['backups']>().toEqualTypeOf<'list' | 'restore' | 'openFolder'>()
    expectTypeOf<keyof SonaApi['midi']>().toEqualTypeOf<'getPreferredInput' | 'setPreferredInput'>()
    expectTypeOf<keyof SonaApi['workspace']>().toEqualTypeOf<'getSettings' | 'setSettings'>()
  })

  it('midi (SONA-48): piano preferido; null = ninguno', () => {
    type Generic = 'INVALID_INPUT' | 'INTERNAL'
    type Piano = { id: string; name: string } | null
    expectTypeOf<SonaApi['midi']['getPreferredInput']>().toEqualTypeOf<
      () => Promise<IpcResult<Piano, Generic>>
    >()
    expectTypeOf<SonaApi['midi']['setPreferredInput']>().toEqualTypeOf<
      (input: { input: { id: string; name: string } | null }) => Promise<IpcResult<Piano, Generic>>
    >()
  })

  it('backups (SONA-41, ADR 0017 D5): sin rutas, con id opaco y errores propios', () => {
    type Generic = 'INVALID_INPUT' | 'INTERNAL'
    expectTypeOf<SonaApi['backups']['list']>().toEqualTypeOf<
      () => Promise<IpcResult<BackupList, 'FILE_ACCESS_DENIED' | Generic>>
    >()
    expectTypeOf<SonaApi['backups']['restore']>().toEqualTypeOf<
      (input: {
        id: string
      }) => Promise<
        IpcResult<
          { restarting: true },
          | 'NOT_FOUND'
          | 'BACKUP_INVALID'
          | 'BACKUP_NEWER_VERSION'
          | 'DISK_FULL'
          | 'FILE_ACCESS_DENIED'
          | 'RESTORE_ALREADY_PENDING'
          | Generic
        >
      >
    >()
    expectTypeOf<SonaApi['backups']['openFolder']>().toEqualTypeOf<
      () => Promise<IpcResult<null, 'OPEN_FOLDER_FAILED' | Generic>>
    >()
    expectTypeOf<BackupEntry>().toEqualTypeOf<{
      id: string
      kind: 'periodic' | 'migration' | 'previous'
      createdAt: string
      appVersion: string
      schemaTag: string
      sizeBytes: number
      restorable: boolean
    }>()
    expectTypeOf<IpcError<'RESTORE_ALREADY_PENDING'>>().toEqualTypeOf<
      { code: 'RESTORE_ALREADY_PENDING'; message: string } & { details?: never }
    >()
    expectTypeOf<IpcError<'DISK_FULL'>>().toEqualTypeOf<
      { code: 'DISK_FULL'; message: string } & { details: { requiredMb: number } }
    >()
  })

  it('ai: clave de Claude (SONA-29). Nunca se devuelve la clave, solo su estado', () => {
    type Generic = 'INVALID_INPUT' | 'INTERNAL'
    type Status = { configured: boolean; source: 'stored' | 'environment' | null }
    expectTypeOf<AiKeyStatus>().toEqualTypeOf<Status>()
    expectTypeOf<SonaApi['ai']['getKeyStatus']>().toEqualTypeOf<
      () => Promise<IpcResult<AiKeyStatus, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['setKey']>().toEqualTypeOf<
      (input: {
        apiKey: string
      }) => Promise<IpcResult<AiKeyStatus, 'ENCRYPTION_UNAVAILABLE' | Generic>>
    >()
    expectTypeOf<SonaApi['ai']['deleteKey']>().toEqualTypeOf<
      () => Promise<IpcResult<AiKeyStatus, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['testKey']>().toEqualTypeOf<
      (input: {
        apiKey?: string | undefined
      }) => Promise<
        IpcResult<
          null,
          | 'NO_API_KEY'
          | 'INVALID_API_KEY'
          | 'CREDIT_EXHAUSTED'
          | 'ENCRYPTION_UNAVAILABLE'
          | 'NETWORK_ERROR'
          | 'SERVICE_UNAVAILABLE'
          | 'RATE_LIMITED'
          | Generic
        >
      >
    >()
  })

  it('ai: gasto de IA (SONA-31). Cantidades en USD y EUR', () => {
    type Generic = 'INVALID_INPUT' | 'INTERNAL'
    expectTypeOf<SonaApi['ai']['getSpend']>().toEqualTypeOf<
      () => Promise<IpcResult<AiSpend, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['getSettings']>().toEqualTypeOf<
      () => Promise<IpcResult<AiSpendSettings, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['setSettings']>().toEqualTypeOf<
      (input: AiSpendSettingsPatch) => Promise<IpcResult<AiSpendSettings, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['estimate']>().toEqualTypeOf<
      (input: {
        feature: AiFeature
        promptChars?: number | undefined
        model?: AiModelId | undefined
      }) => Promise<IpcResult<AiCostEstimate, Generic>>
    >()
    expectTypeOf<SonaApi['ai']['onSpendChanged']>().toEqualTypeOf<
      (listener: (payload: AiSpend) => void) => Unsubscribe
    >()
    expectTypeOf<AiSpendSettingsPatch>().toEqualTypeOf<{
      monthlyLimitEur?: number | null | undefined
      warnExpensive?: boolean | undefined
      expensiveThresholdUsd?: number | undefined
      creditLoadedUsd?: number | null | undefined
      manualUsdPerEur?: number | null | undefined
    }>()
    expectTypeOf<AiSpend['byFeature']>().toEqualTypeOf<Partial<Record<AiFeature, number>>>()
    expectTypeOf<AiSpend['fx']['source']>().toEqualTypeOf<'ECB' | 'manual' | 'default'>()
  })

  it('songs: crear un cover a mano o una composición, que devuelven la ficha mínima (SONA-24)', () => {
    type Created = Promise<IpcResult<SongSummary, 'INVALID_INPUT' | 'INTERNAL'>>
    expectTypeOf<SonaApi['songs']['createCover']>().toEqualTypeOf<
      (input: CreateCoverInput) => Created
    >()
    expectTypeOf<SonaApi['songs']['createOriginal']>().toEqualTypeOf<
      (input: CreateOriginalInput) => Created
    >()
    expectTypeOf<CreateCoverInput>().toEqualTypeOf<{ title: string; artist: string }>()
    expectTypeOf<CreateOriginalInput>().toEqualTypeOf<{
      title: string
      key: { tonic: string; mode: 'major' | 'minor' }
      timeSignature: { beats: number; beatType: 1 | 2 | 4 | 8 | 16 }
      tempo: { bpm: number }
    }>()
    expectTypeOf<SongSummary>().toEqualTypeOf<{
      id: string
      kind: 'cover' | 'original'
      title: string
      artist: string | null
      key: {
        tonic: string
        mode:
          | 'major'
          | 'minor'
          | 'ionian'
          | 'dorian'
          | 'phrygian'
          | 'lydian'
          | 'mixolydian'
          | 'aeolian'
          | 'locrian'
      } | null
      timeSignature: { beats: number; beatType: 1 | 2 | 4 | 8 | 16 } | null
      tempo: { bpm: number } | null
      createdAt: string
      updatedAt: string
    }>()
  })

  it('songs: buscar en MusicBrainz y crear desde la grabación elegida (SONA-28)', () => {
    type Generic = 'INVALID_INPUT' | 'INTERNAL'
    expectTypeOf<SonaApi['songs']['searchRecordings']>().toEqualTypeOf<
      (
        input: SearchRecordingsInput
      ) => Promise<
        IpcResult<
          RecordingSearchResults,
          'NETWORK_ERROR' | 'SERVICE_UNAVAILABLE' | 'RATE_LIMITED' | Generic
        >
      >
    >()
    expectTypeOf<SonaApi['songs']['createCoverFromRecording']>().toEqualTypeOf<
      (
        input: CreateCoverFromRecordingInput
      ) => Promise<IpcResult<SongSummary, 'SONG_ALREADY_EXISTS' | Generic>>
    >()
    expectTypeOf<SearchRecordingsInput>().toEqualTypeOf<{
      title: string
      artist?: string | undefined
    }>()
    expectTypeOf<CreateCoverFromRecordingInput>().toEqualTypeOf<{
      mbid: string
      title: string
      artist: string
      album: string | null
      year: number | null
      durationMs: number | null
    }>()
    expectTypeOf<RecordingSearchResults>().toEqualTypeOf<{
      recordings: {
        mbid: string
        title: string
        artist: string
        album: string | null
        year: number | null
        durationMs: number | null
        disambiguation: string | null
        existingSongId: string | null
      }[]
    }>()
    expectTypeOf<IpcError<'SONG_ALREADY_EXISTS'>['details']>().toEqualTypeOf<{
      songId: string
    }>()
  })

  it('songs: ficha con procedencia, consulta a las fuentes y elección de valores (SONA-35)', () => {
    type Sheet = Promise<IpcResult<SongSheet, 'NOT_FOUND' | 'INVALID_INPUT' | 'INTERNAL'>>
    expectTypeOf<SonaApi['songs']['getSheet']>().toEqualTypeOf<(input: { id: string }) => Sheet>()
    expectTypeOf<SonaApi['songs']['fetchSheetFacts']>().toEqualTypeOf<
      (input: { id: string }) => Sheet
    >()
    expectTypeOf<SonaApi['songs']['selectFieldValue']>().toEqualTypeOf<
      (input: { songId: string; valueId: string }) => Sheet
    >()
    expectTypeOf<SonaApi['songs']['onSheetChanged']>().toEqualTypeOf<
      (listener: (payload: SongSheet) => void) => Unsubscribe
    >()
    expectTypeOf<keyof SongSheet>().toEqualTypeOf<
      'song' | 'fields' | 'arrangements' | 'sourceFetch' | 'aiGenerations'
    >()
    expectTypeOf<keyof SongSheet['fields']>().toEqualTypeOf<
      | 'key'
      | 'tempo'
      | 'timeSignature'
      | 'melodyRange'
      | 'chords'
      | 'lyrics'
      | 'context.about'
      | 'context.composition'
      | 'context.trivia'
    >()
    expectTypeOf<SongSheet['fields']['tempo'][number]['value']>().toEqualTypeOf<{ bpm: number }>()
    expectTypeOf<SongSheet['fields']['key'][number]['provenance']>().toEqualTypeOf<
      | {
          kind: 'source'
          sourceName: 'MusicBrainz' | 'GetSongBPM' | 'LRCLIB' | 'Wikipedia'
          sourceUrl: string | null
        }
      | { kind: 'ai'; model: string }
      | { kind: 'user' }
    >()
    expectTypeOf<SourceFetchState['status']>().toEqualTypeOf<
      'notApplicable' | 'never' | 'fetching' | 'done'
    >()
  })

  it('songs: corregir la ficha (SONA-36)', () => {
    type Sheet = Promise<IpcResult<SongSheet, 'NOT_FOUND' | 'INVALID_INPUT' | 'INTERNAL'>>
    expectTypeOf<SonaApi['songs']['editFieldValue']>().toEqualTypeOf<
      (input: EditFieldValueInput) => Sheet
    >()
    expectTypeOf<SonaApi['songs']['removeFieldEdit']>().toEqualTypeOf<
      (input: { songId: string; field: EditableSheetField }) => Sheet
    >()
    expectTypeOf<SonaApi['songs']['setFieldValueVerified']>().toEqualTypeOf<
      (input: { songId: string; valueId: string; verified: boolean }) => Sheet
    >()
    expectTypeOf<SonaApi['songs']['updateHeader']>().toEqualTypeOf<
      (input: UpdateSongHeaderInput) => Sheet
    >()
    expectTypeOf<EditableSheetField>().toEqualTypeOf<keyof SongSheet['fields']>()
    // Unión discriminada: `field` fija la forma de `value`.
    expectTypeOf<EditFieldValueInput>().toEqualTypeOf<
      | { songId: string; field: 'key'; value: { tonic: string; mode: 'major' | 'minor' } }
      | { songId: string; field: 'tempo'; value: { bpm: number } }
      | {
          songId: string
          field: 'timeSignature'
          value: { beats: number; beatType: 1 | 2 | 4 | 8 | 16 }
        }
      | {
          songId: string
          field: 'lyrics'
          value: { instrumental: false; text: string } | { instrumental: true }
        }
      | { songId: string; field: 'melodyRange'; value: { lowest: number; highest: number } }
      | { songId: string; field: 'chords'; value: ChordsInput }
      | { songId: string; field: 'context.about'; value: { text: string } }
      | { songId: string; field: 'context.composition'; value: { text: string } }
      | { songId: string; field: 'context.trivia'; value: { text: string } }
    >()
    expectTypeOf<EditFieldValueInput['field']>().toEqualTypeOf<EditableSheetField>()
    expectTypeOf<UpdateSongHeaderInput>().toEqualTypeOf<{
      id: string
      title: string
      artist: string | null
      album: string | null
      year: number | null
    }>()
  })

  it('songs: generar con IA y coste de la ficha (SONA-38)', () => {
    type Input = { songId: string; confirmedExpensive?: boolean | undefined }
    type Generate = SonaApi['songs']['generateContext']
    expectTypeOf<Generate>().parameters.toEqualTypeOf<[input: Input]>()
    expectTypeOf<SonaApi['songs']['generateChords']>().toEqualTypeOf<Generate>()
    expectTypeOf<SonaApi['songs']['fillWithAi']>().toEqualTypeOf<Generate>()
    expectTypeOf<SonaApi['songs']['findFactsWithAi']>().toEqualTypeOf<Generate>()
    type Errors = Extract<Awaited<ReturnType<Generate>>, { ok: false }>['error']
    expectTypeOf<Extract<Errors, { code: 'AI_RESPONSE_UNUSABLE' }>['details']>().toEqualTypeOf<{
      reason: AiResponseFailureReason
    }>()
    expectTypeOf<SonaApi['songs']['getAiCost']>().toEqualTypeOf<
      (input: {
        id: string
      }) => Promise<
        IpcResult<
          { totalUsd: number; totalEur: number; calls: number },
          'INVALID_INPUT' | 'INTERNAL'
        >
      >
    >()
  })

  it('songs.list() no recibe argumentos y devuelve la librería (SONA-25)', () => {
    expectTypeOf<SonaApi['songs']['list']>().toEqualTypeOf<
      () => Promise<IpcResult<Library, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    type Key = {
      tonic: string
      mode:
        | 'major'
        | 'minor'
        | 'ionian'
        | 'dorian'
        | 'phrygian'
        | 'lydian'
        | 'mixolydian'
        | 'aeolian'
        | 'locrian'
    } | null
    expectTypeOf<Library>().toEqualTypeOf<{
      songs: {
        id: string
        kind: 'cover' | 'original'
        title: string
        artist: string | null
        key: Key
        arrangementCount: number
        lastEditedAt: string
        arrangements: {
          id: string
          name: string
          origin: 'created' | 'imported'
          key: Key
          updatedAt: string
        }[]
      }[]
    }>()
  })

  it('appearance: leer, cambiar y suscribirse a los cambios (ADR 0014 D6)', () => {
    expectTypeOf<SonaApi['appearance']['getSettings']>().toEqualTypeOf<
      () => Promise<IpcResult<Appearance, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    expectTypeOf<SonaApi['appearance']['setSettings']>().toEqualTypeOf<
      (input: AppearancePatch) => Promise<IpcResult<Appearance, 'INVALID_INPUT' | 'INTERNAL'>>
    >()
    expectTypeOf<SonaApi['appearance']['onSettingsChanged']>().toEqualTypeOf<
      (listener: (payload: Appearance) => void) => Unsubscribe
    >()
    expectTypeOf<Appearance>().toEqualTypeOf<{
      theme: 'system' | 'light' | 'dark'
      contrast: 'system' | 'high' | 'standard'
      textSize: '100' | '125' | '150' | '175' | '200'
      textWeight: 'normal' | 'bold'
      font: 'segoe' | 'atkinson' | 'lexend'
      controlSize: 'compact' | 'normal' | 'large'
      motion: 'system' | 'reduce' | 'normal'
      textSpacing: 'normal' | 'wide'
    }>()
  })
})

describe('SonaApiShape (canales y eventos de ejemplo)', () => {
  type SpendResult = IpcResult<{ usd: number }, 'INTERNAL'>
  type Api = SonaApiShape<
    {
      'ai:getSpend': { input: void; result: SpendResult }
      'songs:get': { input: { id: string }; result: IpcResult<string> }
      'songs:list': { input: { query: string } | undefined; result: IpcResult<string[]> }
    },
    {
      'ai:spendChanged': { payload: { usd: number } }
      'songs:fillProgress': { payload: { completed: number; total: number } }
    }
  >

  it('agrupa por dominio y convierte los eventos en on<Hecho>', () => {
    expectTypeOf<keyof Api>().toEqualTypeOf<'ai' | 'songs'>()
    expectTypeOf<keyof Api['ai']>().toEqualTypeOf<'getSpend' | 'onSpendChanged'>()
    expectTypeOf<keyof Api['songs']>().toEqualTypeOf<'get' | 'list' | 'onFillProgress'>()
  })

  it('tipa la entrada de cada método', () => {
    expectTypeOf<Api['ai']['getSpend']>().toEqualTypeOf<() => Promise<SpendResult>>()
    expectTypeOf<Api['songs']['get']>().parameters.toEqualTypeOf<[input: { id: string }]>()
    expectTypeOf<Api['songs']['list']>().parameters.toEqualTypeOf<[input?: { query: string }]>()
  })

  it('un evento entrega solo el payload y devuelve la baja', () => {
    expectTypeOf<Api['ai']['onSpendChanged']>().toEqualTypeOf<
      (listener: (payload: { usd: number }) => void) => Unsubscribe
    >()
  })
})

describe('IpcError', () => {
  it('exige details en los códigos que los tienen y los prohíbe en el resto', () => {
    expectTypeOf<IpcError<'CONFLICT'>>().toEqualTypeOf<
      { code: 'CONFLICT'; message: string } & { details: { currentRevision: number } }
    >()
    expectTypeOf<IpcError<'NOT_FOUND'>['details']>().toEqualTypeOf<undefined>()
  })
})
