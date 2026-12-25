import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LibraryArrangement } from '@shared/domain/library'
import type { SonaApi } from '@shared/ipc/api'
import { paths } from '../router/paths'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { ORIGINAL_SHEET, sheetChannels, sheetWith } from '../test/songSheet'

/** Varios arreglos de una canción (SONA-27, H-025): desde la ficha, la librería y la búsqueda. */

type Arrangements = SonaApi['arrangements']

const { id: SONG_ID, title: TITLE } = ORIGINAL_SHEET.song
const NOW = '2026-12-25T10:00:00.000Z'
const arrangementId = (number: number): string => `2d8e9c1a-5b3f-4e4d-9c0a-3b4f5e6d7c8${number}`

const EASY: LibraryArrangement = {
  id: arrangementId(1),
  name: 'Fácil',
  origin: 'created',
  key: { tonic: 'C', mode: 'major' },
  updatedAt: NOW
}

/** `main` simulado, con memoria: lo que se cambia sale en la ficha y en la librería. */
function stubMain(initial: LibraryArrangement[] = [], failing: Partial<Arrangements> = {}) {
  let list = initial
  const add = (arrangement: LibraryArrangement) => {
    list = [arrangement, ...list]
    return Promise.resolve(ok(arrangement))
  }
  const channels = {
    create: vi.fn<Arrangements['create']>(({ name, key }) =>
      add({ ...EASY, id: arrangementId(list.length + 1), name, key })
    ),
    rename: vi.fn<Arrangements['rename']>(({ id, name }) => {
      list = list.map((item) => (item.id === id ? { ...item, name } : item))
      return Promise.resolve(ok({ ...EASY, id, name }))
    }),
    duplicate: vi.fn<Arrangements['duplicate']>(({ name }) =>
      add({ ...EASY, id: arrangementId(list.length + 1), name })
    ),
    delete: vi.fn<Arrangements['delete']>(({ id }) => {
      list = list.filter((item) => item.id !== id)
      return Promise.resolve(ok(null))
    }),
    ...failing
  }
  const songs: Partial<SonaApi['songs']> = {
    ...sheetChannels(() => Promise.resolve(ok(sheetWith(ORIGINAL_SHEET, { arrangements: list })))),
    list: () =>
      Promise.resolve(
        ok({
          songs: [
            {
              id: SONG_ID,
              kind: 'original' as const,
              title: TITLE,
              artist: null,
              key: null,
              arrangementCount: list.length,
              lastEditedAt: NOW,
              arrangements: list
            }
          ]
        })
      ),
    searchRecordings: () =>
      Promise.resolve(
        ok({
          recordings: [
            {
              mbid: 'b1a9c0e9-d987-4042-ae91-78d6a3267d69',
              title: TITLE,
              artist: 'Band',
              album: null,
              year: null,
              durationMs: null,
              disambiguation: null,
              existingSongId: SONG_ID
            }
          ]
        })
      )
  }
  vi.stubGlobal('sona', createSonaMock({ songs, arrangements: channels, ai: aiChannels() }))
  return channels
}

const newButton = (within_: Pick<typeof screen, 'findByRole'> = screen) =>
  within_.findByRole('button', { name: `Nuevo arreglo de «${TITLE}»` })

async function openSheet() {
  const rendered = renderWithRouter(paths.song(SONG_ID))
  const region = await screen.findByRole('region', { name: 'Arreglos de esta canción' })
  return { ...rendered, sheet: within(region) }
}

const namesIn = (region: Pick<typeof screen, 'queryAllByRole'>): (string | null)[] =>
  region.queryAllByRole('heading', { level: 3 }).map((heading: HTMLElement) => heading.textContent)

/** El texto se anuncia en una región viva. */
const expectAnnounced = (text: string) =>
  waitFor(() =>
    expect(screen.getAllByRole('status').map(({ textContent }) => textContent)).toContain(text)
  )

