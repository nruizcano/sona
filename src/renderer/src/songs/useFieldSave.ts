import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { EditableFieldInput, EditableSheetField } from '@shared/domain/songSheet'
import { selectSheetEntry, useSongSheets } from '../stores/songSheetStore'
import { FIELD_TEXT_ID } from './sheetState'

/** Lo que recibe el formulario de un dato de la ficha. */
export interface FieldEditorProps<V> {
  songId: string
  /** Valor elegido del dato, o `null` si está vacío ("Añadir"). */
  current: V | null
  onClose: (saved: boolean) => void
}

/** Guardar y el estado del envío de un dato, compartido por los formularios. */
export function useFieldSave<F extends EditableSheetField>(
  songId: string,
  field: F,
  onClose: (saved: boolean) => void
) {
  const { t } = useTranslation('song')
  const { savingField, saveError } = useSongSheets(selectSheetEntry(songId))
  const editField = useSongSheets((state) => state.editField)
  const clearError = useSongSheets((state) => state.clearError)
  const textId: (typeof FIELD_TEXT_ID)[EditableSheetField] = FIELD_TEXT_ID[field]
  return {
    formProps: {
      label: t(`edit.editName.${textId}`),
      saving: savingField === field,
      error: saveError?.field === field ? saveError.error : undefined,
      errorTitle: t('edit.saveError'),
      onCancel: () => {
        clearError(songId, 'saveError')
        onClose(false)
      }
    },
    save: async (value: EditableFieldInput<F>) => {
      if (await editField(songId, field, value)) onClose(true)
    }
  }
}

/** Enfoca un control al montarse el formulario (al pasar a modo edición). */
export function useFocusOnMount<E extends HTMLElement>() {
  const ref = useRef<E>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return ref
}
