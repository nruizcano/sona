/**
 * Genera los iconos de Sona (SONA-6) a partir de los SVG de `assets/logo/`:
 *
 * - `resources/icon.png`: logo a 512 px (ventana y documentación).
 * - `resources/icon.ico`: icono de Windows (ejecutable, instalador y accesos
 *   directos). De 16 a 48 px usa el símbolo simplificado (`sona-symbol.svg`),
 *   que se lee a esos tamaños; a 64 y 256 px, el logo completo.
 *
 * Se ejecuta con el Electron del proyecto, sin dependencias nuevas: Chromium
 * dibuja cada SVG directamente al tamaño final (sin reescalar un mapa de bits)
 * y el .ico se monta aquí con las imágenes en PNG, que Windows admite desde
 * Vista.
 *
 *   npm run logo:icons
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow } from 'electron'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const svg = (name) => readFileSync(join(root, 'assets/logo', name), 'utf8')
const LOGO = svg('sona-logo.svg')
const SYMBOL = svg('sona-symbol.svg')

/** Tamaños del .ico y SVG de origen de cada uno. */
const ICO_SIZES = [
  [16, SYMBOL],
  [24, SYMBOL],
  [32, SYMBOL],
  [48, SYMBOL],
  [64, LOGO],
  [256, LOGO]
]

/** Dibuja un SVG a `size` px en un lienzo y devuelve el PNG. */
async function renderPng(window, source, size) {
  const dataUrl = await window.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = ${size}
        canvas.getContext('2d').drawImage(image, 0, 0, ${size}, ${size})
        resolve(canvas.toDataURL('image/png'))
      }
      image.onerror = () => reject(new Error('No se pudo cargar el SVG'))
      image.src = ${JSON.stringify('data:image/svg+xml;base64,' + Buffer.from(source).toString('base64'))}
    })
  `)
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
}

/** Monta un .ico con imágenes PNG (cabecera ICONDIR + una entrada por tamaño). */
function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reservado
  header.writeUInt16LE(1, 2) // tipo: icono
  header.writeUInt16LE(images.length, 4)
  const entries = []
  let offset = 6 + 16 * images.length
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(size >= 256 ? 0 : size, 0) // 0 significa 256
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt8(0, 2) // sin paleta
    entry.writeUInt8(0, 3) // reservado
    entry.writeUInt16LE(1, 4) // planos
    entry.writeUInt16LE(32, 6) // bits por píxel
    entry.writeUInt32LE(png.length, 8)
    entry.writeUInt32LE(offset, 12)
    entries.push(entry)
    offset += png.length
  }
  return Buffer.concat([header, ...entries, ...images.map((image) => image.png)])
}

app.whenReady().then(async () => {
  const window = new BrowserWindow({ show: false, webPreferences: { offscreen: true } })
  try {
    await window.loadURL('data:text/html,<!doctype html><title>icons</title>')

    const png512 = await renderPng(window, LOGO, 512)
    writeFileSync(join(root, 'resources/icon.png'), png512)

    const images = []
    for (const [size, source] of ICO_SIZES)
      images.push({ size, png: await renderPng(window, source, size) })
    writeFileSync(join(root, 'resources/icon.ico'), buildIco(images))

    console.log(
      `resources/icon.png (512 px) y resources/icon.ico (${ICO_SIZES.map(([s]) => s).join(', ')} px)`
    )
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    window.destroy()
    app.quit()
  }
})
