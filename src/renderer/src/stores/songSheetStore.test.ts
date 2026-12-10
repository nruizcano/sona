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

  it('la instancia por defecto vuelve a su estado inicial entre tests (setup.ts)', () => {
    expect(songSheetStore.getState().entries).toEqual({})
  })
})
