import { screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { BackupEntry } from '@shared/backups/schema'
import type { SonaApi } from '@shared/ipc/api'
import type { Locale } from '@shared/i18n/locales'
import { getFormatters } from '../i18n/format'
import { expectNoAxeViolations } from '../test/axe'
import { renderWithRouter } from '../test/router'
import { createSonaMock, err, ok } from '../test/sonaMock'

const WEEKLY: BackupEntry = {
  id: 'periodic/sona-20261207-091500-v0.4.0-0003_x.db',
  kind: 'periodic',
  createdAt: '2026-12-07T09:15:00.000Z',
  appVersion: '0.4.0',
  schemaTag: '0003_x',
  sizeBytes: 12_300_000,
  restorable: true
}

const BEFORE_UPDATE: BackupEntry = {
  id: 'migration/sona-20261120-180000-v0.3.0-0002_y.db',
  kind: 'migration',
  createdAt: '2026-11-20T18:00:00.000Z',
  appVersion: '0.3.0',
  schemaTag: '0002_y',
  sizeBytes: 9_800_000,
  restorable: true
}

const KEPT_ASIDE_NEWER: BackupEntry = {
  id: 'previous/sona-20261101-120000-v0.9.0-0009_z.db',
  kind: 'previous',
  createdAt: '2026-11-01T12:00:00.000Z',
  appVersion: '0.9.0',
  schemaTag: '0009_z',
  sizeBytes: 15_000_000,
  restorable: false
}

const BACKUPS = [WEEKLY, BEFORE_UPDATE, KEPT_ASIDE_NEWER]

const TEXTS = {
  es: {
    title: 'Copias de seguridad',
    list: 'Copias disponibles',
    empty:
      'Aún no hay copias. Sona hace una copia cada semana al abrirse y otra antes de cada actualización.',
    help: 'Se guardan las 3 copias semanales y las 3 de actualización más recientes. Las guardadas aparte no se borran nunca.',
    restore: (date: string) => `Restaurar la copia del ${date}`,
    confirmTitle: (date: string) => `¿Restaurar la copia del ${date}?`,
    confirm: 'Restaurar y reiniciar',
    cancel: 'Cancelar',
    restarting: 'Reiniciando Sona…',
    openFolder: 'Abrir la carpeta de copias',
    weekly: 'Semanal · Sona 0.4.0 · 12,3 MB',
    beforeUpdate: 'Antes de actualizar · Sona 0.3.0 · 9,8 MB',
    keptAside: 'Guardada aparte · Sona 0.9.0 · 15 MB',
    notRestorable: 'De una versión más nueva de Sona',
    loadError: 'No se ha podido leer la lista de copias.',
    retry: 'Reintentar',
    generic: 'Algo ha fallado. Vuelve a intentarlo.'
  },
  'en-GB': {
    title: 'Backups',
    list: 'Available backups',
    empty:
      'There are no backups yet. Sona makes a backup every week when it opens and another before each update.',
    help: 'The 3 most recent weekly backups and the 3 most recent update backups are kept. Backups kept aside are never deleted.',
    restore: (date: string) => `Restore the backup from ${date}`,
    confirmTitle: (date: string) => `Restore the backup from ${date}?`,
    confirm: 'Restore and restart',
    cancel: 'Cancel',
    restarting: 'Restarting Sona…',
    openFolder: 'Open the backups folder',
    weekly: 'Weekly · Sona 0.4.0 · 12.3 MB',
    beforeUpdate: 'Before an update · Sona 0.3.0 · 9.8 MB',
    keptAside: 'Kept aside · Sona 0.9.0 · 15 MB',
    notRestorable: 'From a newer version of Sona',
    loadError: 'The list of backups could not be read.',
    retry: 'Try again',
    generic: 'Something went wrong. Please try again.'
  }
} as const

type BackupsMock = Partial<SonaApi['backups']>

/** Fecha y hora como las pinta la pantalla (la hora depende de la zona del equipo). */
function dateOf(entry: BackupEntry, locale: Locale = 'es'): string {
  return getFormatters(locale).dateTime(entry.createdAt)
}

async function renderBackups(
  backups: BackupsMock = {},
  locale: Locale = 'es'
): Promise<ReturnType<typeof renderWithRouter>> {
  vi.stubGlobal(
    'sona',
    createSonaMock({
      backups: { list: () => Promise.resolve(ok({ backups: BACKUPS })), ...backups }
    })
  )
  const result = renderWithRouter('/settings/backups', { locale })
  await screen.findByRole('heading', { level: 1, name: TEXTS[locale].title })
  return result
}

function restoreButton(entry: BackupEntry, locale: Locale = 'es'): HTMLElement {
  return screen.getByRole('button', { name: TEXTS[locale].restore(dateOf(entry, locale)) })
}

describe('Ajustes › Copias de seguridad (SONA-41)', () => {
  it('aparece en la lista de secciones antes de "Acerca de"', async () => {
    await renderBackups()
    const nav = screen.getByRole('navigation', { name: 'Secciones de Ajustes' })
    const links = within(nav)
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(links.slice(-2)).toEqual(['Copias de seguridad', 'Acerca de'])
    expect(document.title).toBe('Copias de seguridad · Ajustes · Sona')
  })

  describe.each(['es', 'en-GB'] as const)('en %s', (locale) => {
    const texts = TEXTS[locale]

    it('lista las copias con fecha, tipo, versión y tamaño, sin el tag', async () => {
      const list = vi.fn(() => Promise.resolve(ok({ backups: BACKUPS })))
      await renderBackups({ list }, locale)
      const items = within(await screen.findByRole('list', { name: texts.list })).getAllByRole(
        'listitem'
      )
      expect(items).toHaveLength(3)
      expect(items[0]).toHaveTextContent(dateOf(WEEKLY, locale))
      expect(items[0]).toHaveTextContent(texts.weekly)
      expect(items[1]).toHaveTextContent(texts.beforeUpdate)
      expect(items[2]).toHaveTextContent(texts.keptAside)
      expect(screen.queryByText(/0003_x/)).not.toBeInTheDocument()
      expect(screen.getByText(texts.help)).toBeInTheDocument()
      expect(list).toHaveBeenCalledTimes(1)
      await expectNoAxeViolations(document.body, { region: true })
    })

    it('la copia que no se puede restaurar tiene el botón desactivado y el motivo visible', async () => {
      await renderBackups({}, locale)
      await screen.findByRole('list', { name: texts.list })
      const button = restoreButton(KEPT_ASIDE_NEWER, locale)
      expect(button).toBeDisabled()
      expect(button).toHaveAccessibleDescription(texts.notRestorable)
      expect(screen.getByText(texts.notRestorable)).toBeVisible()
      expect(restoreButton(WEEKLY, locale)).toBeEnabled()
    })

    it('estado vacío', async () => {
      await renderBackups({ list: () => Promise.resolve(ok({ backups: [] })) }, locale)
      expect(await screen.findByText(texts.empty)).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: texts.list })).not.toBeInTheDocument()
      await expectNoAxeViolations(document.body, { region: true })
    })

    it('error al listar: aviso con el motivo y "Reintentar" vuelve a pedir la lista', async () => {
      const list = vi
        .fn<SonaApi['backups']['list']>()
        .mockResolvedValueOnce(err('FILE_ACCESS_DENIED'))
        .mockResolvedValueOnce(ok({ backups: BACKUPS }))
      const { user } = await renderBackups({ list }, locale)
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(texts.loadError)
      expect(alert).not.toHaveTextContent('mock')
      await expectNoAxeViolations(document.body, { region: true })

      await user.click(within(alert).getByRole('button', { name: texts.retry }))
      expect(await screen.findByRole('list', { name: texts.list })).toBeInTheDocument()
      expect(list).toHaveBeenCalledTimes(2)
    })

    it('diálogo de confirmación abierto, sin infracciones de axe', async () => {
      const { user } = await renderBackups({}, locale)
      await screen.findByRole('list', { name: texts.list })
      await user.click(restoreButton(WEEKLY, locale))
      const dialog = await screen.findByRole('alertdialog', {
        name: texts.confirmTitle(dateOf(WEEKLY, locale))
      })
      expect(dialog).toHaveTextContent(
        locale === 'es' ? /Sona se reiniciará\./ : /Sona will restart\./
      )
      expect(dialog).toHaveTextContent(
        locale === 'es'
          ? /se guardará aparte en la carpeta de copias/
          : /kept aside in the backups folder/
      )
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: texts.cancel })).toHaveFocus()
      )
      await expectNoAxeViolations(document.body)
    })
  })

  it('si el puente rechaza la lista, muestra el mensaje genérico', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await renderBackups({ list: () => Promise.reject(new Error('puente')) })
    expect(await screen.findByRole('alert')).toHaveTextContent(TEXTS.es.generic)
  })

  describe('confirmación', () => {
    it('foco inicial en Cancelar; Escape cierra sin restaurar y el foco vuelve al botón', async () => {
      const restore = vi.fn<SonaApi['backups']['restore']>()
      const { user } = await renderBackups({ restore })
      await screen.findByRole('list', { name: TEXTS.es.list })
      const trigger = restoreButton(BEFORE_UPDATE)
      await user.click(trigger)
      const dialog = await screen.findByRole('alertdialog', {
        name: TEXTS.es.confirmTitle(dateOf(BEFORE_UPDATE))
      })
      await waitFor(() =>
        expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus()
      )

      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await waitFor(() => expect(trigger).toHaveFocus())
      expect(restore).not.toHaveBeenCalled()
    })

    it('Cancelar cierra sin restaurar y el foco vuelve al botón', async () => {
      const restore = vi.fn<SonaApi['backups']['restore']>()
      const { user } = await renderBackups({ restore })
      await screen.findByRole('list', { name: TEXTS.es.list })
      const trigger = restoreButton(WEEKLY)
      await user.click(trigger)
      await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      await waitFor(() => expect(trigger).toHaveFocus())
      expect(restore).not.toHaveBeenCalled()
    })
  })

  describe('restaurar', () => {
    it('pide la copia por su id y anuncia "Reiniciando Sona…" sin bloquear el cierre', async () => {
      const restore = vi.fn<SonaApi['backups']['restore']>(() =>
        Promise.resolve(ok({ restarting: true as const }))
      )
      const { user } = await renderBackups({ restore })
      await screen.findByRole('list', { name: TEXTS.es.list })
      await user.click(restoreButton(WEEKLY))
      await user.click(await screen.findByRole('button', { name: 'Restaurar y reiniciar' }))

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
      expect(restore).toHaveBeenCalledWith({ id: WEEKLY.id })
      const status = await screen.findByText(TEXTS.es.restarting)
      expect(status.closest('[role="status"]')).not.toBeNull()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()

      // Nada cancela el cierre de la ventana (cancelaría el app.quit() del reinicio).
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(false)
      await expectNoAxeViolations(document.body, { region: true })
    })

    it.each([
      ['NOT_FOUND', err('NOT_FOUND'), 'No se ha encontrado. Puede que se haya borrado.'],
      [
        'BACKUP_INVALID',
        err('BACKUP_INVALID'),
        'Esta copia está dañada o no es una copia de Sona, así que no se puede restaurar. Prueba con otra.'
      ],
      [
        'BACKUP_NEWER_VERSION',
        err('BACKUP_NEWER_VERSION'),
        'Esta copia es de una versión más nueva de Sona y esta versión no sabe usarla. Actualiza Sona o elige otra copia.'
      ],
      [
        'DISK_FULL',
        err('DISK_FULL', { requiredMb: 75 }),
        'No hay espacio suficiente en el disco. Libera al menos 75 MB y vuelve a intentarlo.'
      ],
      [
        'FILE_ACCESS_DENIED',
        err('FILE_ACCESS_DENIED'),
        'Sona no ha podido acceder a los ficheros de las copias. Puede que otro programa los esté usando: ciérralo y vuelve a intentarlo.'
      ],
      [
        'RESTORE_ALREADY_PENDING',
        err('RESTORE_ALREADY_PENDING'),
        'Ya se está restaurando una copia. Sona se reiniciará en unos segundos.'
      ],
      ['INTERNAL', err('INTERNAL'), TEXTS.es.generic]
    ] as const)('%s: aviso de error accesible, sin "Reiniciando"', async (_code, result, text) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const restore = vi.fn<SonaApi['backups']['restore']>(() => Promise.resolve(result))
      const { user } = await renderBackups({ restore })
      await screen.findByRole('list', { name: TEXTS.es.list })
      const trigger = restoreButton(WEEKLY)
      await user.click(trigger)
      await user.click(await screen.findByRole('button', { name: 'Restaurar y reiniciar' }))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent(text)
      expect(alert).not.toHaveTextContent('mock')
      expect(screen.queryByText(TEXTS.es.restarting)).not.toBeInTheDocument()
      await waitFor(() => expect(trigger).toHaveFocus())
      await expectNoAxeViolations(document.body, { region: true })
    })

    it('si el puente rechaza la promesa, muestra el mensaje genérico', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { user } = await renderBackups({ restore: () => Promise.reject(new Error('puente')) })
      await screen.findByRole('list', { name: TEXTS.es.list })
      await user.click(restoreButton(WEEKLY))
      await user.click(await screen.findByRole('button', { name: 'Restaurar y reiniciar' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(TEXTS.es.generic)
    })
  })

  describe('abrir la carpeta', () => {
    it('llama a backups.openFolder sin argumentos y no muestra nada si va bien', async () => {
      const openFolder = vi.fn<SonaApi['backups']['openFolder']>(() => Promise.resolve(ok(null)))
      const { user } = await renderBackups({ openFolder })
      await user.click(screen.getByRole('button', { name: TEXTS.es.openFolder }))
      expect(openFolder).toHaveBeenCalledWith()
      await waitFor(() =>
        expect(screen.getByRole('button', { name: TEXTS.es.openFolder })).not.toHaveAttribute(
          'aria-busy'
        )
      )
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    })

    it.each([
      ['es', 'No se ha podido abrir la carpeta de copias.'],
      ['en-GB', 'The backups folder could not be opened.']
    ] as const)('%s: error al abrir la carpeta', async (locale, text) => {
      const { user } = await renderBackups(
        { openFolder: () => Promise.resolve(err('OPEN_FOLDER_FAILED')) },
        locale
      )
      await user.click(screen.getByRole('button', { name: TEXTS[locale].openFolder }))
      expect(await screen.findByRole('alert')).toHaveTextContent(text)
      await expectNoAxeViolations(document.body, { region: true })
    })
  })

  it('teclado: Tab llega a "Restaurar…", Enter abre, Tab recorre el diálogo y Enter confirma', async () => {
    const restore = vi.fn<SonaApi['backups']['restore']>(() =>
      Promise.resolve(ok({ restarting: true as const }))
    )
    const { user } = await renderBackups({ restore })
    await screen.findByRole('list', { name: TEXTS.es.list })
    const trigger = restoreButton(WEEKLY)

    // El botón de abrir la carpeta va antes que la lista (orden visual).
    screen.getByRole('button', { name: TEXTS.es.openFolder }).focus()
    await user.tab()
    expect(trigger).toHaveFocus()

    await user.keyboard('{Enter}')
    const dialog = await screen.findByRole('alertdialog')
    const cancel = within(dialog).getByRole('button', { name: 'Cancelar' })
    const confirm = within(dialog).getByRole('button', { name: 'Restaurar y reiniciar' })
    await waitFor(() => expect(cancel).toHaveFocus())
    await user.tab()
    expect(confirm).toHaveFocus()
    await user.tab({ shift: true })
    expect(cancel).toHaveFocus()
    await user.tab()
    await user.keyboard('{Enter}')
    expect(await screen.findByText(TEXTS.es.restarting)).toBeInTheDocument()
    expect(restore).toHaveBeenCalledWith({ id: WEEKLY.id })
  })
})
