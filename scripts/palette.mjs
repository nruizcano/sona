#!/usr/bin/env node
// Escalas de claridad de la paleta de la autora (ADR 0014 D11).
//
// Para un color de la paleta (p1…p10 o un hexadecimal) genera una escala de
// claridad en OKLCH **manteniendo su tono y su croma** e imprime cada paso con
// su contraste WCAG frente a los fondos de los temas. Sirve para que
// `producto`/`musicologo` propongan a la autora qué paso va en cada token y
// para comprobar los valores "a verificar". No decide nada: solo da datos.
//
// Uso:
//   node scripts/palette.mjs p8                  escala de 10 pasos (97 % → 15 %)
//   node scripts/palette.mjs p9 --from 70 --to 50 --steps 9
//   node scripts/palette.mjs --mix p9 20 #121212 mezcla en OKLCH (20 % de p9 sobre #121212)
//   node scripts/palette.mjs --contrast #A1A1AA #18181B
//
// Si un paso cae fuera de sRGB, se reduce el croma hasta que entra (se marca
// con "*"): el tono se mantiene.
import Color from 'colorjs.io'

export const PALETTE = Object.freeze({
  p1: '#F72585',
  p2: '#B5179E',
  p3: '#7209B7',
  p4: '#560BAD',
  p5: '#480CA8',
  p6: '#3A0CA3',
  p7: '#3F37C9',
  p8: '#4361EE',
  p9: '#4895EF',
  p10: '#4CC9F0'
})

/** Fondos con los que se mide cada paso: los de "Colores por rol" (estilo-visual.md). */
const BACKGROUNDS = ['#000000', '#0A0A0A', '#121212', '#18181B', '#FFFFFF', '#F5F5F5', '#EDEDED']

/** @param {string} value */
export function resolveColor(value) {
  const key = value.toLowerCase()
  if (key in PALETTE) return PALETTE[/** @type {keyof typeof PALETTE} */ (key)]
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toUpperCase()
  throw new Error(`Color no válido: ${value} (usa p1…p10 o #RRGGBB)`)
}

/** @param {Color} color */
function toHex(color) {
  return color.to('srgb').toString({ format: 'hex', collapse: false }).toUpperCase()
}

/** Contraste WCAG 2.x entre dos colores. @param {string} a @param {string} b */
export function contrast(a, b) {
  return new Color(a).contrast(new Color(b), 'WCAG21')
}

/**
 * Paso de la escala con claridad `lightness` (0–1) y el tono y croma de `base`.
 * @param {string} base @param {number} lightness
 */
export function step(base, lightness) {
  const [, c, h] = new Color(base).to('oklch').coords
  const color = new Color('oklch', [lightness, c ?? 0, h ?? 0])
  const inGamut = color.inGamut('srgb')
  return { hex: toHex(inGamut ? color : color.toGamut({ space: 'srgb', method: 'css' })), inGamut }
}

/**
 * Mezcla en OKLCH, como `color-mix(in oklch, a pct%, b)` de CSS.
 * @param {string} a @param {number} pct @param {string} b
 */
export function mix(a, pct, b) {
  const mixed = Color.mix(new Color(b), new Color(a), pct / 100, { space: 'oklch' })
  return toHex(mixed)
}

/** @param {number} n */
const fmt = (n) => n.toFixed(2).padStart(5)

function printScale(
  /** @type {string} */ name,
  /** @type {number} */ from,
  /** @type {number} */ to,
  /** @type {number} */ steps
) {
  const base = resolveColor(name)
  const [l] = new Color(base).to('oklch').coords
  console.log(`\n${name} ${base} (L OKLCH ${((l ?? 0) * 100).toFixed(1)} %)`)
  console.log(`paso  L %    hex       ${BACKGROUNDS.join('  ')}`)
  for (let i = 0; i < steps; i++) {
    const lightness = (from + ((to - from) * i) / Math.max(steps - 1, 1)) / 100
    const { hex, inGamut } = step(base, lightness)
    const ratios = BACKGROUNDS.map((bg) => fmt(contrast(hex, bg)).padEnd(7)).join('  ')
    console.log(
      `${String(i + 1).padStart(4)}  ${(lightness * 100).toFixed(1).padStart(5)}  ${hex}${inGamut ? ' ' : '*'}  ${ratios}`
    )
  }
}

function main(/** @type {string[]} */ args) {
  if (args[0] === '--mix') {
    const [, a = '', pct = '', b = ''] = args
    const hex = mix(resolveColor(a), Number(pct), resolveColor(b))
    console.log(`${a} ${pct} % sobre ${b}: ${hex}`)
    return
  }
  if (args[0] === '--contrast') {
    const [, a = '', b = ''] = args
    console.log(`${a} / ${b}: ${contrast(resolveColor(a), resolveColor(b)).toFixed(2)}`)
    return
  }
  const option = (/** @type {string} */ flag, /** @type {number} */ fallback) => {
    const index = args.indexOf(flag)
    return index >= 0 ? Number(args[index + 1]) : fallback
  }
  const names = args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'))
  for (const name of names.length > 0 ? names : Object.keys(PALETTE)) {
    printScale(name, option('--from', 97), option('--to', 15), option('--steps', 10))
  }
}

if (import.meta.url === `file:///${process.argv[1]?.replaceAll('\\', '/')}`) {
  main(process.argv.slice(2))
}
