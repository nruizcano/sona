/** Informe en Markdown de la prueba de SONA-53, para comprobarlo de oído al piano. */
import { Note } from 'tonal'
import {
  BUDGET_USD,
  SONGS,
  totalCost,
  VARIANT_NAMES,
  VARIANTS,
  type RangeOutcome,
  type SpikeResult
} from './spike'

const RANGE_OUTCOMES: Record<RangeOutcome, string> = {
  saved: 'lo da',
  emptyFromAi: 'la IA lo deja vacío',
  discardedBySona: 'la IA lo da, pero Sona lo descarta'
}

const usd = (amount: number): string => `${amount.toFixed(3).replace('.', ',')} $`
const cell = (text: string): string => text.replaceAll('|', '\\|').replace(/\s+/g, ' ')

function chordsSummary({ known, chords, status, error }: SpikeResult): string {
  if (status === 'error') return `falló (${error ?? '?'})`
  if (!known) return 'no conoce la canción'
  if (!chords) return 'ninguno'
  const withChords = chords.sections.filter(({ progression }) => progression !== null).length
  return `${withChords} de ${chords.sections.length} secciones`
}

function rangeText({ range, rawRange, rangeOutcome }: SpikeResult): string {
  if (range) return `${Note.fromMidi(range.lowest)} – ${Note.fromMidi(range.highest)}`
  const raw = rawRange ? ` (${rawRange.lowest} – ${rawRange.highest})` : ''
  return RANGE_OUTCOMES[rangeOutcome] + raw
}

function details(result: SpikeResult): string[] {
  const lines = [
    `### ${result.variant}. ${VARIANT_NAMES[result.variant]}`,
    '',
    `- Acordes: ${chordsSummary(result)}`,
    `- Tonalidad: ${result.songKey ?? 'no la da'}`,
    `- Ámbito: ${rangeText(result)}`
  ]
  if (result.chordsNote) lines.push(`- Nota sobre los acordes: ${result.chordsNote}`)
  if (result.rangeNote) lines.push(`- Nota sobre el ámbito: ${result.rangeNote}`)
  for (const { url, outcome } of result.pages) {
    lines.push(
      `- Página ${outcome === 'ok' ? 'abierta' : `que no se pudo abrir (${outcome})`}: ${url}`
    )
  }
  for (const url of result.sources) lines.push(`- Fuente: ${url}`)
  for (const text of result.unreadable) lines.push(`- Sona no sabe leer: \`${text}\``)
  lines.push('')
  if (result.chords) {
    lines.push('| Sección | Tonalidad | Acordes | Confianza |', '|---|---|---|---|')
    for (const { type, occurrence, key, progression, confidence } of result.chords.sections) {
      lines.push(
        `| ${type} ${occurrence} | ${key ? `${key.tonic} ${key.mode}` : ''} | ${
          progression ? cell(progression) : 'no los sabe'
        } | ${confidence ?? ''} |`
      )
    }
    lines.push('')
  }
  return lines
}

export function buildReport(results: readonly SpikeResult[]): string {
  /** Lo último de cada prueba: un fallo repetido se sustituye por el intento bueno. */
  const last = (songId: string, variant: string): SpikeResult | undefined =>
    results.findLast((r) => r.songId === songId && r.variant === variant)
  const lines = [
    '# Prueba de acordes y ámbito con IA (SONA-53)',
    '',
    `Gasto total: ${usd(totalCost(results))} de un máximo de ${BUDGET_USD} $.`,
    '',
    '| Canción | Prueba | Acordes | Ámbito | Coste | Segundos |',
    '|---|---|---|---|---|---|'
  ]
  const rows = SONGS.flatMap((song) => VARIANTS.map((variant) => ({ song, variant })))
  for (const { song, variant } of rows) {
    const result = last(song.id, variant)
    lines.push(
      result
        ? `| ${song.title} | ${variant} | ${chordsSummary(result)} | ${rangeText(result)} | ${usd(result.costUsd)} | ${result.seconds} |`
        : `| ${song.title} | ${variant} | sin hacer | | | |`
    )
  }
  lines.push('')
  for (const song of SONGS) {
    lines.push(`## ${song.title} (${song.artist ?? ''})`, '')
    for (const variant of VARIANTS) {
      const result = last(song.id, variant)
      if (result) lines.push(...details(result))
    }
  }
  return lines.join('\n')
}
