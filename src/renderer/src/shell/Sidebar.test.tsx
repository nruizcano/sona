import { screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { I18nSettings, I18nSettingsPatch } from '@shared/i18n/schema'
import { renderWithRouter } from '../test/router'
import { createSonaMock, ok } from '../test/sonaMock'

describe('Sidebar', () => {
  it('cambia de idioma al elegir English (UK) en Ajustes, sin recargar', async () => {
    const setSettings = vi.fn((patch: I18nSettingsPatch) => {
      const next: I18nSettings = {
        localePreference: 'en-GB',
        effectiveLocale: 'en-GB',
        systemLanguages: ['es-ES'],
        noteNaming: 'solfege',
        chordNaming: 'american',
        ...patch
      }
      return Promise.resolve(ok(next))
    })
    vi.stubGlobal('sona', createSonaMock({ i18n: { setSettings } }))
    const { user } = renderWithRouter('/settings/language')
    const sidebar = screen.getByRole('navigation', { name: 'Principal' })
    expect(within(sidebar).getByRole('link', { name: 'Mi librería' })).toBeInTheDocument()

    await user.selectOptions(await screen.findByRole('combobox', { name: 'Idioma' }), 'en-GB')

    await screen.findByRole('navigation', { name: 'Main' })
    expect(within(sidebar).getByRole('link', { name: 'My library' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('link', { name: 'Settings' })).toBeInTheDocument()
    expect(within(sidebar).queryByText('Mi librería')).not.toBeInTheDocument()
  })
})
