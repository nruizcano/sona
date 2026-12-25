import * as z from 'zod'

/** De dónde sale una toma. Igual que `TAKE_MODES` de `src/main/db/schema.ts` (lo comprueba un test). */
export const TAKE_MODES = ['metronome', 'free', 'import'] as const
export type TakeMode = (typeof TAKE_MODES)[number]

/**
 * Un mensaje MIDI tal como llegó (ADR 0002 D3): `[t, estado, dato1, dato2?]`.
 * `t` son los ms desde el inicio de la toma. El estado lleva el tipo y el canal:
 * notas (también *note on* con velocidad 0), pedal y demás controles, *pitch
 * bend*… Sin mensajes de sistema (0xF0 o más): *Active Sensing*, reloj y SysEx
 * no se guardan.
 */
export type RawMidiEvent = [t: number, status: number, data1: number, data2?: number]

const DataByteSchema = z.int().min(0).max(127)

export const RawMidiEventSchema: z.ZodType<RawMidiEvent> = z.tuple([
  z.number().min(0),
  z.int().min(0x80).max(0xef),
  DataByteSchema,
  DataByteSchema.optional()
])
