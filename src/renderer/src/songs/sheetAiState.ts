import {
  AI_GENERATION_KINDS,
  type AiGenerationKind,
  type SongSheet
} from '@shared/domain/songSheet'
import type { IpcError } from '@shared/ipc/errors'
import type { SheetEntry } from '../stores/songSheetStore'
import { endedGenerations } from './sheetState'

/**
 * Lógica pura de las generaciones con IA de la ficha (SONA-38): qué está en
 * marcha y qué anunciar cuando empieza o termina. Sin React.
 */

/** Generaciones en marcha: las que dice la ficha y las pedidas que aún no han empezado. */
export function runningGenerations(
  sheet: SongSheet,
  requesting: readonly AiGenerationKind[]
): ReadonlySet<AiGenerationKind> {
  return new Set([...sheet.aiGenerations.map(({ kind }) => kind), ...requesting])
}

/** Lo que propone la petición de acordes. */
export type ChordsRequestField = 'chords' | 'melodyRange'

/** Lo que la IA no ha encontrado tras pedir los acordes: de eso no hay ningún valor suyo. */
export function notFoundWithChords(sheet: SongSheet): ChordsRequestField[] {
  return (['chords', 'melodyRange'] as const).filter((field) =>
    sheet.fields[field].every(({ provenance }) => provenance.kind !== 'ai')
  )
}

/** Algo que anunciar sobre una generación. */
export type AiChange =
  | { kind: AiGenerationKind; status: 'started' | 'done' | 'ended' }
  | { kind: AiGenerationKind; status: 'failed'; error: IpcError | null }

function sheetOf({ view }: SheetEntry): SongSheet | null {
  return view.status === 'ready' ? view.sheet : null
}

/**
 * Generaciones que han empezado o terminado entre dos estados de la ficha.
 * `ended`: ha terminado, pero esta ventana no la pidió (se recargó a mitad) y
 * no se sabe el resultado. Una petición que `main` no llega a lanzar porque
 * falta confirmar el coste no se anuncia.
 */
export function describeAiChanges(previous: SheetEntry, next: SheetEntry): AiChange[] {
  const before = sheetOf(previous)
  const after = sheetOf(next)
  if (!before || !after) return []
  const changes: AiChange[] = after.aiGenerations
    .filter(({ kind }) => !before.aiGenerations.some((other) => other.kind === kind))
    .map(({ kind }) => ({ kind, status: 'started' }))
  for (const kind of AI_GENERATION_KINDS) {
    const result = next.aiResults[kind]
    if (!result || result === previous.aiResults[kind]) continue
    changes.push(
      result.status === 'done'
        ? { kind, status: 'done' }
        : { kind, status: 'failed', error: result.error }
    )
  }
  for (const kind of endedGenerations(before, after)) {
    const awaited = previous.requestingAi.includes(kind) || next.requestingAi.includes(kind)
    if (!awaited && !next.aiResults[kind]) changes.push({ kind, status: 'ended' })
  }
  return changes
}
