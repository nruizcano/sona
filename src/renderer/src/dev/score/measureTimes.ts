import type { ScoreColors } from '../../theme/colors'
import { drawSystem, layoutScore, type WidthCache } from './engraving'
import type { SampleScore } from './sampleScore'

export interface ScoreTimes {
  systems: number
  /** Medir y repartir todos los compases, sin nada guardado. */
  layoutCold: number
  /** Repartir otra vez con los anchos ya medidos (p. ej. al cambiar el ancho). */
  layoutCached: number
  drawAll: number
  drawSystem: number
}

const ROUNDS = 9

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0
}

function time(action: () => void): number {
  const start = performance.now()
  action()
  return performance.now() - start
}

/** Tiempos (mediana, en ms) de maquetar y dibujar, en un contenedor fuera de la vista. */
export function measureTimes(score: SampleScore, width: number, colors: ScoreColors): ScoreTimes {
  const stage = document.createElement('div')
  stage.style.cssText = 'position:absolute;left:-99999px;top:0'
  document.body.append(stage)
  const samples = {
    layoutCold: [] as number[],
    layoutCached: [] as number[],
    drawAll: [] as number[],
    drawSystem: [] as number[]
  }
  let systems = 0
  try {
    for (let round = 0; round < ROUNDS; round++) {
      const cache: WidthCache = new WeakMap()
      let layout = layoutScore({ ...score, measures: [] }, width)
      samples.layoutCold.push(time(() => (layout = layoutScore(score, width, cache))))
      samples.layoutCached.push(time(() => layoutScore(score, width * 0.8, cache)))
      const hosts = layout.systems.map(() => document.createElement('div'))
      stage.replaceChildren(...hosts)
      samples.drawAll.push(
        time(() => hosts.forEach((host, index) => drawSystem(layout, index, host, colors)))
      )
      const middle = Math.floor(hosts.length / 2)
      samples.drawSystem.push(time(() => drawSystem(layout, middle, hosts[middle]!, colors)))
      systems = hosts.length
    }
  } finally {
    stage.remove()
  }
  return {
    systems,
    layoutCold: median(samples.layoutCold),
    layoutCached: median(samples.layoutCached),
    drawAll: median(samples.drawAll),
    drawSystem: median(samples.drawSystem)
  }
}
