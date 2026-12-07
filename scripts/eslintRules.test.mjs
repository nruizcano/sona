// Regla de ESLint de formatos (ADR 0012 D7): en el renderer no se usan
// toLocaleString, toLocaleDateString ni toLocaleTimeString, porque formatean con
// el idioma por defecto y no con el de la app. Se lintan fragmentos con la
// configuración real del repo (`eslint.config.mjs`) como si estuvieran en rutas
// del renderer. Vive en scripts/ porque prueba configuración compartida del repo.
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const RENDERER_FILE = 'src/renderer/src/main.tsx'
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

// Reglas de estilos y accesibilidad del renderer (ADR 0014 D8).
describe('reglas de ESLint de estilos y accesibilidad (ADR 0014 D8)', { timeout: 60_000 }, () => {
  const SCREEN_FILE = 'src/renderer/src/settings/LanguageSettings.tsx'
  const UI_FILE = 'src/renderer/src/ui/Button.tsx'

  /** @param {string} code @param {string} filePath */
  async function ruleIds(code, filePath) {
    const [result] = await eslint.lintText(code, { filePath })
    return (result?.messages ?? []).map((message) => message.ruleId ?? message.message)
  }

  it.each([
    "export const color = '#F72585'\n",
    "export const color = '#fff'\n",
    "export const color = 'rgb(0 0 0)'\n",
    'export const color = `rgba(0, 0, 0, ${0.5})`\n'
  ])('prohíbe el color literal %j en el renderer', async (code) => {
    expect(await ruleIds(code, 'src/renderer/src/theme/colors.ts')).toContain(RULE)
  })

  it('permite colores literales en los tests de colores', async () => {
    const code = "export const color = '#F72585'\n"
    expect(await ruleIds(code, 'src/renderer/src/styles/contrast.test.ts')).not.toContain(RULE)
  })

  it.each([
    ['color de la paleta por defecto de Tailwind', 'bg-red-500', 'no-unknown-classes'],
    ['clase inventada', 'bg-cualquiera', 'no-unknown-classes'],
    ['motion-safe:', 'motion-safe:transition', 'no-restricted-classes'],
    ['motion-reduce:', 'motion-reduce:transition-none', 'no-restricted-classes'],
    ['z-index numérico', 'z-50', 'no-restricted-classes'],
    ['color arbitrario', 'bg-[#ff0000]', 'no-restricted-classes']
  ])('prohíbe %s (%s)', async (_name, className, rule) => {
    const code = `export const A = (): React.JSX.Element => <p className="${className}">a</p>\n`
    expect(await ruleIds(code, SCREEN_FILE)).toContain(`better-tailwindcss/${rule}`)
  })

  it('acepta las clases de los tokens', async () => {
    const code =
      'export const A = (): React.JSX.Element => <p className="bg-surface text-muted rounded-md min-h-control z-(--sona-z-dialog)">a</p>\n'
    const ids = await ruleIds(code, SCREEN_FILE)
    expect(ids.filter((id) => id.startsWith('better-tailwindcss/'))).toEqual([])
  })

  it('Base UI y Lucide solo se importan en ui/', async () => {
    const code =
      "import { Dialog } from '@base-ui/react/dialog'\nimport { Plus } from 'lucide-react'\nexport const a = [Dialog, Plus]\n"
    expect(
      (await ruleIds(code, SCREEN_FILE)).filter((id) => id === 'no-restricted-imports')
    ).toHaveLength(2)
    expect(await ruleIds(code, UI_FILE)).not.toContain('no-restricted-imports')
  })

  it('aplica jsx-a11y-x (strict)', async () => {
    const code = 'export const A = (): React.JSX.Element => <div onClick={() => {}}>a</div>\n'
    const ids = await ruleIds(code, SCREEN_FILE)
    expect(ids).toContain('jsx-a11y-x/click-events-have-key-events')
    expect(ids).toContain('jsx-a11y-x/no-static-element-interactions')
  })
})
