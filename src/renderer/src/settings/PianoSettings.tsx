import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { isMidiSupported } from '../midi/access'
import { useMidiConnection, useMidiConnectionStore } from '../midi/useMidiConnection'
import { useMidiStatus } from '../midi/useMidiStatus'
import { Alert } from '../ui/Alert'
import { Card } from '../ui/Card'
import { Select } from '../ui/Select'
import { PianoTester } from './PianoTester'
import { PianoTips } from './PianoTips'

function TipsSection(): React.JSX.Element {
  const { t } = useTranslation('settings', { keyPrefix: 'piano' })
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-xl">
        {t('tips.title')}
      </h2>
      <PianoTips />
    </section>
  )
}

/**
 * Ajustes › Piano (P7, H-071 / SONA-32):
 * - CA1: el dispositivo que usa Sona; si hay varios, un selector. Se actualiza
 *   al conectar y desconectar sin reiniciar (el aviso lo da la barra lateral).
 * - CA2: con un piano conectado, la prueba con el teclado iluminado.
 * - CA3: sin piano, consejos; sin Web MIDI o sin permiso, el motivo.
 *
 * La elección se guarda para las próximas sesiones (SONA-48). Si no se puede
 * guardar, se usa igual en esta sesión y se avisa junto al selector (aviso
 * educado, `role="status"`): la usuaria debe saber que la próxima vez no se
 * recordará, pero no es un error que le impida seguir.
 */
export function PianoSettings(): React.JSX.Element {
  const { t } = useTranslation('settings', { keyPrefix: 'piano' })
  const { t: tCommon } = useTranslation()
  const state = useMidiConnection()
  const store = useMidiConnectionStore()
  const { text } = useMidiStatus()
  const supported = isMidiSupported()
  const [saveFailed, setSaveFailed] = useState(false)
  // Solo cuenta el resultado de la última elección (por si se eligen varias seguidas).
  const lastSelection = useRef(0)

  function choose(id: string): void {
    const selection = ++lastSelection.current
    void store.select(id).then((saved) => {
      if (selection === lastSelection.current) setSaveFailed(!saved)
    })
  }

  const inputs = state.status === 'ready' ? state.inputs : []
  const selectedId = state.status === 'ready' ? state.selectedId : null

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        {inputs.length > 1 && selectedId !== null ? (
          <Select
            label={t('select.label')}
            description={t('select.description')}
            value={selectedId}
            onChange={(event) => choose(event.target.value)}
          >
            {inputs.map((input) => (
              <option key={input.id} value={input.id}>
                {input.name}
              </option>
            ))}
          </Select>
        ) : null}
        {saveFailed && <Alert tone="warning">{t('select.saveFailed')}</Alert>}
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt>{t('device')}</dt>
          <dd className="break-words">{text}</dd>
          <dt>{tCommon('webMidi')}</dt>
          <dd>{supported ? tCommon('midiAvailable') : tCommon('midiUnavailable')}</dd>
        </dl>
      </Card>

      {state.status === 'unsupported' && (
        <Alert tone="warning" live="off">
          {t('unavailable.unsupported')}
        </Alert>
      )}
      {(state.status === 'denied' || state.status === 'error') && (
        <Alert tone="danger" live="off">
          {t(state.status === 'denied' ? 'unavailable.denied' : 'unavailable.error')}
        </Alert>
      )}

      {state.status === 'ready' && selectedId === null && (
        <>
          <p className="text-muted">{t('connectHint')}</p>
          <TipsSection />
        </>
      )}

      {/* Al cambiar de piano, la prueba empieza de cero (sin teclas encendidas). */}
      {state.status === 'ready' && selectedId !== null && <PianoTester key={selectedId} />}
    </div>
  )
}
