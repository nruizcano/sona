import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'
import type { ScoreDocument } from '@shared/domain/score'
import { audioEngine, type AudioEngine } from '../audio/engine'
import { scoreNotes, type ScoreNotes, type ScorePosition } from '../waterfall/scenes'
import type { StageNote } from '../waterfall/stage'
import { editorUiStore, type EditorUiStore } from './editorUiStore'

/** Porcentajes del tempo escrito a los que se puede reproducir (H-050 CA3). */
export const PLAYBACK_SPEEDS = [50, 60, 75, 90, 100, 110, 125, 150] as const
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number]

/** Qué manos suenan (H-050 CA4). */
export const PLAYBACK_HANDS = ['both', 'right', 'left'] as const
export type PlaybackHands = (typeof PLAYBACK_HANDS)[number]

/** Cada cuánto se programan las notas que vienen y se mueve el cursor. */
const TICK_SECONDS = 0.05
/** Con cuánta antelación se programan: más que un `tick` que llegue tarde. */
const LOOKAHEAD_SECONDS = 0.2
/** Margen para que la primera nota salga a tiempo. */
const START_SECONDS = 0.1
const PREVIEW_SECONDS = 0.8
const EPSILON = 1e-6

export interface PlaybackState {
  /** `loading`: preparando el piano, solo la primera vez. */
  readonly status: 'stopped' | 'loading' | 'playing'
  /** No se ha podido preparar el sonido la última vez. */
  readonly failed: boolean
  readonly speed: PlaybackSpeed
  readonly hands: PlaybackHands
  /** Reproduce desde el compás del cursor. */
  readonly play: (document: ScoreDocument) => Promise<void>
  /** Para. El cursor se queda en el compás que sonaba. */
  readonly stop: () => void
  readonly setSpeed: (speed: PlaybackSpeed) => void
  readonly setHands: (hands: PlaybackHands) => void
  /** Hace sonar una nota suelta (H-048 CA6). */
  readonly preview: (midi: number) => Promise<void>
  /** Segundo de la partitura que se oye ahora. No avisa al cambiar: lo leen los dibujos. */
  readonly seconds: () => number
  /** Ese punto en la partitura; `null` si no se reproduce nada. */
  readonly position: () => ScorePosition | null
}

export type PlaybackStore = StoreApi<PlaybackState>

export interface PlaybackDeps {
  readonly engine: AudioEngine
  readonly editorUi: EditorUiStore
}

export const isAudible = ({ hand }: StageNote, hands: PlaybackHands): boolean =>
  hands === 'both' || hand === hands

/** Lo que se está reproduciendo. */
interface Run {
  readonly score: ScoreNotes
  /** Compás desde el que se empezó: el cursor vuelve a él al acabar. */
  readonly home: string | null
  /** El segundo `position` de la partitura suena en el instante `at` del audio. */
  anchor: { position: number; at: number }
  /** Primera nota sin programar. */
  next: number
  readonly release: (() => void)[]
}

/**
 * Reproducción del arreglo (SONA-68, H-050). El reloj del audio manda: de él salen
 * las notas, el cursor y la cascada, así que van siempre a la vez.
 */
