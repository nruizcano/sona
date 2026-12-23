import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ChordSection, ChordsValue } from '@shared/domain/songFacts'
import type { SongSheet } from '@shared/domain/songSheet'
import { aiChannels } from '../test/aiSpend'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  COVER_SHEET,
  done,
  noAiCost,
  ORIGINAL_SHEET,
  SHEET_SONG_ID,
  sheetValue,
  sheetWith
} from '../test/songSheet'

/** Ver y escribir los acordes por secciones (P3; SONA-38, H-033). */

type Songs = Window['sona']['songs']

const PATH = `/library/songs/${SHEET_SONG_ID}`

function chordSection(
  type: ChordSection['type'],
  occurrence: number,
  progression: string | null,
  changes: Partial<ChordSection> = {}
): ChordSection {
  return { type, occurrence, key: null, progression, confidence: 'medium', ...changes }
}

const CHORDS_VALUE: ChordsValue = {
  sections: [
    chordSection('verse', 1, '| C . G . | Bb/D |', { confidence: 'high' }),
    chordSection('verse', 2, '| Am |'),
    chordSection('bridge', 1, null, { confidence: 'low', key: { tonic: 'D', mode: 'major' } })
  ]
}
const CHORDS = sheetValue(CHORDS_VALUE, { provenance: { kind: 'ai', model: 'claude' } })
const SHEET = sheetWith(COVER_SHEET, { fields: { chords: [CHORDS] }, sourceFetch: done() })

async function openSheet(sheet: SongSheet, overrides: Partial<Songs> = {}) {
  const editFieldValue = vi.fn<Songs['editFieldValue']>(() => Promise.resolve(ok(sheet)))
  const songs = {
    getSheet: () => Promise.resolve(ok(sheet)),
    list: () => Promise.resolve(ok({ songs: [] })),
    onSheetChanged: () => () => undefined,
    getAiCost: noAiCost,
    editFieldValue,
    ...overrides
  }
  vi.stubGlobal('sona', createSonaMock({ songs, ai: aiChannels() }))
  const rendered = renderWithRouter(PATH)
  await screen.findByRole('heading', { level: 1, name: sheet.song.title })
  return { ...rendered, editFieldValue }
}

function chordsRegion(): HTMLElement {
  return screen.getByRole('region', { name: 'Estructura y acordes' })
}
function liveRegion(): HTMLElement {
  return within(screen.getByRole('main')).getAllByRole('status').at(-1)!
}
function row(name: string): HTMLElement {
  return screen.getByRole('group', { name })
}
function field(name: string): HTMLElement {
  return within(row(name)).getByRole('textbox', { name: 'Acordes' })
}

