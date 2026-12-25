import { describe, expect, it } from 'vitest'
import { hitTestNote, type NoteBox } from './hitTest'

function head(noteId: string, x: number, y: number): NoteBox {
  return { noteId, eventId: 'e', measureId: 'm1', x, y, width: 12, height: 10 }
}

describe('hitTestNote', () => {
  const lower = head('lower', 100, 60)
  const upper = head('upper', 100, 50)

  it('devuelve la nota sobre la que se hace clic', () => {
    expect(hitTestNote([lower, upper], 106, 65)?.noteId).toBe('lower')
    expect(hitTestNote([lower, upper], 106, 55)?.noteId).toBe('upper')
  })

  it('admite un margen alrededor, y no más', () => {
    expect(hitTestNote([lower], 117, 65)?.noteId).toBe('lower')
    expect(hitTestNote([lower], 119, 65)).toBeNull()
    expect(hitTestNote([], 0, 0)).toBeNull()
  })

  it('distingue dos cabezas separadas por una segunda', () => {
    const right = head('right', 113, 55)
    expect(hitTestNote([upper, right], 105, 55)?.noteId).toBe('upper')
    expect(hitTestNote([upper, right], 120, 60)?.noteId).toBe('right')
  })

  it('en una cabeza compartida elige la voz 1', () => {
    expect(hitTestNote([head('v1', 100, 50), head('v2', 100, 50)], 106, 55)?.noteId).toBe('v1')
  })
})
