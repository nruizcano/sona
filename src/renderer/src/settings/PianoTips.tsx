import { clsx } from 'clsx'
import { useTranslation } from 'react-i18next'

const TIPS = ['cable', 'power', 'otherApp', 'port'] as const

/** Consejos para cuando no se detecta el piano (H-071 CA3). */
export function PianoTips({ className }: { className?: string }): React.JSX.Element {
  const { t } = useTranslation('settings', { keyPrefix: 'piano' })
  return (
    <ul className={clsx('flex list-disc flex-col gap-2 ps-6', className)}>
      {TIPS.map((tip) => (
        <li key={tip}>{t(`tips.${tip}`)}</li>
      ))}
    </ul>
  )
}
