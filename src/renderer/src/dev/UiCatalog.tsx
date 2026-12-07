import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'
import { SUPPORTED_LOCALES, isLocale, type Locale } from '@shared/i18n/locales'
import {
  CONTRASTS,
  CONTROL_SIZES,
  DEFAULT_APPEARANCE,
  FONTS,
  MOTIONS,
  TEXT_SIZES,
  TEXT_WEIGHTS,
  type Appearance
} from '@shared/ui/appearance'
import { createI18n } from '../i18n'
import { useFormatters } from '../i18n/format'
import { LOCALE_NATIVE_NAMES } from '../i18n/localeNames'
import { useLocale } from '../i18n/useLocale'
import { usePageTitle } from '../router/usePageTitle'
import { applyAppearance, snapshotAppearance } from '../theme/appearance'
import { Select } from '../ui/Select'
import { ContrastTable } from './ContrastTable'
import { Gallery } from './Gallery'
import { ManualChecks } from './ManualChecks'
import { StageSample } from './StageSample'

/** Nombres de las fuentes: son nombres propios, iguales en los dos idiomas. */
const FONT_NAMES = {
  segoe: 'Segoe UI',
  atkinson: 'Atkinson Hyperlegible Next',
  lexend: 'Lexend'
} as const satisfies Record<Appearance['font'], string>

/** Ajustes de partida de la página: los que ya hay en `<html>` (resueltos) o los de por defecto. */
function initialAppearance(root: HTMLElement): Appearance {
  const pick = <T extends string>(
    values: readonly T[],
    value: string | undefined,
    fallback: T
  ): T => values.find((candidate) => candidate === value) ?? fallback
  const data = root.dataset
  return {
    ...DEFAULT_APPEARANCE,
    contrast: pick(CONTRASTS, data['contrast'], DEFAULT_APPEARANCE.contrast),
    textSize: pick(TEXT_SIZES, data['textSize'], DEFAULT_APPEARANCE.textSize),
    textWeight: pick(TEXT_WEIGHTS, data['textWeight'], DEFAULT_APPEARANCE.textWeight),
    font: pick(FONTS, data['font'], DEFAULT_APPEARANCE.font),
    controlSize: pick(CONTROL_SIZES, data['controlSize'], DEFAULT_APPEARANCE.controlSize),
    motion: pick(MOTIONS, data['motion'], DEFAULT_APPEARANCE.motion)
  }
}

/**
 * Selectores locales de apariencia e idioma (D7): cambian los `data-*` de
 * `<html>` mientras la página está abierta y los restauran al salir. No llaman
 * a `appearance:setSettings`.
 */
function AppearanceControls({
  appearance,
  onChange,
  locale,
  onLocaleChange
}: {
  appearance: Appearance
  onChange: (patch: Partial<Appearance>) => void
  locale: Locale
  onLocaleChange: (locale: Locale) => void
}): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const fmt = useFormatters()
  const choose =
    <K extends keyof Appearance>(key: K, values: readonly Appearance[K][]) =>
    (event: React.ChangeEvent<HTMLSelectElement>): void => {
      const value = values.find((candidate) => candidate === event.target.value)
      if (value !== undefined) onChange({ [key]: value })
    }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Select
        label={t('appearance.contrast')}
        value={appearance.contrast}
        onChange={choose('contrast', CONTRASTS)}
      >
        {CONTRASTS.map((value) => (
          <option key={value} value={value}>
            {t(`appearance.contrastOptions.${value}`)}
          </option>
        ))}
      </Select>
      <Select
        label={t('appearance.textSize')}
        value={appearance.textSize}
        onChange={choose('textSize', TEXT_SIZES)}
      >
        {TEXT_SIZES.map((value) => (
          <option key={value} value={value}>
            {fmt.percent(Number(value) / 100)}
          </option>
        ))}
      </Select>
      <Select
        label={t('appearance.textWeight')}
        value={appearance.textWeight}
        onChange={choose('textWeight', TEXT_WEIGHTS)}
      >
        {TEXT_WEIGHTS.map((value) => (
          <option key={value} value={value}>
            {t(`appearance.textWeightOptions.${value}`)}
          </option>
        ))}
      </Select>
      <Select label={t('appearance.font')} value={appearance.font} onChange={choose('font', FONTS)}>
        {FONTS.map((value) => (
          <option key={value} value={value}>
            {FONT_NAMES[value]}
          </option>
        ))}
      </Select>
      <Select
        label={t('appearance.controlSize')}
        value={appearance.controlSize}
        onChange={choose('controlSize', CONTROL_SIZES)}
      >
        {CONTROL_SIZES.map((value) => (
          <option key={value} value={value}>
            {t(`appearance.controlSizeOptions.${value}`)}
          </option>
        ))}
      </Select>
      <Select
        label={t('appearance.motion')}
        value={appearance.motion}
        onChange={choose('motion', MOTIONS)}
      >
        {MOTIONS.map((value) => (
          <option key={value} value={value}>
            {t(`appearance.motionOptions.${value}`)}
          </option>
        ))}
      </Select>
      <Select
        label={t('appearance.language')}
        value={locale}
        onChange={(event) => {
          if (isLocale(event.target.value)) onLocaleChange(event.target.value)
        }}
      >
        {SUPPORTED_LOCALES.map((value) => (
          <option key={value} value={value} lang={value}>
            {LOCALE_NATIVE_NAMES[value]}
          </option>
        ))}
      </Select>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Claro y oscuro uno al lado del otro, sin cambiar el tema global (D7). */
