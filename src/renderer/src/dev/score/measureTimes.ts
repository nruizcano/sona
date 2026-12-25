import type { ScoreView } from '@shared/domain/view'
import { drawSystem } from '../../score/drawSystem'
import { layoutScore, type MeasureCache } from '../../score/layout'
import type { ScoreColors } from '../../theme/colors'

export interface ScoreTimes {
  /** Medir y repartir todos los compases, sin nada guardado. */
  layoutCold: number
  /** Repartir otra vez con los compases ya medidos (p. ej. al cambiar el ancho). */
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
export function measureTimes(view: ScoreView, width: number, colors: ScoreColors): ScoreTimes {
  const stage = document.createElement('div')
  stage.style.cssText = 'position:absolute;left:-99999px;top:0'
  document.body.append(stage)
  const samples = {
    layoutCold: [] as number[],
    layoutCached: [] as number[],
    drawAll: [] as number[],
    drawSystem: [] as number[]
  }
  try {
    for (let round = 0; round < ROUNDS; round++) {
      const cache: MeasureCache = new WeakMap()
      samples.layoutCold.push(time(() => layoutScore(view, width, cache)))
      samples.layoutCached.push(time(() => layoutScore(view, width * 0.8, cache)))
      const { systems } = layoutScore(view, width, cache)
      const hosts = systems.map(() => document.createElement('div'))
      stage.replaceChildren(...hosts)
      samples.drawAll.push(
        time(() => systems.forEach((system, index) => drawSystem(system, hosts[index]!, colors)))
      )
      const middle = Math.floor(hosts.length / 2)
      samples.drawSystem.push(time(() => drawSystem(systems[middle]!, hosts[middle]!, colors)))
    }
  } finally {
    stage.remove()
  }
  return {
    layoutCold: median(samples.layoutCold),
    layoutCached: median(samples.layoutCached),
    drawAll: median(samples.drawAll),
    drawSystem: median(samples.drawSystem)
  }
}
