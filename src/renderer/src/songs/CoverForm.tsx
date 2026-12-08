import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { TextField } from '../ui/Field'
import { validateSongText, type CoverFields } from './songForm'
import { useCreateSong } from './useCreateSong'

export interface CoverFormProps {
  /** Título y artista, compartidos con la búsqueda (se conservan al cambiar). */
  fields: CoverFields
  onFieldsChange: (fields: CoverFields) => void
  /** Vuelve a la búsqueda (H-020). */
  onSearch: () => void
  /** Enfoca el título al montarse (al llegar desde la búsqueda). */
  focusOnMount?: boolean
}

/**
 * Cover introducido a mano (H-022 CA1; H-020 CA4): basta con el título y el
 * artista. Se llega desde la búsqueda ("Introducir a mano") con lo que ya se
 * había escrito, y se puede volver a ella. Los errores de cada campo se ven
 * tras el primer envío y se actualizan al escribir; al enviar con errores, el
 * foco va al primer campo con error.
 */
export function CoverForm({
  fields,
  onFieldsChange,
  onSearch,
  focusOnMount = false
}: CoverFormProps): React.JSX.Element {
  const { t } = useTranslation('newSong')
  const errorMessage = useErrorMessage()
  const { submitting, error, create } = useCreateSong()
  const { title, artist } = fields
  const [submitted, setSubmitted] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const artistRef = useRef<HTMLInputElement>(null)

  // Solo al montarse: el botón que trajo aquí ha desaparecido con la búsqueda.
  const focusTitleOnMount = useRef(focusOnMount)
  useEffect(() => {
    if (focusTitleOnMount.current) titleRef.current?.focus()
  }, [])

  const titleError = submitted ? validateSongText(title.trim()) : null
  const artistError = submitted ? validateSongText(artist.trim()) : null

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    const input = { title: title.trim(), artist: artist.trim() }
    if (validateSongText(input.title)) {
      titleRef.current?.focus()
      return
    }
    if (validateSongText(input.artist)) {
      artistRef.current?.focus()
      return
    }
    void create(() => window.sona.songs.createCover(input))
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="text-muted">{t('cover.intro')}</p>
      <TextField
        ref={titleRef}
        label={t('fields.title.label')}
        value={title}
        onChange={(event) => onFieldsChange({ ...fields, title: event.target.value })}
        error={titleError && t(`fields.title.errors.${titleError}`, { max: SONG_TEXT_MAX_LENGTH })}
        autoComplete="off"
      />
      <TextField
        ref={artistRef}
        label={t('fields.artist.label')}
        value={artist}
        onChange={(event) => onFieldsChange({ ...fields, artist: event.target.value })}
        error={
          artistError && t(`fields.artist.errors.${artistError}`, { max: SONG_TEXT_MAX_LENGTH })
        }
        autoComplete="off"
      />
      {error !== undefined && <Alert tone="danger">{errorMessage(error).text}</Alert>}
      <div className="flex flex-wrap gap-control-gap">
        <Button type="submit" variant="primary" loading={submitting}>
          {t('cover.submit')}
        </Button>
        <Button variant="quiet" disabled={submitting} onClick={onSearch}>
          {t('cover.backToSearch')}
        </Button>
      </div>
    </form>
  )
}
