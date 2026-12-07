import { describe, expect, it } from 'vitest'
import { createMemorySettingsStore, createSwitchableSettingsStore } from './store'

describe('createMemorySettingsStore', () => {
  it('lee los valores iniciales y guarda varios a la vez', () => {
    const store = createMemorySettingsStore({ a: '1' })
    expect(store.get('a')).toBe('1')
    expect(store.get('b')).toBeUndefined()
    store.set({ a: '2', b: '3' })
    expect(store.get('a')).toBe('2')
    expect(store.get('b')).toBe('3')
  })

  it('borra claves e ignora las que no existen', () => {
    const store = createMemorySettingsStore({ a: '1', b: '2' })
    store.remove(['a', 'nope'])
    expect(store.get('a')).toBeUndefined()
    expect(store.get('b')).toBe('2')
  })
})

describe('createSwitchableSettingsStore', () => {
  it('delega en el almacén actual y se puede cambiar en caliente', () => {
    const first = createMemorySettingsStore({ a: '1' })
    const second = createMemorySettingsStore({ a: '2' })
    const store = createSwitchableSettingsStore(first)
    expect(store.get('a')).toBe('1')
    store.use(second)
    expect(store.get('a')).toBe('2')
    store.set({ b: '3' })
    expect(second.get('b')).toBe('3')
    expect(first.get('b')).toBeUndefined()
    store.remove(['a'])
    expect(second.get('a')).toBeUndefined()
    expect(first.get('a')).toBe('1')
  })
})
