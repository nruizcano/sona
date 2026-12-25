/**
 * Partitura mínima de la prueba de VexFlow (SONA-12). **No es el modelo de
 * Sona** (ese es el de la ADR 0002, SONA-58): solo lo justo para escribir los
 * casos difíciles a mano, con ids en las notas para probar el clic.
 */

/** Duraciones en partes enteras: 480 por negra (admite fusas, puntillos y tresillos). */
export const QUARTER = 480
export const WHOLE = 4 * QUARTER

export type Staff = 'right' | 'left'
export type NoteBase = 1 | 2 | 4 | 8 | 16 | 32

export interface SampleNote {
  id: string
  step: string
  alter: -1 | 0 | 1
  octave: number
  /** Ligada a la nota de la misma altura y voz que viene después. */
  tied: boolean
}

export interface SampleEvent {
  id: string
  /** Posición desde el principio del compás. */
  start: number
  length: number
  base: NoteBase
  dots: 0 | 1
  /** Grupo de tresillo dentro de la voz, si pertenece a uno. */
  triplet: number | null
  /** De grave a aguda. Vacío = silencio. */
  notes: SampleNote[]
  hidden: boolean
  /** Silencio de compás: se dibuja centrado sea cual sea el compás. */
  wholeMeasure: boolean
}

export type SampleVoice = SampleEvent[]

export interface SampleMeasure {
  id: string
  right: SampleVoice[]
  left: SampleVoice[]
}

export interface SampleScore {
  /** Tonalidad mayor con esta armadura, como la escribe VexFlow ("Eb"). */
  key: string
  beats: number
  beatValue: number
  bpm: number
  measures: SampleMeasure[]
}

/** Compás escrito a mano: una cadena por voz. */
export interface MeasureSource {
  right: string[]
  left: string[]
}

const STEPS = 'cdefgab'

/** Orden diatónico (sin contar alteraciones): sirve para ordenar y para el pentagrama. */
export function diatonicIndex(note: Pick<SampleNote, 'step' | 'octave'>): number {
  return note.octave * 7 + STEPS.indexOf(note.step)
}

function parseBase(text: string): NoteBase {
  const value = Number(text)
  if (![1, 2, 4, 8, 16, 32].includes(value)) throw new Error(`Figura no válida: ${text}`)
  return value as NoteBase
}

/**
 * Lee una voz. Cada evento es `alturas:figura`, separados por espacios:
 * `c5:4` negra, `eb5+g5:8.` acorde con puntillo, `g4~:2` ligada a la siguiente
 * (la ligadura es de cada nota), `r:4` silencio, `x:4` silencio oculto, `R`
 * silencio de compás y `(c5:8 d5:8 e5:8)` tresillo.
 */
