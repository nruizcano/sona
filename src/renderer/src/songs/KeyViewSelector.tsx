import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { LibraryArrangement } from '@shared/domain/library'
import type { KeyValue } from '@shared/music/format'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { Select } from '../ui/Select'
import {
  arrangementChoice,
  keyChoice,
  ORIGINAL_VIEW,
  otherKeys,
  useSheetKeyView,
  type KeyView
} from './keyView'
import { useSheetAnnouncer } from './sheetAnnouncer'
import { Spoken, type SpokenText } from './Spoken'

/** Texto que dice en qué tonalidad se ve la ficha, para verlo y para oírlo. */
function useKeyViewText(): (view: KeyView, original: KeyValue) => SpokenText {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  return (view, original) => {
    const text = (context: 'inline' | 'long'): string => {
      const originalText = fmt.key(original, context)
      switch (view.status) {
        case 'original':
          return t('keyView.backToOriginal', { original: originalText })
        case 'transposed':
          return t('keyView.transposed', {
            view: fmt.key(view.transposition.to, context),
            original: originalText
          })
        case 'differentMode':
          return t('keyView.differentMode', {
            name: view.name,
            key: fmt.key(view.key, context),
            original: originalText
          })
      }
    }
    return { visible: text('inline'), spoken: text('long') }
  }
}

export interface KeyViewSelectorProps {
  arrangements: readonly LibraryArrangement[]
  choice: string
  view: KeyView
  onChange: (choice: string) => void
}

/**
 * Selector «Ver en» (H-038 CA1) con el aviso de que la vista está transportada
 * (CA4) y el botón para volver a la original. El cambio se anuncia sin mover el
 * foco; al volver, el foco va al selector, porque el botón desaparece.
 */
export function KeyViewSelector({
  arrangements,
  choice,
  view,
  onChange
}: KeyViewSelectorProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const announce = useSheetAnnouncer()
  const viewText = useKeyViewText()
  const { original } = useSheetKeyView()
  const selectRef = useRef<HTMLSelectElement>(null)

  // Se anuncia al cambiar de vista, la elija la autora o cambie sola (otra
  // tonalidad original): así la región viva nunca dice una vista antigua. Si ni
  // antes ni ahora está transportada, no hay nada que decir.
  const spoken = original ? viewText(view, original).spoken : t('keyView.noKey')
  const isOriginal = view.status === 'original'
  const announced = useRef({ spoken, isOriginal })
  useEffect(() => {
    const previous = announced.current
    announced.current = { spoken, isOriginal }
    if (previous.spoken !== spoken && !(previous.isOriginal && isOriginal)) announce(spoken)
  }, [announce, isOriginal, spoken])

  if (!original) {
    return (
      <Card>
        <Select label={t('keyView.label')} description={t('keyView.noKey')} disabled>
          <option>{t('keyView.unavailable')}</option>
        </Select>
      </Card>
    )
  }

  return (
    <Card className="flex flex-col gap-4">
      <Select
        ref={selectRef}
        label={t('keyView.label')}
        description={t('keyView.description')}
        value={choice}
        onChange={(event) => onChange(event.target.value)}
      >
        <option
          value={ORIGINAL_VIEW}
          aria-label={t('keyView.original', { key: fmt.key(original, 'long') })}
        >
          {t('keyView.original', { key: fmt.key(original, 'inline') })}
        </option>
        {arrangements.length > 0 && (
          <optgroup label={t('sections.arrangements')}>
            {arrangements.map(({ id, name, key }) =>
              key ? (
                <option
                  key={id}
                  value={arrangementChoice(id)}
                  aria-label={t('keyView.arrangement', { name, key: fmt.key(key, 'long') })}
                >
                  {t('keyView.arrangement', { name, key: fmt.key(key, 'inline') })}
                </option>
              ) : (
                <option key={id} value={arrangementChoice(id)} disabled>
                  {t('keyView.arrangementWithoutKey', { name })}
                </option>
              )
            )}
          </optgroup>
        )}
        <optgroup label={t('keyView.otherKeys')}>
          {otherKeys(original).map((key) => (
            <option key={key.tonic} value={keyChoice(key)} aria-label={fmt.key(key, 'long')}>
              {fmt.key(key)}
            </option>
          ))}
        </optgroup>
      </Select>
      {view.status !== 'original' && (
        // Sin rol vivo: lo anuncia la región de la pantalla.
        <Alert
          tone={view.status === 'transposed' ? 'info' : 'warning'}
          live="off"
          action={
            <Button
              onClick={() => {
                onChange(ORIGINAL_VIEW)
                selectRef.current?.focus()
              }}
            >
              {t('keyView.back')}
            </Button>
          }
        >
          <Spoken {...viewText(view, original)} />
        </Alert>
      )}
    </Card>
  )
}

/** En cada sección transportada: a qué tonalidad (el selector puede quedar lejos). */
export function TransposedNote(): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { transposition } = useSheetKeyView()
  if (!transposition) return null
  return (
    <p className="text-sm text-muted">
      <Spoken
        visible={t('keyView.section', { key: fmt.key(transposition.to, 'inline') })}
        spoken={t('keyView.section', { key: fmt.key(transposition.to, 'long') })}
      />
    </p>
  )
}

/** En los editores: con la vista transportada, se edita siempre la original. */
export function EditingOriginalNote(): React.JSX.Element | null {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { original, transposition } = useSheetKeyView()
  if (!original || !transposition) return null
  const text = (context: 'inline' | 'long'): string =>
    t('keyView.editingOriginal', {
      view: fmt.key(transposition.to, context),
      original: fmt.key(original, context)
    })
  return (
    <p className="font-strong text-text">
      <Spoken visible={text('inline')} spoken={text('long')} />
    </p>
  )
}
