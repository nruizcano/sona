import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { SUPPORTED_LOCALES } from '@shared/i18n/locales'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithProviders } from '../test/render'
import { Alert } from './Alert'
import { Button } from './Button'
import { Card, ListRow } from './Card'
import { Checkbox } from './Checkbox'
import { ConfirmDialog, Dialog } from './Dialog'
import { ExternalLink } from './ExternalLink'
import { TextField } from './Field'
import { Icon } from './Icon'
import { LightLoader } from './LightLoader'
import { ProvenanceTag } from './ProvenanceTag'
import { Select } from './Select'
import { HandLegend, Stage } from './Stage'
import { Switch } from './Switch'
import { Tabs } from './Tabs'
import { Tooltip } from './Tooltip'

/**
 * Componentes base (ADR 0014 D2): rol y nombre accesible, teclado y axe
 * (D9). Los textos de los componentes se prueban en los dos idiomas.
 */

describe('Icon', () => {
  it('es decorativo y usa currentColor', () => {
    const { container } = renderWithProviders(<Icon icon={Plus} />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('stroke', 'currentColor')
  })
})

describe('LightLoader', () => {
  it.each(['wave', 'wheel', 'ring', 'line'] as const)(
    '%s: es decorativo y no lleva texto (SONA-51)',
    (variant) => {
      const { container } = renderWithProviders(<LightLoader variant={variant} />)
      const loader = container.querySelector(`[data-loader="${variant}"]`)
      expect(loader).toHaveAttribute('aria-hidden', 'true')
      // Esta clase es la que lo oculta con movimiento reducido y alto contraste.
      expect(loader).toHaveClass('light-loader')
      expect(loader).toHaveTextContent('')
    }
  )
})

describe('Button', () => {
  it('es un <button type="button"> que se activa con Enter y Espacio', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const { container } = renderWithProviders(
      <Button variant="primary" icon={Plus} onClick={onClick}>
        Guardar
      </Button>
    )
    const button = screen.getByRole('button', { name: 'Guardar' })
    expect(button).toHaveAttribute('type', 'button')
    await user.tab()
    expect(button).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')
    expect(onClick).toHaveBeenCalledTimes(2)
    await expectNoAxeViolations(container)
  })

  it.each([
    ['es', 'Cargando…'],
    ['en-GB', 'Loading…']
  ] as const)('cargando: aria-busy y texto (%s)', async (locale, text) => {
    const { container } = renderWithProviders(<Button loading>Guardar</Button>, { locale })
    const button = screen.getByRole('button', { name: text })
    expect(button).toHaveAttribute('aria-busy', 'true')
    await expectNoAxeViolations(container)
  })

  it('el de solo icono toma el nombre de label y muestra un tooltip al enfocar', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(<Button iconOnly icon={Plus} label="Añadir" />)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Añadir' })).toHaveFocus()
    await expectNoAxeViolations(container)
  })

  it('desactivado no se puede pulsar', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    renderWithProviders(
      <Button disabled onClick={onClick}>
        No
      </Button>
    )
    await user.click(screen.getByRole('button', { name: 'No' }))
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe('Tooltip', () => {
  it('muestra el texto al enfocar el disparador y lo cierra con Escape', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <Tooltip label="Mi librería">
        <a href="#/library" aria-label="Mi librería">
          <Icon icon={Plus} />
        </a>
      </Tooltip>
    )
    await user.tab()
    expect(screen.getByRole('link', { name: 'Mi librería' })).toHaveFocus()
    expect(await screen.findByText('Mi librería')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByText('Mi librería')).not.toBeInTheDocument())
    expect(screen.getByRole('link', { name: 'Mi librería' })).toHaveFocus()
  })

  it('desactivado no muestra nada y el disparador sigue igual', async () => {
    const user = userEvent.setup()
    renderWithProviders(
      <Tooltip label="Mi librería" disabled>
        <a href="#/library">Mi librería</a>
      </Tooltip>
    )
    await user.tab()
    expect(screen.getByRole('link', { name: 'Mi librería' })).toHaveFocus()
    expect(screen.getAllByText('Mi librería')).toHaveLength(1)
  })
})

