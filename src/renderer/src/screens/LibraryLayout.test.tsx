import { act, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LibrarySong } from '@shared/domain/library'
import { paths } from '../router/paths'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, ok } from '../test/sonaMock'
import { ORIGINAL_SHEET, sheetChannels, sheetWith } from '../test/songSheet'

/** Vista partida: la ficha junto a la lista (SONA-54). */

const FIRST_ID = ORIGINAL_SHEET.song.id
const SECOND_ID = '7c1f0a52-3d6b-4c8e-9a14-5b2e6f7d8c90'
const TITLES: Record<string, string> = { [FIRST_ID]: 'Nana', [SECOND_ID]: 'Vals' }

function librarySong(id: string): LibrarySong {
  return {
    id,
    kind: 'original',
    title: TITLES[id] ?? '',
    artist: null,
    key: null,
    arrangementCount: 1,
    lastEditedAt: '2026-12-07T09:00:00.000Z',
    arrangements: [
      {
        id: id.replace(/.$/, '1'),
        name: `Arreglo de ${TITLES[id]}`,
        origin: 'created',
        key: null,
        updatedAt: '2026-12-07T09:00:00.000Z'
      }
    ]
  }
}

function stub(): void {
  vi.stubGlobal(
    'sona',
    createSonaMock({
      ai: aiChannels(),
      songs: {
        list: () => Promise.resolve(ok({ songs: [librarySong(FIRST_ID), librarySong(SECOND_ID)] })),
        ...sheetChannels(({ id }) =>
          Promise.resolve(
            ok({
              ...sheetWith(ORIGINAL_SHEET, {}),
              song: { ...ORIGINAL_SHEET.song, id, title: TITLES[id] ?? '' }
            })
          )
        )
      }
    })
  )
}

const list = (): HTMLElement => screen.getByRole('region', { name: 'Lista de canciones' })
const sheet = (): HTMLElement => screen.getByRole('region', { name: 'Ficha de la canción' })
const querySheet = (): HTMLElement | null =>
  screen.queryByRole('region', { name: 'Ficha de la canción' })
const songLink = (name: string): HTMLElement => within(list()).getByRole('link', { name })

async function openLibrary(path = paths.library()) {
  stub()
  const result = renderWithRouter(path)
  await screen.findByRole('list', { name: 'Canciones' })
  return result
}

async function openSong(name: string, user: Awaited<ReturnType<typeof openLibrary>>['user']) {
  await user.click(songLink(name))
  return screen.findByRole('heading', { level: 1, name })
}

afterEach(() => {
  document.title = ''
})

