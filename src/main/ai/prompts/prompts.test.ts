import { describe, expect, it } from 'vitest'
import { AI_ACTIONS } from '../actions'
import { chordsSystemPrompt } from './chords'
import { contextSystemPrompt } from './context'
import { fillSystemPrompt } from './fill'

const PROMPTS = [
  ['song.chords', chordsSystemPrompt],
  ['song.context', contextSystemPrompt],
  ['song.fill', fillSystemPrompt]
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
})
