import { describe, expect, it } from 'vitest'
import type { NoteValue, ScoreDocument, VoiceEvent } from './score'
import { chord, draft, measure, note, rest, score, voice } from './testScore'
import { validateDocument } from './validateDocument'

const codes = (doc: ScoreDocument): string[] => validateDocument(doc).map(({ code }) => code)

/** Figuras con la misma proporción y el mismo grupo. */
function tuplet(
  group: string,
  bases: NoteValue['base'][],
  ratio = { actual: 3, normal: 2 }
): VoiceEvent[] {
  return bases.map((base) => ({
    ...chord(base, note(60)),
    value: { base, dots: 0, tuplet: { ...ratio, group } }
  }))
}

describe('duración de las voces', () => {
  it('acepta dos voces que llenan el compás', () => {
    const first = measure(voice(chord(2, note(67)), chord(2, note(65))))
    first.staves[0].voices = [first.staves[0].voices[0], voice(rest(2), chord(2, note(60)))]
    expect(codes(score(first))).toEqual([])
  })

  it('dice qué voz se queda corta o se pasa', () => {
    const doc = score(measure(voice(rest(1))), measure(voice(rest(2))))
    doc.measures[0]!.staves[1].voices = [voice(rest(1)), voice(rest(1), rest(4))]
    expect(validateDocument(doc)).toEqual([
      { code: 'voice-length', path: 'measures[0].staves[1].voices[1]' },
      { code: 'voice-length', path: 'measures[1].staves[0].voices[0]' }
    ])
  })

  it('usa el compás heredado', () => {
    const three = measure(voice(chord(2, note(60)), rest(4)), { time: { beats: 3, beatType: 4 } })
    three.staves[1].voices = [voice(rest(2), rest(4))]
    expect(codes(score(measure(voice(rest(1))), three, measure(voice(rest(1)))))).toEqual([
      'voice-length',
      'voice-length'
    ])
  })
})

describe('anacrusa', () => {
  const withPickup = (n: number, d: number, base: NoteValue['base']): ScoreDocument => {
    const first = measure(voice(chord(base, note(60))), { pickup: { n, d } })
    first.staves[1].voices = [voice(rest(base))]
    return score(first, measure(voice(rest(1))))
  }

  it('el primer compás dura lo que dice la anacrusa', () => {
    expect(codes(withPickup(1, 8, 8))).toEqual([])
    expect(codes(withPickup(1, 4, 8))).toEqual(['voice-length', 'voice-length'])
  })

  it('tiene que ser más corta que el compás', () => {
    expect(codes(withPickup(1, 1, 1))).toEqual(['pickup-length'])
    expect(codes(withPickup(0, 1, 4))).toContain('pickup-length')
  })

  it('solo puede estar en el primer compás', () => {
    const doc = score(measure(voice(rest(1))), measure(voice(rest(1)), { pickup: { n: 1, d: 4 } }))
    expect(codes(doc)).toEqual(['pickup-not-first'])
  })
})

describe('ligaduras', () => {
  const tied = note(60, { tieToNext: true })

  it('acepta ligar una sola nota de un acorde y cruzar la barra', () => {
    const doc = score(
      measure(voice(chord(2, note(60, { tieToNext: true }), note(64)), chord(2, tied, note(65)))),
      measure(voice(chord(1, note(60))))
    )
    expect(codes(doc)).toEqual([])
  })

  it.each<[string, () => ScoreDocument]>([
    ['otra altura', () => score(measure(voice(chord(2, tied), chord(2, note(62)))))],
    ['un silencio', () => score(measure(voice(chord(2, tied), rest(2))))],
    ['el final de la partitura', () => score(measure(voice(chord(1, tied))))],
    [
      'una voz 2 que no sigue en el compás siguiente',
      () => {
        const first = measure(voice(rest(1)))
        first.staves[0].voices = [voice(rest(1)), voice(chord(1, tied))]
        return score(first, measure(voice(chord(1, note(60)))))
      }
    ]
  ])('rechaza ligar con %s', (_, build) => {
    expect(validateDocument(build())).toEqual([
      expect.objectContaining({ code: 'tie-target', id: tied.id })
    ])
  })
})

