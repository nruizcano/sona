import { beforeAll, describe, expect, it } from 'vitest'
import { composeView, type ScoreView } from '@shared/domain/view'
import {
  balladSample,
  DRAFT_ID,
  extremesSample,
  longSample,
  previewSample
} from '../dev/score/samples'
import { stubTextMeasurement } from '../test/vexflow'
import { breakIntoSystems, layoutScore, sameSystem, type MeasureCache } from './layout'

beforeAll(stubTextMeasurement)

const ballad = composeView(balladSample)

describe('breakIntoSystems', () => {
  const items = (...widths: number[]): Parameters<typeof breakIntoSystems>[0] =>
    widths.map((width) => ({ width, prefix: 0, firstPrefix: 20 }))

  it('pone en cada fila los que caben, contando la clave', () => {
    expect(breakIntoSystems(items(40, 40, 40), 100)).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 3 }
    ])
  })

  it('un compás que no cabe va solo', () => {
    expect(breakIntoSystems(items(200, 40), 100)).toEqual([
      { from: 0, to: 1 },
      { from: 1, to: 2 }
    ])
    expect(breakIntoSystems([], 100)).toEqual([])
  })
})

describe('layoutScore', () => {
  it('justifica todas las líneas menos la última si queda corta', () => {
    const { systems, width } = layoutScore(ballad, 900)
    expect(systems.length).toBeGreaterThan(1)
    for (const { measures, last } of systems) {
      const end = measures.at(-1)!
      if (!last) expect(end.x + end.width).toBeCloseTo(width - 2)
    }
    expect(systems.map(({ last }) => last).filter(Boolean)).toHaveLength(1)
    expect(systems.flatMap(({ measures }) => measures)).toHaveLength(8)
  })

  it('no vuelve a medir lo que no cambia', () => {
    const cache: MeasureCache = new WeakMap()
    const before = layoutScore(ballad, 900, cache)
    const after = layoutScore(composeView(balladSample), 900, cache)
    expect(after.systems.every((system, i) => sameSystem(system, before.systems[i]!))).toBe(true)
  })

  it('al cambiar un compás, solo cambia lo suyo', () => {
    const cache: MeasureCache = new WeakMap()
    const before = layoutScore(ballad, 500, cache).systems
    const preview: ScoreView = composeView(previewSample, { previewDraftId: DRAFT_ID })
    const after = layoutScore(preview, 500, cache).systems
    // El siguiente también: sus alteraciones y ligaduras dependen del cambiado.
    const changed = after.filter((system, i) => !sameSystem(system, before[i]!))
    expect(changed.length).toBeLessThan(after.length)
    for (const { measures } of changed) {
      expect(measures.some(({ id }) => id === 'm3' || id === 'm4')).toBe(true)
    }
  })

  it('separa los pentagramas y da más alto si las notas se salen', () => {
    const [normal] = layoutScore(ballad, 900).systems
    const [extreme] = layoutScore(composeView(extremesSample), 900).systems
    expect(extreme!.staffTops[0]).toBeGreaterThan(normal!.staffTops[0])
    expect(extreme!.height).toBeGreaterThan(normal!.height)
  })

  it('si un compás no cabe, la partitura es más ancha que su hueco', () => {
    expect(layoutScore(ballad, 50).width).toBeGreaterThan(50)
  })

  it('reparte cien compases', () => {
    const { systems } = layoutScore(composeView(longSample(100)), 1200)
    expect(systems.flatMap(({ measures }) => measures)).toHaveLength(100)
  })
})
