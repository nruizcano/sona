import {
  measureContexts,
  timeSignatureDuration,
  type Id,
  type MeasureContext,
  type ScoreDocument,
  type StaffPair
} from './score'

/** Un compás listo para dibujar o reproducir. */
export interface ViewMeasure {
  id: Id
  /** Número que se le dice a la pianista: el primero es el 1, y una anacrusa, el 0. */
  number: number
  /** Contenido. Mientras no cambia es el mismo objeto: sirve de clave de caché. */
  staves: StaffPair
  context: MeasureContext
  /** Sale de un borrador en vista previa. */
  preview: boolean
}

/** Partitura de solo lectura, tal como se dibuja y se escucha (ADR 0003 D1). */
export interface ScoreView {
  measures: ViewMeasure[]
}

export interface ViewOptions {
  /** Borrador que se ve en lugar de lo que hay en sus compases. */
  previewDraftId?: Id
}

/**
 * Compone la vista de un documento. Un borrador más largo que la partitura añade
 * compases al final; si se borró su primer compás, no tiene sitio y no se ve.
 */
export function composeView(
  doc: Pick<ScoreDocument, 'measures' | 'drafts'>,
  { previewDraftId }: ViewOptions = {}
): ScoreView {
  const contexts = measureContexts(doc.measures)
  const first = doc.measures[0]?.pickup ? 0 : 1
  const measures = doc.measures.map(({ id, staves }, index): ViewMeasure => ({
    id,
    number: index + first,
    staves,
    context: contexts[index]!,
    preview: false
  }))

  const draft = doc.drafts.find(({ id }) => id === previewDraftId)
  const anchor = measures.findIndex(({ id }) => id === draft?.anchorMeasureId)
  if (!draft || anchor === -1) return { measures }
  draft.content.forEach(({ staves }, offset) => {
    const index = anchor + offset
    const current = measures[index]
    if (current) {
      measures[index] = { ...current, staves, preview: true }
      return
    }
    const { context } = measures[index - 1]!
    measures.push({
      id: `${draft.id}/${offset}`,
      number: index + first,
      staves,
      context: { ...context, length: timeSignatureDuration(context.time) },
      preview: true
    })
  })
  return { measures }
}

/** `false` si todo son silencios. */
export function hasNotes({ measures }: ScoreView): boolean {
  return measures.some(({ staves }) =>
    staves.some(({ voices }) =>
      voices.some(({ events }) => events.some(({ kind }) => kind === 'chord'))
    )
  )
}
