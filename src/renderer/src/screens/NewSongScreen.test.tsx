import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CreateCoverInput, CreateOriginalInput, SongSummary } from '@shared/domain/song'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import { sheetChannels, sheetFromSummary } from '../test/songSheet'

const SONG_ID = '0b6c7a9e-3f1d-4c2b-9a8e-1f2d3c4b5a69'
const NOW = '2026-12-07T10:00:00.000Z'

function coverSummary(input: CreateCoverInput): SongSummary {
  return {
    id: SONG_ID,
    kind: 'cover',
    title: input.title,
    artist: input.artist,
    key: null,
    timeSignature: null,
    tempo: null,
    createdAt: NOW,
    updatedAt: NOW
  }
}

function originalSummary(input: CreateOriginalInput): SongSummary {
  return {
    id: SONG_ID,
    kind: 'original',
    title: input.title,
    artist: null,
    key: input.key,
    timeSignature: input.timeSignature,
    tempo: input.tempo,
    createdAt: NOW,
    updatedAt: NOW
  }
}

/** `window.sona.songs` simulado: crea la canción y devuelve su ficha con `getSheet`. */
function stubSongs() {
  let created: SongSummary | null = null
  const createCover = vi.fn((input: CreateCoverInput) => {
    created = coverSummary(input)
    return Promise.resolve(ok(created))
  })
  const createOriginal = vi.fn((input: CreateOriginalInput) => {
    created = originalSummary(input)
    return Promise.resolve(ok(created))
  })
  const getSheet = vi.fn(() =>
    Promise.resolve(created ? ok(sheetFromSummary(created)) : err('NOT_FOUND'))
  )
  vi.stubGlobal(
    'sona',
    createSonaMock({
      songs: { createCover, createOriginal, ...sheetChannels(getSheet) },
      ai: aiChannels()
    })
  )
  return { createCover, createOriginal, getSheet }
}

afterEach(() => {
  document.title = ''
})

describe('P2 Nueva canción (SONA-24)', () => {
  it('pregunta qué vas a crear: Cover o Composición, sin Importar (M2)', async () => {
    renderWithRouter('/new')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nueva canción' })
    ).toBeInTheDocument()
    expect(document.title).toBe('Nueva canción · Sona')
    const tabs = within(screen.getByRole('tablist', { name: '¿Qué vas a crear?' })).getAllByRole(
      'tab'
    )
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Cover', 'Composición'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('en inglés británico', async () => {
    renderWithRouter('/new', { locale: 'en-GB' })

    expect(await screen.findByRole('heading', { level: 1, name: 'New song' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Original composition' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Artist (optional)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enter manually' })).toBeInTheDocument()
  })
})

/** Abre P2 y pasa de la búsqueda (por defecto, H-020) al cover a mano. */
async function openManualCover() {
  const result = renderWithRouter('/new')
  await screen.findByRole('heading', { level: 1 })
  await result.user.click(screen.getByRole('button', { name: 'Introducir a mano' }))
  return result
}

