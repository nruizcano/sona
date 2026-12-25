import type { Id, TimeSignature } from './score'

/** Rejillas más finas que admite la conversión a ritmo (`cuantizacion.md` §2). */
export const QUANTIZE_GRIDS = ['eighth', '16th', '32nd'] as const
export type QuantizeGrid = (typeof QUANTIZE_GRIDS)[number]

/**
 * Con qué se convirtió una toma en figuras (ADR 0004 D3). Se guarda con la toma
 * y con cada borrador, para repetir la conversión y explicar el resultado.
 */
export interface QuantizeParams {
  /** Pulsos por minuto. La unidad sale del compás (`beatUnitOf`). */
  tempo: number
  timeSignature: TimeSignature
  /** Inicio del primer compás, en ms desde el principio de la toma. */
  firstDownbeatMs: number
  targetMeasureId: Id
  grid: QuantizeGrid
  followTempo: boolean
  /** "Esta nota es el tiempo 1 del compás N", con N relativo al de destino. */
  secondAnchor?: { atMs: number; measureOffset: number }
  swing: boolean
  /** Los adornos salen como notas normales (decisión de la autora). */
  keepGraceNotes: boolean
  latencyCompensationMs: number
  /** Descarta los roces: teclas rozadas sin querer. */
  filterGrazes: boolean
}