describe('Ficha junto a la lista (SONA-54)', () => {
  it('sin canción elegida solo está la lista, a todo el ancho (CA1)', async () => {
    await openLibrary()
    expect(list()).toHaveClass('w-full')
    expect(querySheet()).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Mi librería' })).toBeInTheDocument()
  })

  it('al elegir una canción se ven las dos, con la canción marcada y el foco en la ficha (CA2, CA12)', async () => {
    const { user, router } = await openLibrary()
    const h1 = await openSong('Nana', user)

    expect(router.state.location.pathname).toBe(paths.song(FIRST_ID))
    expect(h1).toHaveFocus()
    expect(document.title).toBe('Nana · Sona')
    expect(list()).toHaveClass('w-1/2')
    expect(sheet()).toHaveClass('w-1/2')
    expect(songLink('Nana')).toHaveAttribute('aria-current', 'true')
    expect(songLink('Vals')).not.toHaveAttribute('aria-current')
    expect(songLink('Nana').closest('.light-card')).toHaveClass('light-outline')
    expect(songLink('Vals').closest('.light-card')).not.toHaveClass('light-outline')
    // Un solo título principal: el de la ficha.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Mi librería' })).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('la lista no se vuelve a montar al abrir, cambiar o cerrar: conserva lo desplegado y los filtros (CA3, CA4)', async () => {
    const { user } = await openLibrary()
    const element = list()
    await user.click(within(element).getAllByRole('button', { name: 'Ver arreglos' })[0]!)
    // El botón de la tarjeta no abre la ficha.
    expect(querySheet()).toBeNull()

    await openSong('Nana', user)
    await openSong('Vals', user)
    expect(screen.queryByRole('heading', { level: 1, name: 'Nana' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar ficha' }))

    await waitFor(() => expect(querySheet()).toBeNull())
    expect(list()).toBe(element)
    expect(screen.getByText('Arreglo de Nana')).toBeVisible()
  })

  it('"Cerrar ficha" vuelve a la lista con el foco en la canción (CA5, CA12)', async () => {
    const { user, router } = await openLibrary()
    await openSong('Vals', user)
    await user.click(screen.getByRole('button', { name: 'Cerrar ficha' }))

    await waitFor(() => expect(querySheet()).toBeNull())
    expect(router.state.location.pathname).toBe(paths.library())
    expect(songLink('Vals')).toHaveFocus()
    expect(document.title).toBe('Mi librería · Sona')
    expect(screen.getByRole('heading', { level: 1, name: 'Mi librería' })).toBeInTheDocument()
  })

  it('mientras dura el movimiento de cierre, la ficha sigue pintada pero no se puede usar', async () => {
    const { user } = await openLibrary()
    await openSong('Nana', user)
    const moving = Promise.withResolvers<Animation>()
    list().getAnimations = () => [{ finished: moving.promise } as unknown as Animation]

    await user.click(screen.getByRole('button', { name: 'Cerrar ficha' }))
    expect(sheet()).toHaveAttribute('inert')
    expect(songLink('Nana')).toHaveFocus()

    await act(async () => {
      moving.resolve({} as Animation)
      await moving.promise
    })
    await waitFor(() => expect(querySheet()).toBeNull())
  })

  it('si no caben las dos, la ficha ocupa todo el ancho y se puede volver (CA10)', async () => {
    vi.stubGlobal('innerWidth', 960)
    const { user } = await openLibrary()
    await openSong('Nana', user)
    expect(screen.queryByRole('region', { name: 'Lista de canciones' })).not.toBeInTheDocument()
    expect(sheet()).toHaveClass('w-full')

    await user.click(screen.getByRole('button', { name: 'Cerrar ficha' }))
    await waitFor(() => expect(querySheet()).toBeNull())
    expect(songLink('Nana')).toHaveFocus()
  })

  describe('edición sin guardar (CA7)', () => {
    async function editTitle(user: Awaited<ReturnType<typeof openLibrary>>['user']) {
      await openSong('Nana', user)
      await user.click(screen.getByRole('button', { name: 'Editar título, álbum y año' }))
      return within(sheet()).getByRole('textbox', { name: 'Título' })
    }

    it('avisa al elegir otra canción; "Seguir editando" conserva lo escrito', async () => {
      const { user, router } = await openLibrary()
      const input = await editTitle(user)
      await user.type(input, ' nueva')
      await user.click(songLink('Vals'))

      const dialog = await screen.findByRole('alertdialog', { name: '¿Salir sin guardar?' })
      expect(router.state.location.pathname).toBe(paths.song(FIRST_ID))
      await expectNoAxeViolations(dialog)
      await user.click(within(dialog).getByRole('button', { name: 'Seguir editando' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(input).toHaveValue('Nana nueva')
      expect(router.state.location.pathname).toBe(paths.song(FIRST_ID))
    })

    it('"Salir sin guardar" abre la otra canción, sin la edición y con el foco en su título', async () => {
      const { user, router } = await openLibrary()
      await user.type(await editTitle(user), ' nueva')
      await user.click(songLink('Vals'))
      await user.click(await screen.findByRole('button', { name: 'Salir sin guardar' }))

      const h1 = await screen.findByRole('heading', { level: 1, name: 'Vals' })
      await waitFor(() => expect(h1).toHaveFocus())
      expect(router.state.location.pathname).toBe(paths.song(SECOND_ID))
      expect(within(sheet()).queryByRole('textbox', { name: 'Título' })).not.toBeInTheDocument()
    })

    it('también avisa al cerrar la ficha y al ir a otra pantalla', async () => {
      const { user } = await openLibrary()
      await user.type(await editTitle(user), 'x')
      await user.click(screen.getByRole('button', { name: 'Cerrar ficha' }))
      await user.click(await screen.findByRole('button', { name: 'Seguir editando' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await user.click(screen.getByRole('link', { name: 'Ajustes' }))
      expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
    })

    it('con el formulario abierto sin tocar, o tras cancelar, no pregunta', async () => {
      const { user } = await openLibrary()
      const input = await editTitle(user)
      await user.type(input, 'x')
      await user.click(screen.getByRole('button', { name: 'Cancelar' }))
      await user.click(screen.getByRole('button', { name: 'Editar título, álbum y año' }))
      await openSong('Vals', user)
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })
  })
})
