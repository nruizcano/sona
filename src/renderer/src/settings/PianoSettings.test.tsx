import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { expectNoAxeViolations } from '../test/axe'
import {
  createFakeMidiInputAccess,
  createFakeMidiPreferenceStorage,
  createTestMidiStore,
  type FakeMidiPreferenceStorage
} from '../test/midi'
import { renderWithRouter } from '../test/router'

afterEach(() => {
  Reflect.deleteProperty(navigator, 'requestMIDIAccess')
})

/** Web MIDI "disponible" para `isMidiSupported()` (el acceso real lo da el almacén de prueba). */
function pretendWebMidi(): void {
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    value: () => Promise.reject(new Error('no se usa')),
    configurable: true
  })
}

const FP30X = { id: 'fp30x', name: 'FP-30X' }
const OTHER = { id: 'kbd', name: 'Teclado USB' }

async function openPiano(
  initial: { id: string; name: string }[],
  locale: 'es' | 'en-GB' = 'es',
  storage: FakeMidiPreferenceStorage | null = null
): Promise<
  ReturnType<typeof renderWithRouter> & { access: ReturnType<typeof createFakeMidiInputAccess> }
> {
  pretendWebMidi()
  const access = createFakeMidiInputAccess(initial)
  const result = renderWithRouter('/settings/piano', {
    midi: createTestMidiStore(access, storage),
    locale
  })
  await screen.findByRole('heading', { level: 1, name: 'Piano' })
  // Espera a que responda el acceso MIDI (el estado inicial es "Buscando…").
  await within(screen.getByRole('main')).findAllByText(
    initial[0]?.name ?? (locale === 'es' ? 'No conectado' : 'Not connected')
  )
  return { ...result, access }
}

function keyOf(midi: number): Element {
  const key = screen.getByRole('img').querySelector(`[data-note="${midi}"]`)
  if (!key) throw new Error(`No hay tecla ${midi}`)
  return key
}

function testStatus(): HTMLElement {
  const section = screen.getByRole('region', { name: 'Prueba del piano' })
  return within(section).getByRole('status')
}

