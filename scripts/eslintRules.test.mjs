// Regla de ESLint de formatos (ADR 0012 D7): en el renderer no se usan
// toLocaleString, toLocaleDateString ni toLocaleTimeString, porque formatean con
// el idioma por defecto y no con el de la app. Se lintan fragmentos con la
// configuración real del repo (`eslint.config.mjs`) como si estuvieran en rutas
// del renderer. Vive en scripts/ porque prueba configuración compartida del repo.
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const RENDERER_FILE = 'src/renderer/src/App.tsx'
const MAIN_FILE = 'src/main/index.ts'
const RULE = 'no-restricted-syntax'

const eslint = new ESLint()

/** @param {string} code @param {string} filePath */
async function restrictedMessages(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath })
  return (result?.messages ?? []).filter((message) => message.ruleId === RULE)
}

describe('regla de ESLint de formatos con Intl (ADR 0012 D7)', { timeout: 60_000 }, () => {
  it.each([
    'export const a = (n: number): string => n.toLocaleString()\n',
    "export const a = (d: Date): string => d.toLocaleDateString('es-ES')\n",
    'export const a = (d: Date): string => d.toLocaleTimeString()\n',
    "export const a = (n: number): string => n['toLocaleString']()\n",
    'export const a = (n?: number): string | undefined => n?.toLocaleString()\n',
    'export const a = (xs: number[]): string[] => xs.map((n) => n.toLocaleString())\n'
  ])('prohíbe %j en el renderer', async (code) => {
    const messages = await restrictedMessages(code, RENDERER_FILE)
    expect(messages).toHaveLength(1)
    expect(messages[0]?.message).toContain('useFormatters()')
  })

  it('permite Intl con el idioma explícito', async () => {
    const code =
      'export const a = (n: number, locale: string): string => new Intl.NumberFormat(locale).format(n)\n'
    expect(await restrictedMessages(code, RENDERER_FILE)).toEqual([])
  })

  it('no afecta a main', async () => {
    const code = 'export const a = (n: number): string => n.toLocaleString()\n'
    expect(await restrictedMessages(code, MAIN_FILE)).toEqual([])
  })

  it('sigue prohibiendo SysEx en el mismo bloque (ADR 0010)', async () => {
    const code = 'export const options = { sysex: true }\n'
    expect(await restrictedMessages(code, RENDERER_FILE)).toHaveLength(1)
  })
})
