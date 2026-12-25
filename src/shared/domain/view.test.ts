import { expect, it } from 'vitest'
import { chord, draft, measure, note, rest, score, voice } from './testScore'
import { composeView } from './view'

it('numera desde 1, y la anacrusa es el 0', () => {
  const doc = score(measure(voice(rest(1))), measure(voice(rest(1))))
  expect(composeView(doc).measures.map(({ number }) => number)).toEqual([1, 2])
  doc.measures[0]!.pickup = { n: 1, d: 4 }
  expect(composeView(doc).measures.map(({ number }) => number)).toEqual([0, 1])
})

it('conserva el contenido como el mismo objeto', () => {
  const doc = score(measure(voice(rest(1))))
  expect(composeView(doc).measures[0]!.staves).toBe(doc.measures[0]!.staves)
})

it('pone el borrador en su sitio y añade compases si se pasa del final', () => {
  const doc = score(measure(voice(rest(1))), measure(voice(rest(1))))
  const proposal = draft(doc.measures[1]!.id, voice(chord(1, note(60))), voice(chord(1, note(62))))
  doc.drafts = [proposal]
  expect(composeView(doc).measures.some(({ preview }) => preview)).toBe(false)

  const { measures } = composeView(doc, { previewDraftId: proposal.id })
  expect(measures.map(({ preview, number }) => [number, preview])).toEqual([
    [1, false],
    [2, true],
    [3, true]
  ])
  expect(measures[1]!.id).toBe(doc.measures[1]!.id)
  expect(measures[1]!.staves).toBe(proposal.content[0]!.staves)
  expect(measures[2]!.context.time).toEqual({ beats: 4, beatType: 4 })
})

it('un borrador sin posición o que no existe no cambia nada', () => {
  const doc = score(measure(voice(rest(1))))
  doc.drafts = [draft('borrado', voice(chord(1, note(60))))]
  for (const previewDraftId of [doc.drafts[0]!.id, 'otro']) {
    expect(composeView(doc, { previewDraftId })).toEqual(composeView(doc))
  }
})
