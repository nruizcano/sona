import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, expect, it, vi, type MockInstance } from 'vitest'
import { composeView } from '@shared/domain/view'
import { audioEngine } from '../audio/engine'
import { balladSample } from '../dev/score/samples'
import { editorUiStore } from '../stores/editorUiStore'
import { playbackStore } from '../stores/playbackStore'
import { createFakeEngine } from '../test/audio'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { createSonaMock, ok } from '../test/sonaMock'
import { TransportBar } from './TransportBar'

let load: MockInstance<typeof audioEngine.load>
const setSettings = vi.fn<Window['sona']['workspace']['setSettings']>()

beforeEach(() => {
  // `test/setup.ts` ya ha creado el almacén con este motor: se cambia por dentro.
  const { engine } = createFakeEngine()
  load = vi.spyOn(audioEngine, 'load').mockResolvedValue(undefined)
  for (const method of ['now', 'heard', 'play', 'silence', 'every'] as const) {
    vi.spyOn(audioEngine, method).mockImplementation(engine[method] as never)
  }
  setSettings.mockReset()
  vi.stubGlobal('sona', createSonaMock({ workspace: { setSettings } }))
  editorUiStore.getState().open(
    'a',
    balladSample.measures.map(({ id }) => id)
  )
})

const open = (document = balladSample) =>
  renderWithProviders(<TransportBar document={document} view={composeView(document)} />)

const playButton = () => screen.getByRole('button', { name: 'Reproducir desde aquí' })
const stopButton = () => screen.findByRole('button', { name: 'Parar' })

it('un botón reproduce y para, sin perder el foco y diciéndolo', async () => {
  const user = userEvent.setup()
  const { container } = open()
  // Nada suena ni se carga hasta que se pide (CA6).
  expect(load).not.toHaveBeenCalled()
  await user.click(playButton())
  const stop = await stopButton()
  expect(stop).toHaveFocus()
  expect(screen.getByText('Reproduciendo')).toHaveAttribute('role', 'status')
  // Las notas caen en el modo Reproducir.
  expect(editorUiStore.getState().mode).toBe('playback')
  await expectNoAxeViolations(container)
  await user.click(stop)
  expect(playButton()).toHaveFocus()
  expect(screen.getByText('Parado')).toHaveAttribute('role', 'status')
})

it('Ctrl+Espacio hace lo mismo y no pulsa el botón que tenga el foco', async () => {
  open()
  act(() => editorUiStore.getState().setMode('edit'))
  const next = screen.getByRole('button', { name: 'Compás siguiente' })
  next.focus()
  expect(fireEvent.keyDown(next, { code: 'Space', key: ' ', ctrlKey: true })).toBe(false)
  await stopButton()
  expect(editorUiStore.getState().mode).toBe('edit')
  fireEvent.keyDown(next, { code: 'Space', key: ' ', ctrlKey: true, repeat: true })
  expect(playbackStore.getState().status).toBe('playing')
  fireEvent.keyDown(next, { code: 'Space', key: ' ', ctrlKey: true })
  expect(playbackStore.getState().status).toBe('stopped')
})

it('se eligen el tempo y las manos', async () => {
  const user = userEvent.setup()
  open()
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  act(() => editorUiStore.getState().setMode('playback'))
  await user.selectOptions(screen.getByRole('combobox', { name: 'Tempo al reproducir' }), '50')
  await user.selectOptions(screen.getByRole('combobox', { name: 'Suenan' }), 'Solo la izquierda')
  expect(playbackStore.getState()).toMatchObject({ speed: 50, hands: 'left' })
})

it('en Editar se puede quitar el sonido de las notas', async () => {
  setSettings.mockResolvedValueOnce(ok({ waterfallMode: 'simple', noteSound: false }))
  const user = userEvent.setup()
  const { container } = open()
  act(() => editorUiStore.getState().setMode('edit'))
  const sound = screen.getByRole('switch', { name: 'Oír las notas al elegirlas' })
  expect(sound).toBeChecked()
  await user.click(sound)
  expect(sound).not.toBeChecked()
  expect(setSettings).toHaveBeenCalledWith({ noteSound: false })
  await expectNoAxeViolations(container)
})

it('si el sonido falla, lo dice', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  load.mockRejectedValueOnce(new Error('sin ficheros'))
  const user = userEvent.setup()
  open()
  await user.click(playButton())
  expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido preparar el sonido')
  expect(playButton()).toBeInTheDocument()
})

it('al cambiar la partitura o salir, se para', async () => {
  const user = userEvent.setup()
  const changed = { ...balladSample }
  function Host(): React.JSX.Element {
    const [document, setDocument] = useState(balladSample)
    return (
      <>
        <button onClick={() => setDocument(changed)}>Cambiar</button>
        <TransportBar document={document} view={composeView(document)} />
      </>
    )
  }
  const { unmount } = renderWithProviders(<Host />)
  await user.click(playButton())
  await stopButton()
  await user.click(screen.getByRole('button', { name: 'Cambiar' }))
  await waitFor(() => expect(playbackStore.getState().status).toBe('stopped'))
  await user.click(playButton())
  await stopButton()
  unmount()
  expect(playbackStore.getState().status).toBe('stopped')
})
