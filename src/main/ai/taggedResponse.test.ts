import type { BetaContentBlock } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { describe, expect, it } from 'vitest'
import { readTaggedResponse } from './taggedResponse'

function aboutText(content: string): string | undefined {
  const block: BetaContentBlock = {
    type: 'text',
    text: `<about>${content}</about>`,
    citations: null
  }
  const response = readTaggedResponse([block])
  const section = response.section('about')
  return section ? response.cited(section).text : undefined
}

describe('readTaggedResponse: texto sin etiquetas', () => {
  it.each([
    ['Una <b>balada</b> de 1975.', 'Una balada de 1975.'],
    ['Texto.<source>https://example.com/a</source>', 'Texto.'],
    // Al quitar una etiqueta, los restos no pueden formar otra.
    ['Hola <scr<b>ipt>alert(1)</scr</b>ipt>', 'Hola alert(1)'],
    ['Hola <scr<source>x</source>ipt>', 'Hola'],
    // Un «<» que no abre una etiqueta es texto.
    ['Dura < 6 minutos y > 5.', 'Dura < 6 minutos y > 5.']
  ])('%s', (raw, expected) => {
    expect(aboutText(raw)).toBe(expected)
  })
})