export function parseVoice(source: string, idPrefix: string, measureLength: number): SampleVoice {
  const events: SampleVoice = []
  let position = 0
  let triplets = 0
  let triplet: number | null = null
  for (const raw of source.trim().split(/\s+/)) {
    const id = `${idPrefix}-e${events.length}`
    if (raw === 'R') {
      events.push({
        id,
        start: 0,
        length: measureLength,
        base: 1,
        dots: 0,
        triplet: null,
        notes: [],
        hidden: false,
        wholeMeasure: true
      })
      position = measureLength
      continue
    }
    if (raw.startsWith('(')) triplet = triplets++
    const match = /^(.+):(\d+)(\.?)$/.exec(raw.replace(/[()]/g, ''))
    if (!match) throw new Error(`Evento no válido: ${raw}`)
    const [, pitches = '', figure = '', dot] = match
    const base = parseBase(figure)
    const dots = dot ? 1 : 0
    const written = (WHOLE / base) * (dots ? 1.5 : 1)
    const length = triplet === null ? written : (written * 2) / 3
    const isRest = pitches === 'r' || pitches === 'x'
    const notes = isRest
      ? []
      : pitches
          .split('+')
          .map((pitch, index): SampleNote => {
            const parts = /^([a-g])([#b]?)(\d)(~?)$/.exec(pitch)
            if (!parts) throw new Error(`Nota no válida: ${pitch}`)
            const [, step = '', sign, octave, tie] = parts
            return {
              id: `${id}-n${index}`,
              step,
              alter: sign === '#' ? 1 : sign === 'b' ? -1 : 0,
              octave: Number(octave),
              tied: tie === '~'
            }
          })
          .sort((a, b) => diatonicIndex(a) - diatonicIndex(b))
    events.push({
      id,
      start: position,
      length,
      base,
      dots,
      triplet,
      notes,
      hidden: pitches === 'x',
      wholeMeasure: false
    })
    position += length
    if (raw.endsWith(')')) triplet = null
  }
  if (position !== measureLength) {
    throw new Error(`La voz ${idPrefix} dura ${position} y el compás ${measureLength}: ${source}`)
  }
  return events
}

export function buildScore(
  header: Omit<SampleScore, 'measures'>,
  sources: readonly MeasureSource[]
): SampleScore {
  const length = (WHOLE / header.beatValue) * header.beats
  const voices = (texts: string[], prefix: string): SampleVoice[] =>
    texts.map((text, index) => parseVoice(text, `${prefix}-v${index + 1}`, length))
  return {
    ...header,
    measures: sources.map((source, index) => ({
      id: `m${index + 1}`,
      right: voices(source.right, `m${index + 1}-right`),
      left: voices(source.left, `m${index + 1}-left`)
    }))
  }
}

const SHARPS = 'fcgdaeb'
const KEY_FIFTHS: Record<string, number> = { C: 0, G: 1, D: 2, F: -1, Bb: -2, Eb: -3 }

function keyAlter(key: string, step: string): number {
  const fifths = KEY_FIFTHS[key]
  if (fifths === undefined) throw new Error(`Tonalidad no prevista en la muestra: ${key}`)
  if (fifths > 0) return SHARPS.indexOf(step) < fifths ? 1 : 0
  return SHARPS.indexOf(step) >= 7 + fifths ? -1 : 0
}

/**
 * Notas que muestran alteración en un pentagrama (`ortografia.md` §4, reglas 1
 * a 3): el estado es del pentagrama, compartido por sus dos voces, y la
 * continuación de una ligadura no la repite. Las de cortesía (regla 4) son del
 * motor real.
 */
export function visibleAccidentals(
  voices: readonly SampleVoice[],
  key: string,
  tiedInto: ReadonlySet<string>
): Map<string, '#' | 'b' | 'n'> {
  const shown = new Map<string, '#' | 'b' | 'n'>()
  const state = new Map<string, number>()
  // `sort` es estable: en el mismo ataque, la voz 1 va antes que la 2.
  const events = voices.flat().sort((a, b) => a.start - b.start)
  for (const event of events) {
    for (const note of event.notes) {
      if (tiedInto.has(note.id)) continue
      const place = `${note.step}${note.octave}`
      if (note.alter === (state.get(place) ?? keyAlter(key, note.step))) continue
      state.set(place, note.alter)
      shown.set(note.id, note.alter === 1 ? '#' : note.alter === -1 ? 'b' : 'n')
    }
  }
  return shown
}

export interface SampleTie {
  from: string
  to: string
}

/** Ligaduras de toda la partitura: misma altura, misma voz y mismo pentagrama. */
export function findTies(measures: readonly SampleMeasure[]): SampleTie[] {
  const ties: SampleTie[] = []
  for (const staff of ['right', 'left'] as const) {
    for (const voice of [0, 1]) {
      const events = measures.flatMap((measure) => measure[staff][voice] ?? [])
      events.forEach((event, index) => {
        for (const note of event.notes) {
          if (!note.tied) continue
          const next = events[index + 1]?.notes.find(
            (other) =>
              other.step === note.step && other.octave === note.octave && other.alter === note.alter
          )
          if (next) ties.push({ from: note.id, to: next.id })
        }
      })
    }
  }
  return ties
}

/**
 * Grupos de barra de una voz, como índices de eventos (`notacion-mvp.md` §2.4):
 * por pulso, y por mitad de compás en 4/4 y 2/4 si solo hay corcheas. Los
 * silencios cortan.
 */
export function beamGroups(voice: SampleVoice, beats: number, beatValue: number): number[][] {
  const compound = beatValue === 8 && beats % 3 === 0
  const beat = compound ? (WHOLE / 8) * 3 : WHOLE / beatValue
  const half = beat * 2
  const canJoinHalf = beatValue === 4 && beats % 2 === 0
  const onlyEighths = (halfIndex: number): boolean =>
    voice
      .filter((event) => Math.floor(event.start / half) === halfIndex)
      .every((event) => event.base === 8 && event.dots === 0 && event.triplet === null)
  const groups: number[][] = []
  let current: number[] = []
  let currentKey = ''
  const close = (): void => {
    if (current.length > 1) groups.push(current)
    current = []
  }
  voice.forEach((event, index) => {
    const halfIndex = Math.floor(event.start / half)
    const key =
      canJoinHalf && onlyEighths(halfIndex)
        ? `half-${halfIndex}`
        : `beat-${Math.floor(event.start / beat)}`
    const beamable = event.base >= 8 && event.notes.length > 0
    if (!beamable || key !== currentKey) close()
    currentKey = key
    if (beamable) current.push(index)
  })
  close()
  return groups
}
