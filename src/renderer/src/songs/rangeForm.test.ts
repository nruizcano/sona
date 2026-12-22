import { describe, expect, it } from 'vitest'
import { createMusicFormatter } from '@shared/music/format'
import { editableRangeNote, rangeHints, readRangeForm, readRangeNote } from './rangeForm'

const solfege = createMusicFormatter({
  locale: 'es',
  noteNaming: 'solfege',
  chordNaming: 'american'
})
const letters = createMusicFormatter({ ...solfege.options, noteNaming: 'letters' })

describe('readRangeNote', () => {
  it('lee notas con octava, en solfeo o en letras', () => {
    expect(readRangeNote('la3', solfege)).toEqual({ ok: true, midi: 57 })
    expect(readRangeNote(' Si♭ 3 ', solfege)).toEqual({ ok: true, midi: 58 })
    expect(readRangeNote('F#4', letters)).toEqual({ ok: true, midi: 66 })
  })

  it('dice qué falla', () => {
    expect(readRangeNote(' ', solfege)).toEqual({ ok: false, error: 'required' })
    expect(readRangeNote('hola', solfege)).toEqual({ ok: false, error: 'invalid' })
    expect(readRangeNote('la', solfege)).toEqual({ ok: false, error: 'octave' })
    expect(readRangeNote('sol0', solfege)).toEqual({ ok: false, error: 'outOfRange' })
    expect(readRangeNote('la0', solfege)).toEqual({ ok: true, midi: 21 })
    expect(readRangeNote('do8', solfege)).toEqual({ ok: true, midi: 108 })
    expect(readRangeNote('do#8', solfege)).toEqual({ ok: false, error: 'outOfRange' })
  })
})

describe('readRangeForm', () => {
  it('admite una sola nota y más de tres octavas', () => {
    expect(readRangeForm('do4', 'do4', solfege)).toEqual({
      ok: true,
      value: { lowest: 60, highest: 60 }
    })
    expect(readRangeForm('do2', 'do7', solfege)).toMatchObject({ ok: true })
  })

  it('al revés: el error va en la más aguda', () => {
    expect(readRangeForm('mi5', 'la3', solfege)).toEqual({
      ok: false,
      lowest: null,
      highest: 'order'
    })
  })
})

it('una nota guardada se edita con signos que se teclean y se vuelve a leer igual', () => {
  for (const fmt of [solfege, letters]) {
    for (const tonic of ['F', 'F#', 'Cb']) {
      for (let midi = 21; midi <= 108; midi += 1) {
        const text = editableRangeNote(midi, { tonic, mode: 'major' }, fmt)
        expect(text).toMatch(/^[a-zA-Z]+[#b]*\d$/)
        expect(readRangeNote(text, fmt)).toEqual({ ok: true, midi })
      }
    }
  }
})

it('rangeHints: do4, do6 y dos octavas son aún cómodos', () => {
  expect(rangeHints({ lowest: 60, highest: 84 })).toEqual([])
  expect(rangeHints({ lowest: 59, highest: 76 })).toEqual(['low'])
  expect(rangeHints({ lowest: 61, highest: 85 })).toEqual(['high'])
  expect(rangeHints({ lowest: 59, highest: 85 })).toEqual(['low', 'high', 'wide'])
})
