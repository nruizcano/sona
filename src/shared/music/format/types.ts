/**
 * Tipos del formateador musical (ADR 0012 D8). Son la parte mínima del modelo
 * neutro (`docs/musica/modelo-dominio.md`) que necesita el formateador: cuando
 * exista el modelo de `src/shared/domain/`, sus tipos (`Spelling`,
 * `NotatedDuration`…) son asignables a estos.
 */
import type { ChordNaming, Locale, NoteNaming } from '../../i18n/locales'

/** Letras de las notas (`step` del modelo), en orden diatónico. */
export const STEPS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const
export type Step = (typeof STEPS)[number]

/** Alteración: −2 (doble bemol) … +2 (doble sostenido). */
export type Alter = -2 | -1 | 0 | 1 | 2

/**
 * Ortografía de una nota. La octava es científica (do4 = C4 = do central = MIDI
 * 60) y pertenece a la letra, no al sonido (si♯3 = MIDI 60). Es opcional para
 * poder nombrar una nota sin octava (una tónica, una clase de altura).
 */
export interface PitchSpelling {
  step: Step
  alter: Alter
  octave?: number
}

/** `base` de una figura: 0.5 = cuadrada (breve), 1 = redonda … 128 = garrapatea. */
export const DURATION_BASES = [0.5, 1, 2, 4, 8, 16, 32, 64, 128] as const
export type DurationBase = (typeof DURATION_BASES)[number]

/** Grupo de valoración especial: `actual` figuras en el tiempo de `normal` (3:2 = tresillo). */
export interface Tuplet {
  actual: number
  normal: number
}

/** Figura escrita (compatible con `NotatedDuration` del modelo). */
export interface DurationValue {
  base: DurationBase
  dots: 0 | 1 | 2
  tuplet?: Tuplet
}

/** Modos de una tonalidad. La armadura usa `major` y `minor`; el resto, la ficha. */
export const MODES = [
  'major',
  'minor',
  'ionian',
  'dorian',
  'phrygian',
  'lydian',
  'mixolydian',
  'aeolian',
  'locrian'
] as const
export type Mode = (typeof MODES)[number]

/** Tonalidad con la tónica en ASCII (`Eb`, `C#`), como en el modelo. */
export interface KeyValue {
  tonic: string
  mode: Mode
}

/** Tipos de sección de la ficha (`docs/musica/ficha.md` §3.1). */
export const SECTION_TYPES = [
  'intro',
  'verse',
  'prechorus',
  'chorus',
  'postchorus',
  'bridge',
  'interlude',
  'solo',
  'breakdown',
  'outro',
  'other'
] as const
export type SectionType = (typeof SECTION_TYPES)[number]

export type Hand = 'left' | 'right'

/**
 * Contexto de escritura (`terminologia.md` §0.4):
 * - `label`: etiqueta corta; en español con mayúscula inicial ("Fa♯4", "Mi♭ mayor").
 * - `inline`: dentro de una frase ("la melodía sube a fa♯4").
 * - `long`: forma larga accesible ("fa sostenido 4"), para lectores de pantalla y *tooltips*.
 */
export type TextContext = 'label' | 'inline' | 'long'

/** Unidades que se cuentan con plural ("1 compás / 2 compases"). */
export const COUNT_UNITS = ['bars', 'notes', 'takes'] as const
export type CountUnit = (typeof COUNT_UNITS)[number]

export interface MusicFormatOptions {
  locale: Locale
  /** Nombres de las notas. En `en-GB` se ignora: siempre letras. */
  noteNaming: NoteNaming
  /** Cifrado de los acordes. En `en-GB` se ignora: siempre americano. */
  chordNaming: ChordNaming
  /**
   * Sustituye 𝄪 y 𝄫 (fuera del plano básico de Unicode) por ♯♯ y ♭♭, por si la
   * fuente no los tiene (`terminologia.md` §1.2). Hoy no hace falta (ADR 0012 D8).
   */
  asciiFallback?: boolean
}
