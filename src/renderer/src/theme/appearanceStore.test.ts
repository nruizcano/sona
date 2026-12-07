import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPEARANCE, type Appearance } from '@shared/ui/appearance'
import { fakeMatchMedia } from '../test/matchMedia'
import { createSonaMock } from '../test/sonaMock'
import { APPEARANCE_ATTRIBUTES } from './appearance'
import { createAppearanceStore, followAppearanceChanges } from './appearanceStore'

const root = document.documentElement

afterEach(() => {
  for (const name of APPEARANCE_ATTRIBUTES) root.removeAttribute(name)
})

describe('createAppearanceStore', () => {
  it('aplica los ajustes iniciales en el momento (antes del primer render)', () => {
    createAppearanceStore(root, { ...DEFAULT_APPEARANCE, textSize: '175', font: 'lexend' }, null)
    expect(root.dataset['textSize']).toBe('175')
    expect(root.dataset['font']).toBe('lexend')
    expect(root.dataset['contrast']).toBe('standard')
  })

  it('set aplica y avisa a los suscriptores; si no cambia nada, no avisa', () => {
    const store = createAppearanceStore(root, DEFAULT_APPEARANCE, null)
    const listener = vi.fn()
    store.subscribe(listener)

    const next: Appearance = { ...DEFAULT_APPEARANCE, controlSize: 'large' }
    store.set(next)
    expect(root.dataset['controlSize']).toBe('large')
    expect(store.getSnapshot()).toEqual(next)
    expect(listener).toHaveBeenCalledTimes(1)

    // La respuesta de setSettings y el evento traen lo mismo: el segundo no hace nada.
    store.set({ ...next })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('con "Del sistema" sigue a Windows sin reiniciar, y deja de hacerlo al fijar un valor', () => {
    const active = new Set<string>()
    const media = fakeMatchMedia(active)
    const store = createAppearanceStore(root, DEFAULT_APPEARANCE, media.matchMedia)
    expect(root.dataset['contrast']).toBe('standard')
    expect(root.dataset['motion']).toBe('normal')

    active.add('(prefers-contrast: more)')
    active.add('(prefers-reduced-motion: reduce)')
    media.fire('(prefers-contrast: more)')
    media.fire('(prefers-reduced-motion: reduce)')
    expect(root.dataset['contrast']).toBe('high')
    expect(root.dataset['motion']).toBe('reduce')

    store.set({ ...DEFAULT_APPEARANCE, contrast: 'standard', motion: 'normal' })
    expect(media.count()).toBe(0)
    expect(root.dataset['contrast']).toBe('standard')
    expect(root.dataset['motion']).toBe('normal')
  })

  it('la vista previa no cambia los ajustes guardados y, al acabar, vuelven los últimos guardados', () => {
    const store = createAppearanceStore(root, { ...DEFAULT_APPEARANCE, textSize: '125' }, null)
    const listener = vi.fn()
    store.subscribe(listener)

    store.setPreview({ ...DEFAULT_APPEARANCE, textSize: '200', contrast: 'high' })
    expect(root.dataset['textSize']).toBe('200')
    expect(root.dataset['contrast']).toBe('high')
    expect(store.getSnapshot().textSize).toBe('125')

    // Un cambio guardado mientras dura la vista previa no la pisa…
    store.set({ ...DEFAULT_APPEARANCE, textSize: '150' })
    expect(root.dataset['textSize']).toBe('200')
    expect(listener).toHaveBeenCalledTimes(1)

    // …y se aplica al acabar.
    store.setPreview(null)
    expect(root.dataset['textSize']).toBe('150')
    expect(root.dataset['contrast']).toBe('standard')
  })

  it('dispose se da de baja de las media queries', () => {
    const media = fakeMatchMedia(new Set())
    const store = createAppearanceStore(root, DEFAULT_APPEARANCE, media.matchMedia)
    expect(media.count()).toBe(2)
    store.dispose()
    expect(media.count()).toBe(0)
  })
})

describe('followAppearanceChanges', () => {
  it('aplica los ajustes que llegan con appearance:settingsChanged', () => {
    let emit: ((next: Appearance) => void) | undefined
    const unsubscribe = vi.fn()
    const api = createSonaMock({
      appearance: {
        onSettingsChanged: (listener) => {
          emit = listener
          return unsubscribe
        }
      }
    })
    const store = createAppearanceStore(root, DEFAULT_APPEARANCE, null)

    expect(followAppearanceChanges(store, api)).toBe(unsubscribe)
    emit?.({ ...DEFAULT_APPEARANCE, textWeight: 'bold' })
    expect(root.dataset['textWeight']).toBe('bold')
    expect(store.getSnapshot().textWeight).toBe('bold')
  })

  it('si el puente no ofrece el evento, lo registra y sigue', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const store = createAppearanceStore(root, DEFAULT_APPEARANCE, null)
    expect(followAppearanceChanges(store, createSonaMock())).toBeNull()
    expect(consoleError).toHaveBeenCalled()
  })
})
