import {
  KEY_SIGNATURE_MODES,
  keyFifths,
  MAX_KEY_FIFTHS,
  type KeySignatureMode,
  type TimeSignatureValue
} from '@shared/domain/songFacts'
import type { DurationValue } from '@shared/music/format'

/**
 * Ayudas de la interfaz para los datos musicales de una canción (SONA-24):
 * tonalidades que se pueden elegir al crear una composición y unidad de pulso
 * del tempo según el compás.
 */

/** Tonalidad elegible: tónica ASCII (`Eb`, `F#`) y modo. */
export interface KeyChoice {
  tonic: string
  mode: KeySignatureMode
}

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
const ACCIDENTALS = ['', '#', 'b'] as const

/** Clase de altura de cada letra natural (do = 0). */
const LETTER_PITCH_CLASS: Readonly<Record<(typeof LETTERS)[number], number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11
}

function pitchClass(letter: (typeof LETTERS)[number], accidental: string): number {
  const alter = accidental === '#' ? 1 : accidental === 'b' ? -1 : 0
  return (LETTER_PITCH_CLASS[letter] + alter + 12) % 12
}

/**
 * Tonalidades con armadura real (como mucho 7 alteraciones, la misma regla que
 * valida `main` con `keyFifths`), 15 por modo. Ordenadas por altura desde do,
 * como en el teclado; de dos enarmónicas, primero la de sostenidos
 * (do♯ antes que re♭).
 */
function keyChoicesFor(mode: KeySignatureMode): readonly KeyChoice[] {
  return LETTERS.flatMap((letter) =>
    ACCIDENTALS.map((accidental) => {
      const tonic = `${letter}${accidental}`
      return { tonic, mode, fifths: keyFifths(tonic, mode), pc: pitchClass(letter, accidental) }
    })
  )
    .filter(
      (item): item is typeof item & { fifths: number } =>
        item.fifths !== null && Math.abs(item.fifths) <= MAX_KEY_FIFTHS
    )
    .sort((a, b) => a.pc - b.pc || b.fifths - a.fifths)
    .map(({ tonic }) => ({ tonic, mode }))
}

export const KEY_CHOICES: Readonly<Record<KeySignatureMode, readonly KeyChoice[]>> = {
  major: keyChoicesFor('major'),
  minor: keyChoicesFor('minor')
}

/** Valor de una tonalidad en un `<select>`: `"Eb:major"`. */
export function encodeKeyChoice({ tonic, mode }: KeyChoice): string {
  return `${tonic}:${mode}`
}

/** Inverso de `encodeKeyChoice`. `null` si no es una de las tonalidades elegibles. */
export function decodeKeyChoice(value: string): KeyChoice | null {
  const [tonic, mode] = value.split(':')
  if (!(KEY_SIGNATURE_MODES as readonly (string | undefined)[]).includes(mode)) return null
  const choices = KEY_CHOICES[mode as KeySignatureMode]
  return choices.find((choice) => choice.tonic === tonic) ?? null
}

/**
 * Unidad de pulso del tempo según el compás (`docs/musica/README.md`, "Pulso";
 * `notacion-mvp.md`): la figura del denominador en los compases simples (negra
 * en 2/4, 3/4 y 4/4; blanca en 2/2) y, en los compuestos (numerador múltiplo de
 * 3 y mayor que 3: 6/8, 9/8, 12/8, 6/4), la figura del doble con puntillo
 * (negra con puntillo en 6/8).
 */
export function beatUnitOf({ beats, beatType }: TimeSignatureValue): DurationValue {
  if (beats > 3 && beats % 3 === 0 && beatType > 1) {
    return { base: (beatType / 2) as DurationValue['base'], dots: 1 }
  }
  return { base: beatType, dots: 0 }
}