describe('P2 › Cover a mano (H-022)', () => {
  it('se llega desde la búsqueda con el foco en el título, y se puede volver', async () => {
    const { user } = await openManualCover()

    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveFocus()
    expect(screen.getByRole('textbox', { name: 'Artista' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Buscar' })).toBeNull()
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('button', { name: 'Buscar la canción' }))
    expect(screen.getByRole('textbox', { name: 'Título' })).toHaveFocus()
    expect(screen.getByRole('button', { name: 'Buscar' })).toBeInTheDocument()
  })

  it('crea el cover con el título y el artista recortados y abre su ficha', async () => {
    const { createCover } = stubSongs()
    const { router, user } = await openManualCover()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), '  Yesterday ')
    await user.type(screen.getByRole('textbox', { name: 'Artista' }), 'The Beatles')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))

    expect(createCover).toHaveBeenCalledExactlyOnceWith({
      title: 'Yesterday',
      artist: 'The Beatles'
    })
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Yesterday' })
    expect(router.state.location.pathname).toBe(`/library/songs/${SONG_ID}`)
    expect(h1).toHaveFocus()
    expect(screen.getByText('The Beatles')).toBeInTheDocument()
  })

  it('sin título ni artista, marca los dos campos, enfoca el primero y no envía', async () => {
    const { createCover } = stubSongs()
    const { user } = await openManualCover()

    await user.type(screen.getByRole('textbox', { name: 'Artista' }), '   ')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))

    const title = screen.getByRole('textbox', { name: 'Título' })
    const artist = screen.getByRole('textbox', { name: 'Artista' })
    expect(createCover).not.toHaveBeenCalled()
    expect(title).toHaveFocus()
    expect(title).toHaveAttribute('aria-invalid', 'true')
    expect(title).toHaveAccessibleDescription('Escribe el título.')
    expect(artist).toHaveAttribute('aria-invalid', 'true')
    expect(artist).toHaveAccessibleDescription('Escribe el artista.')
    await expectNoAxeViolations(document.body, { region: true })

    // Al corregir el título, su error desaparece y el foco va al artista.
    await user.type(title, 'Yesterday')
    expect(title).not.toHaveAttribute('aria-invalid')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))
    expect(artist).toHaveFocus()
    expect(createCover).not.toHaveBeenCalled()
  })

  it('rechaza un título demasiado largo con el límite en el mensaje', async () => {
    const { createCover } = stubSongs()
    const { user } = await openManualCover()

    const title = screen.getByRole('textbox', { name: 'Título' })
    await user.click(title)
    await user.paste('a'.repeat(201))
    await user.type(screen.getByRole('textbox', { name: 'Artista' }), 'Alguien')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))

    expect(title).toHaveAccessibleDescription(
      'El título puede tener como mucho 200 caracteres. Acórtalo.'
    )
    expect(createCover).not.toHaveBeenCalled()
  })

  it('si main devuelve un error, lo muestra traducido y deja volver a intentarlo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const createCover = vi
      .fn()
      .mockResolvedValueOnce(err('INTERNAL'))
      .mockImplementation((input: CreateCoverInput) => Promise.resolve(ok(coverSummary(input))))
    vi.stubGlobal(
      'sona',
      createSonaMock({
        ai: aiChannels(),
        songs: {
          createCover,
          ...sheetChannels(() =>
            Promise.resolve(
              ok(sheetFromSummary(coverSummary({ title: 'Yesterday', artist: 'The Beatles' })))
            )
          )
        }
      })
    )
    const { router, user } = await openManualCover()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'Yesterday')
    await user.type(screen.getByRole('textbox', { name: 'Artista' }), 'The Beatles')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
    expect(router.state.location.pathname).toBe('/new')
    await expectNoAxeViolations(document.body, { region: true })

    await user.click(screen.getByRole('button', { name: 'Crear cover' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument()
    expect(createCover).toHaveBeenCalledTimes(2)
  })

  it('si la promesa se rechaza (fallo del puente), muestra el mensaje genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'sona',
      createSonaMock({ songs: { createCover: () => Promise.reject(new Error('puente')) } })
    )
    const { user } = await openManualCover()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'Yesterday')
    await user.type(screen.getByRole('textbox', { name: 'Artista' }), 'The Beatles')
    await user.click(screen.getByRole('button', { name: 'Crear cover' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo ha fallado. Vuelve a intentarlo.'
    )
  })

  it('mientras crea, el botón está ocupado y un segundo envío no hace nada', async () => {
    const song = coverSummary({ title: 'Yesterday', artist: 'The Beatles' })
    const { promise, resolve } = Promise.withResolvers<ReturnType<typeof ok<SongSummary>>>()
    const createCover = vi.fn(() => promise)
    vi.stubGlobal(
      'sona',
      createSonaMock({
        ai: aiChannels(),
        songs: {
          createCover,
          ...sheetChannels(() => Promise.resolve(ok(sheetFromSummary(song))))
        }
      })
    )
    const { user } = await openManualCover()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'Yesterday')
    await user.type(screen.getByRole('textbox', { name: 'Artista' }), 'The Beatles')
    const submit = screen.getByRole('button', { name: 'Crear cover' })
    await user.click(submit)
    await user.click(submit)
    await user.keyboard('{Enter}')

    expect(createCover).toHaveBeenCalledTimes(1)
    expect(submit).toHaveAttribute('aria-busy', 'true')
    expect(submit).toHaveTextContent('Cargando…')

    resolve(ok(song))
    expect(await screen.findByRole('heading', { level: 1, name: 'Yesterday' })).toBeInTheDocument()
    expect(createCover).toHaveBeenCalledTimes(1)
  })
})

