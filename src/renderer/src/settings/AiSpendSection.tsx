import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  NonNegativeUsdSchema,
  PositiveEurSchema,
  USD_PER_EUR_RANGE,
  UsdPerEurSchema,
  type AiSpend,
  type AiSpendSettings,
  type AiSpendSettingsPatch,
  type FxRate
} from '@shared/ai/spend'
import type { IpcError } from '@shared/ipc/errors'
import { AiPausedNotice } from '../ai/AiPausedNotice'
import { ANTHROPIC_CONSOLE_URLS } from '../ai/anthropicConsole'
import { useAiSpend } from '../ai/useAiSpend'
import { useFormatters, type Formatters } from '../i18n/format'
import { parseDecimalInput } from '../lib/decimalInput'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ExternalLink } from '../ui/ExternalLink'
import { TextField } from '../ui/Field'
import { Switch } from '../ui/Switch'

/**
 * Saldo estimado por debajo del cual se avisa (ADR 0006 D9: "menos del coste
 * de ~5 fichas"; cada ficha cuesta ≈ 0,10–0,20 USD según D5).
 */
const LOW_BALANCE_USD = 1

/** Resultado de una petición: el sobre, o `error: null` si el puente rechazó la promesa. */
type Outcome<T> = { ok: true; value: T } | { ok: false; error: IpcError | null }

async function saveSettings(patch: AiSpendSettingsPatch): Promise<Outcome<AiSpendSettings>> {
  try {
    return await window.sona.ai.setSettings(patch)
  } catch (error) {
    // El preload no lanza por errores de la operación (ADR 0008 D5).
    console.error('[ipc] ai:setSettings rechazada', error)
    return { ok: false, error: null }
  }
}

type SettingsView =
  | { status: 'loading' }
  | { status: 'ready'; settings: AiSpendSettings }
  | { status: 'error'; error: IpcError | null }