describe('Ajustes › Piano: dispositivo (CA1)', () => {
  it('con un solo piano lo muestra sin selector', async () => {
    await openPiano([FP30X])
    const main = screen.getByRole('main')
    expect(within(main).getByText('FP-30X')).toBeInTheDocument()
    expect(within(main).queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('con varios, ofrece un selector que cambia el piano también en la barra lateral', async () => {
    const { user } = await openPiano([FP30X, OTHER])
    const select = screen.getByRole('combobox', { name: 'Piano que usa Sona' })
    expect(select).toHaveValue('fp30x')
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['FP-30X', 'Teclado USB'])

    // Con teclado: Tab hasta el selector y elegir la otra opción.
    await user.selectOptions(select, 'kbd')
    expect(select).toHaveValue('kbd')
    expect(
      within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', {
        name: 'Piano MIDI: Teclado USB'
      })
    ).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('se alcanza con el teclado', async () => {
    const { user } = await openPiano([FP30X, OTHER])
    const select = screen.getByRole('combobox', { name: 'Piano que usa Sona' })
    for (let i = 0; i < 20 && document.activeElement !== select; i++) await user.tab()
    expect(select).toHaveFocus()
  })

  it('reacciona a conectar y desconectar en caliente', async () => {
    const { access } = await openPiano([])
    const main = screen.getByRole('main')
    expect(
      within(main).getByRole('heading', { name: 'Si Sona no encuentra tu piano' })
    ).toBeVisible()

    act(() => access.connect('fp30x', 'FP-30X'))
    expect(within(main).getByText('FP-30X')).toBeInTheDocument()
    expect(within(main).getByRole('img', { name: /Teclado de piano de 88 teclas/ })).toBeVisible()
    expect(within(main).queryByRole('combobox')).not.toBeInTheDocument()

    act(() => access.connect('kbd', 'Teclado USB'))
    expect(within(main).getByRole('combobox', { name: 'Piano que usa Sona' })).toHaveValue('fp30x')

    act(() => access.disconnect('fp30x'))
    expect(within(main).queryByRole('combobox')).not.toBeInTheDocument()
    expect(within(main).getByText('Teclado USB')).toBeInTheDocument()

    act(() => access.disconnect('kbd'))
    expect(within(main).getByText('No conectado')).toBeInTheDocument()
    expect(within(main).queryByRole('img')).not.toBeInTheDocument()
  })
})

describe('Ajustes › Piano: recordar el piano (SONA-48)', () => {
  it('el selector dice que la elección se recuerda', async () => {
    await openPiano([FP30X, OTHER])
    expect(
      screen.getByRole('combobox', { name: 'Piano que usa Sona' })
    ).toHaveAccessibleDescription(/Sona lo recordará la próxima vez que la abras/)
  })

  it('al elegir otro piano lo guarda, sin avisos', async () => {
    const storage = createFakeMidiPreferenceStorage()
    const { user } = await openPiano([FP30X, OTHER], 'es', storage)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Piano que usa Sona' }), 'kbd')
    await vi.waitFor(() => expect(storage.saved).toEqual(OTHER))
    expect(within(screen.getByRole('main')).queryByText(/no ha podido guardar/)).toBeNull()
  })

  it('si no se puede guardar, usa el piano igual y lo avisa con un estado educado', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const storage = createFakeMidiPreferenceStorage()
    storage.failSaves = true
    const { user } = await openPiano([FP30X, OTHER], 'es', storage)
    const select = screen.getByRole('combobox', { name: 'Piano que usa Sona' })
    await user.selectOptions(select, 'kbd')

    const notice = await screen.findByText(/no ha podido guardar la elección/)
    expect(notice.closest('[role="status"]')).not.toBeNull()
    expect(select).toHaveValue('kbd')
    expect(select).toHaveFocus()
    await expectNoAxeViolations(document.body, { region: true })

    // Si después se guarda bien, el aviso desaparece.
    storage.failSaves = false
    await user.selectOptions(select, 'fp30x')
    await vi.waitFor(() => expect(screen.queryByText(/no ha podido guardar/)).toBeNull())
  })

  it('en en-GB el aviso está traducido', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const storage = createFakeMidiPreferenceStorage()
    storage.failSaves = true
    const { user } = await openPiano([FP30X, OTHER], 'en-GB', storage)
    await user.selectOptions(screen.getByRole('combobox', { name: 'Piano used by Sona' }), 'kbd')
    expect(await screen.findByText(/could not save your choice/)).toBeInTheDocument()
  })
})

describe('Ajustes › Piano: prueba (CA2)', () => {
  it('ilumina las teclas que se tocan; velocidad 0 apaga', async () => {
    const { access } = await openPiano([FP30X])
    expect(keyOf(60)).not.toHaveAttribute('data-active')

    act(() => access.play('fp30x', [0x90, 60, 90]))
    act(() => access.play('fp30x', [0x90, 64, 70]))
    expect(keyOf(60)).toHaveAttribute('data-active', 'none')
    expect(keyOf(64)).toHaveAttribute('data-active', 'none')

    act(() => access.play('fp30x', [0x80, 60, 0]))
    act(() => access.play('fp30x', [0x90, 64, 0]))
    expect(keyOf(60)).not.toHaveAttribute('data-active')
    expect(keyOf(64)).not.toHaveAttribute('data-active')
  })

  it('respeta el pedal de resonancia y lo dice con texto', async () => {
    const { access } = await openPiano([FP30X])
    const main = screen.getByRole('main')
    expect(within(main).getByText('Pedal de resonancia: sin pisar')).toBeInTheDocument()

    act(() => access.play('fp30x', [0xb0, 64, 127]))
    expect(within(main).getByText('Pedal de resonancia: pisado')).toBeInTheDocument()
    act(() => access.play('fp30x', [0x90, 67, 80]))
    act(() => access.play('fp30x', [0x80, 67, 0]))
    expect(keyOf(67)).toHaveAttribute('data-active', 'none')

    act(() => access.play('fp30x', [0xb0, 64, 0]))
    expect(keyOf(67)).not.toHaveAttribute('data-active')
  })

  it('ignora los mensajes de un piano que no es el elegido', async () => {
    const { access, user } = await openPiano([FP30X, OTHER])
    act(() => access.play('kbd', [0x90, 60, 90]))
    expect(keyOf(60)).not.toHaveAttribute('data-active')

    await user.selectOptions(screen.getByRole('combobox'), 'kbd')
    act(() => access.play('kbd', [0x90, 60, 90]))
    expect(keyOf(60)).toHaveAttribute('data-active', 'none')
  })

  it('deja de escuchar el piano al salir de la sección', async () => {
    const { access, router } = await openPiano([FP30X])
    expect(access.messageListenerCount('fp30x')).toBe(1)
    await act(() => router.navigate('/settings/language'))
    expect(access.messageListenerCount('fp30x')).toBe(0)
  })
})

