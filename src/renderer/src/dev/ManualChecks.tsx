import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFormatters } from '../i18n/format'
import { useMusicFormatter } from '../i18n/useMusicFormatter'
import { Card } from '../ui/Card'
import { Select } from '../ui/Select'

function Check({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  return (
    <Card as="section" className="flex flex-col gap-2">
      <h3 className="text-lg">{title}</h3>
      {children}
    </Card>
  )
}

/** Caras de 'Sona Accidentals' cargadas (`local()` con la CSP). `null` si no se puede saber. */
function useAccidentalFaces(sample: string): number | null {
  const [faces, setFaces] = useState<number | null>(null)
  useEffect(() => {
    let cancelled = false
    if (typeof document.fonts === 'undefined') return
    document.fonts.load('1rem "Sona Accidentals"', sample).then(
      (loaded) => {
        if (!cancelled) setFaces(loaded.length)
      },
      () => {
        if (!cancelled) setFaces(0)
      }
    )
    return () => {
      cancelled = true
    }
  }, [sample])
  return faces
}

/** Avisos de la CSP (`securitypolicyviolation`) desde que se abre la página. */
function useCspViolations(): number {
  const [count, setCount] = useState(0)
  useEffect(() => {
    const onViolation = (): void => setCount((n) => n + 1)
    document.addEventListener('securitypolicyviolation', onViolation)
    return () => document.removeEventListener('securitypolicyviolation', onViolation)
  }, [])
  return count
}

/** Tamaño de letra calculado de `<html>` y escala de la pantalla. */
function useRootMetrics(): { fontSize: string; pixelRatio: number } {
  const read = (): { fontSize: string; pixelRatio: number } => ({
    fontSize: getComputedStyle(document.documentElement).fontSize,
    pixelRatio: window.devicePixelRatio
  })
  const [metrics, setMetrics] = useState(read)
  useEffect(() => {
    const update = (): void => setMetrics(read())
    const observer = new MutationObserver(update)
    observer.observe(document.documentElement, { attributes: true })
    window.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  return metrics
}

/**
 * Lo que la ADR 0014 deja "a verificar" en la página de muestra (paso 8). Aquí
 * solo se muestran los datos: el resultado lo anota la autora en la ADR.
 */
export function ManualChecks(): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const fmt = useFormatters()
  const format = useMusicFormatter()
  const sample = [
    format.pitch({ step: 'F', alter: 1 }, { context: 'inline' }),
    format.pitch({ step: 'B', alter: -1 }, { context: 'inline' }),
    format.pitch({ step: 'E', alter: 0 }, { context: 'inline', explicitNatural: true }),
    format.pitch({ step: 'C', alter: 2 }, { context: 'inline' }),
    format.pitch({ step: 'D', alter: -2 }, { context: 'inline' })
  ].join(' ')
  const faces = useAccidentalFaces(sample)
  const violations = useCspViolations()
  const metrics = useRootMetrics()
  const baseSelect =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
      ? CSS.supports('appearance', 'base-select')
      : false

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Check title={t('checks.baseSelect.title')}>
        <p>{t('checks.baseSelect.text')}</p>
        <p>
          {t('checks.baseSelect.supported', {
            value: baseSelect ? t('checks.yes') : t('checks.no')
          })}
        </p>
        <Select label={t('fields.selectCustom')} customPicker defaultValue="first">
          <option value="first">{t('fields.options.first')}</option>
          <option value="second">{t('fields.options.second')}</option>
          <option value="third">{t('fields.options.third')}</option>
        </Select>
      </Check>

      <Check title={t('checks.localFont.title')}>
        <p>{t('checks.localFont.text')}</p>
        <p className="music-text text-2xl">{sample}</p>
        {faces !== null && <p>{t('checks.localFont.loaded', { count: faces })}</p>}
        <p>{t('checks.localFont.violations', { count: violations })}</p>
      </Check>

      <Check title={t('checks.boldSymbol.title')}>
        <p>{t('checks.boldSymbol.text')}</p>
        <p className="music-text text-2xl">
          <span className="text-base text-muted">{t('checks.boldSymbol.normal')} </span>
          {sample}
        </p>
        <p className="music-text text-2xl font-heading">
          <span className="text-base text-muted">{t('checks.boldSymbol.bold')} </span>
          <b className="font-[700]">{sample}</b>
        </p>
      </Check>

      <Check title={t('checks.windowsTextSize.title')}>
        <p>{t('checks.windowsTextSize.text')}</p>
        <p>{t('checks.windowsTextSize.rootFontSize', { value: metrics.fontSize })}</p>
        <p>
          {t('checks.windowsTextSize.pixelRatio', {
            value: fmt.number(metrics.pixelRatio, { maximumFractionDigits: 2 })
          })}
        </p>
      </Check>
    </div>
  )
}