describe('Arreglos en la ficha', () => {
  it('CA1 y CA3: crea uno con los datos de la ficha, que se pueden cambiar', async () => {
    const { create } = stubMain([EASY])
    const { user, sheet } = await openSheet()
    await user.click(await newButton(sheet))
    const dialog = await screen.findByRole('dialog', { name: `Nuevo arreglo de «${TITLE}»` })
    const form = within(dialog)
    const name = form.getByRole('textbox', { name: 'Nombre' })
    await waitFor(() => expect(name).toHaveFocus())
    expect(name).toHaveValue('Arreglo 2')
    // La ficha: mi bemol mayor, 6/8 y 60.
    expect(form.getByRole('combobox', { name: 'Tonalidad' })).toHaveValue('Eb:major')
    expect(form.getByRole('textbox', { name: /^Tempo/ })).toHaveValue('60')
    await expectNoAxeViolations(dialog)

    await user.clear(name)
    await user.type(name, '  Avanzado ')
    await user.selectOptions(form.getByRole('combobox', { name: 'Tonalidad' }), 'A:minor')
    await user.click(form.getByRole('button', { name: 'Crear arreglo' }))

    await waitFor(() => expect(namesIn(sheet)).toEqual(['Avanzado', 'Fácil']))
    expect(create).toHaveBeenCalledExactlyOnceWith({
      songId: SONG_ID,
      name: 'Avanzado',
      key: { tonic: 'A', mode: 'minor' },
      timeSignature: { beats: 6, beatType: 8 },
      tempo: { bpm: 60 }
    })
    await expectAnnounced('Arreglo creado: Avanzado.')
    await waitFor(async () => expect(await newButton(sheet)).toHaveFocus())
  })

  it('valida antes de enviar, y un error se dice sin perder lo escrito', async () => {
    const create = vi.fn<Arrangements['create']>(() => Promise.resolve(err('INTERNAL')))
    stubMain([], { create })
    const { user, sheet } = await openSheet()
    await user.click(await newButton(sheet))
    const form = within(await screen.findByRole('dialog'))
    const name = form.getByRole('textbox', { name: 'Nombre' })
    await user.clear(name)
    await user.click(form.getByRole('button', { name: 'Crear arreglo' }))
    expect(name).toHaveFocus()
    expect(name).toHaveAccessibleDescription('Escribe el nombre del arreglo.')
    expect(create).not.toHaveBeenCalled()

    await user.type(name, 'Mío{Enter}')
    expect(await form.findByRole('alert')).toHaveTextContent('No se ha podido crear el arreglo.')
    expect(name).toHaveValue('Mío')
  })

  it('CA4: renombra', async () => {
    const { rename } = stubMain([EASY])
    const { user, sheet } = await openSheet()
    await user.click(sheet.getByRole('button', { name: 'Renombrar «Fácil»' }))
    const dialog = await screen.findByRole('dialog', { name: 'Renombrar el arreglo' })
    const name = within(dialog).getByRole('textbox', { name: 'Nombre' })
    await waitFor(() => expect(name).toHaveFocus())
    await expectNoAxeViolations(dialog)
    await user.clear(name)
    await user.type(name, 'Para principiantes{Enter}')
    await waitFor(() => expect(namesIn(sheet)).toEqual(['Para principiantes']))
    expect(rename).toHaveBeenCalledExactlyOnceWith({ id: EASY.id, name: 'Para principiantes' })
    await expectAnnounced('Nombre cambiado: Para principiantes.')
    await waitFor(() =>
      expect(sheet.getByRole('button', { name: 'Renombrar «Para principiantes»' })).toHaveFocus()
    )
  })

  it('CA4: duplica con un nombre que no repite', async () => {
    stubMain([EASY])
    const { user, sheet } = await openSheet()
    const duplicate = sheet.getByRole('button', { name: 'Duplicar «Fácil»' })
    await user.click(duplicate)
    await waitFor(() => expect(namesIn(sheet)).toEqual(['Fácil (copia)', 'Fácil']))
    await expectAnnounced('Arreglo duplicado: Fácil (copia).')
    await user.click(duplicate)
    await waitFor(() =>
      expect(namesIn(sheet)).toEqual(['Fácil (copia 2)', 'Fácil (copia)', 'Fácil'])
    )
  })

  it('CA6: borra con confirmación y el foco no se pierde', async () => {
    const { delete: remove } = stubMain([EASY])
    const { user, sheet } = await openSheet()
    const button = sheet.getByRole('button', { name: 'Borrar «Fácil»' })
    await user.click(button)
    const dialog = await screen.findByRole('alertdialog', {
      name: '¿Borrar el arreglo «Fácil»?'
    })
    expect(dialog).toHaveAccessibleDescription(/La canción y su ficha se quedan/)
    await expectNoAxeViolations(dialog)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(button).toHaveFocus())
    expect(remove).not.toHaveBeenCalled()

    await user.click(button)
    await user.click(await screen.findByRole('button', { name: 'Borrar arreglo' }))
    expect(await sheet.findByText('Aún no hay arreglos de esta canción.')).toBeInTheDocument()
    expect(remove).toHaveBeenCalledExactlyOnceWith({ id: EASY.id })
    await expectAnnounced('Arreglo borrado: Fácil.')
    await waitFor(async () => expect(await newButton(sheet)).toHaveFocus())
  })

  it('si no se puede duplicar o borrar, lo dice y el arreglo sigue', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    stubMain([EASY], {
      duplicate: () => Promise.reject(new Error('puente')),
      delete: () => Promise.resolve(err('INTERNAL'))
    })
    const { user, sheet } = await openSheet()
    await user.click(sheet.getByRole('button', { name: 'Duplicar «Fácil»' }))
    expect(await sheet.findByText('No se ha podido duplicar el arreglo.')).toBeInTheDocument()
    await user.click(sheet.getByRole('button', { name: 'Borrar «Fácil»' }))
    await user.click(await screen.findByRole('button', { name: 'Borrar arreglo' }))
    expect(await sheet.findByText('No se ha podido borrar el arreglo.')).toBeInTheDocument()
    expect(namesIn(sheet)).toEqual(['Fácil'])
  })
})

