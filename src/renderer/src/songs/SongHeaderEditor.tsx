import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SONG_TEXT_MAX_LENGTH } from '@shared/domain/song'
import type { SheetSong } from '@shared/domain/songSheet'
import { selectSheetEntry, useSongSheets } from '../stores/songSheetStore'
import { TextField } from '../ui/Field'
import { InlineEditForm } from './InlineEditForm'
import { SongTextField } from './SongFactFields'
import {
  MAX_SONG_YEAR,
  MIN_SONG_YEAR,
  parseYear,
  validateOptionalSongText,
  validateSongText
} from './songForm'

export interface SongHeaderEditorProps {
  song: SheetSong
  onClose: (saved: boolean) => void
}

/**
 * Corregir la cabecera de la ficha (P3, SONA-36, H-032 CA1): título, artista
 * (solo en covers: una composición no tiene), álbum y año. Se envían siempre
 * los cuatro (`updateHeader`); un álbum o año vacío se guarda como `null`. La
 * duración y la grabación de MusicBrainz no se editan.
 */
export function SongHeaderEditor({ song, onClose }: SongHeaderEditorProps): React.JSX.Element {
  const { t } = useTranslation('song')
  const { savingHeader, headerError } = useSongSheets(selectSheetEntry(song.id))
  const updateHeader = useSongSheets((state) => state.updateHeader)
  const clearError = useSongSheets((state) => state.clearError)
  const isCover = song.kind === 'cover'
  const [title, setTitle] = useState(song.title)
  const [artist, setArtist] = useState(song.artist ?? '')
  const [album, setAlbum] = useState(song.album ?? '')
  const [year, setYear] = useState(song.year === null ? '' : String(song.year))
  const [submitted, setSubmitted] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)
  const artistRef = useRef<HTMLInputElement>(null)
  const albumRef = useRef<HTMLInputElement>(null)
  const yearRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    titleRef.current?.focus()
  }, [])

  const titleError = submitted ? validateSongText(title.trim()) : null
  const artistError = submitted && isCover ? validateSongText(artist.trim()) : null
  const albumError = submitted ? validateOptionalSongText(album.trim()) : null
  const yearInvalid = submitted && parseYear(year) === undefined

  async function submit(): Promise<void> {
    setSubmitted(true)
    const input = {
      title: title.trim(),
      artist: isCover ? artist.trim() : null,
      album: album.trim() === '' ? null : album.trim(),
      year: parseYear(year)
    }
    if (validateSongText(input.title)) return titleRef.current?.focus()
    if (input.artist !== null && validateSongText(input.artist)) return artistRef.current?.focus()
    if (validateOptionalSongText(album.trim())) return albumRef.current?.focus()
    if (input.year === undefined) return yearRef.current?.focus()
    if (await updateHeader({ id: song.id, ...input, year: input.year })) onClose(true)
  }

  return (
    <InlineEditForm
      label={t(isCover ? 'header.editName.cover' : 'header.editName.original')}
      saving={savingHeader}
      error={headerError}
      errorTitle={t('header.saveError')}
      onSubmit={() => void submit()}
      onCancel={() => {
        clearError(song.id, 'headerError')
        onClose(false)
      }}
    >
      <SongTextField
        ref={titleRef}
        field="title"
        value={title}
        onChange={setTitle}
        error={titleError}
      />
      {isCover && (
        <SongTextField
          ref={artistRef}
          field="artist"
          value={artist}
          onChange={setArtist}
          error={artistError}
        />
      )}
      <TextField
        ref={albumRef}
        label={t('header.album')}
        value={album}
        onChange={(event) => setAlbum(event.target.value)}
        autoComplete="off"
        error={
          albumError &&
          t(
            albumError === 'tooLong'
              ? 'header.errors.albumTooLong'
              : 'header.errors.albumControlCharacters',
            {
              max: SONG_TEXT_MAX_LENGTH
            }
          )
        }
      />
      <TextField
        ref={yearRef}
        label={t('header.year')}
        value={year}
        onChange={(event) => setYear(event.target.value)}
        inputMode="numeric"
        autoComplete="off"
        error={yearInvalid && t('header.errors.year', { min: MIN_SONG_YEAR, max: MAX_SONG_YEAR })}
      />
    </InlineEditForm>
  )
}
