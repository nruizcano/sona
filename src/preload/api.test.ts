import { describe, expect, it, vi, type Mock } from 'vitest'
import { ALL_IPC_CHANNELS, ALL_IPC_EVENTS, eventListenerName } from '@shared/ipc/channels'
import { buildApi, createSonaApi, type IpcTransport } from './api'

function fakeTransport(): { invoke: Mock<IpcTransport['invoke']>; on: Mock<IpcTransport['on']> } {
  return {
    invoke: vi.fn<IpcTransport['invoke']>(() => Promise.resolve({ ok: true, value: 'v' })),
    on: vi.fn<IpcTransport['on']>(() => () => undefined)
  }
}

describe('createSonaApi', () => {
  it('tiene un método por cada canal y un on<Hecho> por cada evento del contrato', () => {
    const api = createSonaApi(fakeTransport()) as unknown as Record<string, Record<string, unknown>>
    const methods = Object.entries(api).flatMap(([domain, members]) =>
      Object.keys(members).map((member) => `${domain}:${member}`)
    )
    const subscribers = ALL_IPC_EVENTS.map((event) => {
      const [domain = '', fact = ''] = event.split(':')
      return `${domain}:${eventListenerName(fact)}`
    })
    expect(methods.sort()).toEqual([...ALL_IPC_CHANNELS, ...subscribers].sort())
  })

  it('appearance: getSettings, setSettings y onSettingsChanged (ADR 0014 D6)', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.appearance.getSettings()
    await api.appearance.setSettings({ theme: 'dark', textSize: '150' })
    expect(transport.invoke.mock.calls).toEqual([
      ['appearance:getSettings'],
      ['appearance:setSettings', { theme: 'dark', textSize: '150' }]
    ])
    const unsubscribe = api.appearance.onSettingsChanged(() => undefined)
    expect(transport.on).toHaveBeenCalledWith('appearance:settingsChanged', expect.any(Function))
    expect(typeof unsubscribe).toBe('function')
  })

  it('app.getVersion() llama a su canal sin argumento y devuelve el sobre tal cual', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await expect(api.app.getVersion()).resolves.toEqual({ ok: true, value: 'v' })
    expect(transport.invoke).toHaveBeenCalledWith('app:getVersion')
    expect(transport.invoke.mock.calls[0]).toHaveLength(1)
  })

  it('i18n.getSettings() y i18n.setSettings(patch) llaman a sus canales (ADR 0012 D4)', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.i18n.getSettings()
    await api.i18n.setSettings({ localePreference: 'en-GB' })
    expect(transport.invoke.mock.calls).toEqual([
      ['i18n:getSettings'],
      ['i18n:setSettings', { localePreference: 'en-GB' }]
    ])
  })
})

