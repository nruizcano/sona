import { useMemo, type ReactNode } from 'react'
import type { SongSheet } from '@shared/domain/songSheet'
import { useAiKeyStatus } from '../ai/useAiKeyStatus'
import { useAiSpend } from '../ai/useAiSpend'
import type { SheetEntry } from '../stores/songSheetStore'
import { SheetAiContext, type SheetAi } from './sheetAiContext'
import { runningGenerations } from './sheetAiState'

export interface SheetAiProviderProps {
  /** Ficha de un cover (en las composiciones no se monta). */
  sheet: SongSheet
  entry: Pick<SheetEntry, 'requestingAi' | 'aiResults'>
  children: ReactNode
}

/** Pide una sola vez si hay clave y si la IA está en pausa, para todas las secciones de la ficha. */
export function SheetAiProvider({
  sheet,
  entry,
  children
}: SheetAiProviderProps): React.JSX.Element {
  const { view, configured } = useAiKeyStatus()
  const { pauseReason } = useAiSpend()
  const keyConfigured = view.status === 'error' ? 'unknown' : configured
  const { requestingAi, aiResults } = entry
  const value = useMemo<SheetAi>(
    () => ({
      songId: sheet.song.id,
      running: runningGenerations(sheet, requestingAi),
      results: aiResults,
      keyConfigured,
      pauseReason
    }),
    [sheet, requestingAi, aiResults, keyConfigured, pauseReason]
  )
  return <SheetAiContext value={value}>{children}</SheetAiContext>
}
