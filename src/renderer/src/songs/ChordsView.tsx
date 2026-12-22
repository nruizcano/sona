import { useTranslation } from 'react-i18next'
import type { ChordSection, ChordsValue } from '@shared/domain/songFacts'
import { parseProgression } from '@shared/music'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { progressionChunks, spokenProgression } from './chordsText'
import { Spoken } from './Spoken'

function ProgressionText({ text }: { text: string }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const result = parseProgression(text)
  // `main` valida lo que guarda: no debería pasar, pero mejor el texto que nada.
  if (!result.ok) return <p className="music-text">{text}</p>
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
  label
}: {
  section: ChordSection
  label: string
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
        <p className="text-muted">{t('chords.unknown')}</p>
      ) : (
        <ProgressionText text={progression} />
      )}
      {confidence && <p className="text-sm text-muted">{t(`chords.confidence.${confidence}`)}</p>}
    </li>
  )
}

/**
 * Acordes por secciones (H-033 CA1), en el orden en que suenan: etiqueta,
 * tonalidad si modula, progresión por compases y confianza de la IA en texto.
 */
export function ChordsView({ value }: { value: ChordsValue }): React.JSX.Element {
  const { t } = useTranslation('song')
  const fmt = useMusicFormatter()
  const labels = fmt.sectionLabels(value.sections.map(({ type }) => ({ type })))
  return (
    <ol aria-label={t('chords.list')} className="flex flex-col gap-4">
      {value.sections.map((section, index) => (
        <SectionItem key={index} section={section} label={labels[index] ?? ''} />
      ))}
    </ol>
  )
}
