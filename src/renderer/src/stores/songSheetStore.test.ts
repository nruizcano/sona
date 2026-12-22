import { describe, expect, it, vi } from 'vitest'
import type { SongSheet } from '@shared/domain/songSheet'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  fetching,
  ORIGINAL_SHEET,
  OTHER_SONG_ID,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith
} from '../test/songSheet'
import { createSongSheetStore, EMPTY_SHEET_ENTRY, songSheetStore } from './songSheetStore'

type Songs = Window['sona']['songs']
type SheetResult = Awaited<ReturnType<Songs['getSheet']>>

/** `window.sona` falso con los canales de la ficha y un emisor del evento. */
function fakeSona(overrides: Partial<Songs> = {}) {
  const listeners = new Set<(sheet: SongSheet) => void>()
  const calls: string[] = []
  const onSheetChanged = vi.fn<Songs['onSheetChanged']>((listener) => {
    calls.push('subscribe')
    listeners.add(listener)
    return () => listeners.delete(listener)
  })
  const getSheetImpl: Songs['getSheet'] =
    overrides.getSheet ?? (() => Promise.resolve(ok(COVER_SHEET)))
  const getSheet = vi.fn<Songs['getSheet']>((input) => {
    calls.push('getSheet')
    return getSheetImpl(input)
  })
  const fetchSheetFacts = vi.fn<Songs['fetchSheetFacts']>(() =>
    Promise.resolve(ok(sheetWith(COVER_SHEET, { sourceFetch: done() })))
  )
  const selectFieldValue = vi.fn<Songs['selectFieldValue']>()
  const songs = { onSheetChanged, fetchSheetFacts, selectFieldValue, ...overrides, getSheet }
  const sona = createSonaMock({ songs })
  return {
    sona,
    songs,
    calls,
    listeners,
    emit: (sheet: SongSheet) => listeners.forEach((listener) => listener(sheet))
  }
}

function storeWith(fake: ReturnType<typeof fakeSona>, onLibraryChanged = vi.fn()) {
  const store = createSongSheetStore({ sona: () => fake.sona, onLibraryChanged })
  return { store, onLibraryChanged }
}