describe('TextField y Select', () => {
  it('enlaza etiqueta, descripción y error', async () => {
    const { container } = renderWithProviders(
      <TextField label="Título" description="Lo verás en tu librería." error="Escribe un título." />
    )
    const input = screen.getByRole('textbox', { name: 'Título' })
    expect(input).toHaveAccessibleDescription('Lo verás en tu librería. Escribe un título.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    await expectNoAxeViolations(container)
  })

  it('sin error no marca aria-invalid', () => {
    renderWithProviders(<TextField label="Título" />)
    expect(screen.getByRole('textbox', { name: 'Título' })).not.toHaveAttribute('aria-invalid')
  })

  it('el selector es un <select> nativo con su etiqueta', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(
      <Select label="Opción" defaultValue="a">
        <option value="a">A</option>
        <option value="b">B</option>
      </Select>
    )
    const select = screen.getByRole('combobox', { name: 'Opción' })
    await user.selectOptions(select, 'b')
    expect(select).toHaveValue('b')
    await expectNoAxeViolations(container)
  })
})

describe('Checkbox y Switch', () => {
  it('la casilla se marca con Espacio', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(
      <Checkbox label="Mostrar el cifrado" description="Encima del pentagrama." />
    )
    const checkbox = screen.getByRole('checkbox', { name: 'Mostrar el cifrado' })
    expect(checkbox).toHaveAccessibleDescription('Encima del pentagrama.')
    await user.tab()
    await user.keyboard(' ')
    expect(checkbox).toBeChecked()
    await expectNoAxeViolations(container)
  })

  it('el interruptor tiene role="switch" y cambia con Espacio', async () => {
    const user = userEvent.setup()
    function Controlled(): React.JSX.Element {
      const [on, setOn] = useState(false)
      return <Switch label="Metrónomo" checked={on} onCheckedChange={setOn} />
    }
    const { container } = renderWithProviders(<Controlled />)
    const toggle = screen.getByRole('switch', { name: 'Metrónomo' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard(' ')
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await expectNoAxeViolations(container)
  })
})

describe('Tabs', () => {
  it('se recorren con las flechas, Inicio y Fin', async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(
      <Tabs
        label="Secciones"
        items={[
          { value: 'a', label: 'Ficha', content: <p>Contenido A</p> },
          { value: 'b', label: 'Partitura', content: <p>Contenido B</p> },
          { value: 'c', label: 'Notas', content: <p>Contenido C</p> }
        ]}
      />
    )
    expect(screen.getByRole('tablist', { name: 'Secciones' })).toBeInTheDocument()
    await user.tab()
    expect(screen.getByRole('tab', { name: 'Ficha' })).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Partitura' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Notas' })).toHaveFocus()
    await user.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Ficha' })).toHaveFocus()
    await user.keyboard('{ArrowRight}{Enter}')
    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Partitura' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Contenido B')
    await expectNoAxeViolations(container)
  })
})

describe('Card y ListRow', () => {
  it('fila con una acción principal y acciones aparte', async () => {
    const { container } = renderWithProviders(
      <Card as="section">
        <ul>
          <ListRow
            primary={<Button variant="quiet">Canción</Button>}
            meta="Editado ayer"
            actions={<Button icon={Trash2}>Borrar</Button>}
          />
        </ul>
      </Card>
    )
    const row = screen.getByRole('listitem')
    expect(within(row).getAllByRole('button')).toHaveLength(2)
    await expectNoAxeViolations(container)
  })
})

describe('Alert', () => {
  it.each([
    ['es', 'Error:'],
    ['en-GB', 'Error:']
  ] as const)('error con role="alert" y prefijo para lectores (%s)', async (locale, prefix) => {
    const { container } = renderWithProviders(<Alert tone="danger">No se ha guardado.</Alert>, {
      locale
    })
    expect(screen.getByRole('alert')).toHaveTextContent(`${prefix} No se ha guardado.`)
    await expectNoAxeViolations(container)
  })

  it('los demás avisos son role="status"', () => {
    renderWithProviders(<Alert tone="success">Guardado.</Alert>)
    expect(screen.getByRole('status')).toHaveTextContent('Hecho: Guardado.')
  })
})