function ThemeColumn({ scheme }: { scheme: 'light' | 'dark' }): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className={
        scheme === 'light'
          ? 'flex min-w-0 flex-col gap-4 rounded-lg border-thin border-border bg-bg p-4 text-text scheme-light'
          : 'flex min-w-0 flex-col gap-4 rounded-lg border-thin border-border bg-bg p-4 text-text scheme-dark'
      }
    >
      <h2 id={id} className="text-xl">
        {scheme === 'light' ? t('themes.light') : t('themes.dark')}
      </h2>
      <Gallery />
    </section>
  )
}

function CatalogContent({
  appearance,
  onChange,
  locale,
  onLocaleChange
}: {
  appearance: Appearance
  onChange: (patch: Partial<Appearance>) => void
  locale: Locale
  onLocaleChange: (locale: Locale) => void
}): React.JSX.Element {
  const { t } = useTranslation('uiCatalog')
  return (
    <div lang={locale} className="flex flex-col gap-8 bg-gradient-surface p-6">
      <header className="flex flex-col gap-2">
        <h1 tabIndex={-1} className="text-2xl">
          {t('title')}
        </h1>
        <p className="text-muted">{t('intro')}</p>
      </header>

      <Section title={t('appearance.title')}>
        <AppearanceControls
          appearance={appearance}
          onChange={onChange}
          locale={locale}
          onLocaleChange={onLocaleChange}
        />
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <ThemeColumn scheme="light" />
        <ThemeColumn scheme="dark" />
      </div>

      <Section title={t('stage.title')}>
        <p>{t('stage.text')}</p>
        <StageSample />
      </Section>

      <Section title={t('contrast.title')}>
        <ContrastTable />
      </Section>

      <Section title={t('checks.title')}>
        <p>{t('checks.intro')}</p>
        <ManualChecks />
      </Section>
    </div>
  )
}

/**
 * Página de muestra de la interfaz (ADR 0014 D7): todos los componentes de
 * `ui/` en sus estados, en claro y en oscuro a la vez, los colores musicales,
 * la tabla de contrastes en vivo y las comprobaciones a mano del paso 8.
 * **Solo en desarrollo**: la ruta `/ui-catalog` solo existe con
 * `import.meta.env.DEV` (`router/routes.tsx`). Se pinta dentro del `<main>` del
 * armazón, así que no lleva el suyo; su `<h1>` recibe el foco al llegar.
 */
export function UiCatalog(): React.JSX.Element {
  const appLocale = useLocale()
  const { t } = useTranslation('uiCatalog')
  usePageTitle(t('title'))
  const [appearance, setAppearance] = useState(() => initialAppearance(document.documentElement))
  const [locale, setLocale] = useState<Locale>(appLocale)
  // Instancia propia de i18next: cambiar el idioma aquí no cambia el de la app.
  const i18n = useMemo(() => createI18n(locale), [locale])

  // Guarda los atributos al entrar y los restaura al salir (no se guarda nada).
  useEffect(() => snapshotAppearance(document.documentElement), [])
  useEffect(() => applyAppearance(document.documentElement, appearance), [appearance])

  return (
    <I18nextProvider i18n={i18n}>
      <CatalogContent
        appearance={appearance}
        onChange={(patch) => setAppearance((current) => ({ ...current, ...patch }))}
        locale={locale}
        onLocaleChange={setLocale}
      />
    </I18nextProvider>
  )
}