describe('createSonaApi: songs (SONA-24)', () => {
  it('createCover y createOriginal envían la entrada como único argumento', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const original = {
      title: 'Vals',
      key: { tonic: 'C', mode: 'major' },
      timeSignature: { beats: 3, beatType: 4 },
      tempo: { bpm: 90 }
    } as const
    await api.songs.createCover({ title: 'Song', artist: 'Band' })
    await api.songs.createOriginal(original)
    expect(transport.invoke.mock.calls).toEqual([
      ['songs:createCover', { title: 'Song', artist: 'Band' }],
      ['songs:createOriginal', original]
    ])
    // `songs:get` se quitó en SONA-36: la ficha se lee con `getSheet`.
    expect(api.songs).not.toHaveProperty('get')
  })

  it('searchRecordings y createCoverFromRecording (SONA-28) envían la entrada tal cual', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const recording = {
      mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69',
      title: 'Bohemian Rhapsody',
      artist: 'Queen',
      album: null,
      year: 1975,
      durationMs: null
    }
    await api.songs.searchRecordings({ title: 'Bohemian Rhapsody' })
    await api.songs.searchRecordings({ title: 'Bohemian Rhapsody', artist: 'Queen' })
    await api.songs.createCoverFromRecording(recording)
    expect(transport.invoke.mock.calls).toEqual([
      ['songs:searchRecordings', { title: 'Bohemian Rhapsody' }],
      ['songs:searchRecordings', { title: 'Bohemian Rhapsody', artist: 'Queen' }],
      ['songs:createCoverFromRecording', recording]
    ])
  })

  it('getSheet, fetchSheetFacts y selectFieldValue (SONA-35) envían la entrada tal cual', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const id = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
    const valueId = '5f0c2d1e-8a7b-4c3d-9e1f-2a3b4c5d6e7f'
    await api.songs.getSheet({ id })
    await api.songs.fetchSheetFacts({ id })
    await api.songs.selectFieldValue({ songId: id, valueId })
    expect(transport.invoke.mock.calls).toEqual([
      ['songs:getSheet', { id }],
      ['songs:fetchSheetFacts', { id }],
      ['songs:selectFieldValue', { songId: id, valueId }]
    ])
  })

  it('editFieldValue, removeFieldEdit, setFieldValueVerified y updateHeader (SONA-36) envían la entrada tal cual', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const songId = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
    const valueId = '5f0c2d1e-8a7b-4c3d-9e1f-2a3b4c5d6e7f'
    const header = { id: songId, title: 'Song', artist: 'Band', album: null, year: 1975 }
    await api.songs.editFieldValue({ songId, field: 'tempo', value: { bpm: 72 } })
    await api.songs.removeFieldEdit({ songId, field: 'tempo' })
    await api.songs.setFieldValueVerified({ songId, valueId, verified: true })
    await api.songs.updateHeader(header)
    expect(transport.invoke.mock.calls).toEqual([
      ['songs:editFieldValue', { songId, field: 'tempo', value: { bpm: 72 } }],
      ['songs:removeFieldEdit', { songId, field: 'tempo' }],
      ['songs:setFieldValueVerified', { songId, valueId, verified: true }],
      ['songs:updateHeader', header]
    ])
  })

  it('delete (SONA-50) envía el id', async () => {
    const transport = fakeTransport()
    const id = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
    await createSonaApi(transport).songs.delete({ id })
    expect(transport.invoke.mock.calls).toEqual([['songs:delete', { id }]])
  })

  it('editFieldValue y removeFieldEdit de la letra (SONA-37) envían la entrada tal cual (main normaliza)', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const songId = '0b6f8a52-3c1d-4e2f-9a7b-5c4d3e2f1a0b'
    const pasted = { instrumental: false, text: 'Verso 1\r\nVerso 2' } as const
    await api.songs.editFieldValue({ songId, field: 'lyrics', value: pasted })
    await api.songs.editFieldValue({ songId, field: 'lyrics', value: { instrumental: true } })
    await api.songs.removeFieldEdit({ songId, field: 'lyrics' })
    expect(transport.invoke.mock.calls).toEqual([
      ['songs:editFieldValue', { songId, field: 'lyrics', value: pasted }],
      ['songs:editFieldValue', { songId, field: 'lyrics', value: { instrumental: true } }],
      ['songs:removeFieldEdit', { songId, field: 'lyrics' }]
    ])
  })

  it('onSheetChanged (SONA-35) se suscribe a songs:sheetChanged', () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const unsubscribe = api.songs.onSheetChanged(() => undefined)
    expect(transport.on).toHaveBeenCalledWith('songs:sheetChanged', expect.any(Function))
    expect(typeof unsubscribe).toBe('function')
  })

  it('list (SONA-25) se llama sin argumento', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.songs.list()
    expect(transport.invoke.mock.calls).toEqual([['songs:list']])
  })
})

describe('createSonaApi: backups (SONA-41)', () => {
  it('list y openFolder sin argumento; restore con { id }', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.backups.list()
    await api.backups.restore({ id: 'periodic/sona-20261207-091500-v0.4.0-0000_init.db' })
    await api.backups.openFolder()
    expect(transport.invoke.mock.calls).toEqual([
      ['backups:list'],
      ['backups:restore', { id: 'periodic/sona-20261207-091500-v0.4.0-0000_init.db' }],
      ['backups:openFolder']
    ])
  })
})

