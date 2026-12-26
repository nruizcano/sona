import { describe, expect, it } from 'vitest'
import { createMagic, isAlive, MAX_SMOKE, MAX_SPARKS, type Magic } from './magic'
import { KEYBOARD, type StageFrame, type StageNote } from './stage'

const FRAME = 1 / 60
const still: Pick<StageFrame, 'notes' | 'keys'> = { notes: [], keys: new Map() }
const pressed = (midi: number, start: number, velocity = 127): StageNote => ({
  midi,
  hand: 'none',
  start,
  end: null,
  velocity
})

/** Avanza a 60 imágenes por segundo. Devuelve el instante final. */
function run(
  magic: Magic,
  from: number,
  seconds: number,
  at: (time: number) => Partial<StageFrame>
): number {
  let time = from
  for (let index = 0; index < Math.round(seconds / FRAME); index++) {
    time += FRAME
    magic.step({ direction: 'up', time, ...still, ...at(time) })
  }
  return time
}

const held = (note: StageNote) => () => ({
  notes: [note],
  keys: new Map([[note.midi, 'none' as const]])
})
const level = (magic: Magic, midi: number): number =>
  magic.halos.find((halo) => halo.midi === midi)!.level
const alive = (magic: Magic) => ({
  smoke: magic.smoke.filter(isAlive).length,
  sparks: magic.sparks.filter(isAlive).length
})

describe('cascada mágica (SONA-81)', () => {
  it('una nota echa chispas una vez, y más cuanto más fuerte', () => {
    const sparks = (velocity: number): number => {
      const magic = createMagic(() => 0.5)
      magic.step({ direction: 'up', time: 0, ...still })
      run(magic, 0, 2 * FRAME, held(pressed(60, 0.01, velocity)))
      return alive(magic).sparks
    }
    expect(sparks(20)).toBeGreaterThan(0)
    expect(sparks(127)).toBeGreaterThan(sparks(20))
    expect(sparks(127)).toBeLessThanOrEqual(16)
  })

  it('en un acorde, las chispas se reparten entre todas sus teclas', () => {
    const chord = [36, 43, 48, 52, 55, 60, 64, 67, 76, 79]
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    run(magic, 0, 0.4, () => ({
      notes: chord.map((midi) => pressed(midi, 0.01)),
      keys: new Map(chord.map((midi) => [midi, 'none' as const]))
    }))
    for (const midi of chord) {
      const own = magic.sparks.filter((spark) => isAlive(spark) && spark.midi === midi)
      expect(own.length).toBeGreaterThan(4)
    }
  })

  it('la columna crece desde la tecla y, al soltarla, sube sola hasta desvanecerse', () => {
    const magic = createMagic()
    const halo = magic.halos.find(({ midi }) => midi === 60)!
    magic.step({ direction: 'up', time: 0, ...still })
    let time = run(magic, 0, 0.2, held(pressed(60, 0.01)))
    expect(halo.growth).toBeGreaterThan(0.2)
    expect(halo.growth).toBeLessThan(0.5)
    time = run(magic, time, 1, held(pressed(60, 0.01)))
    expect(halo.growth).toBe(1)
    expect(magic.plumes.some(isAlive)).toBe(false)
    time = run(magic, time, 1, () => still)
    expect(halo.growth).toBe(0)
    expect(magic.plumes.filter(isAlive)).toMatchObject([{ midi: 60, growth: 1 }])
    run(magic, time, 2, () => still)
    expect(magic.plumes.some(isAlive)).toBe(false)
  })

  it('volver a tocar la tecla no corta la columna que ya sube', () => {
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    let time = run(magic, 0, 0.5, held(pressed(60, 0.01)))
    time = run(magic, time, 0.2, () => still)
    run(magic, time, 0.2, held(pressed(60, time + 0.001)))
    expect(magic.plumes.filter(isAlive)).toHaveLength(1)
    expect(magic.halos.find(({ midi }) => midi === 60)!.growth).toBeGreaterThan(0)
  })

  it('dos notas del mismo instante que llegan en imágenes distintas echan chispas las dos', () => {
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    const [first, second] = [pressed(60, 0.01), pressed(64, 0.01)]
    magic.step({ direction: 'up', time: 0.02, notes: [first], keys: new Map() })
    magic.step({ direction: 'up', time: 0.04, notes: [first, second], keys: new Map() })
    expect(new Set(magic.sparks.filter(isAlive).map(({ midi }) => midi))).toEqual(new Set([60, 64]))
  })

  it('lo que ya estaba tocado al empezar no echa chispas', () => {
    const magic = createMagic()
    run(magic, 5, 0.1, held(pressed(60, 1)))
    expect(alive(magic).sparks).toBe(0)
  })

  it('el halo se enciende y se apaga poco a poco, y después no queda nada que mover', () => {
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    let time = run(magic, 0, 0.1, held(pressed(60, 0.01)))
    expect(level(magic, 60)).toBeLessThan(0.75)
    time = run(magic, time, 0.2, held(pressed(60, 0.01)))
    expect(level(magic, 60)).toBe(1)
    time = run(magic, time, 0.15, () => still)
    expect(level(magic, 60)).toBeGreaterThan(0.5)
    expect(magic.active()).toBe(true)
    run(magic, time, 4, () => still)
    expect(magic.active()).toBe(false)
  })

  it('notas repetidas muy rápidas: el halo se funde en uno, sin destellos', () => {
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    // Diez por segundo en la misma tecla, media vez pulsada y media suelta.
    const repeated = (time: number): Partial<StageFrame> => {
      const start = Math.floor(time * 10) / 10
      return time - start < 0.05 ? held(pressed(60, start))() : still
    }
    const time = run(magic, 0, 1, repeated)
    const levels: number[] = []
    run(magic, time, 1, (now) => {
      levels.push(level(magic, 60))
      return repeated(now)
    })
    expect(Math.min(...levels)).toBeGreaterThan(0.7)
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(0.2)
  })

  it('con el pedal, el humo sigue tras soltar la tecla y acaba al soltarlo', () => {
    const magic = createMagic()
    magic.step({ direction: 'up', time: 0, ...still })
    let time = run(magic, 0, 0.3, held(pressed(60, 0.01)))
    time = run(magic, time, 4, () => ({ sustained: new Set([60]) }))
    expect(level(magic, 60)).toBe(0)
    expect(alive(magic).smoke).toBeGreaterThan(0)
    run(magic, time, 4, () => still)
    expect(alive(magic).smoke).toBe(0)
  })

  it('con todo el teclado sonando no pasa de 300 partículas, y de la mitad si va justo', () => {
    expect(MAX_SMOKE + MAX_SPARKS).toBeLessThanOrEqual(300)
    const everything = (time: number): Partial<StageFrame> => {
      const start = Math.floor(time * 4) / 4
      return {
        notes: KEYBOARD.keys.map(({ midi }) => pressed(midi, start)),
        keys: new Map(KEYBOARD.keys.map(({ midi }) => [midi, 'none' as const]))
      }
    }
    const magic = createMagic()
    magic.setReduced(true)
    const time = run(magic, 0, 3, everything)
    const reduced = alive(magic)
    expect(reduced.smoke).toBeGreaterThan(0)
    expect(reduced.smoke + reduced.sparks).toBeLessThanOrEqual(150)
    magic.setReduced(false)
    run(magic, time, 4, everything)
    expect(alive(magic).smoke).toBeGreaterThan(MAX_SMOKE / 3)
  })
})
