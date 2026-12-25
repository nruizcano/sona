import { describe, expect, it } from 'vitest'
import type { ScoreDocument } from './score'
import { parseScoreDocument } from './scoreSchema'
import { chord, draft, measure, note, rest, score, voice } from './testScore'

/** Documento con todos los campos opcionales. */
function fullDocument(): ScoreDocument {
  const first = measure(
    voice(
      {
        ...chord(
          2,
          note(60, {
            spellingLocked: true,
            tieToNext: true,
            velocity: 80,
            accidentalDisplay: 'cautionary',
            source: { takeId: 'take', index: 3 }
          })
        ),
        arpeggiated: true
      },
      { ...chord(2, note(60)) }
    ),
    { pickup: { n: 1, d: 2 } }
  )
  first.staves[0].clef = 'bass'
  first.staves[0].voices = [
    first.staves[0].voices[0],
    voice(
      { ...rest(1), hidden: true },
      { ...rest(8), value: { base: 8, dots: 2, tuplet: { actual: 3, normal: 2, group: 'g' } } }
    )
  ]
  const doc = score(first)
  doc.measures[0]!.time = { beats: 5, beatType: 4, grouping: [3, 2] }
  const pending = draft(first.id, voice(rest(1)))
  pending.quantization.secondAnchor = { atMs: 2000, measureOffset: 1 }
  doc.drafts = [pending]
  return doc
}

describe('parseScoreDocument', () => {
  it('guardar y leer devuelve el mismo documento', () => {
    const document = fullDocument()
    expect(parseScoreDocument(JSON.parse(JSON.stringify(document)))).toEqual({ ok: true, document })
  })

  it('no toca un documento de una versión más nueva', () => {
    expect(parseScoreDocument({ schemaVersion: 2, algo: 'nuevo' })).toEqual({
      ok: false,
      reason: 'newer-version',
      version: 2
    })
  })

  it.each<[string, (doc: ScoreDocument) => unknown]>([
    ['nada', () => null],
    ['sin versión', ({ measures, drafts }) => ({ measures, drafts })],
    ['sin compases', (doc) => ({ ...doc, measures: [] })],
    ['un campo desconocido', (doc) => ({ ...doc, dynamics: [] })],
    [
      'una tonalidad sin armadura real',
      (doc) => {
        doc.measures[0]!.key = { tonic: 'G#', mode: 'major' }
        return doc
      }
    ],
    [
      'un acorde sin notas',
      (doc) => {
        doc.measures[0]!.staves[0].voices = [voice(chord(1))]
        return doc
      }
    ],
    [
      'una fracción con decimales',
      (doc) => {
        doc.measures[0]!.pickup = { n: 0.5, d: 1 }
        return doc
      }
    ]
  ])('rechaza: %s', (_, build) => {
    expect(parseScoreDocument(build(fullDocument()))).toMatchObject({
      ok: false,
      reason: 'invalid'
    })
  })
})
