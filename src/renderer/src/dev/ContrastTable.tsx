import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../i18n/format'
import { evaluatePairs, resolveTokens } from '../styles/contrast'
import tokensCss from '../styles/tokens.css?raw'
import { Checkbox } from '../ui/Checkbox'

/** Tabla de contrastes de `tokens.css` calculada en vivo (ADR 0014 D7 y D9). */
export function ContrastTable(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const fmt = useFormatters()
  const captionId = useId()
  const [onlyFailing, setOnlyFailing] = useState(false)
  const results = useMemo(() => evaluatePairs(resolveTokens(tokensCss)), [])
  const visible = onlyFailing ? results.filter((result) => !result.passes) : results
  const ratio = (value: number): string => fmt.number(value, { maximumFractionDigits: 2 })

  return (
    <div className="flex flex-col gap-3">
      <Checkbox
        label={t('contrast.onlyFailing')}
        checked={onlyFailing}
        onChange={(event) => setOnlyFailing(event.target.checked)}
      />
      <div className="max-h-96 overflow-auto rounded-md border-thin border-border">
        <table aria-describedby={captionId} className="w-full text-sm">
          <caption id={captionId} className="p-2 text-start text-muted">
            {t('contrast.caption')}
          </caption>
          <thead className="sticky top-0 bg-surface-raised">
            <tr>
              <th scope="col" className="p-2 text-start">
                {t('contrast.set')}
              </th>
              <th scope="col" className="p-2 text-start">
                {t('contrast.pair')}
              </th>
              <th scope="col" className="p-2 text-end">
                {t('contrast.ratio')}
              </th>
              <th scope="col" className="p-2 text-end">
                {t('contrast.required')}
              </th>
              <th scope="col" className="p-2 text-start">
                {t('contrast.result')}
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((result) => (
              <tr
                key={`${result.set}:${result.pair.fg}/${result.pair.bg}`}
                className="border-b-thin border-border"
              >
                <td className="p-2">{t(`contrast.sets.${result.set}`)}</td>
                <td className="p-2">
                  <code>{`${result.pair.fg} / ${result.pair.bg}`}</code>
                </td>
                <td className="p-2 text-end">{ratio(result.ratio)}</td>
                <td className="p-2 text-end">{ratio(result.required)}</td>
                <td className={result.passes ? 'p-2' : 'p-2 font-strong text-danger'}>
                  {result.passes ? t('contrast.passes') : t('contrast.fails')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
