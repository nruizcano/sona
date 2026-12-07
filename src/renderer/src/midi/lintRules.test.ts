// @vitest-environment node
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

/**
 * Reglas de ESLint de Web MIDI (ADR 0010 D7): `navigator.requestMIDIAccess`
 * solo en `midi/access.ts` y ninguna propiedad `sysex` en el renderer.
 *
 * Se lintan fragmentos con la configuración real del repo (`eslint.config.mjs`)
 * como si estuvieran en rutas del renderer. Se ejecuta en entorno node porque
 * usa la API de ESLint.
 */

const ACCESS_FILE = 'src/renderer/src/midi/access.ts'
const OTHER_FILE = 'src/renderer/src/main.tsx'

const eslint = new ESLint()

async function ruleIds(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath })
  return (result?.messages ?? []).map((message) => message.ruleId ?? message.message)
}

describe('reglas de ESLint de Web MIDI', { timeout: 60_000 }, () => {
  it('prohíbe navigator.requestMIDIAccess fuera de midi/access.ts', async () => {
    const code = 'export const access = navigator.requestMIDIAccess()\n'
    expect(await ruleIds(code, OTHER_FILE)).toContain('no-restricted-properties')
    expect(await ruleIds(code, ACCESS_FILE)).not.toContain('no-restricted-properties')
  })

  it('prohíbe pedir SysEx en cualquier fichero del renderer, también en access.ts', async () => {
    const code = "export const options = { sysex: true, 'sysex': true }\n"
    for (const file of [OTHER_FILE, ACCESS_FILE]) {
      const ids = await ruleIds(code, file)
      expect(ids.filter((id) => id === 'no-restricted-syntax')).toHaveLength(2)
    }
  })

  it('permite leer access.sysexEnabled', async () => {
    const code = 'export const check = (access: MIDIAccess): boolean => access.sysexEnabled\n'
    expect(await ruleIds(code, ACCESS_FILE)).toEqual([])
  })
})