describe('P2 › Composición (H-021)', () => {
  async function openOriginalTab() {
    const result = renderWithRouter('/new')
    await screen.findByRole('heading', { level: 1 })
    await result.user.click(screen.getByRole('tab', { name: 'Composición' }))
    return result
  }

  it('empieza en do mayor, 4/4 y 90 BPM, con el pulso explicado', async () => {
    await openOriginalTab()

    const key = screen.getByRole('combobox', { name: 'Tonalidad' })
    expect(key).toHaveValue('C:major')
    expect(within(key).getByRole('option', { selected: true })).toHaveTextContent('Do mayor')
    expect(screen.getByRole('group', { name: 'Compás' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Numerador' })).toHaveValue('4')
    expect(screen.getByRole('combobox', { name: 'Denominador' })).toHaveValue('4')
    const tempo = screen.getByRole('textbox', { name: 'Tempo (BPM)' })
    expect(tempo).toHaveValue('90')
    expect(tempo).toHaveAccessibleDescription('Pulsos por minuto; el pulso es la negra.')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('solo ofrece tonalidades con armadura real, en dos grupos', async () => {
    await openOriginalTab()

    const key = screen.getByRole('combobox', { name: 'Tonalidad' })
    const groups = within(key).getAllByRole('group')
    expect(groups.map((group) => group.getAttribute('label'))).toEqual(['Mayores', 'Menores'])
    expect(within(groups[0]!).getAllByRole('option')).toHaveLength(15)
    expect(within(groups[1]!).getAllByRole('option')).toHaveLength(15)
    // Nombre accesible en forma larga; texto visible con el signo.
    const eFlat = within(groups[0]!).getByRole('option', { name: 'mi bemol mayor' })
    expect(eFlat).toHaveTextContent('Mi♭ mayor')
    expect(within(key).queryByRole('option', { name: 'sol sostenido mayor' })).toBeNull()
    expect(within(groups[1]!).getByRole('option', { name: 'la sostenido menor' })).toBeTruthy()
  })

  it('con las notas en letras, las tonalidades salen en letras', async () => {
    const { user } = renderWithRouter('/new', { noteNaming: 'letters' })
    await screen.findByRole('heading', { level: 1 })
    await user.click(screen.getByRole('tab', { name: 'Composición' }))

    const key = screen.getByRole('combobox', { name: 'Tonalidad' })
    expect(within(key).getByRole('option', { selected: true })).toHaveTextContent('C mayor')
  })

  it('crea la composición con los datos elegidos y abre su ficha', async () => {
    const { createOriginal } = stubSongs()
    const { router, user } = await openOriginalTab()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'Nana para Lucía')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Tonalidad' }), 'Eb:major')
    const beats = screen.getByRole('textbox', { name: 'Numerador' })
    await user.clear(beats)
    await user.type(beats, '6')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Denominador' }), '8')
    const tempo = screen.getByRole('textbox', { name: 'Tempo (BPM)' })
    expect(tempo).toHaveAccessibleDescription(
      'Pulsos por minuto; el pulso es la negra con puntillo.'
    )
    await user.clear(tempo)
    await user.type(tempo, '60')
    await user.click(screen.getByRole('button', { name: 'Crear composición' }))

    expect(createOriginal).toHaveBeenCalledExactlyOnceWith({
      title: 'Nana para Lucía',
      key: { tonic: 'Eb', mode: 'major' },
      timeSignature: { beats: 6, beatType: 8 },
      tempo: { bpm: 60 }
    })
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Nana para Lucía' })
    expect(h1).toHaveFocus()
    expect(router.state.location.pathname).toBe(`/library/songs/${SONG_ID}`)
    expect(screen.getByText('Composición propia')).toBeInTheDocument()
    expect(screen.getByText('♩. = 60')).toBeInTheDocument()
  })

  it('con los valores por defecto envía do mayor, 4/4 y 90', async () => {
    const { createOriginal } = stubSongs()
    const { user } = await openOriginalTab()

    await user.type(screen.getByRole('textbox', { name: 'Título' }), 'Boceto')
    await user.click(screen.getByRole('button', { name: 'Crear composición' }))

    expect(createOriginal).toHaveBeenCalledExactlyOnceWith({
      title: 'Boceto',
      key: { tonic: 'C', mode: 'major' },
      timeSignature: { beats: 4, beatType: 4 },
      tempo: { bpm: 90 }
    })
  })

  it('valida el numerador y el tempo, y enfoca el primer campo con error', async () => {
    const { createOriginal } = stubSongs()
    const { user } = await openOriginalTab()

    const beats = screen.getByRole('textbox', { name: 'Numerador' })
    const tempo = screen.getByRole('textbox', { name: 'Tempo (BPM)' })
    await user.clear(beats)
    await user.type(beats, '0')
    await user.clear(tempo)
    await user.type(tempo, '500')
    await user.click(screen.getByRole('button', { name: 'Crear composición' }))

    const title = screen.getByRole('textbox', { name: 'Título' })
    expect(title).toHaveFocus()
    expect(title).toHaveAccessibleDescription('Escribe el título.')
    expect(beats).toHaveAttribute('aria-invalid', 'true')
    expect(beats).toHaveAccessibleDescription('Escribe un número entero del 1 al 32.')
    expect(tempo).toHaveAttribute('aria-invalid', 'true')
    expect(tempo).toHaveAccessibleDescription(
      'Pulsos por minuto. Escribe un número entero del 20 al 400.'
    )
    await expectNoAxeViolations(document.body, { region: true })

    await user.type(title, 'Boceto')
    await user.click(screen.getByRole('button', { name: 'Crear composición' }))
    expect(beats).toHaveFocus()

    await user.clear(beats)
    await user.type(beats, '3')
    await user.click(screen.getByRole('button', { name: 'Crear composición' }))
    expect(tempo).toHaveFocus()
    expect(createOriginal).not.toHaveBeenCalled()
  })
})
