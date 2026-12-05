import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_ENTRY_URL, resolveAppAssetPath } from './appProtocol'

const ROOT = path.resolve('/sona/out/renderer')

function resolve(url: string, method = 'GET'): ReturnType<typeof resolveAppAssetPath> {
  return resolveAppAssetPath(url, ROOT, method)
}

/** Comprueba que el resultado, si es correcto, queda dentro de ROOT. */
function expectInsideRoot(result: ReturnType<typeof resolveAppAssetPath>): void {
  if (result.ok) {
    const rel = path.relative(ROOT, result.filePath)
    expect(rel.startsWith('..') || path.isAbsolute(rel)).toBe(false)
  }
}

describe('resolveAppAssetPath', () => {
  it('sirve los ficheros de la app', () => {
    expect(resolve(APP_ENTRY_URL)).toEqual({ ok: true, filePath: path.join(ROOT, 'index.html') })
    expect(resolve('app://sona/assets/index-abc.js')).toEqual({
      ok: true,
      filePath: path.join(ROOT, 'assets', 'index-abc.js')
    })
    expect(resolve('app://sona/samples/C4%20v8.mp3?x=1#y')).toEqual({
      ok: true,
      filePath: path.join(ROOT, 'samples', 'C4 v8.mp3')
    })
  })

  it('traduce / a /index.html', () => {
    expect(resolve('app://sona/')).toEqual({ ok: true, filePath: path.join(ROOT, 'index.html') })
    expect(resolve('app://sona')).toEqual({ ok: true, filePath: path.join(ROOT, 'index.html') })
  })

  it('solo acepta GET', () => {
    expect(resolve(APP_ENTRY_URL, 'POST')).toEqual({ ok: false, status: 405 })
    expect(resolve(APP_ENTRY_URL, 'PUT')).toEqual({ ok: false, status: 405 })
  })

  it('rechaza otros hosts y protocolos', () => {
    expect(resolve('app://otro/index.html')).toEqual({ ok: false, status: 404 })
    expect(resolve('app://sona.evil/index.html')).toEqual({ ok: false, status: 404 })
    expect(resolve('file:///C:/Windows/win.ini')).toEqual({ ok: false, status: 404 })
    expect(resolve('no es una url')).toEqual({ ok: false, status: 400 })
  })

  it('no sale de la raíz con ..', () => {
    // El parser de URL elimina los segmentos `..` y `%2e%2e` antes de llegar
    // aquí: la ruta queda dentro de la raíz (y si no existe, el handler da 404).
    for (const url of [
      'app://sona/../../Windows/win.ini',
      'app://sona/%2e%2e/%2e%2e/Windows/win.ini',
      'app://sona/assets/%2E%2E/%2E%2E/%2E%2E/secret'
    ]) {
      expectInsideRoot(resolve(url))
    }
  })

  it('devuelve 403 si la ruta decodificada sale de la raíz', () => {
    expect(resolve('app://sona/..%2f..%2fWindows%2fwin.ini')).toEqual({ ok: false, status: 403 })
    expect(resolve('app://sona/..%5c..%5cWindows%5cwin.ini')).toEqual({ ok: false, status: 403 })
    expect(resolve('app://sona/assets/..%5c..%5c..%5csecret')).toEqual({
      ok: false,
      status: 403
    })
  })

  it('rechaza bytes nulos y codificaciones mal formadas', () => {
    expect(resolve('app://sona/index.html%00.png')).toEqual({ ok: false, status: 400 })
    expect(resolve('app://sona/%E0%A4%A')).toEqual({ ok: false, status: 400 })
    expect(resolve('app://sona/100%')).toEqual({ ok: false, status: 400 })
  })

  it('reserva /_media/ para la F2', () => {
    expect(resolve('app://sona/_media/take-1')).toEqual({ ok: false, status: 404 })
    expect(resolve('app://sona/_MEDIA/take-1')).toEqual({ ok: false, status: 404 })
    expect(resolve('app://sona/_media')).toEqual({ ok: false, status: 404 })
    expect(resolve('app://sona/_media%2ftake-1')).toEqual({ ok: false, status: 404 })
  })
})
