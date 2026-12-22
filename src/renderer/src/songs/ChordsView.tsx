import { useTranslation } from 'react-i18next'
import type { ChordSection, ChordsValue } from '@shared/domain/songFacts'
import { parseProgression, transposeChords } from '@shared/music'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { progressionChunks, spokenProgression } from './chordsText'
import { useSheetKeyView } from './keyView'
import { Spoken } from './Spoken'

function ProgressionText({ text }: { text: string }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { transposition } = useSheetKeyView()
  const result = parseProgression(text)
  // `main` valida lo que guarda: no debería pasar, pero mejor el texto que nada.
  if (!result.ok) {
    return (
      <>
        <p className="music-text">{text}</p>
        {transposition && <p className="text-sm text-muted">{t('chords.notTransposed')}</p>}
      </>
    )
  }
  return (
    <>
      <p aria-hidden="true" className="flex flex-wrap gap-x-2 music-text">
        {progressionChunks(result.progression, fmt).map((chunk, index) => (
          <span key={index}>{chunk}</span>
        ))}
      </p>
      <p className="sr-only">
        {spokenProgression(result.progression, fmt, {
          bar: (bar, chords) => t('chords.spoken.bar', { bar, chords }),
          repeat: (bar) => t('chords.spoken.repeat', { bar }),
          block: (bars, times) => t('chords.spoken.block', { bars, times }),
          blockEnd: t('chords.spoken.blockEnd'),
          hold: t('chords.spoken.hold'),
          beats: (chord, count) => t('chords.spoken.beats', { chord, count })
        })}
      </p>
    </>
  )
}

function SectionItem({
  section,
  label,
  showUnknown
}: {
  section: ChordSection
  label: string
  /** Decir que no se conocen sus acordes (si no se conoce ninguno, se dice una vez). */
  showUnknown: boolean
}): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { key, progression, confidence } = section
  return (
    <li className="flex flex-col gap-1">
      <p className="font-strong">{label}</p>
      {key && (
        <p className="text-sm">
          <Spoken
            visible={t('chords.key', { key: fmt.key(key) })}
            spoken={t('chords.key', { key: fmt.key(key, 'long') })}
          />
        </p>
      )}
      {progression === null ? (
        showUnknown && <p className="text-muted">{t('chords.unknown')}</p>
      ) : (
        <ProgressionText text={progression} />
      )}
      {confidence && <p className="text-sm text-muted">{t(`chords.confidence.${confidence}`)}</p>}
    </li>
  )
}

/**
 * Acordes por secciones (H-033 CA1), en el orden en que suenan: etiqueta,
 * tonalidad si modula, progresión por compases y confianza de la IA en texto. Con
 * la vista transportada («Ver en», H-038), los acordes se ven en esa tonalidad.
 */
export function ChordsView({ value }: { value: ChordsValue }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const { transposition } = useSheetKeyView()
  const { sections } = transposition ? transposeChords(value, transposition) : value
  const labels = fmt.sectionLabels(sections.map(({ type }) => ({ type })))
  const structureOnly = sections.every(({ progression }) => progression === null)
  return (
    <div className="flex flex-col gap-4">
      {structureOnly && <p className="text-muted">{t('chords.structureOnly')}</p>}
      <ol aria-label={t('chords.list')} className="flex flex-col gap-4">
        {sections.map((section, index) => (
          <SectionItem
            key={index}
            section={section}
            label={labels[index] ?? ''}
            showUnknown={!structureOnly}
          />
        ))}
      </ol>
    </div>
  )
}
