import { useTranslation } from 'react-i18next'
import { MAX_TEMPO_BPM } from '@shared/domain/songFacts'
import { useDocument } from '../stores/documentStore'
import { Button } from '../ui/Button'

/**
 * **Solo en desarrollo**: sube el tempo un punto, para probar el guardado
 * mientras no se pueden editar notas (SONA-61). Se quita con la edición (SONA-63).
 */
export function TestEdit(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const commit = useDocument((state) => state.commit)
  return (
    <Button
      variant="quiet"
      onClick={() =>
        commit(({ measures: [first] }) => {
          if (first?.tempo && first.tempo.bpm < MAX_TEMPO_BPM) first.tempo.bpm += 1
        })
      }
    >
      {t('testEdit')}
    </Button>
  )
}
