import { useTranslation } from 'react-i18next'
import { isMidiSupported } from '../midi/access'
import { useMidiStatus } from '../midi/useMidiStatus'
import { Card } from '../ui/Card'

/**
 * Ajustes › Piano (P7): de momento, el estado de la conexión (el mismo de la
 * barra lateral) y si hay Web MIDI. El selector de dispositivo y "Toca una
 * tecla para probar" llegan con su ticket.
 */
export function PianoSettings(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const { t: tCommon } = useTranslation()
  const { connected, text } = useMidiStatus()
  const supported = isMidiSupported()

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt>{t('piano.device')}</dt>
          <dd className="break-words">{text}</dd>
          <dt>{tCommon('webMidi')}</dt>
          <dd>{supported ? tCommon('midiAvailable') : tCommon('midiUnavailable')}</dd>
        </dl>
      </Card>
      {supported && !connected && <p className="text-muted">{t('piano.connectHint')}</p>}
    </div>
  )
}