/** Espera a que se resuelvan las promesas pendientes. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('songSheetStore', () => {
  it('empieza vacío y una canción sin abrir está cargando', () => {
    const fake = fakeSona()
    const { store } = storeWith(fake)
    expect(store.getState().entries).toEqual({})
    expect(fake.songs.getSheet).not.toHaveBeenCalled()
    expect(EMPTY_SHEET_ENTRY.view).toEqual({ status: 'loading' })
  })

  it('al abrir se suscribe al evento antes de pedir la ficha (ADR 0008 D6)', async () => {
    const fake = fakeSona({
      getSheet: vi.fn(() => Promise.resolve(ok(ORIGINAL_SHEET)))
    })
    const { store } = storeWith(fake)

    store.getState().open(SHEET_SONG_ID)
    await flush()

    expect(fake.calls).toEqual(['subscribe', 'getSheet'])
    expect(fake.songs.getSheet).toHaveBeenCalledExactlyOnceWith({ id: SHEET_SONG_ID })
    expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({
      status: 'ready',
      sheet: ORIGINAL_SHEET
    })
  })

  it('NOT_FOUND y otros errores de getSheet', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const getSheet = vi
      .fn<Songs['getSheet']>()
      .mockResolvedValueOnce(err('NOT_FOUND'))
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockRejectedValueOnce(new Error('puente'))
    const { store } = storeWith(fakeSona({ getSheet }))

    await store.getState().load(SHEET_SONG_ID)
    expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({ status: 'notFound' })
    await store.getState().load(SHEET_SONG_ID)
    const view = store.getState().entries[SHEET_SONG_ID]?.view
    expect(view?.status === 'error' && view.error?.code).toBe('INTERNAL')
    await store.getState().load(SHEET_SONG_ID)
    expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({ status: 'error', error: null })
    expect(consoleError).toHaveBeenCalled()
  })

  it('con la ficha ya cargada, recargar no vuelve a "cargando"', async () => {
    const pending = Promise.withResolvers<SheetResult>()
    const getSheet = vi
      .fn<Songs['getSheet']>()
      .mockResolvedValueOnce(ok(ORIGINAL_SHEET))
      .mockReturnValueOnce(pending.promise)
    const { store } = storeWith(fakeSona({ getSheet }))
    await store.getState().load(SHEET_SONG_ID)

    const reload = store.getState().load(SHEET_SONG_ID)
    expect(store.getState().entries[SHEET_SONG_ID]?.view.status).toBe('ready')
    pending.resolve(ok(ORIGINAL_SHEET))
    await reload
  })

  it('los eventos actualizan solo las fichas abiertas, en orden de llegada', async () => {
    const fake = fakeSona({ getSheet: vi.fn(() => Promise.resolve(ok(ORIGINAL_SHEET))) })
    const { store } = storeWith(fake)
    store.getState().open(SHEET_SONG_ID)
    await flush()

    const first = sheetWith(ORIGINAL_SHEET, { song: { ...ORIGINAL_SHEET.song, title: 'Uno' } })
    const second = sheetWith(ORIGINAL_SHEET, { song: { ...ORIGINAL_SHEET.song, title: 'Dos' } })
    fake.emit(first)
    fake.emit(second)
    // De otra canción: se ignora.
    fake.emit(sheetWith(ORIGINAL_SHEET, { song: { ...ORIGINAL_SHEET.song, id: OTHER_SONG_ID } }))

    expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({
      status: 'ready',
      sheet: second
    })
    expect(store.getState().entries[OTHER_SONG_ID]).toBeUndefined()
  })

  it('al cerrar la última ficha deja de escuchar; con dos abiertas, una sola suscripción', async () => {
    const fake = fakeSona({ getSheet: vi.fn(() => Promise.resolve(ok(ORIGINAL_SHEET))) })
    const { store } = storeWith(fake)
    const closeA = store.getState().open(SHEET_SONG_ID)
    const closeB = store.getState().open(SHEET_SONG_ID)
    await flush()
    expect(fake.songs.onSheetChanged).toHaveBeenCalledTimes(1)

    closeA()
    closeA()
    expect(fake.listeners.size).toBe(1)
    closeB()
    expect(fake.listeners.size).toBe(0)
  })

  describe('consulta a las fuentes', () => {
    it('al abrir un cover sin consultar, consulta una vez', async () => {
      const final = sheetWith(COVER_SHEET, { sourceFetch: done() })
      const fake = fakeSona({ fetchSheetFacts: vi.fn(() => Promise.resolve(ok(final))) })
      const { store } = storeWith(fake)

      const close = store.getState().open(SHEET_SONG_ID)
      await flush()

      expect(fake.songs.fetchSheetFacts).toHaveBeenCalledExactlyOnceWith({ id: SHEET_SONG_ID })
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        view: { status: 'ready', sheet: final },
        requestingFacts: false,
        autoFetched: true
      })

      // Volver a abrirla no consulta otra vez (H-035 CA3).
      close()
      store.getState().open(SHEET_SONG_ID)
      await flush()
      expect(fake.songs.fetchSheetFacts).toHaveBeenCalledTimes(1)
    })

    it('no consulta si ya se consultó, si es una composición o si hay una consulta en marcha', async () => {
      for (const sheet of [
        sheetWith(COVER_SHEET, { sourceFetch: done() }),
        sheetWith(COVER_SHEET, { sourceFetch: fetching(['LRCLIB']) }),
        ORIGINAL_SHEET
      ]) {
        const fake = fakeSona({ getSheet: vi.fn(() => Promise.resolve(ok(sheet))) })
        const { store } = storeWith(fake)
        store.getState().open(SHEET_SONG_ID)
        await flush()
        expect(fake.songs.fetchSheetFacts).not.toHaveBeenCalled()
      }
    })

    it('abrir dos veces seguidas (StrictMode) consulta una sola vez', async () => {
      const pending = Promise.withResolvers<SheetResult>()
      const fake = fakeSona({ fetchSheetFacts: vi.fn(() => pending.promise) })
      const { store } = storeWith(fake)

      const close = store.getState().open(SHEET_SONG_ID)
      close()
      store.getState().open(SHEET_SONG_ID)
      await flush()
      void store.getState().fetchFacts(SHEET_SONG_ID)

      expect(fake.songs.fetchSheetFacts).toHaveBeenCalledTimes(1)
      expect(store.getState().entries[SHEET_SONG_ID]?.requestingFacts).toBe(true)
      pending.resolve(ok(sheetWith(COVER_SHEET, { sourceFetch: done() })))
      await flush()
      expect(store.getState().entries[SHEET_SONG_ID]?.requestingFacts).toBe(false)
    })

    it('si la ficha se cierra antes de cargar, no consulta', async () => {
      const pending = Promise.withResolvers<SheetResult>()
      const fake = fakeSona({ getSheet: vi.fn(() => pending.promise) })
      const { store } = storeWith(fake)

      store.getState().open(SHEET_SONG_ID)()
      pending.resolve(ok(COVER_SHEET))
      await flush()

      expect(fake.songs.fetchSheetFacts).not.toHaveBeenCalled()
    })

    it('un error del canal se guarda aparte y no toca la ficha', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const fake = fakeSona({
        fetchSheetFacts: vi
          .fn<Songs['fetchSheetFacts']>()
          .mockResolvedValueOnce(err('INTERNAL'))
          .mockRejectedValueOnce(new Error('puente'))
      })
      const { store } = storeWith(fake)
      await store.getState().load(SHEET_SONG_ID)

      await store.getState().fetchFacts(SHEET_SONG_ID)
      let entry = store.getState().entries[SHEET_SONG_ID]
      expect(entry?.factsError?.code).toBe('INTERNAL')
      expect(entry?.view).toEqual({ status: 'ready', sheet: COVER_SHEET })

      await store.getState().fetchFacts(SHEET_SONG_ID)
      entry = store.getState().entries[SHEET_SONG_ID]
      expect(entry?.factsError).toBeNull()
      expect(entry?.requestingFacts).toBe(false)
    })

    it('NOT_FOUND al consultar: la canción ya no existe', async () => {
      const fake = fakeSona({ fetchSheetFacts: vi.fn(() => Promise.resolve(err('NOT_FOUND'))) })
      const { store } = storeWith(fake)
      await store.getState().fetchFacts(SHEET_SONG_ID)
      expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({ status: 'notFound' })
    })
  })

  describe('elegir un valor', () => {
    const chosen = sheetValue({ tonic: 'F', mode: 'major' }, { isSelected: false })
    const other = sheetValue({ tonic: 'C', mode: 'major' })
    const before = sheetWith(COVER_SHEET, {
      fields: { key: [other, chosen] },
      sourceFetch: done()
    })
    const after = sheetWith(before, {
      fields: {
        key: [
          { ...chosen, isSelected: true },
          { ...other, isSelected: false }
        ]
      }
    })

    it('guarda la ficha que devuelve main y avisa a la librería', async () => {
      const pending = Promise.withResolvers<SheetResult>()
      const fake = fakeSona({
        getSheet: vi.fn(() => Promise.resolve(ok(before))),
        selectFieldValue: vi.fn(() => pending.promise)
      })
      const { store, onLibraryChanged } = storeWith(fake)
      await store.getState().load(SHEET_SONG_ID)

      const selecting = store.getState().selectValue(SHEET_SONG_ID, chosen.id)
      expect(store.getState().entries[SHEET_SONG_ID]?.selectingValueId).toBe(chosen.id)
      // Mientras tanto, no se elige otro.
      expect(await store.getState().selectValue(SHEET_SONG_ID, other.id)).toBe(false)
      pending.resolve(ok(after))

      expect(await selecting).toBe(true)
      expect(fake.songs.selectFieldValue).toHaveBeenCalledExactlyOnceWith({
        songId: SHEET_SONG_ID,
        valueId: chosen.id
      })
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        view: { status: 'ready', sheet: after },
        selectingValueId: null
      })
      expect(onLibraryChanged).toHaveBeenCalledTimes(1)
    })

    it('si falla, guarda el error con el valor; con NOT_FOUND vuelve a leer la ficha', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const fake = fakeSona({
        getSheet: vi.fn(() => Promise.resolve(ok(before))),
        selectFieldValue: vi
          .fn<Songs['selectFieldValue']>()
          .mockResolvedValueOnce(err('NOT_FOUND'))
          .mockRejectedValueOnce(new Error('puente'))
      })
      const { store } = storeWith(fake)
      await store.getState().load(SHEET_SONG_ID)

      expect(await store.getState().selectValue(SHEET_SONG_ID, chosen.id)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]?.selectError).toMatchObject({
        valueId: chosen.id,
        error: { code: 'NOT_FOUND' }
      })
      await flush()
      expect(fake.songs.getSheet).toHaveBeenCalledTimes(2)

      expect(await store.getState().selectValue(SHEET_SONG_ID, chosen.id)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]?.selectError).toEqual({
        valueId: chosen.id,
        error: null
      })
    })
  })

  it('solo avisa a la librería cuando cambia lo que copia', async () => {
    const fake = fakeSona()
    const { store, onLibraryChanged } = storeWith(fake)
    store.getState().open(SHEET_SONG_ID)
    await flush()
    onLibraryChanged.mockClear()

    // Llega la letra: la librería no la muestra.
    const withLyrics = sheetWith(COVER_SHEET, {
      fields: {
        lyrics: [sheetValue({ plain: 'Yesterday', synced: null, instrumental: false })]
      },
      sourceFetch: fetching(['GetSongBPM'])
    })
    fake.emit(withLyrics)
    expect(onLibraryChanged).not.toHaveBeenCalled()

    // Llega la tonalidad: sí.
    fake.emit(
      sheetWith(withLyrics, { fields: { key: [sheetValue({ tonic: 'F', mode: 'major' })] } })
    )
    expect(onLibraryChanged).toHaveBeenCalledTimes(1)
  })

  describe('corregir la ficha (SONA-36, H-032)', () => {
    const LATER = '2026-12-10T09:00:00.000Z'
    const sourceKey = sheetValue({ tonic: 'F', mode: 'major' })
    const before = sheetWith(COVER_SHEET, { fields: { key: [sourceKey] }, sourceFetch: done() })
    const userKey = sheetValue({ tonic: 'D', mode: 'minor' }, { provenance: { kind: 'user' } })
    const edited = sheetWith(before, {
      song: { ...before.song, updatedAt: LATER },
      fields: { key: [userKey, { ...sourceKey, isSelected: false }] }
    })

    async function loaded(overrides: Partial<Songs>) {
      const fake = fakeSona({ getSheet: vi.fn(() => Promise.resolve(ok(before))), ...overrides })
      const result = storeWith(fake)
      result.store.getState().open(SHEET_SONG_ID)
      await flush()
      result.onLibraryChanged.mockClear()
      return { fake, ...result }
    }

    it('editField: envía el dato, marca el envío, guarda la ficha y refresca la librería', async () => {
      const pending = Promise.withResolvers<SheetResult>()
      const editFieldValue = vi.fn<Songs['editFieldValue']>(() => pending.promise)
      const { store, fake, onLibraryChanged } = await loaded({ editFieldValue })

      const saving = store.getState().editField(SHEET_SONG_ID, 'key', { tonic: 'D', mode: 'minor' })
      expect(store.getState().entries[SHEET_SONG_ID]?.savingField).toBe('key')
      // Un envío a la vez.
      expect(await store.getState().editField(SHEET_SONG_ID, 'tempo', { bpm: 80 })).toBe(false)
      pending.resolve(ok(edited))

      expect(await saving).toBe(true)
      expect(fake.songs.editFieldValue).toHaveBeenCalledExactlyOnceWith({
        songId: SHEET_SONG_ID,
        field: 'key',
        value: { tonic: 'D', mode: 'minor' }
      })
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        view: { status: 'ready', sheet: edited },
        savingField: null,
        saveError: undefined
      })
      expect(onLibraryChanged).toHaveBeenCalledTimes(1)
    })

    it('editField: guarda el error con el dato; con NOT_FOUND vuelve a leer; clearError lo quita', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const editFieldValue = vi
        .fn<Songs['editFieldValue']>()
        .mockResolvedValueOnce(err('INTERNAL'))
        .mockResolvedValueOnce(err('NOT_FOUND'))
        .mockRejectedValueOnce(new Error('puente'))
      const { store, fake } = await loaded({ editFieldValue })
      const value = { text: 'Una canción de despedida.' }

      expect(await store.getState().editField(SHEET_SONG_ID, 'context.about', value)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        savingField: null,
        saveError: { field: 'context.about', error: { code: 'INTERNAL' } }
      })
      expect(fake.songs.getSheet).toHaveBeenCalledTimes(1)

      expect(await store.getState().editField(SHEET_SONG_ID, 'context.about', value)).toBe(false)
      await flush()
      expect(fake.songs.getSheet).toHaveBeenCalledTimes(2)

      expect(await store.getState().editField(SHEET_SONG_ID, 'context.about', value)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]?.saveError).toEqual({
        field: 'context.about',
        error: null
      })
      store.getState().clearError(SHEET_SONG_ID, 'saveError')
      expect(store.getState().entries[SHEET_SONG_ID]?.saveError).toBeUndefined()
    })

    it('removeEdit: quita el valor de la autora y guarda la ficha; o el error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const removeFieldEdit = vi
        .fn<Songs['removeFieldEdit']>()
        .mockResolvedValueOnce(
          ok(sheetWith(before, { song: { ...before.song, updatedAt: LATER } }))
        )
        .mockResolvedValueOnce(err('INTERNAL'))
      const { store, fake, onLibraryChanged } = await loaded({ removeFieldEdit })

      const removing = store.getState().removeEdit(SHEET_SONG_ID, 'key')
      expect(store.getState().entries[SHEET_SONG_ID]?.removingField).toBe('key')
      expect(await removing).toBe(true)
      expect(fake.songs.removeFieldEdit).toHaveBeenCalledWith({
        songId: SHEET_SONG_ID,
        field: 'key'
      })
      expect(store.getState().entries[SHEET_SONG_ID]?.removingField).toBeNull()
      expect(onLibraryChanged).toHaveBeenCalledTimes(1)

      expect(await store.getState().removeEdit(SHEET_SONG_ID, 'key')).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]?.removeError).toMatchObject({
        field: 'key',
        error: { code: 'INTERNAL' }
      })
    })

    it('setVerified: marca y desmarca sin cambiar el valor; o el error con el valor', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const verified = sheetWith(before, {
        song: { ...before.song, updatedAt: LATER },
        fields: { key: [{ ...sourceKey, verifiedAt: LATER }] }
      })
      const setFieldValueVerified = vi
        .fn<Songs['setFieldValueVerified']>()
        .mockResolvedValueOnce(ok(verified))
        .mockRejectedValueOnce(new Error('puente'))
      const { store, fake } = await loaded({ setFieldValueVerified })

      const verifying = store.getState().setVerified(SHEET_SONG_ID, sourceKey.id, true)
      expect(store.getState().entries[SHEET_SONG_ID]?.verifyingValueId).toBe(sourceKey.id)
      expect(await verifying).toBe(true)
      expect(fake.songs.setFieldValueVerified).toHaveBeenCalledWith({
        songId: SHEET_SONG_ID,
        valueId: sourceKey.id,
        verified: true
      })
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        view: { sheet: verified },
        verifyingValueId: null
      })

      expect(await store.getState().setVerified(SHEET_SONG_ID, sourceKey.id, false)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]?.verifyError).toEqual({
        valueId: sourceKey.id,
        error: null
      })
    })

    it('updateHeader: guarda la cabecera, refresca la librería y propone volver a consultar si cambia el título', async () => {
      const renamed = sheetWith(before, {
        song: { ...before.song, title: 'Yesterday (Remastered)', updatedAt: LATER }
      })
      const updateHeader = vi.fn<Songs['updateHeader']>(() => Promise.resolve(ok(renamed)))
      const { store, fake, onLibraryChanged } = await loaded({ updateHeader })
      const input = {
        id: SHEET_SONG_ID,
        title: 'Yesterday (Remastered)',
        artist: 'The Beatles',
        album: 'Help!',
        year: 1965
      }

      const saving = store.getState().updateHeader(input)
      expect(store.getState().entries[SHEET_SONG_ID]?.savingHeader).toBe(true)
      expect(await saving).toBe(true)
      expect(fake.songs.updateHeader).toHaveBeenCalledExactlyOnceWith(input)
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        view: { sheet: renamed },
        savingHeader: false,
        suggestRefetch: true
      })
      expect(onLibraryChanged).toHaveBeenCalledTimes(1)

      // Al volver a consultar, deja de proponerlo.
      await store.getState().fetchFacts(SHEET_SONG_ID)
      expect(store.getState().entries[SHEET_SONG_ID]?.suggestRefetch).toBe(false)
    })

    it('updateHeader: cambiar solo el álbum no propone volver a consultar; un error se guarda', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const updateHeader = vi
        .fn<Songs['updateHeader']>()
        .mockResolvedValueOnce(
          ok(sheetWith(before, { song: { ...before.song, album: 'Help', updatedAt: LATER } }))
        )
        .mockResolvedValueOnce(err('INTERNAL'))
      const { store } = await loaded({ updateHeader })
      const input = {
        id: SHEET_SONG_ID,
        title: 'Yesterday',
        artist: 'The Beatles',
        album: 'Help',
        year: 1965
      }

      expect(await store.getState().updateHeader(input)).toBe(true)
      expect(store.getState().entries[SHEET_SONG_ID]?.suggestRefetch).toBe(false)
      expect(await store.getState().updateHeader(input)).toBe(false)
      expect(store.getState().entries[SHEET_SONG_ID]).toMatchObject({
        savingHeader: false,
        headerError: { code: 'INTERNAL' }
      })
    })

    it('el evento de otra ventana con la edición actualiza la ficha y la librería', async () => {
      const { store, fake, onLibraryChanged } = await loaded({})
      fake.emit(edited)
      expect(store.getState().entries[SHEET_SONG_ID]?.view).toEqual({
        status: 'ready',
        sheet: edited
      })
      expect(onLibraryChanged).toHaveBeenCalledTimes(1)
    })
  })

  it('la instancia por defecto vuelve a su estado inicial entre tests (setup.ts)', () => {
    expect(songSheetStore.getState().entries).toEqual({})
  })

  describe('generar con IA (SONA-38)', () => {
    const CHORDS_RUNNING = sheetWith(COVER_SHEET, {
      sourceFetch: done(),
      aiGenerations: [{ kind: 'chords', startedAt: '2026-12-22T10:00:00.000Z' }]
    })
    const FINISHED = sheetWith(COVER_SHEET, { sourceFetch: done() })

    async function opened(overrides: Partial<Songs>) {
      const fake = fakeSona({ getSheet: () => Promise.resolve(ok(FINISHED)), ...overrides })
      const { store } = storeWith(fake)
      const close = store.getState().open(SHEET_SONG_ID)
      await flush()
      return { fake, store, close, entry: () => store.getState().entries[SHEET_SONG_ID]! }
    }

    it('una petición de cada tipo a la vez, y guarda el resultado', async () => {
      const answer = Promise.withResolvers<SheetResult>()
      const generateChords = vi.fn<Songs['generateChords']>(() => answer.promise)
      const { store, entry } = await opened({ generateChords })
      const first = store.getState().generateWithAi(SHEET_SONG_ID, 'chords', false)
      await store.getState().generateWithAi(SHEET_SONG_ID, 'chords', false)
      expect(generateChords).toHaveBeenCalledExactlyOnceWith({
        songId: SHEET_SONG_ID,
        confirmedExpensive: false
      })
      expect(entry().requestingAi).toEqual(['chords'])

      answer.resolve(ok(FINISHED))
      await expect(first).resolves.toEqual({ status: 'settled' })
      expect(entry().requestingAi).toEqual([])
      expect(entry().aiResults).toEqual({ chords: { status: 'done' } })
    })

    it('CONFIRMATION_REQUIRED se devuelve y no cuenta como fallo', async () => {
      const details = { typicalUsd: 0.1, worstCaseUsd: 0.3, typicalEur: 0.09, worstCaseEur: 0.28 }
      const { store, entry } = await opened({
        generateContext: () => Promise.resolve(err('CONFIRMATION_REQUIRED', details))
      })
      await expect(
        store.getState().generateWithAi(SHEET_SONG_ID, 'context', false)
      ).resolves.toEqual({ status: 'confirmationRequired', details })
      expect(entry().aiResults).toEqual({})
      expect(entry().requestingAi).toEqual([])
    })

    it('un fallo que llega con la ficha cerrada espera a que se vuelva y se descarta al salir', async () => {
      const answer = Promise.withResolvers<Awaited<ReturnType<Songs['generateChords']>>>()
      const { fake, store, close, entry } = await opened({ generateChords: () => answer.promise })
      const request = store.getState().generateWithAi(SHEET_SONG_ID, 'chords', false)
      fake.emit(CHORDS_RUNNING)
      close()
      answer.resolve(err('AI_SONG_UNKNOWN'))
      await request
      expect(entry().aiResults.chords).toMatchObject({ status: 'failed' })
      // Ya no está en marcha, aunque el evento del final no se haya escuchado.
      expect(entry().view).toMatchObject({ sheet: { aiGenerations: [] } })

      const closeAgain = store.getState().open(SHEET_SONG_ID)
      await flush()
      expect(entry().aiResults.chords).toMatchObject({ status: 'failed' })
      closeAgain()
      await flush()
      expect(entry().aiResults).toEqual({})
    })

    it('cerrar y reabrir en el mismo turno (StrictMode) no descarta el resultado', async () => {
      const { store, close, entry } = await opened({
        generateChords: () => Promise.resolve(err('AI_SONG_UNKNOWN'))
      })
      await store.getState().generateWithAi(SHEET_SONG_ID, 'chords', false)
      close()
      store.getState().open(SHEET_SONG_ID)
      await flush()
      expect(entry().aiResults.chords).toMatchObject({ status: 'failed' })
    })

    it('si la IA responde, los fallos por falta de saldo ya no valen', async () => {
      const { store, entry } = await opened({
        generateChords: () => Promise.resolve(err('CREDIT_EXHAUSTED')),
        generateContext: () => Promise.resolve(ok(FINISHED))
      })
      await store.getState().generateWithAi(SHEET_SONG_ID, 'chords', false)
      expect(entry().aiResults.chords).toMatchObject({ status: 'failed' })
      await store.getState().generateWithAi(SHEET_SONG_ID, 'context', true)
      expect(entry().aiResults).toEqual({ context: { status: 'done' } })
    })

    it('si el puente rechaza la promesa, queda el fallo sin código', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, entry } = await opened({
        fillWithAi: () => Promise.reject(new Error('puente'))
      })
      await store.getState().generateWithAi(SHEET_SONG_ID, 'fill', true)
      expect(entry().aiResults).toEqual({ fill: { status: 'failed', error: null } })
    })
  })
})
