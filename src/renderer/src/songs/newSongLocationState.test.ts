import { describe, expect, it } from 'vitest'
import { newSongRequestFrom } from './newSongLocationState'

describe('newSongRequestFrom', () => {
  it('lee la búsqueda y la pestaña Composición', () => {
    const search = { title: 'Zombie', artist: '' }
    expect(newSongRequestFrom({ kind: 'cover', search })).toEqual({ kind: 'cover', search })
    expect(newSongRequestFrom({ kind: 'original' })).toEqual({ kind: 'original' })
  })

  it.each([
    null,
    'cover',
    {},
    { kind: 'otra' },
    { kind: 'cover' },
    { kind: 'cover', search: null },
    { kind: 'cover', search: { title: 'Zombie' } },
    { kind: 'cover', search: { title: 1, artist: '' } }
  ])('descarta un estado que no reconoce: %j', (state) => {
    expect(newSongRequestFrom(state)).toBeNull()
  })
})
