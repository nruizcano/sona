/** Cliente de Claude simulado para `--dry-run` y los tests: sin red y sin gasto. */
import type { BetaMessage } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import type { AiMessagesClient } from '../../src/main/ai/gateway'

const URL = 'https://example.com/chords'

export const FAKE_ANSWER = {
  status: 'known',
  songKey: 'G major',
  sections: [
    {
      type: 'verse',
      occurrence: 1,
      key: null,
      progression: '| G | D | Am7 | C |',
      confidence: 'high'
    },
    { type: 'chorus', occurrence: 1, key: null, progression: '| ¿? |', confidence: 'low' },
    {
      type: 'chorus',
      occurrence: 2,
      key: 'A major',
      progression: '| A | E |',
      confidence: 'medium'
    }
  ],
  melodyRange: { lowest: 'G3', highest: 'B8', confidence: 'low' },
  chordsNote: 'Dato simulado.',
  melodyRangeNote: 'Dato simulado.',
  sources: [URL, 'https://example.com/inventada']
}

export function fakeMessage(json: boolean, opensPages: boolean): BetaMessage {
  const { status, sections, melodyRange } = FAKE_ANSWER
  const text = json
    ? JSON.stringify({ status, sections, melodyRange })
    : `<answer>${JSON.stringify(FAKE_ANSWER)}</answer>`
  const search = [
    { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } },
    {
      type: 'web_search_tool_result',
      tool_use_id: 's1',
      content: [{ type: 'web_search_result', url: URL, title: 'Chords' }]
    }
  ]
  const pages = [
    { type: 'server_tool_use', id: 'f1', name: 'web_fetch', input: { url: URL } },
    {
      type: 'web_fetch_tool_result',
      tool_use_id: 'f1',
      content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_allowed' }
    }
  ]
  return {
    model: 'claude-sonnet-5-5',
    stop_reason: 'end_turn',
    content: [...(json ? [] : search), ...(opensPages ? pages : []), { type: 'text', text }],
    usage: {
      input_tokens: 10_000,
      output_tokens: 1_000,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation: null,
      server_tool_use: { web_search_requests: json ? 0 : 1, web_fetch_requests: 0 }
    }
  } as unknown as BetaMessage
}

export function fakeClient(): AiMessagesClient {
  return {
    beta: {
      messages: {
        create: (body) =>
          Promise.resolve(
            fakeMessage(
              body.output_config?.format != null,
              body.tools?.some((tool) => 'name' in tool && tool.name === 'web_fetch') ?? false
            )
          )
      }
    }
  }
}
