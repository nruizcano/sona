import { useEffect, useId, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CONTRASTS,
  CONTROL_SIZES,
  FONTS,
  MOTIONS,
  TEXT_SIZES,
  TEXT_SPACINGS,
  TEXT_WEIGHTS,
  THEMES,
  type Appearance,
  type AppearancePatch
} from '@shared/ui/appearance'
import { useFormatters } from '../i18n/format'
import { useErrorMessage } from '../lib/errorMessages'
import { FONT_NAMES, waitForFont } from '../theme/appearance'
import { useAppearanceSettings } from '../theme/useAppearance'
import { Alert } from '../ui/Alert'
import { Select } from '../ui/Select'

/** Fuentes que hay que cargar (Segoe UI es del sistema). */
const LOADABLE_FONTS = FONTS.filter((font) => font !== 'segoe')

function Group({ title, children }: { title: string; children: ReactNode }): React.JSX.Element {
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

/**
 * Ajustes › Apariencia y accesibilidad (ADR 0014 D5 y D6, SONA-42). Cada
 * cambio se guarda con `appearance:setSettings` y se aplica al momento a toda
 * la app (vista previa en vivo): el tema lo cambia `main` con
 * `nativeTheme.themeSource` y lo demás, los `data-*` de `<html>` a través del
 * almacén de la apariencia.
 *
 * - Selectores nativos, como en Ajustes › Idioma. No se deshabilitan mientras
 *   se guarda: con el teclado, las flechas cambian el valor sin abrir la lista
 *   y un control deshabilitado perdería el foco.
 * - El guardado se anuncia con un `role="status"` educado que no cambia de
 *   texto entre un cambio y el siguiente (no repite "Guardado" cada vez); un
 *   error, con `role="alert"`. Si falla, el selector vuelve al valor guardado.
 * - Cada fuente se muestra en la lista con su propia letra; el nombre no cambia.
 */
export function AppearanceSettings(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const fmt = useFormatters()
  const errorMessage = useErrorMessage()
  const { settings, update } = useAppearanceSettings()
  const [status, setStatus] = useState<'idle' | 'saved'>('idle')
  const [errorText, setErrorText] = useState<string | null>(null)

  // Carga ya las fuentes alternativas: al elegirlas, el texto no desaparece
  // mientras se cargan (`font-display: block`). Son ficheros locales.
  useEffect(() => {
    for (const font of LOADABLE_FONTS) void waitForFont(font)
  }, [])

  async function save(patch: AppearancePatch): Promise<void> {
    setErrorText(null)
    try {
      const result = await update(patch)
      if (result.ok) {
        setStatus('saved')
      } else {
        setStatus('idle')
        setErrorText(errorMessage(result.error).text)
      }
    } catch (error) {
      console.error('[ipc] appearance:setSettings rechazada', error)
      setStatus('idle')
      setErrorText(errorMessage(null).text)
    }
  }

  const choose =
    <K extends keyof Appearance>(key: K, values: readonly Appearance[K][]) =>
    (event: React.ChangeEvent<HTMLSelectElement>): void => {
      const value = values.find((candidate) => candidate === event.target.value)
      if (value !== undefined && value !== settings[key]) void save({ [key]: value })
    }

  return (
    <div className="flex flex-col gap-6">
      <p>{t('appearance.intro')}</p>
      <p role="status" className="sr-only">
        {status === 'saved' ? t('appearance.saved') : ''}
      </p>
      {errorText && <Alert tone="danger">{errorText}</Alert>}

      <Group title={t('appearance.groups.theme')}>
        <Select
          label={t('appearance.theme')}
          description={t('appearance.themeDescription')}
          value={settings.theme}
          onChange={choose('theme', THEMES)}
        >
          {THEMES.map((value) => (
            <option key={value} value={value}>
              {t(`appearance.themeOptions.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('appearance.contrast')}
          description={t('appearance.contrastDescription')}
          value={settings.contrast}
          onChange={choose('contrast', CONTRASTS)}
        >
          {CONTRASTS.map((value) => (
            <option key={value} value={value}>
              {t(`appearance.contrastOptions.${value}`)}
            </option>
          ))}
        </Select>
      </Group>

      <Group title={t('appearance.groups.text')}>
        <Select
          label={t('appearance.textSize')}
          description={t('appearance.textSizeDescription')}
          value={settings.textSize}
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
          value={settings.textWeight}
          onChange={choose('textWeight', TEXT_WEIGHTS)}
        >
          {TEXT_WEIGHTS.map((value) => (
            <option key={value} value={value}>
              {t(`appearance.textWeightOptions.${value}`)}
            </option>
          ))}
        </Select>
        <Select
          label={t('appearance.font')}
          description={t('appearance.fontDescription')}
          value={settings.font}
          onChange={choose('font', FONTS)}
        >
          {FONTS.map((value) => (
            <option key={value} value={value} style={{ fontFamily: `'${FONT_NAMES[value]}'` }}>
              {FONT_NAMES[value]}
            </option>
          ))}
        </Select>
        <Select
          label={t('appearance.textSpacing')}
          description={t('appearance.textSpacingDescription')}
          value={settings.textSpacing}
          onChange={choose('textSpacing', TEXT_SPACINGS)}
        >
          {TEXT_SPACINGS.map((value) => (
            <option key={value} value={value}>
              {t(`appearance.textSpacingOptions.${value}`)}
            </option>
          ))}
        </Select>
      </Group>

      <Group title={t('appearance.groups.controls')}>
        <Select
          label={t('appearance.controlSize')}
          description={t('appearance.controlSizeDescription')}
          value={settings.controlSize}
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
          description={t('appearance.motionDescription')}
          value={settings.motion}
          onChange={choose('motion', MOTIONS)}
        >
          {MOTIONS.map((value) => (
            <option key={value} value={value}>
              {t(`appearance.motionOptions.${value}`)}
            </option>
          ))}
        </Select>
      </Group>
    </div>
  )
}
