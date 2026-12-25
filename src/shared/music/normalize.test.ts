import { describe, expect, it } from 'vitest'
import { fraction } from '../domain/fraction'
import type { ScoreDocument, TimeSignature, Voice } from '../domain/score'
import { chord, measure, note, rest, score, voice } from '../domain/testScore'
import { validateDocument } from '../domain/validateDocument'
import { normalizeDocument, normalizeStaff, normalizeVoice } from './normalize'

let nextId = 0
const newId = (): string => `n${nextId++}`
const FOUR: TimeSignature = { beats: 4, beatType: 4 }
const whole = { time: FOUR, length: fraction(1) }

/** `4 r8 r8h` = negra, silencio de corchea y otro oculto. */
const read = ({ events }: Voice): string =>
  events
    .map(({ kind, value, ...event }) => {
      const hidden = 'hidden' in event && event.hidden ? 'h' : ''
      return `${kind === 'rest' ? 'r' : ''}${value.base}${'.'.repeat(value.dots)}${hidden}`
    })
    .join(' ')

describe('normalizeVoice', () => {
  it.each<[string, Voice, string]>([
    ['llena una voz vacía', voice(), 'r1'],
    ['llena el final', voice(chord(4, note(60))), '4 r4 r2'],
    ['junta silencios', voice(rest(8), rest(8), rest(4), chord(2, note(60))), 'r2 2'],
    ['parte los que cruzan la mitad', voice(chord(4, note(60)), rest(2), rest(4)), '4 r4 r2'],
    ['un compás en silencio es un solo silencio', voice(rest(4), rest(4), rest(2)), 'r1'],
    [
      'no junta los ocultos con los visibles',
      voice(rest(4), { ...rest(4), hidden: true }),
      'r4 r4h r2'
    ]
  ])('%s', (_, input, expected) => {
    expect(read(normalizeVoice(input, whole, newId))).toBe(expected)
  })

  it('devuelve el mismo objeto si no cambia nada y conserva los identificadores', () => {
    const good = voice(chord(4, note(60)), rest(4), rest(2))
    expect(normalizeVoice(good, whole, newId)).toBe(good)
    const split = voice(rest(8), rest(8), chord(2, note(60)), rest(4))
    const result = normalizeVoice(split, whole, newId)
    expect(result.events[0]!.id).toBe(split.events[0]!.id)
    expect(result.events[1]).toBe(split.events[2])
  })

  it('en una anacrusa, los silencios caen donde el final del compás', () => {
    const pickup = { time: FOUR, length: fraction(3, 8) }
    expect(read(normalizeVoice(voice(rest(8), rest(8), chord(8, note(60))), pickup, newId))).toBe(
      'r8 r8 8'
    )
  })

  it('no toca los tresillos', () => {
    const value = {
      base: 8 as const,
      dots: 0 as const,
      tuplet: { actual: 3, normal: 2, group: 'g' }
    }
    const triplet = [
      { ...rest(8), value },
      { ...rest(8), value },
      { ...chord(8, note(60)), value }
    ]
    const input = voice(...triplet, rest(4), rest(4), rest(4))
    const result = normalizeVoice(input, whole, newId)
    expect(result.events.slice(0, 3)).toEqual(triplet)
    expect(read(result)).toBe('r8 r8 8 r4 r2')
  })

  it('no recorta una voz que se pasa', () => {
    expect(() => normalizeVoice(voice(rest(1), rest(4)), whole, newId)).toThrow(RangeError)
  })
})

it('normalizeStaff quita la voz 2 si solo tiene silencios', () => {
  const one = voice(chord(1, note(60)))
  const result = normalizeStaff({ voices: [one, voice(rest(2), rest(2))] }, whole, newId)
  expect(result.voices).toEqual([one])
  const both = normalizeStaff({ voices: [one, voice(rest(2), chord(2, note(60)))] }, whole, newId)
  expect(both.voices).toHaveLength(2)
})

describe('normalizeDocument', () => {
  it('quita las ligaduras sueltas y deja las que cruzan la barra', () => {
    const loose = note(64, { tieToNext: true })
    const doc = score(
      measure(voice(chord(1, note(60, { tieToNext: true }), loose))),
      measure(voice(chord(2, note(60))))
    )
    const result = normalizeDocument(doc, newId)
    expect(validateDocument(result)).toEqual([])
    const [first] = result.measures[0]!.staves[0].voices[0].events
    expect(first).toMatchObject({ notes: [{ tieToNext: true }, { id: loose.id }] })
    expect(first?.kind === 'chord' && 'tieToNext' in first.notes[1]!).toBe(false)
    // Lo que no cambia es el mismo objeto.
    expect(result.measures[0]!.staves[1]).toBe(doc.measures[0]!.staves[1])
  })

  it('una partitura bien escrita vuelve tal cual', () => {
    const doc: ScoreDocument = score(measure(voice(chord(1, note(60)))), measure(voice(rest(1))))
    expect(normalizeDocument(doc, newId)).toBe(doc)
  })
})
