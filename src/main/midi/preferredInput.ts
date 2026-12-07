/**
 * Piano preferido (SONA-48) en la tabla `settings`. El contrato está en
 * `src/shared/midi/preferredInput.ts`.
 *
 * | Clave | Valor |
 * |---|---|
 * | `midi.inputId` | `MIDIInput.id` |
 * | `midi.inputName` | `MIDIInput.name` (`''` si no tiene) |
 *
 * Las dos claves van juntas: se guardan y se borran a la vez. Al leer, si
 * falta alguna o no es válida (BD editada a mano, versión anterior…), no hay
 * piano guardado (`null`); nunca lanza por eso. Al escribir, el valor se valida
 * otra vez con zod (el canal ya lo valida, pero esta función puede usarse
 * fuera del IPC).
 */
import { PreferredMidiInputSchema, type PreferredMidiInput } from '@shared/midi/preferredInput'
import type { SettingsStore } from '../settings/store'

export const PREFERRED_MIDI_INPUT_KEYS = {
  id: 'midi.inputId',
  name: 'midi.inputName'
} as const satisfies Record<keyof PreferredMidiInput, string>

/** Piano guardado, o `null` si no hay ninguno o lo guardado no es válido. */
export function readPreferredMidiInput(store: SettingsStore): PreferredMidiInput | null {
  const parsed = PreferredMidiInputSchema.safeParse({
    id: store.get(PREFERRED_MIDI_INPUT_KEYS.id),
    name: store.get(PREFERRED_MIDI_INPUT_KEYS.name)
  })
  return parsed.success ? parsed.data : null
}

/**
 * Guarda el piano (las dos claves a la vez) o, con `null`, lo borra.
 * @throws z.ZodError si `input` no es válido (no se guarda nada).
 */
export function writePreferredMidiInput(
  store: SettingsStore,
  input: PreferredMidiInput | null
): void {
  if (input === null) {
    store.remove([PREFERRED_MIDI_INPUT_KEYS.id, PREFERRED_MIDI_INPUT_KEYS.name])
    return
  }
  const valid = PreferredMidiInputSchema.parse(input)
  store.set({
    [PREFERRED_MIDI_INPUT_KEYS.id]: valid.id,
    [PREFERRED_MIDI_INPUT_KEYS.name]: valid.name
  })
}