describe('Ajustes › Piano: resumen accesible', () => {
  it('anuncia la última nota en forma larga, sin mover el foco', async () => {
    const { access } = await openPiano([FP30X])
    const status = testStatus()
    expect(status).toHaveTextContent('Toca una tecla para probar.')
    const focused = document.activeElement

    act(() => access.play('fp30x', [0x90, 61, 90]))
    // Lo visible, en forma corta (oculto al lector, que lee la región viva).
    expect(screen.getByText('Recibido: Do♯4')).toHaveAttribute('aria-hidden', 'true')
    expect(
      await within(status.parentElement ?? document.body).findByText('Recibido: do sostenido 4')
    ).toBe(status)
    expect(document.activeElement).toBe(focused)
  })

  it('en en-GB usa los nombres ingleses', async () => {
    const { access } = await openPiano([FP30X], 'en-GB')
    const section = screen.getByRole('region', { name: 'Piano test' })
    const status = within(section).getByRole('status')
    expect(status).toHaveTextContent('Play a key to test.')
    act(() => access.play('fp30x', [0x90, 70, 90]))
    expect(screen.getByText('Received: B♭4')).toBeInTheDocument()
    await within(section).findByText('Received: B flat 4')
    expect(within(section).getByText('Sustain pedal: up')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('el teclado es una imagen con nombre fijo y pasa axe', async () => {
    await openPiano([FP30X])
    expect(
      screen.getByRole('img', {
        name: 'Teclado de piano de 88 teclas. Se iluminan las teclas que suenan.'
      })
    ).toBeInTheDocument()
    expect(screen.getByText('Do4')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })
})

describe('Ajustes › Piano: consejos (CA3)', () => {
  it.each([
    ['es', 'Si Sona no encuentra tu piano', ['USB', 'Enciende el piano', 'DAW', 'otro puerto USB']],
    [
      'en-GB',
      'If Sona cannot find your piano',
      ['USB', 'Switch the piano on', 'DAW', 'another USB port']
    ]
  ] as const)('sin piano muestra los consejos (%s)', async (locale, title, fragments) => {
    await openPiano([], locale)
    const section = screen.getByRole('region', { name: title })
    const tips = within(section).getAllByRole('listitem')
    expect(tips).toHaveLength(4)
    fragments.forEach((fragment, i) => expect(tips[i]).toHaveTextContent(fragment))
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('con piano, los consejos están plegados en un <details> nativo', async () => {
    // Intro y Espacio sobre <summary> los gestiona el navegador; jsdom solo simula el clic.
    const { user } = await openPiano([FP30X])
    const summary = screen.getByText('¿No se iluminan las teclas?')
    const details = summary.closest('details')
    expect(details).not.toHaveAttribute('open')
    await user.click(summary)
    expect(details).toHaveAttribute('open')
    expect(within(details as HTMLElement).getAllByRole('listitem')).toHaveLength(4)
  })

  it('sin Web MIDI explica el motivo y no muestra la prueba', async () => {
    renderWithRouter('/settings/piano')
    expect(await screen.findByText(/Este entorno no ofrece Web MIDI/)).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('con el permiso denegado lo dice', async () => {
    renderWithRouter('/settings/piano', {
      midi: createTestMidiStore(() =>
        Promise.reject(new DOMException('denegado', 'NotAllowedError'))
      )
    })
    expect(await screen.findByText(/Sona no tiene permiso para usar MIDI/)).toBeInTheDocument()
  })
})