describe('P3 Acordes (H-033)', () => {
  it('por secciones, con etiqueta, compases, tonalidad si modula y confianza en texto', async () => {
    await openSheet(SHEET)
    const items = within(
      within(chordsRegion()).getByRole('list', { name: 'Acordes por secciones' })
    ).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(items[0]!).getByText('Estrofa 1')).toBeInTheDocument()
    expect(within(items[0]!).getByText('| B♭/D |').parentElement).toHaveAttribute(
      'aria-hidden',
      'true'
    )
    expect(
      within(items[0]!).getByText(/^compás 1: do mayor; sol mayor\. compás 2: si bemol/)
    ).toHaveClass('sr-only')
    expect(items[0]).toHaveTextContent('Confianza de la IA: alta')
    expect(items[2]).toHaveTextContent('Puente')
    expect(items[2]).toHaveTextContent('Tonalidad de esta sección: Re mayor')
    expect(items[2]).toHaveTextContent('Acordes no conocidos.')
    expect(items[2]).toHaveTextContent('Confianza de la IA: baja')
    // Antes de la lista: debajo parecería solo de la última sección (SONA-51).
    const provenance = within(chordsRegion()).getByText('IA, por verificar')
    expect(
      provenance.compareDocumentPosition(items[0]!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      within(chordsRegion()).getByRole('button', { name: 'Marcar como verificado' })
    ).toHaveAccessibleDescription('IA, por verificar')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('estructura sin acordes: lista las secciones y lo dice una sola vez (H-036)', async () => {
    const [chords] = SHEET.fields.chords
    await openSheet({
      ...SHEET,
      fields: {
        ...SHEET.fields,
        chords: [
          {
            ...chords!,
            value: {
              sections: chords!.value.sections.map((section) => ({ ...section, progression: null }))
            }
          }
        ]
      }
    })
    const region = within(chordsRegion())
    expect(region.getAllByText('Aún no se conocen los acordes de estas secciones.')).toHaveLength(1)
    expect(region.queryByText('Acordes no conocidos.')).not.toBeInTheDocument()
    expect(region.getAllByRole('listitem')).toHaveLength(3)
    expect(region.getByText('IA, por verificar')).toBeInTheDocument()
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('se editan solo con el teclado: mover, añadir, quitar y guardar la lista entera', async () => {
    const { user, editFieldValue } = await openSheet(SHEET)
    screen.getByRole('button', { name: 'Editar acordes' }).focus()
    await user.keyboard('{Enter}')
    expect(field('Estrofa 1')).toHaveFocus()
    expect(field('Estrofa 1')).toHaveValue('| C . G . | Bb/D |')
    expect(field('Estrofa 1')).toHaveAccessibleDescription(/Separa los compases con una barra/)
    await expectNoAxeViolations(document.body, { region: true })

    // El puente sube: el botón conserva el foco y se anuncia.
    within(row('Puente')).getByRole('button', { name: 'Subir Puente' }).focus()
    await user.keyboard('{Enter}')
    expect(within(row('Puente')).getByRole('button', { name: 'Subir Puente' })).toHaveFocus()
    expect(liveRegion()).toHaveTextContent('Puente: ahora está en la posición 2 de 3.')
    await user.keyboard(' ')
    // En el extremo no se puede subir más, pero no pierde el foco.
    const up = within(row('Puente')).getByRole('button', { name: 'Subir Puente' })
    expect(up).toHaveFocus()
    expect(up).toHaveAttribute('aria-disabled', 'true')

    // Quitar: el foco va a la sección siguiente.
    within(row('Estrofa 1')).getByRole('button', { name: 'Quitar Estrofa 1' }).focus()
    await user.keyboard('{Enter}')
    expect(liveRegion()).toHaveTextContent('Estrofa 1: sección quitada.')
    expect(within(row('Estrofa')).getByRole('combobox', { name: 'Tipo de sección' })).toHaveFocus()

    // Añadir: el foco va a la sección nueva.
    screen.getByRole('button', { name: 'Añadir sección' }).focus()
    await user.keyboard('{Enter}')
    const type = within(row('Estrofa 2')).getByRole('combobox', { name: 'Tipo de sección' })
    expect(type).toHaveFocus()
    await user.selectOptions(type, 'chorus')
    await user.selectOptions(
      within(row('Estribillo')).getByRole('combobox', { name: 'Tonalidad de la sección' }),
      'E:minor'
    )
    await user.type(field('Estribillo'), 'Mim | Si♭ Do')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: SHEET_SONG_ID,
      field: 'chords',
      value: {
        sections: [
          { type: 'bridge', key: { tonic: 'D', mode: 'major' }, progression: null },
          { type: 'verse', key: null, progression: '| Am |' },
          { type: 'chorus', key: { tonic: 'E', mode: 'minor' }, progression: '| Em | Bb C |' }
        ]
      }
    })
    expect(await screen.findByRole('button', { name: 'Editar acordes' })).toHaveFocus()
  })

  it('un acorde que no se entiende se dice en su campo, que recibe el foco', async () => {
    const { user, editFieldValue } = await openSheet(SHEET)
    await user.click(screen.getByRole('button', { name: 'Editar acordes' }))
    await user.clear(field('Estrofa 2'))
    await user.type(field('Estrofa 2'), '| Am | Hm7 |')
    expect(field('Estrofa 2')).not.toHaveAttribute('aria-invalid')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(editFieldValue).not.toHaveBeenCalled()
    expect(field('Estrofa 2')).toHaveFocus()
    expect(field('Estrofa 2')).toHaveAttribute('aria-invalid', 'true')
    expect(field('Estrofa 2')).toHaveAccessibleDescription(
      /«Hm7» no es un acorde que Sona entienda/
    )
    expect(field('Estrofa 1')).not.toHaveAttribute('aria-invalid')
    await expectNoAxeViolations(document.body, { region: true })
  })

  it('composición sin acordes: una sola sección vacía no se guarda; varias, sí (H-036)', async () => {
    const { user, editFieldValue } = await openSheet(ORIGINAL_SHEET)
    await user.click(screen.getByRole('button', { name: 'Escribir los acordes' }))
    expect(screen.queryByRole('button', { name: /^Quitar/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(field('Estrofa')).toHaveAccessibleDescription(
      /Escribe los acordes o añade más secciones/
    )
    expect(editFieldValue).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Añadir sección' }))
    await user.selectOptions(
      within(row('Estrofa 2')).getByRole('combobox', { name: 'Tipo de sección' }),
      'chorus'
    )
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(editFieldValue).toHaveBeenCalledExactlyOnceWith({
      songId: ORIGINAL_SHEET.song.id,
      field: 'chords',
      value: {
        sections: [
          { type: 'verse', key: null, progression: null },
          { type: 'chorus', key: null, progression: null }
        ]
      }
    })
  })

  it('si no se puede guardar, lo escrito sigue ahí', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { user } = await openSheet(SHEET, {
      editFieldValue: () => Promise.resolve(err('INTERNAL'))
    })
    await user.click(screen.getByRole('button', { name: 'Editar acordes' }))
    await user.type(field('Puente'), 'Dm G7')
    await user.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se ha podido guardar.')
    expect(field('Puente')).toHaveValue('Dm G7')
  })

  it('una tonalidad que aquí no se puede elegir se avisa antes de perderla', async () => {
    const value: ChordsValue = {
      sections: [chordSection('verse', 1, '| Dm |', { key: { tonic: 'D', mode: 'dorian' } })]
    }
    const { user } = await openSheet(sheetWith(SHEET, { fields: { chords: [sheetValue(value)] } }))
    await user.click(screen.getByRole('button', { name: 'Editar acordes' }))
    expect(
      screen.getByRole('combobox', { name: 'Tonalidad de la sección' })
    ).toHaveAccessibleDescription(/Ahora es re dórico/)
  })
})
