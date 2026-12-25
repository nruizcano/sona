import { Element } from 'vexflow/core'

/**
 * jsdom no mide texto y VexFlow lo necesita para saber lo que ocupa cada signo:
 * aquí todos miden lo mismo. Sirve para probar qué se dibuja, no dónde queda.
 */
export function stubTextMeasurement(): void {
  const metrics = {
    width: 10,
    actualBoundingBoxAscent: 5,
    actualBoundingBoxDescent: 5,
    actualBoundingBoxLeft: 0,
    actualBoundingBoxRight: 10,
    fontBoundingBoxAscent: 5,
    fontBoundingBoxDescent: 5
  }
  const context = { font: '', measureText: () => metrics }
  Element.setTextMeasurementCanvas({
    getContext: () => context
  } as unknown as HTMLCanvasElement)
}
