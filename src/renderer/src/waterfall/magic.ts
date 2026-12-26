import { KEYBOARD, type StageFrame } from './stage'

/**
 * Lo que se mueve en la cascada mágica (ADR 0014 D13 y U7, SONA-81): halos, humo
 * y chispas. Solo números, sin dibujar; los objetos se crean una vez.
 */

/** Tope de partículas vivas (D13), entre humo y chispas. */
export const MAX_SMOKE = 120
export const MAX_SPARKS = 180

/** Sin cambios bruscos de luz (WCAG 2.3.1): lo que tarda un halo en encenderse y apagarse. */
const ATTACK_SECONDS = 0.15
const DECAY_SECONDS = 0.8
/** Lo que tarda la columna en crecer desde la tecla. */
const GROW_SECONDS = 0.6
/** Al soltar la tecla, su columna sube sola y se desvanece. */
const PLUME_LIFE = 2.4
export const MAX_PLUMES = 24
/** Tras una pausa, el primer paso no salta. */
const MAX_STEP = 0.05
const DEFAULT_VELOCITY = 80

const SMOKE_PER_SECOND = 5
/** Entre todas las teclas, como las chispas. */
const ALL_SMOKE_PER_SECOND = 24
/** Lo justo para llegar arriba del todo. */
const SMOKE_LIFE = 2.8
/** Chispas que siguen saliendo mientras se mantiene la tecla. */
const SPARKS_PER_SECOND = 26
/** Entre todas las teclas: si no, las más graves se quedarían con todas. */
const ALL_SPARKS_PER_SECOND = 120
/** Las del golpe de un acorde, también repartidas. */
const BURST_SPARKS = 110
const GRAVITY = 45
/** Empujones hacia los lados, para que ninguna suba recta. */
const TURBULENCE = 260

export interface Halo {
  readonly midi: number
  /** 0–1: sube y baja poco a poco hacia la fuerza de la nota. */
  level: number
  /** Fuerza (0–1) de la última pulsación. */
  strength: number
  /** 0–1: cuánto han crecido sus hebras de luz. */
  growth: number
  /** Humo y chispas pendientes de salir. */
  pending: number
  pendingSparks: number
  /** Cuándo empezó la última nota que echó chispas. */
  start: number
}

/** La columna de una tecla ya suelta, que sube hasta desvanecerse. */
export interface Plume {
  midi: number
  strength: number
  /** Luz y tamaño que tenía al soltar la tecla. */
  level: number
  growth: number
  age: number
  life: number
}

export interface Particle {
  midi: number
  /** Posición desde el centro de su tecla y hacia arriba. El dibujo la escala. */
  x: number
  y: number
  vx: number
  vy: number
  /** Segundos vividos y en total. Muerta si `age >= life`. */
  age: number
  life: number
  strength: number
}

export interface Magic {
  readonly halos: readonly Halo[]
  readonly plumes: readonly Plume[]
  readonly smoke: readonly Particle[]
  readonly sparks: readonly Particle[]
  /** Avanza hasta el instante de `frame`. */
  readonly step: (frame: StageFrame) => void
  /** Queda luz por apagarse. */
  readonly active: () => boolean
  /** Con el equipo justo, la mitad de partículas. */
  readonly setReduced: (reduced: boolean) => void
}

export const isAlive = ({ age, life }: Pick<Particle, 'age' | 'life'>): boolean => age < life

const pool = (size: number): Particle[] =>
  Array.from({ length: size }, () => ({
    midi: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0,
    strength: 0
  }))

