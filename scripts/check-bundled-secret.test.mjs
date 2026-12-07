// Tests de scripts/check-bundled-secret.mjs (ADR 0016 D5). Cada test monta una
// carpeta `out/` falsa en un directorio temporal.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SECRET_ENV_VAR, checkBundledSecret, findSecretInDirs } from './check-bundled-secret.mjs'

const SECRET = 'fake-test-value-0123'

/** @type {string} */
let root

/** @param {string} path @param {string | Buffer} content */
function write(path, content) {
  const file = join(root, path)
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, content)
}

function run() {
  /** @type {string[]} */
  const messages = []
  const code = checkBundledSecret({
    root,
    log: (message) => messages.push(message),
    error: (message) => messages.push(message)
  })
  return { code, output: messages.join('\n') }
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'sona-check-secret-'))
  vi.stubEnv(SECRET_ENV_VAR, undefined)
  write('out/main/index.js', `const k = ${JSON.stringify(SECRET)}`)
  write('out/preload/index.js', 'contextBridge.exposeInMainWorld("sona", {})')
  write('out/renderer/index.html', '<!doctype html>')
  write('out/renderer/assets/index.js', 'console.log("hola")')
})

afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true, force: true })
})

describe('check-bundled-secret', () => {
  it('sin variable, no hace nada y termina bien', () => {
    rmSync(join(root, 'out'), { recursive: true })
    const { code, output } = run()
    expect(code).toBe(0)
    expect(output).toContain('no está definida')
  })

  it('con la clave solo en out/main, pasa', () => {
    vi.stubEnv(SECRET_ENV_VAR, SECRET)
    const { code, output } = run()
    expect(code).toBe(0)
    expect(output).toContain('está en out/main')
    expect(output).not.toContain(SECRET)
  })

  it.each(['out/renderer/assets/chunk.js', 'out/preload/index.js', 'out/renderer/img/x.bin'])(
    'falla si aparece en %s, sin imprimir la clave',
    (path) => {
      vi.stubEnv(SECRET_ENV_VAR, ` ${SECRET} `)
      write(path, Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(`x${SECRET}y`)]))
      const { code, output } = run()
      expect(code).toBe(1)
      expect(output).toContain(join(...path.split('/')))
      expect(output).not.toContain(SECRET)
    }
  )

  it('lee la variable de .env.local, como electron-vite', () => {
    write('.env.local', `${SECRET_ENV_VAR}=${SECRET}\n`)
    write('out/renderer/assets/leak.js', SECRET)
    const { code, output } = run()
    expect(code).toBe(1)
    expect(output).not.toContain(SECRET)
  })

  it('con variable pero sin build, falla y pide compilar', () => {
    vi.stubEnv(SECRET_ENV_VAR, SECRET)
    rmSync(join(root, 'out/preload'), { recursive: true })
    const { code, output } = run()
    expect(code).toBe(1)
    expect(output).toContain('npm run build')
  })

  it('findSecretInDirs devuelve los ficheros que la contienen', () => {
    expect(findSecretInDirs(SECRET, [join(root, 'out/main')])).toEqual([
      join(root, 'out/main/index.js')
    ])
    expect(findSecretInDirs(SECRET, [join(root, 'out/renderer')])).toEqual([])
  })
})