describe('Arreglos fuera de la ficha', () => {
  it('en la librería, crea sin abrir la ficha y enseña el arreglo con sus acciones', async () => {
    const { create } = stubMain()
    const { user, router } = renderWithRouter(paths.library())
    await user.click(await newButton())
    const form = within(await screen.findByRole('dialog'))
    // La ficha se pide al abrir el diálogo.
    const name = await form.findByRole('textbox', { name: 'Nombre' })
    expect(form.getByRole('combobox', { name: 'Tonalidad' })).toHaveValue('Eb:major')
    await user.type(name, '{Enter}')

    const heading = await screen.findByRole('heading', { level: 3, name: 'Arreglo 1' })
    expect(heading).toBeVisible()
    expect(create).toHaveBeenCalledOnce()
    expect(router.state.location.pathname).toBe(paths.library())
    await expectAnnounced('Arreglo creado: Arreglo 1.')
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('button', { name: 'Borrar «Arreglo 1»' }))
    await user.click(await screen.findByRole('button', { name: 'Borrar arreglo' }))
    expect(await screen.findByText('Solo ficha')).toBeInTheDocument()
    await waitFor(async () => expect(await newButton()).toHaveFocus())
  })

  it('CA7: al buscar una canción que ya está, crea otro arreglo y abre su ficha', async () => {
    stubMain([EASY])
    const { user, router } = renderWithRouter(paths.newSong())
    await user.type(await screen.findByRole('textbox', { name: 'Título' }), `${TITLE}{Enter}`)
    await user.click(await newButton())
    const form = within(await screen.findByRole('dialog'))
    await user.type(await form.findByRole('textbox', { name: 'Nombre' }), '{Enter}')
    const region = await screen.findByRole('region', { name: 'Arreglos de esta canción' })
    expect(namesIn(within(region))).toEqual(['Arreglo 2', 'Fácil'])
    expect(router.state.location.pathname).toBe(paths.song(SONG_ID))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1, name: TITLE })).toHaveFocus()
    )
  })

  it('si la ficha no carga, lo dice y deja reintentarlo', async () => {
    stubMain()
    const { user } = renderWithRouter(paths.library())
    const button = await newButton()
    const failing = vi.spyOn(window.sona.songs, 'getSheet').mockResolvedValue(err('INTERNAL'))
    await user.click(button)
    const form = within(await screen.findByRole('dialog'))
    expect(await form.findByRole('alert')).toHaveTextContent(
      'No se han podido cargar los datos de la ficha.'
    )
    failing.mockRestore()
    await user.click(form.getByRole('button', { name: 'Reintentar' }))
    await waitFor(() => expect(form.getByRole('textbox', { name: 'Nombre' })).toHaveFocus())
  })
})
