import * as z from 'zod'

/**
 * Piano preferido de Ajustes › Piano (SONA-48, P7). Contrato compartido entre
 * `main` (lo guarda en `settings`) y el renderer (elige entre las entradas
 * MIDI conectadas).
 *
 * **Importa zod**: el preload no puede importarlo como valor (regla de ESLint).
 *
 * Se guardan el `id` y el `name` del `MIDIInput` de Web MIDI: Chromium puede
 * cambiar el `id` de un mismo dispositivo (otro puerto USB, otro arranque…), y
 * entonces el renderer lo reconoce por el nombre. `main` solo persiste: elegir
 * entre los conectados es cosa del renderer.
 *
 * | Clave (`settings`) | Campo  |
 * |--------------------|--------|
 * | `midi.inputId`     | `id`   |
 * | `midi.inputName`   | `name` |
 */

/** Longitud máxima del `id` y del `name` (los de Chromium en Windows son mucho más cortos). */
export const MIDI_PORT_FIELD_MAX_LENGTH = 256

/** Entrada MIDI preferida. */
export const PreferredMidiInputSchema = z.strictObject({
  /** `MIDIInput.id`. No vacío. */
  id: z.string().min(1).max(MIDI_PORT_FIELD_MAX_LENGTH),
  /**
   * `MIDIInput.name`. Puede ser `''` si el puerto no tiene nombre (`name` es
   * `null` en Web MIDI): en ese caso no hay que reconocerlo por el nombre.
   */
  name: z.string().max(MIDI_PORT_FIELD_MAX_LENGTH)
})
export type PreferredMidiInput = z.infer<typeof PreferredMidiInputSchema>

/** Salida de `midi:getPreferredInput` y `midi:setPreferredInput`: `null` = sin piano guardado. */
export const PreferredMidiInputResultSchema = PreferredMidiInputSchema.nullable()

/**
 * Entrada de `midi:setPreferredInput`. Va envuelta en `{ input }` porque los
 * canales solo reciben nada o un objeto (ADR 0008 D3). `input: null` lo borra.
 */
export const SetPreferredMidiInputSchema = z.strictObject({
  input: PreferredMidiInputSchema.nullable()
})
export type SetPreferredMidiInput = z.infer<typeof SetPreferredMidiInputSchema>