describe('createSonaApi: midi (SONA-48)', () => {
  it('getPreferredInput sin argumento; setPreferredInput con { input }', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    const piano = { id: 'input-0-1234567890', name: 'Roland Digital Piano' }
    await api.midi.getPreferredInput()
    await api.midi.setPreferredInput({ input: piano })
    await api.midi.setPreferredInput({ input: null })
    expect(transport.invoke.mock.calls).toEqual([
      ['midi:getPreferredInput'],
      ['midi:setPreferredInput', { input: piano }],
      ['midi:setPreferredInput', { input: null }]
    ])
  })
})

describe('createSonaApi: ai (SONA-29)', () => {
  it('getKeyStatus y deleteKey sin argumento; setKey y testKey con su objeto', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.ai.getKeyStatus()
    await api.ai.setKey({ apiKey: 'sk-ant-test' })
    await api.ai.testKey({})
    await api.ai.testKey({ apiKey: 'sk-ant-test' })
    await api.ai.deleteKey()
    expect(transport.invoke.mock.calls).toEqual([
      ['ai:getKeyStatus'],
      ['ai:setKey', { apiKey: 'sk-ant-test' }],
      ['ai:testKey', {}],
      ['ai:testKey', { apiKey: 'sk-ant-test' }],
      ['ai:deleteKey']
    ])
  })
})

describe('createSonaApi: gasto de IA (SONA-31)', () => {
  it('getSpend y getSettings sin argumento; setSettings y estimate con su objeto', async () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    await api.ai.getSpend()
    await api.ai.getSettings()
    await api.ai.setSettings({ monthlyLimitEur: null, warnExpensive: false })
    await api.ai.estimate({ feature: 'song.context' })
    expect(transport.invoke.mock.calls).toEqual([
      ['ai:getSpend'],
      ['ai:getSettings'],
      ['ai:setSettings', { monthlyLimitEur: null, warnExpensive: false }],
      ['ai:estimate', { feature: 'song.context' }]
    ])
  })

  it('onSpendChanged se suscribe a ai:spendChanged', () => {
    const transport = fakeTransport()
    const api = createSonaApi(transport)
    api.ai.onSpendChanged(() => undefined)
    expect(transport.on).toHaveBeenCalledWith('ai:spendChanged', expect.any(Function))
  })
})

describe('buildApi (canales y eventos de ejemplo)', () => {
  const channels = { songs: { get: 'songs:get', list: 'songs:list' } }
  const events = { ai: { spendChanged: 'ai:spendChanged' } }

  it('envía la entrada como único argumento y omite undefined', async () => {
    const transport = fakeTransport()
    const api = buildApi(channels, events, transport)
    const get = api['songs']?.['get'] as (input?: unknown) => Promise<unknown>
    await get({ id: '1' })
    await get()
    expect(transport.invoke.mock.calls).toEqual([['songs:get', { id: '1' }], ['songs:get']])
  })

  it('on<Hecho> entrega solo el payload y la baja funciona', () => {
    const listeners = new Map<string, (payload: unknown) => void>()
    const unsubscribe = vi.fn()
    const transport: IpcTransport = {
      invoke: vi.fn<IpcTransport['invoke']>(),
      on: (event, listener) => {
        listeners.set(event, listener)
        return () => {
          listeners.delete(event)
          unsubscribe()
        }
      }
    }
    const api = buildApi(channels, events, transport)
    const onSpendChanged = api['ai']?.['onSpendChanged'] as (
      listener: (payload: unknown) => void
    ) => () => void
    const received: unknown[] = []
    const off = onSpendChanged((payload) => received.push(payload))

    listeners.get('ai:spendChanged')?.({ monthUsd: 2 })
    expect(received).toEqual([{ monthUsd: 2 }])

    off()
    expect(unsubscribe).toHaveBeenCalledOnce()
    expect(listeners.has('ai:spendChanged')).toBe(false)
  })

  it('rechaza un listener que no es función', () => {
    const api = buildApi(channels, events, fakeTransport())
    const onSpendChanged = api['ai']?.['onSpendChanged'] as (listener: unknown) => unknown
    expect(() => onSpendChanged('no')).toThrow(TypeError)
  })
})