/** Ajustes del gasto (`ai.getSettings`): solo los usa esta sección. */
function useAiSpendSettings(): {
  view: SettingsView
  reload: () => void
  replace: (settings: AiSpendSettings) => void
} {
  const [view, setView] = useState<SettingsView>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    window.sona.ai.getSettings().then(
      (result) => {
        if (cancelled) return
        if (result.ok) setView({ status: 'ready', settings: result.value })
        else setView({ status: 'error', error: result.error })
      },
      (error: unknown) => {
        console.error('[ipc] ai:getSettings rechazada', error)
        if (!cancelled) setView({ status: 'error', error: null })
      }
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  const reload = useCallback(() => {
    setView({ status: 'loading' })
    setAttempt((value) => value + 1)
  }, [])
  const replace = useCallback((settings: AiSpendSettings) => {
    setView({ status: 'ready', settings })
  }, [])
  return { view, reload, replace }
}

/** Fecha del BCE (`AAAA-MM-DD`) o ISO: a mediodía UTC, para que no cambie de día por la zona. */
function formatRateDate(date: string, fmt: Formatters): string {
  return fmt.dateNumeric(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00Z` : date)
}

/** Valor de un número para el campo de texto: sin separador de miles. */
function inputValue(value: number | null, fmt: Formatters): string {
  return value === null ? '' : fmt.number(value, { useGrouping: false, maximumFractionDigits: 4 })
}

/** Tipo de cambio como "1,0801 USD". */
function formatRate(usdPerEur: number, fmt: Formatters): string {
  return fmt.number(usdPerEur, {
    style: 'currency',
    currency: 'USD',
    currencyDisplay: 'code',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  })
}

/**
 * Ajustes › IA, control del gasto (P7; H-073, SONA-31; ADR 0006 D2, D7, D8 y D9):
 *
 * - CA1: gasto estimado del mes en euros, con el tipo de cambio, su fuente y
 *   su fecha. Se actualiza solo (`ai.spendChanged`).
 * - CA2: límite mensual opcional en euros (vacío = sin límite).
 * - CA3: interruptor de los avisos antes de una acción cara.
 * - CA4: con el límite alcanzado, aviso "IA en pausa" (`AiPausedNotice`).
 * - CA5: recordatorio de que la cuenta de Anthropic es individual y de recarga
 *   manual, con enlace a la consola.
 * - D9 y D8: saldo cargado opcional (y saldo estimado) y tipo de cambio manual.
 */
export function AiSpendSection(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const headingId = useId()
  const errorMessage = useErrorMessage()
  const { view: spendView, spend, pauseReason, reload: reloadSpend } = useAiSpend()
  const { view: settingsView, reload: reloadSettings, replace } = useAiSpendSettings()

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="text-xl">
        {t('ai.spend.title')}
      </h2>
      <p>{t('ai.spend.intro')}</p>
      <p>{t('ai.spend.account')}</p>
      <ExternalLink href={ANTHROPIC_CONSOLE_URLS.billing} className="self-start">
        {t('ai.spend.consoleLink')}
      </ExternalLink>

      <AiPausedNotice reason={pauseReason} showSettingsLink={false} />

      <Card className="flex flex-col gap-4">
        {spendView.status === 'loading' && <p>{t('loading', { ns: 'common' })}</p>}
        {spendView.status === 'error' && (
          <Alert
            tone="danger"
            title={t('ai.spend.loadError')}
            action={<Button onClick={reloadSpend}>{t('ai.spend.retry')}</Button>}
          >
            {errorMessage(spendView.error).text}
          </Alert>
        )}
        {spend && <SpendSummary spend={spend} />}
      </Card>

      {settingsView.status === 'loading' && <p>{t('loading', { ns: 'common' })}</p>}
      {settingsView.status === 'error' && (
        <Alert
          tone="danger"
          title={t('ai.spend.settingsError')}
          action={<Button onClick={reloadSettings}>{t('ai.spend.retry')}</Button>}
        >
          {errorMessage(settingsView.error).text}
        </Alert>
      )}
      {settingsView.status === 'ready' && (
        <SpendSettingsForms settings={settingsView.settings} spend={spend} onSaved={replace} />
      )}
    </section>
  )
}

function fxSourceText(fx: FxRate, t: TFunction<'settings'>, fmt: Formatters): string {
  switch (fx.source) {
    case 'ECB':
      return fx.date
        ? t('ai.spend.fxSource.ECB', { date: formatRateDate(fx.date, fmt) })
        : t('ai.spend.fxSource.ECBNoDate')
    case 'manual':
      return fx.date
        ? t('ai.spend.fxSource.manual', { date: formatRateDate(fx.date, fmt) })
        : t('ai.spend.fxSource.manualNoDate')
    case 'default':
      return t('ai.spend.fxSource.default')
  }
}

/** Gasto del mes, límite, saldo estimado y tipo de cambio (CA1, D8, D9). */
function SpendSummary({ spend }: { spend: AiSpend }): React.JSX.Element {
  const { t } = useTranslation('settings')
  const fmt = useFormatters()
  const approx = (eur: number): string => t('ai.spend.approx', { amount: fmt.eur(eur) })
  const lowBalance =
    spend.estimatedBalanceUsd !== null && spend.estimatedBalanceUsd < LOW_BALANCE_USD

  return (
    <>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
        <dt>{t('ai.spend.month')}</dt>
        <dd className="font-strong break-words">{approx(spend.monthEur)}</dd>
        <dt>{t('ai.spend.limit')}</dt>
        <dd className="break-words">
          {spend.limitEur === null ? t('ai.spend.noLimit') : fmt.eur(spend.limitEur)}
        </dd>
        {spend.estimatedBalanceEur !== null && (
          <>
            <dt>{t('ai.spend.balance')}</dt>
            <dd className="break-words">{approx(spend.estimatedBalanceEur)}</dd>
          </>
        )}
        <dt>{t('ai.spend.fx')}</dt>
        <dd className="break-words">
          {t('ai.spend.fxValue', {
            rate: formatRate(spend.fx.usdPerEur, fmt),
            source: fxSourceText(spend.fx, t, fmt)
          })}
        </dd>
      </dl>
      {lowBalance && <Alert tone="warning">{t('ai.spend.lowBalance')}</Alert>}
    </>
  )
}

/** Resultado de validar un campo: el valor (`null` = vacío) o el texto del error. */
type Validation = { ok: true; value: number | null } | { ok: false; error: string }

/** Formularios de los ajustes (CA2, CA3, D8 y D9). */
function SpendSettingsForms({
  settings,
  spend,
  onSaved
}: {
  settings: AiSpendSettings
  /** Gasto (para el umbral en euros, calculado en main), o `null` si no se conoce. */
  spend: AiSpend | null
  onSaved: (settings: AiSpendSettings) => void
}): React.JSX.Element {
  const { t } = useTranslation('settings')
  const fmt = useFormatters()
  const errorMessage = useErrorMessage()
  const [warnError, setWarnError] = useState<IpcError | null | undefined>(undefined)
  const [warnSaving, setWarnSaving] = useState(false)

  function validateLimit(text: string): Validation {
    if (text.trim() === '') return { ok: true, value: null }
    const value = parseDecimalInput(text)
    if (value === null) return { ok: false, error: t('ai.spend.limitField.errors.invalid') }
    if (value <= 0) return { ok: false, error: t('ai.spend.limitField.errors.notPositive') }
    if (!PositiveEurSchema.safeParse(value).success) {
      return { ok: false, error: t('ai.spend.limitField.errors.tooLarge') }
    }
    return { ok: true, value }
  }

  function validateCredit(text: string): Validation {
    if (text.trim() === '') return { ok: true, value: null }
    const value = parseDecimalInput(text)
    if (value === null) return { ok: false, error: t('ai.spend.creditField.errors.invalid') }
    if (!NonNegativeUsdSchema.safeParse(value).success) {
      return { ok: false, error: t('ai.spend.creditField.errors.tooLarge') }
    }
    return { ok: true, value }
  }

  function validateRate(text: string): Validation {
    if (text.trim() === '') return { ok: true, value: null }
    const value = parseDecimalInput(text)
    if (value === null) return { ok: false, error: t('ai.spend.fxField.errors.invalid') }
    if (!UsdPerEurSchema.safeParse(value).success) {
      return {
        ok: false,
        error: t('ai.spend.fxField.errors.outOfRange', {
          min: fmt.number(USD_PER_EUR_RANGE.min),
          max: fmt.number(USD_PER_EUR_RANGE.max)
        })
      }
    }
    return { ok: true, value }
  }

  async function saveWarn(checked: boolean): Promise<void> {
    setWarnSaving(true)
    setWarnError(undefined)
    const saved = await saveSettings({ warnExpensive: checked })
    setWarnSaving(false)
    if (saved.ok) onSaved(saved.value)
    else setWarnError(saved.error)
  }

  return (
    <div className="flex flex-col gap-6">
      <AmountForm
        label={t('ai.spend.limitField.label')}
        description={t('ai.spend.limitField.description')}
        saveLabel={t('ai.spend.limitField.save')}
        initial={settings.monthlyLimitEur}
        validate={validateLimit}
        save={(value) => saveSettings({ monthlyLimitEur: value })}
        savedText={(value) =>
          value === null
            ? t('ai.spend.limitField.removed')
            : t('ai.spend.limitField.saved', { amount: fmt.eur(value) })
        }
        onSaved={onSaved}
      />

      <div className="flex flex-col gap-2">
        <Switch
          label={t('ai.spend.warn.label')}
          description={
            spend
              ? t('ai.spend.warn.description', {
                  thresholdUsd: fmt.usd(spend.expensiveThresholdUsd),
                  thresholdEur: fmt.eur(spend.expensiveThresholdEur)
                })
              : t('ai.spend.warn.descriptionUsdOnly', {
                  thresholdUsd: fmt.usd(settings.expensiveThresholdUsd)
                })
          }
          checked={settings.warnExpensive}
          disabled={warnSaving}
          onCheckedChange={(checked) => void saveWarn(checked)}
        />
        {warnError !== undefined && <Alert tone="danger">{errorMessage(warnError).text}</Alert>}
      </div>

      <AmountForm
        label={t('ai.spend.creditField.label')}
        description={
          settings.creditLoadedUsd !== null && settings.creditLoadedAt !== null
            ? t('ai.spend.creditField.descriptionSince', {
                date: fmt.date(settings.creditLoadedAt)
              })
            : t('ai.spend.creditField.description')
        }
        saveLabel={t('ai.spend.creditField.save')}
        initial={settings.creditLoadedUsd}
        validate={validateCredit}
        save={(value) => saveSettings({ creditLoadedUsd: value })}
        savedText={(value) =>
          value === null
            ? t('ai.spend.creditField.removed')
            : t('ai.spend.creditField.saved', { amount: fmt.usd(value) })
        }
        onSaved={onSaved}
      />

      <AmountForm
        label={t('ai.spend.fxField.label')}
        description={t('ai.spend.fxField.description')}
        saveLabel={t('ai.spend.fxField.save')}
        initial={settings.manualUsdPerEur}
        validate={validateRate}
        save={(value) => saveSettings({ manualUsdPerEur: value })}
        savedText={(value) =>
          value === null
            ? t('ai.spend.fxField.removed')
            : t('ai.spend.fxField.saved', { rate: formatRate(value, fmt) })
        }
        onSaved={onSaved}
      />
    </div>
  )
}

interface AmountFormProps {
  label: string
  description: string
  saveLabel: string
  /** Valor guardado (`null` = vacío). */
  initial: number | null
  validate: (text: string) => Validation
  save: (value: number | null) => Promise<Outcome<AiSpendSettings>>
  /** Texto del aviso tras guardar ("Límite guardado: 5,00 € al mes."). */
  savedText: (value: number | null) => string
  onSaved: (settings: AiSpendSettings) => void
}

type AmountFeedback = { kind: 'saved'; text: string } | { kind: 'error'; error: IpcError | null }

/**
 * Campo de una cantidad opcional con su botón de guardar. Vacío = sin valor
 * (`null`). El error de validación va en el campo (WCAG 3.3.1) y el foco
 * vuelve a él; el resultado de guardar se anuncia debajo.
 */
function AmountForm({
  label,
  description,
  saveLabel,
  initial,
  validate,
  save,
  savedText,
  onSaved
}: AmountFormProps): React.JSX.Element {
  const fmt = useFormatters()
  const errorMessage = useErrorMessage()
  const [text, setText] = useState(() => inputValue(initial, fmt))
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<AmountFeedback | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    const result = validate(text)
    if (!result.ok) {
      setFieldError(result.error)
      setFeedback(null)
      inputRef.current?.focus()
      return
    }
    setFieldError(null)
    setFeedback(null)
    setBusy(true)
    try {
      const saved = await save(result.value)
      if (!saved.ok) {
        setFeedback({ kind: 'error', error: saved.error })
        return
      }
      onSaved(saved.value)
      setText(inputValue(result.value, fmt))
      setFeedback({ kind: 'saved', text: savedText(result.value) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-2">
      <TextField
        ref={inputRef}
        label={label}
        description={description}
        error={fieldError ?? undefined}
        value={text}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        className="max-w-xs"
        onChange={(event) => {
          setText(event.target.value)
          setFieldError(null)
        }}
      />
      <div>
        <Button type="submit" loading={busy}>
          {saveLabel}
        </Button>
      </div>
      {feedback?.kind === 'saved' && <Alert tone="success">{feedback.text}</Alert>}
      {feedback?.kind === 'error' && (
        <Alert tone="danger">{errorMessage(feedback.error).text}</Alert>
      )}
    </form>
  )
}
