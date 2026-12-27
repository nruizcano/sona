import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { balladSample } from '../dev/score/samples'
import { editorUiStore } from '../stores/editorUiStore'
import { workspaceSettingsStore } from '../stores/workspaceSettingsStore'
import { MidiConnectionContext } from '../midi/useMidiConnection'
import { expectNoAxeViolations } from '../test/axe'
import { createFakeMidiInputAccess, createTestMidiStore } from '../test/midi'
import { renderWithProviders } from '../test/render'
import { createSonaMock, err, ok } from '../test/sonaMock'
import type { StageRendererOptions } from '../waterfall/stageRenderer'
import { createStageRenderer } from '../waterfall/stageRenderer'
import { WorkspaceStage } from './WorkspaceStage'

const invalidate = vi.fn()
const dispose = vi.fn()
vi.mock('../waterfall/stageRenderer', () => ({
  createStageRenderer: vi.fn(() => ({ invalidate, dispose }))
}))

const setSettings = vi.fn<Window['sona']['workspace']['setSettings']>()

beforeEach(() => {
  vi.mocked(createStageRenderer).mockClear()
  invalidate.mockClear()
  setSettings.mockReset()
  vi.stubGlobal('sona', createSonaMock({ workspace: { setSettings } }))
})

const root = document.documentElement
afterEach(() => {
  root.style.removeProperty('--sona-fx-intensity')
  root.removeAttribute('data-motion')
})

/** Lo último que se ha puesto a dibujar. */
const drawing = (): StageRendererOptions => vi.mocked(createStageRenderer).mock.lastCall![0]

async function open() {
  const access = createFakeMidiInputAccess([{ id: 'p', name: 'FP-30X' }])
  const midi = createTestMidiStore(access)
  const result = renderWithProviders(
    <MidiConnectionContext value={midi}>
      <WorkspaceStage document={balladSample} />
    </MidiConnectionContext>
  )
  await waitFor(() => expect(access.messageListenerCount('p')).toBe(1))
  return { ...result, access }
}

it('lo que se toca sube en la cascada, sin que React dibuje otra vez', async () => {
  const { access, container } = await open()
  const { scene } = drawing()
  const renderers = vi.mocked(createStageRenderer).mock.calls.length
  act(() => access.play('p', [0x90, 60, 90], 2000))
  expect(invalidate).toHaveBeenCalled()
  expect(scene.frame(2.5)).toMatchObject({
    direction: 'up',
    time: 2.5,
    notes: [{ midi: 60, hand: 'none', start: 2, end: null }]
  })
  expect(createStageRenderer).toHaveBeenCalledTimes(renderers)
  expect(
    screen.getByRole('img', { name: 'Las notas que tocas suben desde sus teclas' })
  ).toBeInTheDocument()
  await expectNoAxeViolations(container)
})

it('si el piano se desconecta, lo pulsado se suelta', async () => {
  const { access } = await open()
  act(() => access.play('p', [0x90, 60, 90], 0))
  expect(drawing().scene.frame(1).keys.size).toBe(1)
  act(() => access.disconnect('p'))
  await waitFor(() => expect(drawing().scene.frame(1).keys.size).toBe(0))
})

it('en Reproducir, las notas de la partitura caen desde el compás del cursor', async () => {
  await open()
  act(() =>
    editorUiStore.setState({ mode: 'playback', cursorMeasureId: balladSample.measures[1]!.id })
  )
  const { direction, time, notes } = drawing().scene.frame(0)
  expect(direction).toBe('down')
  expect(time).toBeGreaterThan(0)
  expect(notes.length).toBeGreaterThan(0)
  expect(
    screen.getByRole('img', { name: 'Las notas de la partitura caen hacia sus teclas' })
  ).toBeInTheDocument()
})

it('sin animación solo queda el teclado, y avisa si no se puede guardar', async () => {
  setSettings.mockResolvedValueOnce(ok({ waterfallMode: 'none', noteSound: true }))
  const user = userEvent.setup()
  await open()
  const select = screen.getByRole('combobox', { name: 'Cascada' })
  expect(drawing().waterfall).toBeInstanceOf(HTMLCanvasElement)
  await user.selectOptions(select, 'Sin animación')
  expect(setSettings).toHaveBeenCalledWith({ waterfallMode: 'none' })
  expect(drawing().waterfall).toBeNull()
  expect(screen.getAllByRole('img')).toHaveLength(1)

  setSettings.mockResolvedValueOnce(err('INTERNAL'))
  await user.selectOptions(select, 'Simple')
  expect(await screen.findByText(/No se ha podido guardar tu elección/)).toHaveAttribute(
    'role',
    'status'
  )
  expect(drawing().waterfall).toBeInstanceOf(HTMLCanvasElement)
})

it('la mágica solo adorna lo que se toca, y se puede elegir', async () => {
  root.style.setProperty('--sona-fx-intensity', '1')
  setSettings.mockResolvedValueOnce(ok({ waterfallMode: 'magic', noteSound: true }))
  const user = userEvent.setup()
  await open()
  expect(drawing().magic).toBeNull()
  await user.selectOptions(screen.getByRole('combobox', { name: 'Cascada' }), 'Mágica')
  expect(setSettings).toHaveBeenCalledWith({ waterfallMode: 'magic' })
  expect(drawing().magic).not.toBeNull()
  // En Reproducir no se ofrece; al volver, sigue elegida.
  act(() => editorUiStore.setState({ mode: 'playback' }))
  expect(drawing().magic).toBeNull()
  const select = screen.getByRole('combobox', { name: 'Cascada' })
  expect(select).toHaveDisplayValue('Simple')
  expect(within(select).queryByRole('option', { name: 'Mágica' })).not.toBeInTheDocument()
  act(() => editorUiStore.setState({ mode: 'play' }))
  expect(select).toHaveDisplayValue('Mágica')
  expect(drawing().magic).not.toBeNull()
})

it('con movimiento reducido o alto contraste, la mágica pasa a la simple y lo dice', async () => {
  root.style.setProperty('--sona-fx-intensity', '1')
  workspaceSettingsStore.setState({ waterfallMode: 'magic' })
  await open()
  expect(drawing().magic).not.toBeNull()
  // Los tokens dejan la luz a 0 con esos ajustes.
  act(() => {
    root.style.setProperty('--sona-fx-intensity', '0')
    root.setAttribute('data-motion', 'reduce')
  })
  expect(await screen.findByText(/la cascada mágica se ve como la simple/)).toHaveAttribute(
    'role',
    'status'
  )
  expect(drawing().magic).toBeNull()
  expect(drawing().waterfall).toBeInstanceOf(HTMLCanvasElement)
})

it('si va lenta, pasa a la simple, lo dice y se puede volver a probar', async () => {
  root.style.setProperty('--sona-fx-intensity', '1')
  setSettings.mockResolvedValue(ok({ waterfallMode: 'simple', noteSound: true }))
  workspaceSettingsStore.setState({ waterfallMode: 'magic' })
  const user = userEvent.setup()
  await open()
  act(() => drawing().magic!.onSlow())
  expect(screen.getByText(/va lenta en este equipo/)).toBeInTheDocument()
  expect(drawing().magic).toBeNull()
  const select = screen.getByRole('combobox', { name: 'Cascada' })
  await user.selectOptions(select, 'Simple')
  await user.selectOptions(select, 'Mágica')
  expect(screen.queryByText(/va lenta en este equipo/)).not.toBeInTheDocument()
  expect(drawing().magic).not.toBeNull()
})
