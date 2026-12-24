import { describe, expect, it } from 'vitest'
import { AI_ACTIONS } from './actions'
import {
  DEFAULT_EXPENSIVE_THRESHOLD_USD,
  estimateCost,
  estimateInputTokens,
  median,
  pickCalibrationSamples
} from './estimates'
import { AI_MODELS } from './models'

const MILLION = 1_000_000

describe('estimateInputTokens (ADR 0006 D3)', () => {
  it('caracteres / 3,5 × 1,3 de margen, redondeado hacia arriba', () => {
    expect(estimateInputTokens(3_500)).toBe(1_300)
    expect(estimateInputTokens(1)).toBe(1)
    expect(estimateInputTokens(0)).toBe(0)
    expect(estimateInputTokens(Number.NaN)).toBe(0)
  })
})

describe('median', () => {
  it('impar, par y vacía', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 3, 2])).toBe(2.5)
    expect(median([])).toBeUndefined()
  })
})

describe('estimateCost', () => {
  const chords = AI_ACTIONS['song.structure']

  it('típica = max_tokens × 0,6 de salida; peor caso = max_tokens', () => {
    const estimate = estimateCost({
      spec: chords,
      model: chords.model,
      promptChars: 3_500,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    })
    const input = 1_300 * 2
    expect(estimate.typicalUsd).toBeCloseTo((input + chords.maxTokens * 0.6 * 10) / MILLION, 12)
    expect(estimate.worstCaseUsd).toBeCloseTo((input + chords.maxTokens * 10) / MILLION, 12)
    expect(estimate.calibrated).toBe(false)
    // 0,05 USD o más es cara (H-073 CA3).
    expect(estimate.expensive).toBe(estimate.typicalUsd >= 0.05)
  })

  it('los acordes no son una acción cara mientras no se recalibren (D4 y D5)', () => {
    const estimate = estimateCost({
      spec: chords,
      model: chords.model,
      promptChars: chords.typicalPromptChars,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    })
    expect(estimate.expensive).toBe(false)
  })

  it('búsqueda web: max_uses × 0,01 USD + max_uses × 8.000 tokens, y siempre cara (D4)', () => {
    const context = AI_ACTIONS['song.context']
    const estimate = estimateCost({
      spec: context,
      model: context.model,
      promptChars: 0,
      expensiveThresholdUsd: 100
    })
    const input = 3 * 8_000 * 2
    expect(estimate.typicalUsd).toBeCloseTo((input + 4_800 * 10) / MILLION + 0.03, 12)
    expect(estimate.worstCaseUsd).toBeCloseTo((input + 8_000 * 10) / MILLION + 0.03, 12)
    expect(estimate.expensive).toBe(true)
  })

  it('con Opus siempre es cara (D4)', () => {
    const normalize = AI_ACTIONS.normalize
    const cheap = estimateCost({
      spec: normalize,
      model: normalize.model,
      promptChars: 100,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    })
    expect(cheap.expensive).toBe(false)
    const opus = estimateCost({
      spec: normalize,
      model: AI_MODELS.opus,
      promptChars: 100,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    })
    expect(opus.expensive).toBe(true)
  })

  it('las acciones marcadas como caras lo son aunque no lleguen al umbral', () => {
    const estimate = estimateCost({
      spec: { maxTokens: 10, alwaysExpensive: true },
      model: AI_MODELS.haiku,
      promptChars: 10,
      expensiveThresholdUsd: 1
    })
    expect(estimate.expensive).toBe(true)
  })

  it('el umbral es configurable', () => {
    const base = { spec: chords, model: chords.model, promptChars: 3_500 }
    expect(estimateCost({ ...base, expensiveThresholdUsd: 0 }).expensive).toBe(true)
    expect(estimateCost({ ...base, expensiveThresholdUsd: 10 }).expensive).toBe(false)
  })

  it('recalibrado: con ≥ 5 registros, la típica es la mediana real', () => {
    const base = {
      spec: chords,
      model: chords.model,
      promptChars: 3_500,
      expensiveThresholdUsd: DEFAULT_EXPENSIVE_THRESHOLD_USD
    }
    const four = estimateCost({ ...base, samples: [0.01, 0.02, 0.03, 0.04] })
    expect(four.calibrated).toBe(false)

    const five = estimateCost({ ...base, samples: [0.01, 0.02, 0.012, 0.5, 0.011] })
    expect(five.calibrated).toBe(true)
    expect(five.typicalUsd).toBe(0.012)
    expect(five.expensive).toBe(false)
    // El peor caso no baja de la típica.
    expect(five.worstCaseUsd).toBeCloseTo(four.worstCaseUsd, 12)

    const pricey = estimateCost({ ...base, samples: [0.2, 0.2, 0.2, 0.2, 0.2] })
    expect(pricey.typicalUsd).toBe(0.2)
    expect(pricey.worstCaseUsd).toBe(0.2)
    expect(pricey.expensive).toBe(true)
  })
})

describe('pickCalibrationSamples (ADR 0012 D9)', () => {
  const five = [1, 2, 3, 4, 5]
  it('prefiere la feature en el idioma actual; si no, la feature; si no, nada', () => {
    expect(pickCalibrationSamples(five, [9, 9, 9, 9, 9, 9])).toBe(five)
    expect(pickCalibrationSamples([1, 2], five)).toBe(five)
    expect(pickCalibrationSamples([1, 2], [1, 2, 3])).toEqual([])
  })
})
