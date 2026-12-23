import { clsx } from 'clsx'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import { paths } from '../router/paths'
import { useNarrowLayout } from '../shell/narrowLayout'
import { checkCoverSearch, EMPTY_COVER_FIELDS, type CoverFields } from '../songs/songForm'
import type { NewSongLocationState } from '../songs/newSongLocationState'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { TextField } from '../ui/Field'

/**
 * Buscador de Inicio (SONA-55): título y artista (opcional), como en P2. No
 * busca él: abre Nueva con lo escrito y la búsqueda en marcha, y los resultados
 * se ven allí. Usa los textos de P2 para que los dos buscadores digan lo mismo.
 */
export function HomeSearch(): React.JSX.Element {
  const { t } = useTranslation(['newSong', 'home'])
  const navigate = useNavigate()
  const narrow = useNarrowLayout()
  const [fields, setFields] = useState<CoverFields>(EMPTY_COVER_FIELDS)
  const [submitted, setSubmitted] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const artistRef = useRef<HTMLInputElement>(null)

  const { titleError, artistError } = checkCoverSearch(fields)

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setSubmitted(true)
    if (titleError) {
      titleRef.current?.focus()
      return
    }
    if (artistError) {
      artistRef.current?.focus()
      return
    }
    const state: NewSongLocationState = { kind: 'cover', search: fields }
    void navigate(paths.newSong(), { state })
  }

  return (
    <Card className="light-outline relative">
      <form
        role="search"
        aria-label={t('home:searchLabel')}
        noValidate
        onSubmit={handleSubmit}
        className={clsx('flex gap-3', narrow ? 'flex-col' : 'items-start')}
      >
        <TextField
          ref={titleRef}
          className="min-w-0 flex-1"
          label={t('fields.title.label')}
          value={fields.title}
          onChange={(event) => setFields({ ...fields, title: event.target.value })}
          error={
            submitted &&
            titleError &&
            t(`fields.title.errors.${titleError}`, { max: SONG_TEXT_MAX_LENGTH })
          }
          autoComplete="off"
        />
        <TextField
          ref={artistRef}
          className="min-w-0 flex-1"
          label={t('search.artistLabel')}
          value={fields.artist}
          onChange={(event) => setFields({ ...fields, artist: event.target.value })}
          error={
            submitted &&
            artistError &&
            t(`fields.artist.errors.${artistError}`, { max: SONG_TEXT_MAX_LENGTH })
          }
          autoComplete="off"
        />
        <div className="flex flex-col gap-1">
          {/* Hueco de la etiqueta: el botón queda a la altura de los campos. */}
          {!narrow && (
            <span aria-hidden="true" className="font-strong">
              {'\u00a0'}
            </span>
          )}
          <Button type="submit" variant="primary">
            {t('search.submit')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