export function createMagic(random: () => number = Math.random): Magic {
  const halos: Halo[] = KEYBOARD.keys.map(({ midi }) => ({
    midi,
    level: 0,
    strength: 0,
    growth: 0,
    pending: 0,
    pendingSparks: 0,
    start: 0
  }))
  const haloByMidi = new Map(halos.map((halo) => [halo.midi, halo]))
  const plumes = Array.from({ length: MAX_PLUMES }, (): Plume => ({
    midi: 0,
    strength: 0,
    level: 0,
    growth: 0,
    age: 0,
    life: 0
  }))
  const smoke = pool(MAX_SMOKE)
  const sparks = pool(MAX_SPARKS)
  let time: number | null = null
  let share = 1

  /** Si no quedan sitios, no sale: quitar una viva se vería como un parpadeo. */
  const free = (particles: Particle[]): Particle | undefined => {
    const limit = particles.length * share
    return particles.find((particle, index) => index < limit && !isAlive(particle))
  }
  const between = (low: number, high: number): number => low + random() * (high - low)

  const emit = (midi: number, strength: number, fast: boolean): void => {
    const spark = free(sparks)
    if (!spark) return
    spark.midi = midi
    spark.x = between(-6, 6)
    spark.y = 0
    spark.vx = fast ? between(-80, 80) : between(-22, 22)
    spark.vy = fast ? between(110, 170 + strength * 190) : between(90, 150 + strength * 130)
    spark.age = 0
    spark.life = fast ? between(0.5, 1.1) : between(0.8, 1.9)
    spark.strength = strength
  }

  const burst = (midi: number, strength: number, chord: number): void => {
    const count = Math.min(Math.round(5 + strength * 11), Math.ceil(BURST_SPARKS / chord))
    for (let index = 0; index < count; index++) emit(midi, strength, true)
  }

  const puff = (midi: number, strength: number): void => {
    const cloud = free(smoke)
    if (!cloud) return
    cloud.midi = midi
    cloud.x = between(-8, 8)
    cloud.y = between(0, 12)
    cloud.vx = between(-12, 12)
    cloud.vy = between(75, 120)
    cloud.age = 0
    cloud.life = between(0.8, 1.2) * SMOKE_LIFE
    cloud.strength = strength
  }

  /** La columna deja la tecla. Si no hay sitio, ocupa el de la más desvanecida. */
  const release = (halo: Halo): void => {
    let plume = plumes[0]!
    for (const other of plumes) {
      if (other.life - other.age < plume.life - plume.age) plume = other
    }
    plume.midi = halo.midi
    plume.strength = halo.strength
    plume.level = halo.level
    plume.growth = halo.growth
    plume.age = 0
    plume.life = PLUME_LIFE
    halo.growth = 0
    halo.pendingSparks = 0
  }

  const move = (
    particles: Particle[],
    seconds: number,
    gravity: number,
    turbulence: number
  ): void => {
    for (const particle of particles) {
      if (!isAlive(particle)) continue
      particle.age += seconds
      particle.vy -= gravity * seconds
      if (turbulence > 0) particle.vx += between(-turbulence, turbulence) * seconds
      particle.x += particle.vx * seconds
      particle.y += particle.vy * seconds
      // Una chispa que vuelve a la tecla se acaba.
      if (particle.y < 0) particle.age = particle.life
    }
  }

  return {
    halos,
    plumes,
    smoke,
    sparks,
    step: ({ time: now, notes, keys, sustained }) => {
      // Lo que ya estaba al empezar no echa chispas.
      if (time === null) for (const halo of halos) halo.start = now
      const seconds = time === null ? 0 : Math.min(MAX_STEP, Math.max(0, now - time))
      time = now
      move(smoke, seconds, 0, 0)
      move(sparks, seconds, GRAVITY, TURBULENCE)
      for (const plume of plumes) plume.age = Math.min(plume.life, plume.age + seconds)

      for (const { midi, start, velocity = DEFAULT_VELOCITY } of notes) {
        const halo = haloByMidi.get(midi)
        if (!halo || start <= halo.start) continue
        // Repetida tan rápido que no se ha visto soltar: la anterior sube igual.
        if (halo.growth > 0) release(halo)
        halo.start = start
        // El primer humo sale pronto, y no a la vez en todo el acorde.
        halo.pending = Math.max(halo.pending, between(0.3, 0.9))
        halo.strength = velocity / 127
        burst(midi, halo.strength, Math.max(1, keys.size))
      }

      const flow = Math.min(SPARKS_PER_SECOND, ALL_SPARKS_PER_SECOND / Math.max(1, keys.size))
      const sounding = Math.max(1, keys.size + (sustained?.size ?? 0))
      const puffs = Math.min(SMOKE_PER_SECOND, ALL_SMOKE_PER_SECOND / sounding)
      for (const halo of halos) {
        const pressed = keys.has(halo.midi)
        const target = pressed ? halo.strength : 0
        // Las notas repetidas se funden: el halo no llega a apagarse entre ellas.
        halo.level =
          target > halo.level
            ? Math.min(target, halo.level + seconds / ATTACK_SECONDS)
            : Math.max(target, halo.level - seconds / DECAY_SECONDS)
        if (pressed) {
          halo.growth = Math.min(1, halo.growth + seconds / GROW_SECONDS)
          halo.pendingSparks += seconds * flow * (0.4 + halo.strength * 0.6)
          if (halo.pendingSparks >= 1) {
            halo.pendingSparks -= 1
            emit(halo.midi, halo.strength, false)
          }
        } else if (halo.growth > 0) release(halo)
        if (!pressed && !sustained?.has(halo.midi)) {
          halo.pending = 0
          continue
        }
        halo.pending += seconds * puffs
        if (halo.pending >= 1) {
          halo.pending -= 1
          puff(halo.midi, halo.strength)
        }
      }
    },
    active: () =>
      halos.some(({ level, pending }) => level > 0 || pending > 0) ||
      plumes.some(isAlive) ||
      smoke.some(isAlive) ||
      sparks.some(isAlive),
    setReduced: (reduced) => {
      share = reduced ? 0.5 : 1
    }
  }
}