export function createPlaybackStore(
  { engine, editorUi }: PlaybackDeps = { engine: audioEngine, editorUi: editorUiStore }
): PlaybackStore {
  let run: Run | null = null
  /** Cuenta las órdenes: si se para mientras se carga el piano, no empieza. */
  let orders = 0
  let previews = 0
  /** El cursor lo está moviendo la reproducción, no la autora. */
  let following = false

  return createStore<PlaybackState>()((set, get) => {
    const rate = (): number => get().speed / 100

    const secondsOf = ({ score, anchor }: Run): number =>
      Math.min(score.duration, anchor.position + Math.max(0, engine.heard() - anchor.at) * rate())

    const moveCursor = (measureId: string | null): void => {
      if (measureId === null || measureId === editorUi.getState().cursorMeasureId) return
      following = true
      editorUi.getState().setCursor(measureId)
      following = false
    }

    const schedule = (current: Run): void => {
      const { score, anchor } = current
      const until = anchor.position + (engine.now() + LOOKAHEAD_SECONDS - anchor.at) * rate()
      for (; current.next < score.notes.length; current.next++) {
        const note = score.notes[current.next]!
        if (note.start > until) return
        if (!isAudible(note, get().hands)) continue
        engine.play({
          midi: note.midi,
          at: anchor.at + (note.start - anchor.position) / rate(),
          duration: ((note.end ?? note.start) - note.start) / rate(),
          ...(note.velocity !== undefined && { velocity: note.velocity })
        })
      }
    }

    const startAt = (current: Run, position: number): void => {
      current.anchor = { position, at: engine.now() + START_SECONDS }
      const next = current.score.notes.findIndex(({ start }) => start >= position - EPSILON)
      current.next = next === -1 ? current.score.notes.length : next
      schedule(current)
    }

    /** Sigue desde otro punto, o desde el mismo con otro tempo u otra mano. */
    const restart = (current: Run, position: number): void => {
      engine.silence()
      startAt(current, position)
    }

    const end = (): void => {
      orders++
      run?.release.forEach((release) => release())
      run = null
      set({ status: 'stopped' })
    }

    const tick = (current: Run): void => {
      schedule(current)
      const now = secondsOf(current)
      if (now >= current.score.duration) {
        end()
        // La última nota se apaga sola.
        moveCursor(current.home)
        return
      }
      moveCursor(current.score.positionAt(now).measureId)
    }

    const stop = (): void => {
      if (run) engine.silence()
      if (get().status !== 'stopped') end()
    }

    /** Carga el piano. `false` si ha fallado o si ya no hace falta. */
    const load = async (wanted: () => boolean): Promise<boolean> => {
      try {
        await engine.load()
        return wanted()
      } catch (error: unknown) {
        console.error('[audio] no se ha podido preparar el piano', error)
        if (wanted()) set({ failed: true, status: 'stopped' })
        return false
      }
    }

    return {
      status: 'stopped',
      failed: false,
      speed: 100,
      hands: 'both',

      play: async (document) => {
        if (get().status !== 'stopped') return
        const order = ++orders
        set({ status: 'loading', failed: false })
        if (!(await load(() => order === orders))) return
        const score = scoreNotes(document)
        const home = editorUi.getState().cursorMeasureId
        const current: Run = {
          score,
          home,
          anchor: { position: 0, at: 0 },
          next: 0,
          release: []
        }
        run = current
        startAt(current, score.measureStarts.get(home ?? '') ?? 0)
        current.release.push(
          engine.every(TICK_SECONDS, () => {
            if (run === current) tick(current)
          }),
          editorUi.subscribe(({ cursorMeasureId, mode }, previous) => {
            // En Tocar/Grabar, la cascada es para lo que se toca.
            if (mode !== previous.mode && mode === 'play') return stop()
            if (following || cursorMeasureId === previous.cursorMeasureId) return
            restart(current, score.measureStarts.get(cursorMeasureId ?? '') ?? 0)
          })
        )
        set({ status: 'playing' })
      },

      stop,

      setSpeed: (speed) => {
        const position = run && secondsOf(run)
        set({ speed })
        if (run && position !== null) restart(run, position)
      },

      setHands: (hands) => {
        const position = run && secondsOf(run)
        set({ hands })
        if (run && position !== null) restart(run, position)
      },

      preview: async (midi) => {
        if (get().status !== 'stopped') return
        const request = ++previews
        set({ failed: false })
        const wanted = (): boolean => request === previews && get().status === 'stopped'
        if (!(await load(wanted))) return
        engine.silence()
        engine.play({ midi, at: engine.now(), duration: PREVIEW_SECONDS })
      },

      seconds: () => (run ? secondsOf(run) : 0),
      position: () => (run ? run.score.positionAt(secondsOf(run)) : null)
    }
  })
}

/** Almacén de la ventana. */
export const playbackStore = createPlaybackStore()

export function usePlayback<T>(selector: (state: PlaybackState) => T): T {
  return useStore(playbackStore, selector)
}
