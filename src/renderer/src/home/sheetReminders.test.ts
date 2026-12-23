import { describe, expect, it } from 'vitest'
import type { SheetProvenance } from '@shared/domain/songSheet'
import {
  COVER_SHEET,
  done,
  fetching,
  ORIGINAL_SHEET,
  sheetValue,
  sheetWith
} from '../test/songSheet'
import { sheetReminders } from './sheetReminders'

const AI: SheetProvenance = { kind: 'ai', model: 'claude' }
const NOW = '2026-12-07T10:00:00.000Z'

function contextText(text: string) {
  return { text, articleTitle: null, description: null, license: null, licenseUrl: null }
}

describe('avisos de una canción reciente (SONA-55)', () => {
  it('CA6: en un cover vacío falta todo menos el ámbito, en el orden de la ficha', () => {
    expect(sheetReminders(sheetWith(COVER_SHEET, { sourceFetch: done() }))).toEqual({
      missing: ['key', 'tempo', 'timeSignature', 'chords', 'lyrics', 'context'],
      unverifiedAi: 0
    })
  })

  it('CA6: en una composición propia no se echan en falta la letra ni el contexto', () => {
    expect(sheetReminders(ORIGINAL_SHEET).missing).toEqual(['chords'])
  })

  it('CA6: basta un texto de contexto para que el contexto no falte', () => {
    const sheet = sheetWith(COVER_SHEET, {
      fields: { 'context.trivia': [sheetValue(contextText('Un dato.'))] }
    })
    expect(sheetReminders(sheet).missing).not.toContain('context')
  })

  it('CA7: cuenta los datos de IA en uso y sin verificar, uno por dato', () => {
    const sheet = sheetWith(COVER_SHEET, {
      fields: {
        // En uso y sin verificar: cuenta.
        tempo: [sheetValue({ bpm: 97 }, { provenance: AI })],
        // Verificado: no cuenta.
        timeSignature: [sheetValue({ beats: 4, beatType: 4 }, { provenance: AI, verifiedAt: NOW })],
        // El de la IA no es el que se usa: no cuenta.
        key: [
          sheetValue({ tonic: 'F', mode: 'major' }),
          sheetValue({ tonic: 'C', mode: 'major' }, { provenance: AI, isSelected: false })
        ]
      }
    })
    expect(sheetReminders(sheet).unverifiedAi).toBe(1)
  })

  it('no dice que falta lo que se está consultando o generando', () => {
    expect(
      sheetReminders(sheetWith(COVER_SHEET, { sourceFetch: fetching(['LRCLIB']) })).missing
    ).toEqual([])
    const generating = sheetWith(COVER_SHEET, {
      sourceFetch: done(),
      aiGenerations: [{ kind: 'chords', startedAt: NOW }]
    })
    expect(sheetReminders(generating).missing).not.toContain('chords')
    expect(sheetReminders(generating).missing).toContain('lyrics')
  })
})
