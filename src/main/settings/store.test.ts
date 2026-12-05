import { describe, expect, it } from 'vitest'
import { createMemorySettingsStore } from './store'

describe('createMemorySettingsStore', () => {
  it('lee los valores iniciales y guarda varios a la vez', () => {
    const store = createMemorySettingsStore({ a: '1' })
    expect(store.get('a')).toBe('1')
    expect(store.get('b')).toBeUndefined()
    store.set({ a: '2', b: '3' })
    expect(store.get('a')).toBe('2')
    expect(store.get('b')).toBe('3')
  })
})
