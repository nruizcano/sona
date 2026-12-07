import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { PianoKeyboard, type KeyHand } from '../piano/PianoKeyboard'
import { useThemeColors } from '../theme/colors'
import { HandLegend, Stage } from '../ui/Stage'

/** Relleno de la MI (U4): contorno y rayas a 45° del color de la mano sobre el mismo color al 35 %. */
const LEFT_HAND_FILL: CSSProperties = {
  border: '2px solid var(--sona-color-hand-left)',
  backgroundImage:
    'repeating-linear-gradient(45deg, var(--sona-color-hand-left) 0 3px, color-mix(in srgb, var(--sona-color-hand-left) 35%, transparent) 3px 7px)'
}
const RIGHT_HAND_FILL: CSSProperties = { backgroundColor: 'var(--sona-color-hand-right)' }
const NO_HAND_FILL: CSSProperties = { backgroundColor: 'var(--sona-color-hand-none)' }

/** Marca inferior de la tecla pulsada (U4): en tinta, sólida (MD) o rayada (MI). */
function keyMark(ink: string, hatched: boolean): CSSProperties {
  return hatched
    ? { backgroundImage: `repeating-linear-gradient(45deg, ${ink} 0 2px, transparent 2px 5px)` }
    : { backgroundColor: ink }
}

/** Teclas encendidas de la muestra del teclado: MI, MD y sin mano, en blancas y negras. */
const SAMPLE_KEYS = new Map<number, KeyHand>([
  [48, 'left'],
  [51, 'left'],
  [60, 'none'],
  [64, 'right'],
  [66, 'right']
])

const FX_GLOWS = Array.from({ length: 8 }, (_, i) => `var(--sona-fx-glow-${i + 1})`)

/**
 * Colores del escenario (U2, U4, U5) en HTML. La cascada y el teclado reales
 * se dibujan en Canvas en su ticket; esto solo sirve para revisar los colores.
 */
export function StageSample(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const format = useMusicFormatter()
  const colors = useThemeColors().stage
  const bars = [
    { key: 'right', label: format.hand('right'), style: RIGHT_HAND_FILL },
    { key: 'left', label: format.hand('left'), style: LEFT_HAND_FILL },
    { key: 'none', label: t('stage.noHand'), style: NO_HAND_FILL }
  ]
  return (
    <Stage className="flex flex-col gap-4 rounded-lg p-4">
      <HandLegend className="self-end" />
      <ul className="flex flex-wrap items-end gap-6">
        {bars.map((bar) => (
          <li key={bar.key} className="flex flex-col items-center gap-1">
            <span aria-hidden="true" className="block h-16 w-6 rounded-sm" style={bar.style} />
            <span className="text-sm">{bar.label}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm">{t('stage.keys')}</p>
      <div aria-hidden="true" className="flex items-start gap-1">
        {[
          { white: true, fill: RIGHT_HAND_FILL, hatched: false },
          { white: false, fill: LEFT_HAND_FILL, hatched: true },
          { white: true, fill: LEFT_HAND_FILL, hatched: true },
          { white: false, fill: RIGHT_HAND_FILL, hatched: false }
        ].map((key, index) => {
          const base = key.white ? 'var(--sona-color-key-white)' : 'var(--sona-color-key-black)'
          const ink = key.white ? 'var(--sona-color-key-black)' : 'var(--sona-color-key-white)'
          return (
            <div
              key={index}
              className="flex h-28 w-8 flex-col rounded-b-sm"
              style={{
                backgroundColor: base,
                border: '1px solid var(--sona-color-key-border)'
              }}
            >
              <div className="flex-1" style={key.fill} />
              {/* Banda de separación de 1 px del color base (U4) y marca en tinta. */}
              <div className="h-px" style={{ backgroundColor: base }} />
              <div className="h-1/5" style={keyMark(ink, key.hatched)} />
            </div>
          )
        })}
      </div>
      <p className="text-sm">{t('stage.keyboard')}</p>
      <PianoKeyboard
        colors={colors}
        active={SAMPLE_KEYS}
        label={t('stage.keyboard')}
        low={48}
        high={72}
        className="max-w-xl"
      />
      <p className="text-sm">{t('stage.glows')}</p>
      <div aria-hidden="true" className="flex gap-2">
        {FX_GLOWS.map((color) => (
          <span
            key={color}
            className="block size-6 rounded-full"
            style={{
              backgroundColor: color,
              boxShadow: `0 0 0.75rem 0.25rem ${color}`,
              opacity: 'var(--sona-fx-intensity)'
            }}
          />
        ))}
      </div>
    </Stage>
  )
}
