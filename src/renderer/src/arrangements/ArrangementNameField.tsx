import type { Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import type { SongTextError } from '../songs/songForm'
import { TextField } from '../ui/Field'

export function ArrangementNameField({
  value,
  onChange,
  error,
  ref
}: {
  value: string
  onChange: (value: string) => void
  error: SongTextError | null
  ref?: Ref<HTMLInputElement>
}): React.JSX.Element {
  const { t } = useTranslation('arrangements')
  return (
    <TextField
      ref={ref}
      label={t('fields.name.label')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={error && t(`fields.name.errors.${error}`, { max: SONG_TEXT_MAX_LENGTH })}
      autoComplete="off"
    />
  )
}
