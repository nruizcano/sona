import { clsx } from 'clsx'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { LibraryArrangement, LibrarySong } from '@shared/domain/library'
import type { KeyValue } from '@shared/domain/songFacts'
import {
  ArrangementActions,
  type ArrangementActionsProps
} from '../arrangements/ArrangementActions'
import { NewArrangement } from '../arrangements/NewArrangement'
import { useFormatters } from '../i18n/format'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { paths } from '../router/paths'
import { useSheetAnnouncer } from '../songs/sheetAnnouncer'
import { Spoken, type SpokenText } from '../songs/Spoken'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { formatLastEdited } from './lastEdited'

/** Tonalidad visible y en forma larga; sin tonalidad, una raya que se lee "Sin tonalidad". */
function useKeyText(): (key: KeyValue | null) => SpokenText {
  const { t } = useTranslation('library')
  const fmt = useMusicFormatter()
  return (key) =>
    key
      ? { visible: fmt.key(key), spoken: fmt.key(key, 'long') }
      : { visible: t('noKey.visible'), spoken: t('noKey.spoken') }
}

function LastEdited({ iso }: { iso: string }): React.JSX.Element {
  const fmt = useFormatters()
  return <time dateTime={iso}>{formatLastEdited(iso, fmt)}</time>
}

interface Fact {
  label: string
  value: React.ReactNode
}

/** Datos de una canción o un arreglo: término y valor, con la etiqueta visible. */
function Facts({ facts }: { facts: readonly Fact[] }): React.JSX.Element {
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {facts.map(({ label, value }) => (
        <div key={label} className="flex flex-col">
          <dt className="text-sm text-muted">{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ArrangementItem({
  arrangement,
  nested,
  ...actions
}: ArrangementActionsProps & { nested: boolean }): React.JSX.Element {
  const { t } = useTranslation('library')
  const keyText = useKeyText()
  return (
    <li className="flex flex-col gap-2 border-t-thin border-border pt-3">
      <h3 aria-level={nested ? 4 : undefined} className="font-strong wrap-break-word">
        <Link to={paths.arrangement(arrangement.id)} className="text-accent underline">
          {arrangement.name}
        </Link>
      </h3>
      <Facts
        facts={[
          { label: t('facts.origin'), value: t(`origins.${arrangement.origin}`) },
          { label: t('facts.key'), value: <Spoken {...keyText(arrangement.key)} /> },
          { label: t('facts.lastEdited'), value: <LastEdited iso={arrangement.updatedAt} /> }
        ]}
      />
      <ArrangementActions arrangement={arrangement} {...actions} />
    </li>
  )
}

export interface LibrarySongItemProps {
  song: LibrarySong
  /** Arreglos que se ven al desplegar (por defecto, todos). */
  arrangements?: readonly LibraryArrangement[]
  /** Arreglos que oculta el filtro de origen: se dice debajo de los visibles. */
  hiddenArrangements?: number
  /** Hay una ficha abierta al lado: los títulos bajan un nivel. */
  nested?: boolean
  /** Su ficha es la que está abierta. */
  selected?: boolean
  /** Recibe el foco al cambiar de ruta (se acaba de cerrar su ficha). */
  routeFocus?: boolean
}

/**
 * Una canción de la librería (H-010): título con enlace a su ficha, artista
 * (o "Composición propia"), tipo, tonalidad original, arreglos ("Solo ficha"
 * si no tiene) y última edición. Con "Nuevo arreglo" (H-025) y, si tiene arreglos, un botón los despliega
 * (patrón *disclosure*: `aria-expanded` y `aria-controls`). Con el filtro de
 * origen (SONA-26, H-011), solo se despliegan los que lo cumplen y se dice
 * cuántos quedan ocultos.
 *
 * Se puede pulsar la tarjeta entera (SONA-54): el enlace del título se estira
 * sobre ella y sigue siendo el único enlace para el teclado y los lectores. La
 * elegida lleva `aria-current` y una marca con borde, no solo color.
 */
export function LibrarySongItem({
  song,
  arrangements = song.arrangements,
  hiddenArrangements = 0,
  nested = false,
  selected = false,
  routeFocus = false
}: LibrarySongItemProps): React.JSX.Element {
  const { t } = useTranslation(['library', 'arrangements'])
  const fmt = useFormatters()
  const keyText = useKeyText()
  const [expanded, setExpanded] = useState(false)
  const titleId = useId()
  const panelId = useId()
  const announce = useSheetAnnouncer()
  const newArrangementRef = useRef<HTMLButtonElement>(null)
  const hasArrangements = song.arrangementCount > 0

  return (
    <li>
      <Card className={clsx('light-card flex flex-col gap-3', selected && 'light-outline')}>
        <div className="flex flex-col">
          <h2 id={titleId} aria-level={nested ? 3 : undefined} className="text-lg wrap-break-word">
            <Link
              to={paths.song(song.id)}
              aria-current={selected || undefined}
              data-route-focus={routeFocus || undefined}
              className="text-accent underline after:absolute after:inset-0"
            >
              {song.title}
            </Link>
          </h2>
          <p className="wrap-break-word text-muted">{song.artist ?? t('original')}</p>
        </div>
        <Facts
          facts={[
            { label: t('facts.kind'), value: t(`kinds.${song.kind}`) },
            { label: t('facts.originalKey'), value: <Spoken {...keyText(song.key)} /> },
            {
              label: t('facts.arrangements'),
              value: hasArrangements ? fmt.number(song.arrangementCount) : t('profileOnly')
            },
            { label: t('facts.lastEdited'), value: <LastEdited iso={song.lastEditedAt} /> }
          ]}
        />
        {/* Por encima del enlace estirado: los botones se pulsan aparte. */}
        <div className="relative flex flex-col gap-3">
          <div className="flex flex-wrap gap-control-gap">
            {hasArrangements && (
              <Button
                aria-expanded={expanded}
                aria-controls={panelId}
                aria-describedby={titleId}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? t('hideArrangements') : t('showArrangements')}
              </Button>
            )}
            <NewArrangement
              song={song}
              variant="quiet"
              buttonRef={newArrangementRef}
              onCreated={({ name }) => {
                setExpanded(true)
                announce(t('arrangements:create.done', { name }))
              }}
            />
          </div>
          {hasArrangements && (
            <div id={panelId} hidden={!expanded} className="flex flex-col gap-3">
              <ul className="flex flex-col gap-3">
                {arrangements.map((arrangement) => (
                  <ArrangementItem
                    key={arrangement.id}
                    songId={song.id}
                    arrangement={arrangement}
                    siblings={song.arrangements}
                    afterDeleteRef={newArrangementRef}
                    nested={nested}
                  />
                ))}
              </ul>
              {hiddenArrangements > 0 && (
                <p className="border-t-thin border-border pt-3 text-muted">
                  {t('hiddenArrangements', { count: hiddenArrangements })}
                </p>
              )}
            </div>
          )}
        </div>
      </Card>
    </li>
  )
}