describe('ExternalLink', () => {
  it.each([
    ['es', '(se abre en el navegador)'],
    ['en-GB', '(opens in your browser)']
  ] as const)(
    'abre en el navegador y lo dice en el nombre accesible (%s)',
    async (locale, opens) => {
      const { container } = renderWithProviders(
        <ExternalLink href="https://musicbrainz.org">MusicBrainz</ExternalLink>,
        { locale }
      )
      const link = screen.getByRole('link', { name: `MusicBrainz ${opens}` })
      expect(link).toHaveAttribute('href', 'https://musicbrainz.org')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(screen.getByText(opens)).toHaveClass('sr-only')
      expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
      await expectNoAxeViolations(container)
    }
  )
})

describe('ConfirmDialog', () => {
  it('el foco empieza en Cancelar, Escape cierra y el foco vuelve al botón', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    const { container } = renderWithProviders(
      <ConfirmDialog
        triggerLabel="Borrar"
        title="¿Borrar el arreglo?"
        description="No se puede deshacer."
        confirmLabel="Borrar arreglo"
        onConfirm={onConfirm}
      />
    )
    const trigger = screen.getByRole('button', { name: 'Borrar' })
    await user.click(trigger)
    const dialog = await screen.findByRole('alertdialog', { name: '¿Borrar el arreglo?' })
    expect(dialog).toHaveAccessibleDescription('No se puede deshacer.')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus())
    await expectNoAxeViolations(container.ownerDocument.body)

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('confirma y se cierra', async () => {
    const user = userEvent.setup()
    const onConfirm = vi.fn()
    renderWithProviders(
      <ConfirmDialog
        triggerLabel="Borrar"
        title="¿Borrar?"
        description="Seguro."
        confirmLabel="Borrar arreglo"
        onConfirm={onConfirm}
      />,
      { locale: 'en-GB' }
    )
    await user.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Borrar arreglo' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })
})

describe('Dialog', () => {
  it.each([
    ['es', 'Cerrar'],
    ['en-GB', 'Close']
  ] as const)('tiene botón de cerrar con nombre (%s)', async (locale, close) => {
    const user = userEvent.setup()
    renderWithProviders(
      <Dialog triggerLabel="Abrir" title="Detalles">
        <p>Texto</p>
      </Dialog>,
      { locale }
    )
    const trigger = screen.getByRole('button', { name: 'Abrir' })
    await user.click(trigger)
    expect(await screen.findByRole('dialog', { name: 'Detalles' })).toBeInTheDocument()
    await expectNoAxeViolations(document.body)
    await user.click(screen.getByRole('button', { name: close }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(trigger).toHaveFocus()
  })
})

describe.each(SUPPORTED_LOCALES)('ProvenanceTag (%s)', (locale) => {
  const texts =
    locale === 'es'
      ? {
          ai: 'IA, por verificar',
          aiVerified: 'IA, verificado',
          user: 'Editado por mí',
          source: 'Fuente: MusicBrainz'
        }
      : {
          ai: 'AI, to be checked',
          aiVerified: 'AI, checked',
          user: 'Edited by me',
          source: 'Source: MusicBrainz'
        }

  it('dice la procedencia con texto', async () => {
    const { container } = renderWithProviders(
      <p>
        <ProvenanceTag kind="ai" />
        <ProvenanceTag kind="ai" verified />
        <ProvenanceTag kind="user" />
        <ProvenanceTag kind="source" source="MusicBrainz" />
      </p>,
      { locale }
    )
    expect(screen.getByText(texts.ai)).toBeInTheDocument()
    expect(screen.getByText(texts.aiVerified)).toHaveClass('text-success')
    expect(screen.getByText(texts.ai)).not.toHaveClass('text-success')
    expect(screen.getByText(texts.user)).toBeInTheDocument()
    expect(container).toHaveTextContent(texts.source)
    await expectNoAxeViolations(container)
  })
})

describe.each([
  ['es', 'Leyenda de las manos', 'MD', 'MI'],
  ['en-GB', 'Hand legend', 'RH', 'LH']
] as const)('Stage y HandLegend (%s)', (locale, legend, right, left) => {
  it('la leyenda dice las manos con texto (U4)', async () => {
    const { container } = renderWithProviders(
      <Stage>
        <HandLegend />
      </Stage>,
      { locale }
    )
    const list = screen.getByRole('list', { name: legend })
    expect(within(list).getByText(right)).toBeInTheDocument()
    expect(within(list).getByText(left)).toBeInTheDocument()
    await expectNoAxeViolations(container)
  })
})
