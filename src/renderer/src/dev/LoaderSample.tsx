import { useTranslation } from 'react-i18next'
import { Card } from '../ui/Card'
import { LightLoader, type LightLoaderVariant } from '../ui/LightLoader'

const VARIANTS: readonly LightLoaderVariant[] = ['wave', 'wheel', 'ring', 'line']

/** Las cuatro formas de `LightLoader` en los dos temas, con dónde se usa cada una (SONA-51). */
export function LoaderSample(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      {(['light', 'dark'] as const).map((scheme) => (
        <div
          key={scheme}
          className="flex flex-col gap-3 rounded-lg bg-bg p-4 text-text"
          style={{ colorScheme: scheme }}
        >
          <p className="font-strong">{scheme === 'light' ? t('themes.light') : t('themes.dark')}</p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {VARIANTS.map((variant) => (
              <li key={variant}>
                <Card className="flex h-full flex-col gap-3">
                  <p className="font-strong">{t(`loaders.${variant}`)}</p>
                  <LightLoader variant={variant} />
                  <p className="text-sm text-muted">{t(`loaders.use.${variant}`)}</p>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}
