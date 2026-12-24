import { describe, expect, it } from 'vitest'
import { AiChordsSchema } from '../../songs/aiValues'
import { AI_ACTIONS } from '../actions'
import { DEFAULT_EXPENSIVE_THRESHOLD_USD, estimateCost } from '../estimates'
import { toOutputFormat } from '../gateway'
import { chordsPrompt, chordsSystemPrompt, MELODY_RANGE_RULES } from './chords'
import { contextSystemPrompt } from './context'
import { factsPrompt, factsSystemPrompt } from './facts'
import { fillSystemPrompt } from './fill'

const PROMPTS = [
  ['song.chords', chordsSystemPrompt],
  ['song.context', contextSystemPrompt],
  ['song.fill', fillSystemPrompt],
  ['song.facts', factsSystemPrompt]
] as const

describe('prompts de la ficha (ADR 0012 D9)', () => {
  it.each(PROMPTS)('%s: la parte común no depende del idioma, que va al final', (_name, prompt) => {
    const [es, en] = [prompt('es', 'solfege'), prompt('en-GB', 'letters')]
    const common = es.split('# Output language')[0]
    expect(en.startsWith(common as string)).toBe(true)
    expect(es).toContain('do4 = middle C')
    expect(prompt('es', 'letters')).toContain('C4 = middle C')
    expect(en).toContain('British English')
  })

  it.each(PROMPTS)('%s: typicalPromptChars no se queda corto', (feature, prompt) => {
    // Margen para los datos de la canción (unos 300 caracteres) y el esquema.
    expect(AI_ACTIONS[feature].typicalPromptChars).toBeGreaterThan(
      prompt('es', 'solfege').length + 300
    )
  })

  it('song.chords: la petición entera, con esquema, cabe en lo típico y no pide confirmación', () => {
    const data = {
      title: 'T'.repeat(80),
      artist: 'A'.repeat(60),
      album: 'B'.repeat(60),
      year: 1975,
      durationSeconds: 354,
      key: 'Bb major',
      tempoBpm: 72,
      timeSignature: '4/4'
    }
    const promptChars =
      chordsSystemPrompt('es', 'solfege').length +
      chordsPrompt(data).length +
      JSON.stringify(toOutputFormat(AiChordsSchema).schema).length
    const spec = AI_ACTIONS['song.chords']
    expect(promptChars).toBeLessThanOrEqual(spec.typicalPromptChars)
    const estimate = estimateCost({
      spec,
      model: spec.model,
      promptChars: spec.typicalPromptChars,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    })
    expect(estimate.typicalUsd).toBeLessThan(DEFAULT_EXPENSIVE_THRESHOLD_USD)
    expect(estimate.expensive).toBe(false)
  })

  it('song.facts: pide solo los datos que faltan y admite no encontrarlos (SONA-52)', () => {
    const data = {
      title: 'Zombie',
      artist: 'YUNGBLUD',
      album: null,
      year: null,
      durationSeconds: null,
      key: 'E minor',
      tempoBpm: null,
      timeSignature: null
    }
    expect(factsPrompt(data, ['tempo', 'timeSignature'])).toMatch(
      /give only: tempo, time signature\.$/
    )
    expect(factsSystemPrompt('es', 'solfege')).toContain('omit its tag')
  })

  it('acordes y rellenar piden el ámbito en sonido real y admiten no saberlo (H-037)', () => {
    for (const prompt of [chordsSystemPrompt, fillSystemPrompt]) {
      expect(prompt('es', 'solfege')).toContain(MELODY_RANGE_RULES)
    }
    expect(MELODY_RANGE_RULES).toContain('one octave lower than it is written')
    expect(chordsSystemPrompt('es', 'solfege')).toContain('"melodyRange" is null')
    expect(fillSystemPrompt('es', 'solfege')).toContain('omit the <range> tag')
  })
})
