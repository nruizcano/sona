import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { LibrarySong } from '@shared/domain/library'
import { useFormatters } from '../i18n/format'
import { formatLastEdited } from '../library/lastEdited'
import { paths } from '../router/paths'
import { Card } from '../ui/Card'
import { Icon } from '../ui/Icon'
import { Sparkles } from '../ui/icons'
import type { SheetReminders } from './sheetReminders'
import { useSongReminders } from './useSongReminders'

/** Canciones recientes que se ven en Inicio. */
export const RECENT_SONGS = 3

function Reminders({ missing, unverifiedAi }: SheetReminders): React.JSX.Element | null {
  const { t } = useTranslation('home')
  const fmt = useFormatters()
  const [first] = missing
  if (!first && unverifiedAi === 0) return null
  // «Falta la letra», pero «Faltan los acordes».
  const singular = missing.length === 1 && first !== 'chords'
  const fields = fmt.list(missing.map((field) => t(`reminders.fields.${field}`)))
  return (
    <div className="flex flex-col gap-1 text-sm">
      {first && <p>{t(singular ? 'reminders.missingOne' : 'reminders.missing', { fields })}</p>}
      {unverifiedAi > 0 && (
        <p className="flex items-start gap-1 text-provenance-ai">
          <Icon icon={Sparkles} size="inline" className="mt-1" />
          <span>{t('reminders.unverifiedAi', { count: unverifiedAi })}</span>
        </p>
      )}
    </div>
  )
}

/**
 * "Sigue donde lo dejaste" (SONA-55): las últimas canciones editadas, en el
 * orden que llega de `main`, con lo que les falta. La tarjeta entera se puede
 * pulsar, como en la librería (SONA-54): el enlace es solo el título.
 */
export function RecentSongs({ songs }: { songs: readonly LibrarySong[] }): React.JSX.Element {
  const { t } = useTranslation('home')
  const fmt = useFormatters()
  const headingId = useId()
  const recent = songs.slice(0, RECENT_SONGS)
  const reminders = useSongReminders(recent.map((song) => song.id))

  return (
    <section aria-labelledby={headingId} className="mt-6 flex flex-col gap-3">
      <h2 id={headingId} className="text-lg">
        {t('recent')}
      </h2>
      <ul aria-labelledby={headingId} className="flex flex-wrap gap-4">
        {recent.map((song) => {
          const songReminders = reminders[song.id]
          return (
            <li key={song.id} className="min-w-0 flex-1 basis-52">
              <Card className="light-card flex h-full min-h-32 flex-col gap-2">
                <div>
                  <h3 className="text-base wrap-break-word">
                    <Link
                      to={paths.song(song.id)}
                      className="text-accent underline after:absolute after:inset-0"
                    >
                      {song.title}
                    </Link>
                  </h3>
                  <p className="text-sm text-muted">
                    <time dateTime={song.lastEditedAt}>
                      {t('edited', { when: formatLastEdited(song.lastEditedAt, fmt) })}
                    </time>
                  </p>
                </div>
                {songReminders && <Reminders {...songReminders} />}
              </Card>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
