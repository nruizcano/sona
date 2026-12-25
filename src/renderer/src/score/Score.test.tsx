import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { composeView } from '@shared/domain/view'
import { balladSample, DRAFT_ID, previewSample } from '../dev/score/samples'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { drawSystem } from './drawSystem'
import { loadMusicFont } from './musicFont'
import { Score } from './Score'
import { stubTextMeasurement } from '../test/vexflow'

vi.mock('./musicFont', () => ({ loadMusicFont: vi.fn(() => Promise.resolve()) }))
vi.mock('./drawSystem', () => ({
  drawSystem: vi.fn((_system, host: HTMLElement) => {
    host.replaceChildren(document.createElement('svg'))
    return { notes: [], measures: [], top: 0, bottom: 0 }
  })
}))

/** Lo que se ve lo decide el test: jsdom no maqueta. */
const observers: { target: Element; notify: (visible: boolean) => void }[] = []

beforeEach(() => {
  stubTextMeasurement()
  observers.length = 0
  vi.mocked(drawSystem).mockClear()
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
      constructor(private readonly callback: (entries: unknown[]) => void) {}
      observe(target: Element): void {
        observers.push({
          target,
          notify: (isIntersecting) => act(() => this.callback([{ isIntersecting }]))
        })
      }
      disconnect(): void {}
    }
  )
})

/** Los sistemas, cuando React ya ha puesto un observador a cada uno. */
async function findSystems(): Promise<HTMLElement[]> {
  const systems = await screen.findAllByRole('img')
  await waitFor(() => expect(observers).toHaveLength(systems.length))
  return systems
}

it('dibuja solo los sistemas que se ven y guarda el hueco de los demás', async () => {
  const { container } = renderWithProviders(
    <Score view={composeView(balladSample)} label="Balada" />
  )
  const systems = await findSystems()
  expect(systems.length).toBeGreaterThan(1)
  expect(screen.getByRole('group', { name: 'Balada' })).toBeInTheDocument()
  expect(systems[0]).toHaveAccessibleName(/^Sistema 1, compases 1 a \d$/)
  expect(drawSystem).not.toHaveBeenCalled()
  expect(systems[1]!.style.height).not.toBe('')

  observers[0]!.notify(true)
  expect(drawSystem).toHaveBeenCalledTimes(1)
  expect(container.querySelectorAll('svg')).toHaveLength(1)
  observers[0]!.notify(false)
  expect(container.querySelectorAll('svg')).toHaveLength(0)
  await expectNoAxeViolations(container)
})

/** Un botón por cada cosa que hace que la partitura se vuelva a pintar. */
function Host(): React.JSX.Element {
  const [, refresh] = useState(0)
  const [draftId, setDraftId] = useState<string>()
  return (
    <>
      <button onClick={() => refresh((count) => count + 1)}>Repintar</button>
      <button onClick={() => setDraftId(DRAFT_ID)}>Ver borrador</button>
      <Score
        view={composeView(previewSample, draftId ? { previewDraftId: draftId } : {})}
        label="Balada"
      />
    </>
  )
}

it('solo redibuja los sistemas que cambian', async () => {
  renderWithProviders(<Host />)
  await findSystems()
  for (const { notify } of [...observers]) notify(true)
  const drawn = vi.mocked(drawSystem).mock.calls.length
  fireEvent.click(screen.getByRole('button', { name: 'Repintar' }))
  expect(drawSystem).toHaveBeenCalledTimes(drawn)

  fireEvent.click(screen.getByRole('button', { name: 'Ver borrador' }))
  expect(screen.getAllByTestId('preview')).toHaveLength(1)
  expect(vi.mocked(drawSystem).mock.calls.length).toBeGreaterThan(drawn)
})

it('avisa si no se puede cargar la fuente', async () => {
  vi.mocked(loadMusicFont).mockRejectedValueOnce(new Error('sin fuente'))
  renderWithProviders(<Score view={composeView(balladSample)} label="Balada" />)
  expect(await screen.findByRole('alert')).toHaveTextContent('fuente musical')
})
