/**
 * Geometría de lo dibujado y búsqueda de la nota bajo el ratón (ADR 0003 D2).
 * Pura: no mira el SVG, así que se prueba sin navegador.
 */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface NoteBox extends Box {
  noteId: string
  eventId: string
  measureId: string
}

export interface MeasureBox {
  measureId: string
  x: number
  width: number
  /** Donde empiezan las notas, tras la clave y la armadura. */
  startX: number
}

export interface SystemGeometry {
  notes: NoteBox[]
  measures: MeasureBox[]
  /** Primera y última línea del sistema, para la vista previa. */
  top: number
  bottom: number
}

function distance(box: Box, x: number, y: number): number {
  const dx = Math.max(box.x - x, 0, x - (box.x + box.width))
  const dy = Math.max(box.y - y, 0, y - (box.y + box.height))
  return Math.hypot(dx, dy)
}

/**
 * Nota más cercana al clic, con un margen para no exigir puntería (la cabeza
 * mide unos 12 × 10 px). A igual distancia gana la del centro más próximo y,
 * en una cabeza compartida, la de la voz 1 (la primera).
 */
export function hitTestNote(
  notes: readonly NoteBox[],
  x: number,
  y: number,
  margin = 6
): NoteBox | null {
  let best: { note: NoteBox; edge: number; center: number } | null = null
  for (const note of notes) {
    const edge = distance(note, x, y)
    if (edge > margin) continue
    const center = Math.hypot(note.x + note.width / 2 - x, note.y + note.height / 2 - y)
    if (!best || edge < best.edge || (edge === best.edge && center < best.center - 0.01)) {
      best = { note, edge, center }
    }
  }
  return best?.note ?? null
}
