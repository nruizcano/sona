import type * as ToneModule from 'tone'
import { createSmoothClock } from './smoothClock'

/** Una nota que hay que tocar. */
export interface SoundNote {
  readonly midi: number
  /** Cuándo, en segundos de `now()`. */
  readonly at: number
  /** Lo que se mantiene la tecla, en segundos. */
  readonly duration: number
  /** Fuerza de la pulsación (1–127). */
  readonly velocity?: number
}

/** El piano que suena por los altavoces (ADR 0011 D4). En los tests se cambia por uno falso. */
export interface AudioEngine {
  /** Enciende el sonido y carga el piano. Solo por una acción de la usuaria (WCAG 1.4.2). */
  readonly load: () => Promise<void>
  /** Reloj del audio, para programar notas. */
  readonly now: () => number
  /** Lo que se oye en este instante: va por detrás de `now()` lo que tarda en llegar al altavoz. */
  readonly heard: () => number
  readonly play: (note: SoundNote) => void
  /** Calla todo, también lo programado. */
  readonly silence: () => void
  /** Repite una tarea cada tantos segundos, también con la ventana tapada. Devuelve cómo pararla. */
  readonly every: (seconds: number, task: () => void) => () => void
}

/** Grabaciones del Salamander Grand Piano, una cada tercera menor (`electron.vite.config.ts`). */
const SAMPLES = [
  'A0',
  ...[1, 2, 3, 4, 5, 6, 7].flatMap((octave) => ['C', 'D#', 'F#', 'A'].map((n) => n + octave)),
  'C8'
]
/** Si la nota no dice con qué fuerza se tocó. */
const DEFAULT_VELOCITY = 80
/** Lo que tarda una cuerda en apagarse al soltar la tecla. */
const RELEASE_SECONDS = 0.3
/** Callar de golpe hace «clic». */
const FADE_SECONDS = 0.03

export function createToneEngine(): AudioEngine {
  let tone: typeof ToneModule | null = null
  let samples: Record<string, AudioBuffer> = {}
  let sampler: ToneModule.Sampler | null = null
  let loading: Promise<void> | null = null

  const ready = (): typeof ToneModule => {
    if (!tone) throw new Error('El sonido no está cargado')
    return tone
  }

  const createSampler = (Tone: typeof ToneModule): ToneModule.Sampler =>
    new Tone.Sampler({
      urls: samples,
      release: RELEASE_SECONDS
    }).toDestination()

  const loadPiano = async (): Promise<void> => {
    // Tone.js pesa: se carga la primera vez que hace falta.
    const Tone = await import('tone')
    const folder = new URL('samples/piano/', document.baseURI)
    const entries = await Promise.all(
      SAMPLES.map(async (name) => {
        const { href } = new URL(`${name.replace('#', 's')}.ogg`, folder)
        return [name, await Tone.ToneAudioBuffer.load(href)] as const
      })
    )
    samples = Object.fromEntries(entries)
    sampler = createSampler(Tone)
    tone = Tone
  }

  /** Del procesador al altavoz. Tone.js solo da una parte; con auriculares Bluetooth se nota. */
  const latency = (Tone: typeof ToneModule): number => {
    const context = Tone.getContext().rawContext as {
      baseLatency?: number
      _nativeAudioContext?: Partial<AudioContext>
    }
    return context._nativeAudioContext?.outputLatency ?? context.baseLatency ?? 0
  }

  const now = (): number => ready().immediate()

  return {
    load: async () => {
      loading ??= loadPiano()
      try {
        await loading
      } catch (error: unknown) {
        // Al volver a pulsar se intenta otra vez.
        loading = null
        throw error
      }
      await ready().start()
    },
    now,
    heard: createSmoothClock(
      () => now() - latency(ready()),
      () => performance.now() / 1000
    ),
    play: ({ midi, at, duration, velocity = DEFAULT_VELOCITY }) => {
      const Tone = ready()
      sampler?.triggerAttackRelease(
        Tone.Frequency(midi, 'midi').toFrequency(),
        duration,
        Math.max(at, now()),
        velocity / 127
      )
    },
    silence: () => {
      if (!tone || !sampler) return
      // `releaseAll` se deja las notas que ya tienen programado su final: se cambia de piano.
      const old = sampler
      sampler = createSampler(tone)
      old.volume.rampTo(-Infinity, FADE_SECONDS)
      setTimeout(() => old.dispose(), FADE_SECONDS * 5000)
    },
    every: (seconds, task) => {
      const context = ready().getContext()
      const id = context.setInterval(task, seconds)
      return () => context.clearInterval(id)
    }
  }
}

/** El de la ventana. */
export const audioEngine = createToneEngine()
