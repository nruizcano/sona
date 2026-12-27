import { useTranslation } from 'react-i18next'
import { MAX_TEMPO_BPM } from '@shared/domain/songFacts'
import { useDocument } from '../stores/documentStore'
import { useEditorUi } from '../stores/editorUiStore'
import { Button } from '../ui/Button'

/**
 * **Solo en desarrollo**: sube el tempo un punto o pone una balada de ejemplo, para
 * probar el guardado, deshacer y la reproducción mientras no se pueden editar notas
 * (SONA-61, SONA-62 y SONA-68). Se quita con la edición (SONA-63).
 */
export function TestEdit(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const commit = useDocument((state) => state.commit)
  const setCursor = useEditorUi((state) => state.setCursor)
  const addSample = async (): Promise<void> => {
    // Al pulsarlo, para que el ejemplo no entre en la app empaquetada.
    const { balladSample } = await import('./score/samples')
    // El historial solo conoce cambios de tempo: lo anuncia así.
    commit('tempo', (draft) => {
      draft.measures = structuredClone(balladSample.measures)
    })
    const [first] = balladSample.measures
    if (first) setCursor(first.id)
  }
  return (
    <>
      <Button
        variant="quiet"
        onClick={() =>
          commit('tempo', ({ measures: [first] }) => {
            if (first?.tempo && first.tempo.bpm < MAX_TEMPO_BPM) first.tempo.bpm += 1
          })
        }
      >
        {t('testEdit')}
      </Button>
      <Button variant="quiet" onClick={() => void addSample()}>
        {t('testNotes')}
      </Button>
    </>
  )
}
