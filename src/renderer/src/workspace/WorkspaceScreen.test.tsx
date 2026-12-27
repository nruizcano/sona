import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEmptyScore } from '@shared/domain/createScore'
import type { OpenArrangement } from '@shared/domain/openArrangement'
import type { ScoreDocument } from '@shared/domain/score'
import { balladSample } from '../dev/score/samples'
import { drawSystem } from '../score/drawSystem'
import { documentStore } from '../stores/documentStore'
import { editorUiStore } from '../stores/editorUiStore'
import { playbackStore } from '../stores/playbackStore'
import { workspaceSettingsStore } from '../stores/workspaceSettingsStore'
import { expectNoAxeViolations } from '../test/axe'
import { createFakeMidiInputAccess, createTestMidiStore } from '../test/midi'
import { renderWithRouter, type RenderWithRouterResult } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { stubTextMeasurement } from '../test/vexflow'

vi.mock('../score/musicFont', () => ({ loadMusicFont: vi.fn(() => Promise.resolve()) }))
vi.mock('../score/drawSystem', () => ({
  drawSystem: vi.fn(() => ({ notes: [], measures: [], top: 0, bottom: 0 }))
}))

const ID = '7d1e2f3a-4b5c-4d6e-8f70-819a2b3c4d5e'
const SONG_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'

let nextId = 0
const emptyScore = createEmptyScore({
  key: { tonic: 'C', mode: 'major' },
  time: { beats: 6, beatType: 8 },
  bpm: 72,
  measureCount: 16,
  newId: () => `id-${nextId++}`
})

const arrangement = (document: ScoreDocument): OpenArrangement => ({
  id: ID,
  name: 'Sencillo',
  song: { id: SONG_ID, title: 'Yesterday' },
  revision: 0,
  document
})

const get = vi.fn<Window['sona']['arrangements']['get']>()
const saveDocument = vi.fn<Window['sona']['arrangements']['saveDocument']>()

beforeEach(() => {
  stubTextMeasurement()
  vi.mocked(drawSystem).mockClear()
  get.mockReset().mockResolvedValue(ok(arrangement(balladSample)))
  vi.stubGlobal(
    'sona',
    createSonaMock({
      arrangements: { get, saveDocument },
      workspace: {
        getSettings: () => Promise.resolve(ok({ waterfallMode: 'simple', noteSound: true }))
      }
    })
  )
  saveDocument.mockReset().mockResolvedValue(ok({ revision: 1 }))
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: (entries: unknown[]) => void) {}
      observe(): void {
        this.callback([{ contentRect: { width: 900 } }])
      }
      disconnect(): void {}
    }
  )
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  )
})

async function open(piano = false): Promise<RenderWithRouterResult> {
  const result = renderWithRouter(`/library/arrangements/${ID}`, {
    midi: createTestMidiStore(createFakeMidiInputAccess(piano ? [{ id: 'p', name: 'FP-30X' }] : []))
  })
  await screen.findByRole('group', { name: 'Modo' })
  return result
}

const mode = (name: string): HTMLElement => screen.getByRole('button', { name })
const cursorSystem = (): Element | null | undefined =>
  document.querySelector('[data-cursor]')?.closest('[role="img"]')

