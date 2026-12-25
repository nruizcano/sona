import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import type { KeyValue } from '@shared/domain/songFacts'
import type { SongSheet } from '@shared/domain/songSheet'
import { encodeKeyChoice } from '../songs/songFacts'
import { DEFAULT_ORIGINAL } from '../songs/songForm'

/** Campos del formulario de un arreglo nuevo, tal como se escriben. */
export interface ArrangementFields {
  name: string
  key: string
  beats: string
  beatType: string
  bpm: string
}

const MINOR_MODES: ReadonlySet<KeyValue['mode']> = new Set([
  'minor',
  'dorian',
  'phrygian',
  'aeolian',
  'locrian'
])

/**
 * Un arreglo se escribe en mayor o menor (`docs/musica/ortografia.md` §1): de
 * los demás modos se propone el que comparte la tercera, con la misma tónica.
 */
function arrangementKey({ tonic, mode }: KeyValue): string {
  return encodeKeyChoice({ tonic, mode: MINOR_MODES.has(mode) ? 'minor' : 'major' })
}

/** Lo que propone la ficha (H-025 CA3). Lo que no se conoce, como en una composición nueva. */
export function arrangementFieldsFrom(
  { fields }: Pick<SongSheet, 'fields'>,
  name: string
): ArrangementFields {
  const key = fields.key.find(({ isSelected }) => isSelected)?.value
  const time = fields.timeSignature.find(({ isSelected }) => isSelected)?.value
  const tempo = fields.tempo.find(({ isSelected }) => isSelected)?.value
  return {
    name,
    key: key ? arrangementKey(key) : encodeKeyChoice(DEFAULT_ORIGINAL.key),
    beats: String(time?.beats ?? DEFAULT_ORIGINAL.beats),
    beatType: String(time?.beatType ?? DEFAULT_ORIGINAL.beatType),
    // El campo solo admite enteros, como en la ficha.
    bpm: String(Math.round(tempo?.bpm ?? DEFAULT_ORIGINAL.bpm))
  }
}

/** Primer nombre sin usar: "Arreglo 3" si ya hay dos, aunque se haya renombrado alguno. */
export function newArrangementName(
  existing: readonly string[],
  nameOf: (number: number) => string
): string {
  let number = existing.length + 1
  while (existing.includes(nameOf(number))) number += 1
  return nameOf(number)
}

/**
 * Nombre de la copia de `name`: el primero sin usar. `nameOf` recibe 1 para
 * "(copia)" y 2, 3… para las siguientes. Si no cabe, se acorta el original.
 */
export function copyArrangementName(
  name: string,
  existing: readonly string[],
  nameOf: (name: string, number: number) => string
): string {
  for (let number = 1; ; number += 1) {
    const suffix = nameOf('', number).length
    const copy = nameOf(name.slice(0, SONG_TEXT_MAX_LENGTH - suffix).trimEnd(), number)
    if (!existing.includes(copy)) return copy
  }
}
