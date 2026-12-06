import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE, type Appearance } from '@shared/ui/appearance'
import { createSonaMock, err, ok } from '../test/sonaMock'
import {
  APPEARANCE_ATTRIBUTES,
  appearanceAttributes,
  applyAppearance,
  loadAppearanceSettings,
  snapshotAppearance,
  waitForFont
} from './appearance'

const NO_SYSTEM = { reducedMotion: false, moreContrast: false }

/** `matchMedia` falso con las *media queries* que se le digan activas. */
function fakeMatchMedia(active: Set<string>) {
  const listeners = new Map<string, Set<() => void>>()
  const matchMedia = (query: string): MediaQueryList =>
    ({
      get matches() {
        return active.has(query)
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => {
        const set = listeners.get(query) ?? new Set()
        set.add(listener)
        listeners.set(query, set)
      },
      removeEventListener: (_type: string, listener: () => void) => {
        listeners.get(query)?.delete(listener)
      }
    }) as unknown as MediaQueryList
  const fire = (query: string): void => {
    for (const listener of listeners.get(query) ?? []) listener()
  }
  const count = (): number => [...listeners.values()].reduce((n, set) => n + set.size, 0)
  return { matchMedia, fire, count }
}

afterEach(() => {
  for (const name of APPEARANCE_ATTRIBUTES) document.documentElement.removeAttribute(name)
})

describe('appearanceAttributes', () => {
  it('traduce los valores por defecto', () => {
    expect(appearanceAttributes(DEFAULT_APPEARANCE, NO_SYSTEM)).toEqual({
      'data-contrast': 'standard',
      'data-text-size': '100',
      'data-text-weight': 'normal',
      'data-font': 'segoe',
      'data-control-size': 'normal',
      'data-motion': 'normal'
    })
  })

  it('resuelve "system" con las preferencias de Windows', () => {
    const attributes = appearanceAttributes(DEFAULT_APPEARANCE, {
      reducedMotion: true,
      moreContrast: true
    })
    expect(attributes['data-contrast']).toBe('high')
    expect(attributes['data-motion']).toBe('reduce')
  })

  it('el valor elegido manda sobre el sistema', () => {
    const appearance: Appearance = {
      ...DEFAULT_APPEARANCE,
      contrast: 'standard',
      motion: 'normal',
      textSize: '175',
      textWeight: 'bold',
      font: 'lexend',
      controlSize: 'large'
    }
    expect(appearanceAttributes(appearance, { reducedMotion: true, moreContrast: true })).toEqual({
      'data-contrast': 'standard',
      'data-text-size': '175',
      'data-text-weight': 'bold',
      'data-font': 'lexend',
      'data-control-size': 'large',
      'data-motion': 'normal'
    })
  })
})

describe('applyAppearance', () => {
  it('pone los data-* en <html> sin matchMedia (jsdom)', () => {
    const root = document.documentElement
    const dispose = applyAppearance(root, { ...DEFAULT_APPEARANCE, textSize: '150' }, null)
    expect(root.dataset['textSize']).toBe('150')
    expect(root.dataset['contrast']).toBe('standard')
    dispose()
  })

  it('vuelve a resolver "system" cuando Windows cambia y deja de escuchar al cancelar', () => {
    const root = document.documentElement
    const active = new Set<string>()
    const media = fakeMatchMedia(active)
    const dispose = applyAppearance(root, DEFAULT_APPEARANCE, media.matchMedia)
    expect(root.dataset['motion']).toBe('normal')
    expect(media.count()).toBe(2)

    active.add('(prefers-reduced-motion: reduce)')
    media.fire('(prefers-reduced-motion: reduce)')
    expect(root.dataset['motion']).toBe('reduce')

    active.add('(prefers-contrast: more)')
    media.fire('(prefers-contrast: more)')
    expect(root.dataset['contrast']).toBe('high')

    dispose()
    expect(media.count()).toBe(0)
  })

  it('no escucha al sistema si no hay valores "system"', () => {
    const media = fakeMatchMedia(new Set())
    applyAppearance(
      document.documentElement,
      { ...DEFAULT_APPEARANCE, contrast: 'high', motion: 'reduce' },
      media.matchMedia
    )
    expect(media.count()).toBe(0)
  })

  it('snapshotAppearance restaura los atributos anteriores', () => {
    const root = document.documentElement
    applyAppearance(root, DEFAULT_APPEARANCE, null)
    const restore = snapshotAppearance(root)
    applyAppearance(root, { ...DEFAULT_APPEARANCE, font: 'atkinson' }, null)
    expect(root.dataset['font']).toBe('atkinson')
    restore()
    expect(root.dataset['font']).toBe('segoe')
  })
})

describe('waitForFont', () => {
  it('no espera nada con Segoe UI (fuente del sistema)', async () => {
    const load = vi.fn(() => Promise.resolve([]))
    await waitForFont('segoe', { load })
    expect(load).not.toHaveBeenCalled()
  })

  it('pide la familia elegida', async () => {
    const load = vi.fn(() => Promise.resolve([]))
    await waitForFont('lexend', { load })
    expect(load).toHaveBeenCalledWith('1rem "Lexend"')
  })

  it('no espera más del límite', async () => {
    vi.useFakeTimers()
    try {
      const pending = waitForFont('atkinson', { load: () => new Promise(() => {}) }, 300)
      await vi.advanceTimersByTimeAsync(300)
      await expect(pending).resolves.toBeUndefined()
    } finally {
      vi.useRealTimers()
    }
  })

  it('no rechaza si la carga falla', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      waitForFont('atkinson', { load: () => Promise.reject(new Error('sin fuente')) })
    ).resolves.toBeUndefined()
  })
})

describe('loadAppearanceSettings', () => {
  it('devuelve los ajustes de main', async () => {
    const settings: Appearance = { ...DEFAULT_APPEARANCE, font: 'lexend' }
    const api = createSonaMock({
      appearance: { getSettings: () => Promise.resolve(ok(settings)) }
    })
    await expect(loadAppearanceSettings(api)).resolves.toEqual(settings)
  })

  it('usa los valores por defecto si main devuelve un error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const api = createSonaMock({
      appearance: { getSettings: () => Promise.resolve(err('INTERNAL')) }
    })
    await expect(loadAppearanceSettings(api)).resolves.toEqual(DEFAULT_APPEARANCE)
  })

  it('usa los valores por defecto si el puente rechaza', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(loadAppearanceSettings(createSonaMock())).resolves.toEqual(DEFAULT_APPEARANCE)
  })
})