describe('espacio de trabajo (SONA-60)', () => {
  it('enseña el nombre del arreglo en la barra y en la ventana, y el enlace a su ficha', async () => {
    const { container } = await open()
    expect(get).toHaveBeenCalledWith({ id: ID })
    expect(screen.getByRole('heading', { level: 1, name: 'Sencillo' })).toBeInTheDocument()
    expect(document.title).toBe('Sencillo · Sona')
    expect(screen.getByRole('link', { name: 'Ficha de Yesterday' })).toHaveAttribute(
      'href',
      `/library/songs/${SONG_ID}`
    )
    await screen.findByRole('group', { name: 'Partitura' })
    await expectNoAxeViolations(container)
  })

  it('cambia de modo con el selector y con los atajos, y cada modo reparte las zonas', async () => {
    const { user } = await open()
    const waterfall = screen.getByRole('region', { name: 'Cascada' })
    const piano = screen.getByRole('region', { name: 'Piano' })
    expect(mode('Tocar/Grabar')).toHaveAttribute('aria-pressed', 'true')

    await user.click(mode('Editar'))
    expect(mode('Editar')).toHaveAttribute('aria-pressed', 'true')
    expect(mode('Tocar/Grabar')).toHaveAttribute('aria-pressed', 'false')
    expect(waterfall).toHaveClass('hidden')
    expect(piano).toHaveClass('hidden')

    await user.keyboard('{Control>}3{/Control}')
    expect(mode('Reproducir')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Modo Reproducir')).toHaveAttribute('role', 'status')
    // Son las mismas zonas: no se han vuelto a montar.
    expect(waterfall).toBeInTheDocument()
    expect(waterfall).not.toHaveClass('hidden')
    expect(piano).not.toHaveClass('hidden')

    // AltGr+2 escribe «@» en un teclado español: no es el atajo.
    await user.keyboard('{Control>}{Alt>}2{/Alt}{/Control}')
    expect(mode('Reproducir')).toHaveAttribute('aria-pressed', 'true')
  })

  it('mueve el cursor con los botones y con un clic, y lo conserva al cambiar de modo', async () => {
    const { user } = await open()
    const last = balladSample.measures.length
    const previous = screen.getByRole('button', { name: 'Compás anterior' })
    const next = screen.getByRole('button', { name: 'Compás siguiente' })
    await waitFor(() => expect(cursorSystem()).toHaveAccessibleName(/^Sistema 1,/))
    expect(previous).toHaveAttribute('aria-disabled', 'true')

    await user.click(next)
    expect(screen.getByText(`Compás 2 de ${last}`, { selector: '[role=status]' })).toBeVisible()
    expect(editorUiStore.getState().cursorMeasureId).toBe(balladSample.measures[1]!.id)
    await user.keyboard('{Control>}2{/Control}')
    expect(editorUiStore.getState().cursorMeasureId).toBe(balladSample.measures[1]!.id)

    // Un clic al principio del segundo sistema lleva el cursor a su primer compás.
    const second = screen.getByRole('img', { name: /^Sistema 2,/ })
    fireEvent.click(second, { clientX: 100, clientY: 50 })
    expect(cursorSystem()).toBe(second)

    // En el último compás el botón no hace nada, pero conserva el foco.
    act(() => editorUiStore.getState().setCursor(balladSample.measures.at(-1)!.id))
    await user.click(next)
    expect(next).toHaveFocus()
    expect(next).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getAllByText(`Compás ${last} de ${last}`)).not.toHaveLength(0)
  })

  it('con la partitura vacía o sin piano explica qué se puede hacer', async () => {
    get.mockResolvedValue(ok(arrangement(emptyScore)))
    const { user, container } = await open()
    expect(screen.getByText(/Lo que grabes con el piano aparecerá en ella/)).toBeInTheDocument()
    expect(screen.getByText(/No hay ningún piano conectado/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Conectar el piano' })).toHaveAttribute(
      'href',
      '/settings/piano'
    )
    await expectNoAxeViolations(container)
    await user.click(mode('Editar'))
    expect(screen.getByText(/Añade notas con el ratón o con el teclado/)).toBeInTheDocument()
    expect(screen.queryByText(/No hay ningún piano conectado/)).not.toBeInTheDocument()
    await user.click(mode('Reproducir'))
    expect(screen.getByText(/no hay nada que reproducir/)).toBeInTheDocument()
  })

  it('con piano y con notas no hay nada que explicar', async () => {
    await open(true)
    expect(screen.queryByText(/está vacía|ningún piano/)).not.toBeInTheDocument()
  })

  it('la barra de transporte usa controles más grandes y dice el compás y el tempo', async () => {
    get.mockResolvedValue(ok(arrangement(emptyScore)))
    await open()
    const transport = screen.getByRole('group', { name: 'Transporte' })
    expect(transport).toHaveAttribute('data-controls', 'larger')
    expect(within(transport).getByText('6/8')).toBeInTheDocument()
    expect(within(transport).getByText('Compás de 6 por 8')).toBeInTheDocument()
    expect(within(transport).getByText(/^Tempo: negra con puntillo = 72$/)).toBeInTheDocument()
  })

  it('si no se puede leer lo dice y deja reintentar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    get.mockRejectedValueOnce(new Error('puente'))
    const { user } = renderWithRouter(`/library/arrangements/${ID}`)
    await user.click(await screen.findByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Sencillo' })).toBeInTheDocument()
  })

  it('si el arreglo ya no existe, lleva a Mi librería', async () => {
    get.mockResolvedValue(err('NOT_FOUND'))
    renderWithRouter(`/library/arrangements/${ID}`)
    expect(await screen.findByText(/Puede que se haya borrado/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Mi librería' })).toHaveAttribute(
      'href',
      '/library'
    )
  })

  const edit = (): void =>
    act(() =>
      documentStore.getState().commit('tempo', ({ measures }) => {
        measures[0]!.tempo!.bpm += 1
      })
    )

  it('deshace y rehace con los botones y con el teclado, y lo anuncia (SONA-62)', async () => {
    const { user, container } = await open()
    const undo = screen.getByRole('button', { name: 'Deshacer (Ctrl+Z)' })
    const redo = screen.getByRole('button', { name: 'Rehacer (Ctrl+Y)' })
    const steps = (): [number, number] => {
      const { past, future } = documentStore.getState()
      return [past.length, future.length]
    }
    const status = { selector: '[role=status] *' }
    expect(undo).toHaveAttribute('aria-disabled', 'true')
    expect(redo).toHaveAttribute('aria-disabled', 'true')
    edit()
    edit()
    expect(undo).toHaveAttribute('aria-disabled', 'false')

    await user.click(undo)
    const first = screen.getByText('Deshecho: cambio de tempo', status)
    await user.keyboard('{Control>}z{/Control}')
    expect(steps()).toEqual([0, 2])
    // Es otro nodo: el segundo anuncio, igual, también se lee.
    expect(screen.getByText('Deshecho: cambio de tempo', status)).not.toBe(first)
    expect(undo).toHaveFocus()
    await expectNoAxeViolations(container)
    await user.keyboard('{Control>}z{/Control}')
    expect(screen.getByText('No hay nada que deshacer', status)).toBeInTheDocument()

    await user.keyboard('{Control>}y{/Control}')
    expect(screen.getByText('Rehecho: cambio de tempo', status)).toBeInTheDocument()
    await user.keyboard('{Control>}{Shift>}Z{/Shift}{/Control}')
    expect(steps()).toEqual([2, 0])
    expect(redo).toHaveAttribute('aria-disabled', 'true')
  })

  it('en un campo de texto, Ctrl+Z no toca la partitura', async () => {
    await open()
    edit()
    const input = document.body.appendChild(document.createElement('input'))
    fireEvent.keyDown(input, { key: 'z', ctrlKey: true })
    input.remove()
    expect(documentStore.getState().past).toHaveLength(1)
  })

  describe('guardado automático (SONA-61)', () => {
    it('dice «Guardando…» y «Guardado», y solo anuncia el final', async () => {
      const { user } = await open()
      expect(screen.getByText('Guardado')).not.toHaveAttribute('role')
      edit()
      expect(screen.getByText('Guardando…')).not.toHaveAttribute('role')
      expect(document.querySelector('[data-loader=ring]')).toBeInTheDocument()
      expect(saveDocument).not.toHaveBeenCalled()
      // Cambiar de modo guarda sin esperar.
      await user.click(mode('Editar'))
      expect(await screen.findByText('Guardado', { selector: '[role=status]' })).toBeInTheDocument()
      expect(saveDocument).toHaveBeenCalledTimes(1)
    })

    it('guarda al perder el foco la ventana y antes de cerrarla', async () => {
      const close = vi.spyOn(window, 'close').mockImplementation(() => {})
      await open()
      edit()
      fireEvent.blur(window)
      await waitFor(() => expect(screen.queryByText('Guardando…')).not.toBeInTheDocument())
      expect(saveDocument).toHaveBeenCalledTimes(1)
      // Sin nada pendiente se cierra sin más.
      expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(true)

      edit()
      expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false)
      await waitFor(() => expect(close).toHaveBeenCalledTimes(1))
      expect(saveDocument).toHaveBeenCalledTimes(2)
    })

    it('al salir guarda primero', async () => {
      const { user, router } = await open()
      edit()
      await user.click(screen.getByRole('link', { name: 'Ajustes' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/settings/piano'))
      expect(saveDocument).toHaveBeenCalledTimes(1)
    })

    it('si no puede guardar avisa, deja reintentar y pregunta antes de salir', async () => {
      saveDocument.mockResolvedValue(err('INTERNAL'))
      const { user, router, container } = await open()
      edit()
      fireEvent.blur(window)
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('No se han podido guardar los últimos cambios')
      expect(screen.getByText('Sin guardar')).toBeInTheDocument()
      await expectNoAxeViolations(container)

      await user.click(screen.getByRole('link', { name: 'Ajustes' }))
      const dialog = await screen.findByRole('alertdialog', { name: '¿Salir sin guardar?' })
      await user.click(within(dialog).getByRole('button', { name: 'Seguir aquí' }))
      expect(router.state.location.pathname).toBe(`/library/arrangements/${ID}`)
      await waitFor(() => expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveFocus())

      saveDocument.mockResolvedValue(ok({ revision: 1 }))
      await user.click(await screen.findByRole('button', { name: 'Volver a guardar' }))
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    })

    it('se puede salir perdiendo los cambios', async () => {
      saveDocument.mockResolvedValue(err('INTERNAL'))
      const { user, router } = await open()
      edit()
      await user.click(screen.getByRole('link', { name: 'Ajustes' }))
      await user.click(await screen.findByRole('button', { name: 'Salir y perderlos' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/settings/piano'))
    })

    it('si hay una versión guardada más nueva, ofrece abrirla', async () => {
      saveDocument.mockResolvedValue(err('CONFLICT', { currentRevision: 9 }))
      const { user } = await open()
      edit()
      fireEvent.blur(window)
      await user.click(await screen.findByRole('button', { name: 'Descartar y abrir la guardada' }))
      await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
      expect(await screen.findByText('Guardado')).toBeInTheDocument()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })
  })

  it('la barra lateral se pliega y se despliega a mano', async () => {
    const { user } = await open()
    await user.click(screen.getByRole('button', { name: 'Plegar la barra lateral' }))
    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(nav).queryByText('Mi librería')).not.toBeInTheDocument()
    expect(within(nav).getByRole('link', { name: 'Mi librería' })).toBeInTheDocument()
    const unfold = screen.getByRole('button', { name: 'Desplegar la barra lateral' })
    expect(unfold).toHaveFocus()
    await user.click(unfold)
    expect(within(nav).getByText('Mi librería')).toBeInTheDocument()
  })
})

it('en desarrollo se pueden poner notas de ejemplo para escucharlas (SONA-68)', async () => {
  get.mockResolvedValue(ok(arrangement(emptyScore)))
  const { user } = await open()
  const play = screen.getByRole('button', { name: 'Reproducir desde aquí' })
  expect(play).toHaveAttribute('aria-disabled', 'true')
  await user.click(screen.getByRole('button', { name: 'Poner notas de ejemplo (prueba)' }))
  await waitFor(() => expect(play).toHaveAttribute('aria-disabled', 'false'))
  expect(editorUiStore.getState().cursorMeasureId).toBe(balladSample.measures[0]!.id)
})

it('en Editar, una nota suena al hacer clic en ella, si está activado (H-048 CA6)', async () => {
  const preview = vi.fn(() => Promise.resolve())
  playbackStore.setState({ preview })
  const chord = balladSample.measures[0]!.staves[0].voices[0].events[0]!
  const note = chord.kind === 'chord' ? chord.notes[0]! : undefined
  vi.mocked(drawSystem).mockReturnValue({
    notes: [
      {
        noteId: note!.id,
        eventId: chord.id,
        measureId: balladSample.measures[0]!.id,
        x: 100,
        y: 50,
        width: 12,
        height: 10
      }
    ],
    measures: [],
    top: 0,
    bottom: 0
  })
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly callback: (entries: unknown[]) => void) {}
      observe(): void {
        this.callback([{ isIntersecting: true }])
      }
      disconnect(): void {}
    }
  )
  const { user } = await open()
  const system = await screen.findByRole('img', { name: /^Sistema 1,/ })
  fireEvent.click(system, { clientX: 105, clientY: 55 })
  expect(preview).not.toHaveBeenCalled()
  await user.click(mode('Editar'))
  fireEvent.click(system, { clientX: 105, clientY: 55 })
  expect(preview).toHaveBeenCalledExactlyOnceWith(note!.midi)
  expect(editorUiStore.getState().selection).toEqual([note!.id])
  act(() => workspaceSettingsStore.setState({ noteSound: false }))
  fireEvent.click(system, { clientX: 105, clientY: 55 })
  expect(preview).toHaveBeenCalledOnce()
})
