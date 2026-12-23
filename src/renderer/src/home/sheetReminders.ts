import { AI_GENERATION_FIELDS, type SheetFieldName, type SongSheet } from '@shared/domain/songSheet'

/**
 * Avisos de una canción reciente en Inicio (SONA-55): qué le falta a su ficha y
 * cuántos datos de la IA quedan por verificar. Sin React, para probarlo solo.
 */

/** Datos que se echan en falta, en el orden en que se dicen. */
export const REMINDER_FIELDS = [
  'key',
  'tempo',
  'timeSignature',
  'chords',
  'lyrics',
  'context'
] as const
export type ReminderField = (typeof REMINDER_FIELDS)[number]

export interface SheetReminders {
  missing: ReminderField[]
  /** Datos en uso que dio la IA y la autora no ha verificado. */
  unverifiedAi: number
}

/** El contexto está si hay alguno de sus textos. El ámbito de la melodía no cuenta (CA6). */
const FIELDS_OF: Record<ReminderField, readonly SheetFieldName[]> = {
  key: ['key'],
  tempo: ['tempo'],
  timeSignature: ['timeSignature'],
  chords: ['chords'],
  lyrics: ['lyrics'],
  context: ['context.about', 'context.composition', 'context.trivia']
}

/** Datos que no se echan en falta en una composición propia: puede que no los quiera. */
const COVER_ONLY: readonly ReminderField[] = ['lyrics', 'context']

export function sheetReminders(sheet: SongSheet): SheetReminders {
  // Mientras se consultan las fuentes o la IA, lo que llega aún no falta.
  const fetching = sheet.sourceFetch.status === 'fetching'
  const generating = new Set<SheetFieldName>(
    sheet.aiGenerations.flatMap(({ kind }) => AI_GENERATION_FIELDS[kind])
  )
  const missing = fetching
    ? []
    : REMINDER_FIELDS.filter((reminder) => {
        if (sheet.song.kind === 'original' && COVER_ONLY.includes(reminder)) return false
        return FIELDS_OF[reminder].every(
          (field) => sheet.fields[field].length === 0 && !generating.has(field)
        )
      })
  const unverifiedAi = Object.values(sheet.fields).filter((values) =>
    values.some(
      (value) => value.isSelected && value.provenance.kind === 'ai' && value.verifiedAt === null
    )
  ).length
  return { missing, unverifiedAi }
}