describe('tresillos importados', () => {
  it.each<[string, VoiceEvent[]]>([
    ['tres corcheas', tuplet('a', [8, 8, 8])],
    ['negra y corchea', tuplet('a', [4, 8])],
    ['dos grupos seguidos', [...tuplet('a', [16, 16, 16]), ...tuplet('b', [16, 16, 16])]],
    ['cinquillo', tuplet('a', [16, 16, 16, 16, 16], { actual: 5, normal: 4 })]
  ])('acepta: %s', (_, group) => {
    expect(codes(score(measure(voice(...group, rest(4), rest(2)))))).toEqual([])
  })

  it('rechaza un grupo incompleto aunque el compás cuadre', () => {
    // 2 + 1 corcheas de tresillo en grupos distintos: suman una negra, pero no hay ningún grupo entero.
    const events = [...tuplet('a', [8, 8]), ...tuplet('b', [8]), rest(4), rest(2)]
    expect(codes(score(measure(voice(...events))))).toEqual(['tuplet-group', 'tuplet-group'])
  })

  it('rechaza un grupo partido por otra figura', () => {
    const [one, two, three] = tuplet('a', [8, 8, 8]) as [VoiceEvent, VoiceEvent, VoiceEvent]
    expect(codes(score(measure(voice(one, two, rest(4), three, rest(2)))))).toContain(
      'tuplet-group'
    )
  })
})

describe('resto de reglas', () => {
  it('necesita compases, y tonalidad, compás y tempo en el primero', () => {
    expect(codes(score())).toEqual(['no-measures'])
    const doc = score(measure(voice(rest(1))))
    delete doc.measures[0]!.key
    expect(codes(doc)).toEqual(['missing-context'])
  })

  it('la agrupación suma los tiempos del compás', () => {
    const doc = score(measure(voice(rest(1))))
    doc.measures[0]!.time = { beats: 4, beatType: 4, grouping: [2, 2] }
    expect(codes(doc)).toEqual([])
    doc.measures[0]!.time.grouping = [3, 2]
    expect(codes(doc)).toEqual(['grouping'])
  })

  it('el nombre de la nota corresponde a su altura', () => {
    const wrong = note(60, { spelling: { step: 'D', alter: 0, octave: 4 } })
    expect(codes(score(measure(voice(chord(1, wrong)))))).toEqual(['spelling'])
    // Si♯3 y do4 suenan igual: los dos valen.
    const enharmonic = note(60, { spelling: { step: 'B', alter: 1, octave: 3 } })
    expect(codes(score(measure(voice(chord(1, enharmonic)))))).toEqual([])
  })

  it('no hay identificadores repetidos', () => {
    const repeated = note(60)
    const doc = score(measure(voice(chord(2, repeated), chord(2, repeated))))
    expect(validateDocument(doc)).toEqual([
      { code: 'duplicate-id', path: 'measures[0]', id: repeated.id }
    ])
  })
})

describe('borradores', () => {
  const base = (): ScoreDocument => score(measure(voice(rest(1))))

  it('la última nota puede ligarse con lo que venga detrás', () => {
    const doc = base()
    doc.drafts = [draft(doc.measures[0]!.id, voice(chord(1, note(60, { tieToNext: true }))))]
    expect(codes(doc)).toEqual([])
  })

  it('puede quedar sin posición si se borra su compás', () => {
    const doc = base()
    doc.drafts = [draft('borrado', voice(rest(1)))]
    expect(codes(doc)).toEqual([])
  })

  it('comprueba su contenido y su número de compases', () => {
    const doc = base()
    const tied = chord(2, note(60, { tieToNext: true }))
    doc.drafts = [
      { ...draft(doc.measures[0]!.id, voice(tied, chord(2, note(62)))), measureCount: 2 }
    ]
    expect(codes(doc)).toEqual(['draft-length', 'tie-target'])
  })
})
