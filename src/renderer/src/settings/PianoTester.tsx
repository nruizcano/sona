import { useId, useMemo, useReducer } from 'react'
import { useTranslation } from 'react-i18next'
import { capitalizeFirst } from '@shared/music/format'
import { useLocale } from '../i18n/useLocale'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { useThrottledValue } from '../lib/useThrottledValue'
import { parseMidiMessage } from '../midi/messages'
import { useMidiMessages } from '../midi/useMidiConnection'
import { defaultSpelling } from '../piano/defaultSpelling'
import type { KeyHand } from '../piano/keyColor'
import { PianoKeyboard } from '../piano/PianoKeyboard'
import { INITIAL_PIANO_KEYS, pianoKeysReducer, soundingNotes } from '../piano/pianoKeys'
import { useThemeColors } from '../theme/colors'
import { Stage } from '../ui/Stage'
import { PianoTips } from './PianoTips'

/** Como mucho un anuncio por segundo: tocando deprisa, el lector de pantalla no se satura. */
export const ANNOUNCE_INTERVAL_MS = 1000

const MIDDLE_C = 60

/**
 * "Toca una tecla para probar" (P7, H-071 CA2): un teclado de 88 teclas que
 * ilumina lo que suena en la entrada que usa Sona, con el pedal de resonancia.
 *
 * Accesibilidad: el teclado es una imagen con nombre fijo; lo que se toca se
 * resume en una región `role="status"` (educada) con la última nota en la
 * forma larga del formateador ("Recibido: do sostenido 4"), limitada a un
 * anuncio por segundo. El mismo texto se ve, en forma corta, sobre el teclado.
 */
export function PianoTester(): React.JSX.Element {
  const { t } = useTranslation('settings', { keyPrefix: 'piano' })
  const locale = useLocale()
  const format = useMusicFormatter()
  const headingId = useId()
  const colors = useThemeColors().stage
  const [keys, dispatch] = useReducer(pianoKeysReducer, INITIAL_PIANO_KEYS)

  useMidiMessages((message) => {
    const event = parseMidiMessage(message.data)
    if (event) dispatch(event)
  })

  const sounding = soundingNotes(keys)
  const active = useMemo(
    () => new Map<number, KeyHand>([...sounding].map((note) => [note, 'none'])),
    [sounding]
  )

  const last = keys.lastNote ? defaultSpelling(keys.lastNote.note) : null
  const visible = last ? t('test.received', { note: format.pitch(last) }) : t('test.idle')
  const spoken = last
    ? t('test.received', { note: format.pitch(last, { context: 'long' }) })
    : t('test.idle')
  const announced = useThrottledValue(spoken, ANNOUNCE_INTERVAL_MS)

  const pedal = capitalizeFirst(format.term('pedal.sustain'), locale)
  const middleC = format.pitch(defaultSpelling(MIDDLE_C))

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-xl">
        {t('test.title')}
      </h2>
      <p>{t('test.intro')}</p>
      <Stage className="flex flex-col gap-3 rounded-lg p-4">
        {/* Lo mismo que la región viva, que lo dice con la forma larga accesible. */}
        <p aria-hidden="true" className="music-text text-lg">
          {visible}
        </p>
        <PianoKeyboard
          colors={colors}
          active={active}
          label={t('test.keyboardLabel')}
          labels={[{ note: MIDDLE_C, text: middleC }]}
        />
        <p>{t(keys.pedal ? 'test.pedalDown' : 'test.pedalUp', { pedal })}</p>
      </Stage>
      <p role="status" className="sr-only">
        {announced}
      </p>
      <p className="text-sm text-muted">{t('test.middleC', { middleC })}</p>
      <details className="flex flex-col gap-2">
        <summary className="min-h-target cursor-pointer font-strong">
          {t('test.troubleshoot')}
        </summary>
        <PianoTips className="mt-2" />
      </details>
    </section>
  )
}
