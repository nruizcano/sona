import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Library } from '@shared/domain/library'
import type { SongSheet } from '@shared/domain/songSheet'
import { paths } from '../router/paths'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { ORIGINAL_SHEET, sheetChannels, sheetWith } from '../test/songSheet'

/** Borrar una canción desde su ficha (SONA-50). */

type Delete = Window['sona']['songs']['delete']

const { id, title } = ORIGINAL_SHEET.song
const LIBRARY: Library = {
  songs: [
    {
      id,
      kind: 'original',
      title,
      artist: null,
      key: null,
      arrangementCount: 0,
      lastEditedAt: '2026-12-07T09:00:00.000Z',
      arrangements: []
    }
  ]
}

/** Abre la ficha desde la librería, como la usuaria. */
async function openFromLibrary(remove: Delete, sheet: SongSheet = ORIGINAL_SHEET) {
  let library = LIBRARY
  const spy = vi.fn<Delete>(async (input) => {
    const result = await remove(input)
    if (result.ok) library = { songs: [] }
    return result
  })
  const songs = {
    ...sheetChannels(() => Promise.resolve(ok(sheet))),
    list: () => Promise.resolve(ok(library)),
    delete: spy
  }
  vi.stubGlobal('sona', createSonaMock({ songs, ai: aiChannels() }))
  const rendered = renderWithRouter(paths.library())
  await rendered.user.click(await screen.findByRole('link', { name: new RegExp(title) }))
  const button = await screen.findByRole('button', { name: 'Borrar canción' })
  return { ...rendered, remove: spy, button }
}

describe('Borrar una canción (SONA-50)', () => {
  it('pide confirmación con el foco en Cancelar; cancelar no borra y devuelve el foco', async () => {
    const { user, remove, button } = await openFromLibrary(() => Promise.resolve(ok(null)))
    expect(button).toHaveClass('text-danger')
    button.focus()
    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('alertdialog', { name: `¿Borrar «${title}»?` })
    expect(dialog).toHaveAccessibleDescription(/No se puede deshacer/)
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    )
    await expectNoAxeViolations(dialog)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(button).toHaveFocus())
    expect(remove).not.toHaveBeenCalled()
  })

  it('dice cuántos arreglos se borrarán (H-025 CA5)', async () => {
    const arrangement = {
      origin: 'created',
      key: null,
      updatedAt: '2026-12-06T12:00:00.000Z'
    } as const
    const sheet = sheetWith(ORIGINAL_SHEET, {
      arrangements: [
        { ...arrangement, id: '2d8e9c1a-5b3f-4e4d-9c0a-3b4f5e6d7c81', name: 'Sencillo' },
        { ...arrangement, id: '3e9f0d2b-6c4a-4f5e-8d1b-4c5a6f7e8d92', name: 'Avanzado' }
      ]
    })
    const { user, button } = await openFromLibrary(() => Promise.resolve(ok(null)), sheet)
    await user.click(button)
    expect(await screen.findByRole('alertdialog')).toHaveAccessibleDescription(/ 2 arreglos\./)
  })

  it('borra, vuelve a la librería con el foco en el título y lo avisa una sola vez', async () => {
    const { user, router, remove, button } = await openFromLibrary(() => Promise.resolve(ok(null)))
    await user.click(button)
    await user.click(await screen.findByRole('button', { name: 'Borrar' }))

    const notice = await screen.findByText(`Se ha borrado «${title}».`)
    expect(notice.closest('[role="status"]')).not.toBeNull()
    expect(remove).toHaveBeenCalledExactlyOnceWith({ id })
    expect(router.state.location.pathname).toBe(paths.library())
    expect(screen.getByRole('heading', { level: 1, name: 'Mi librería' })).toHaveFocus()
    expect(screen.getByText('Te damos la bienvenida a Sona.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    // No queda en el historial: al volver más tarde no sale otra vez.
    expect(router.state.location.state).toBeNull()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('si ya no existía, el resultado es el mismo', async () => {
    const { user, button } = await openFromLibrary(() => Promise.resolve(err('NOT_FOUND')))
    await user.click(button)
    await user.click(await screen.findByRole('button', { name: 'Borrar' }))
    expect(await screen.findByText(`Se ha borrado «${title}».`)).toBeInTheDocument()
  })

  it('si falla, se queda en la ficha y lo dice', async () => {
    const { user, router, button } = await openFromLibrary(() => Promise.resolve(err('INTERNAL')))
    await user.click(button)
    await user.click(await screen.findByRole('button', { name: 'Borrar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido borrar la canción.')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(router.state.location.pathname).toBe(paths.song(id))
    await expectNoAxeViolations(document.body, { region: true })
  })
})
