import { createContext, useContext } from 'react'
import type { AiGenerationKind } from '@shared/domain/songSheet'
import type { AiPauseReason } from '../ai/useAiSpend'
import type { SheetEntry } from '../stores/songSheetStore'

/** Estado de la IA en la ficha de un cover (SONA-38), común a todas sus secciones. */
export interface SheetAi {
  songId: string
  running: ReadonlySet<AiGenerationKind>
  results: SheetEntry['aiResults']
  /** Hay clave (`null`: cargando) o no se ha podido saber (`'unknown'`). */
  keyConfigured: boolean | null | 'unknown'
  /** La IA está en pausa por el límite mensual, o `null`. */
  pauseReason: AiPauseReason | null
}

/** `null` en las composiciones propias: ahí no hay nada que pedir a la IA. */
export const SheetAiContext = createContext<SheetAi | null>(null)

export function useSheetAi(): SheetAi | null {
  return useContext(SheetAiContext)
}
