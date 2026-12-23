import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { AI_API_KEY_MAX_LENGTH, type AiKeyStatus } from '@shared/ai/apiKey'
import type { IpcError, IpcErrorCode } from '@shared/ipc/errors'
import type { IpcResult } from '@shared/ipc/result'
import { ANTHROPIC_CONSOLE_URLS } from '../ai/anthropicConsole'
import { useAiKeyStatus } from '../ai/useAiKeyStatus'
import { useErrorMessage } from '../lib/errorMessages'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { ConfirmDialog } from '../ui/Dialog'
import { ExternalLink } from '../ui/ExternalLink'
import { TextField } from '../ui/Field'
import { Trash2 } from '../ui/icons'
import { AiSpendSection } from './AiSpendSection'

/** Resultado de una petición: el sobre, o `error: null` si el puente rechazó la promesa. */
type Outcome<T> = { ok: true; value: T } | { ok: false; error: IpcError | null }

async function request<T>(channel: string, call: () => Promise<IpcResult<T>>): Promise<Outcome<T>> {
  try {
    return await call()
  } catch (error) {
    // El preload no lanza por errores de la operación (ADR 0008 D5).
    console.error(`[ipc] ${channel} rechazada`, error)
    return { ok: false, error: null }
  }
}

/** Fallos pasajeros al probar: la clave puede ser buena, así que se ofrece guardarla sin probar. */
const TRANSIENT_CODES: ReadonlySet<IpcErrorCode> = new Set<IpcErrorCode>([
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED'
])

/**
 * Lo que se acaba de hacer. `origin` dice dónde se muestra: junto al estado
 * (probar o borrar la clave vigente) o debajo del formulario (clave nueva).
 */
type Feedback =
  | { kind: 'works'; origin: 'current' | 'form' }
  | { kind: 'savedUntested'; origin: 'form' }
  | { kind: 'deleted'; origin: 'current'; environment: boolean }
  | {
      kind: 'error'
      origin: 'current' | 'form'
      error: IpcError | null
      /** La prueba de la clave nueva falló por la red: se ofrece "Guardar sin probar". */
      offerSaveUntested: boolean
    }

type FieldError = 'empty' | 'tooLong' | 'invalid'

type Busy = 'testAndSave' | 'saveUntested' | 'testCurrent' | null

function validateKey(value: string): FieldError | null {
  const trimmed = value.trim()
  if (trimmed === '') return 'empty'
  if (trimmed.length > AI_API_KEY_MAX_LENGTH) return 'tooLong'
  return null
}

/**
 * Ajustes › IA, clave de la API de Claude (P7, H-070, SONA-29).
 *
 * - CA1: "Probar y guardar" prueba la clave escrita **sin guardarla**
 *   (`ai.testKey({ apiKey })`) y solo si funciona la guarda (`ai.setKey`) y
 *   dice "Funciona.". Una clave no válida se marca en el propio campo; sin
 *   saldo se explica con un enlace a la consola; si falla la red se ofrece
 *   "Reintentar" o "Guardar sin probar". Con una clave ya configurada,
 *   "Probar la clave" prueba la vigente (`ai.testKey({})`).
 * - CA2: `main` nunca devuelve la clave. El campo es de tipo contraseña, sin
 *   autocompletado ni corrector, y se vacía al guardar; después solo se ve el
 *   estado ("Configurada").
 * - "Borrar la clave" pide confirmación. En desarrollo puede seguir valiendo la
 *   de `SONA_ANTHROPIC_API_KEY` (`source: 'environment'`).
 *
 * Debajo, el control del gasto (H-073, SONA-31): `AiSpendSection`.
 */
export function AiSettings(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-8">
      <ApiKeySection />
      <AiSpendSection />
    </div>
  )
}

function ApiKeySection(): React.JSX.Element {
  const { t } = useTranslation('settings')
  const { t: tCommon } = useTranslation()
  const errorMessage = useErrorMessage()
  const { view, configured, reload, replace } = useAiKeyStatus()
  const headingId = useId()

  const [apiKey, setApiKey] = useState('')
  const [fieldError, setFieldError] = useState<FieldError | null>(null)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [busy, setBusy] = useState<Busy>(null)

  const inputRef = useRef<HTMLInputElement>(null)
  const submitRef = useRef<HTMLButtonElement>(null)
  const testCurrentRef = useRef<HTMLButtonElement>(null)
  const focusFieldAfterRender = useRef(false)

  // Tras borrar la clave desaparece el botón "Borrar la clave" (y quizá
  // "Probar la clave"): el foco va al campo para no perderse.
  // Se hace tras pintar el nuevo estado (sin el botón).
  useEffect(() => {
    if (!focusFieldAfterRender.current) return
    focusFieldAfterRender.current = false
    inputRef.current?.focus()
  })

  const keyStatus: AiKeyStatus | null = view.status === 'ready' ? view.keyStatus : null

  async function testAndSave(value: string): Promise<void> {
    setBusy('testAndSave')
    setFeedback(null)
    try {
      const tested = await request('ai:testKey', () => window.sona.ai.testKey({ apiKey: value }))
      if (!tested.ok) {
        if (tested.error?.code === 'INVALID_API_KEY') {
          // Es un problema del valor del campo: el error va en el campo (WCAG 3.3.1).
          setFieldError('invalid')
          inputRef.current?.focus()
        } else {
          setFeedback({
            kind: 'error',
            origin: 'form',
            error: tested.error,
            offerSaveUntested: tested.error !== null && TRANSIENT_CODES.has(tested.error.code)
          })
        }
        return
      }
      await save(value, 'works')
    } finally {
      setBusy(null)
    }
  }

  async function save(value: string, kind: 'works' | 'savedUntested'): Promise<void> {
    const saved = await request('ai:setKey', () => window.sona.ai.setKey({ apiKey: value }))
    if (!saved.ok) {
      setFeedback({ kind: 'error', origin: 'form', error: saved.error, offerSaveUntested: false })
      return
    }
    replace(saved.value)
    setApiKey('')
    setFieldError(null)
    setFeedback({ kind, origin: 'form' })
  }

  async function saveUntested(): Promise<void> {
    // El aviso que contiene el botón va a desaparecer: el foco pasa al botón del formulario.
    submitRef.current?.focus()
    const error = validateKey(apiKey)
    if (error) {
      setFieldError(error)
      setFeedback(null)
      inputRef.current?.focus()
      return
    }
    setBusy('saveUntested')
    setFeedback(null)
    try {
      await save(apiKey, 'savedUntested')
    } finally {
      setBusy(null)
    }
  }

  async function testCurrent(): Promise<void> {
    setBusy('testCurrent')
    setFeedback(null)
    try {
      const tested = await request('ai:testKey', () => window.sona.ai.testKey({}))
      setFeedback(
        tested.ok
          ? { kind: 'works', origin: 'current' }
          : { kind: 'error', origin: 'current', error: tested.error, offerSaveUntested: false }
      )
    } finally {
      setBusy(null)
    }
  }

  async function deleteKey(): Promise<void> {
    setFeedback(null)
    const deleted = await request('ai:deleteKey', () => window.sona.ai.deleteKey())
    if (!deleted.ok) {
      setFeedback({
        kind: 'error',
        origin: 'current',
        error: deleted.error,
        offerSaveUntested: false
      })
      return
    }
    replace(deleted.value)
    setFeedback({
      kind: 'deleted',
      origin: 'current',
      environment: deleted.value.source === 'environment'
    })
    focusFieldAfterRender.current = true
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (busy) return
    const error = validateKey(apiKey)
    setFieldError(error)
    if (error) {
      setFeedback(null)
      inputRef.current?.focus()
      return
    }
    void testAndSave(apiKey)
  }

  function retry(origin: 'current' | 'form'): void {
    if (busy) return
    if (origin === 'current') {
      testCurrentRef.current?.focus()
      void testCurrent()
    } else {
      // El aviso que contiene el botón va a desaparecer: el foco pasa al botón
      // del formulario, y se reintenta como al enviarlo (vuelve a validar).
      submitRef.current?.focus()
      submitRef.current?.form?.requestSubmit()
    }
  }

  function renderFeedback(origin: 'current' | 'form'): React.ReactNode {
    if (!feedback || feedback.origin !== origin) return null
    switch (feedback.kind) {
      case 'works':
        return (
          <Alert tone="success">
            {t(origin === 'form' ? 'ai.key.result.saved' : 'ai.key.result.tested')}
          </Alert>
        )
      case 'savedUntested':
        return <Alert tone="info">{t('ai.key.result.savedUntested')}</Alert>
      case 'deleted':
        return (
          <Alert tone="info">
            {t(feedback.environment ? 'ai.key.result.deletedEnvironment' : 'ai.key.result.deleted')}
          </Alert>
        )
      case 'error': {
        const message = errorMessage(feedback.error)
        const actions: React.ReactNode[] = []
        if (message.action?.kind === 'retry') {
          actions.push(
            <Button key="retry" onClick={() => retry(origin)}>
              {message.action.label}
            </Button>
          )
        }
        if (feedback.offerSaveUntested) {
          actions.push(
            <Button
              key="saveUntested"
              loading={busy === 'saveUntested'}
              onClick={() => void saveUntested()}
            >
              {t('ai.key.saveWithoutTesting')}
            </Button>
          )
        }
        if (message.action?.kind === 'openAnthropicConsole') {
          actions.push(
            <ExternalLink key="console" href={ANTHROPIC_CONSOLE_URLS.billing}>
              {message.action.label}
            </ExternalLink>
          )
        }
        // "Ir a Ajustes" no se ofrece: ya se está en Ajustes › IA.
        return (
          <Alert
            tone="danger"
            action={
              actions.length > 0 ? (
                <div className="flex flex-wrap items-center gap-control-gap">{actions}</div>
              ) : undefined
            }
          >
            {message.text}
          </Alert>
        )
      }
    }
  }

  function renderStatus(): React.ReactNode {
    switch (view.status) {
      case 'loading':
        return tCommon('loading')
      case 'error':
        return t('ai.key.statusError')
      case 'ready':
        return t(`ai.key.status.${view.keyStatus.source ?? 'none'}`)
    }
  }

  const fieldErrorText =
    fieldError === 'invalid'
      ? t('ai.key.errors.invalid')
      : fieldError === 'tooLong'
        ? t('ai.key.errors.tooLong')
        : fieldError === 'empty'
          ? t('ai.key.errors.empty')
          : undefined

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-4">
      <h2 id={headingId} className="text-xl">
        {t('ai.key.title')}
      </h2>
      <p>{t('ai.key.intro')}</p>
      <ExternalLink href={ANTHROPIC_CONSOLE_URLS.apiKeys} className="self-start">
        {t('ai.key.consoleLink')}
      </ExternalLink>

      <Card className="flex flex-col gap-4">
        <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt>{t('ai.key.statusLabel')}</dt>
          <dd className="break-words">{renderStatus()}</dd>
        </dl>
        {view.status === 'error' && (
          <Alert tone="danger" action={<Button onClick={reload}>{t('ai.key.retryStatus')}</Button>}>
            {errorMessage(view.error).text}
          </Alert>
        )}
        {configured === true && (
          <div className="flex flex-wrap gap-control-gap">
            <Button
              ref={testCurrentRef}
              loading={busy === 'testCurrent'}
              onClick={() => {
                if (!busy) void testCurrent()
              }}
            >
              {t('ai.key.test')}
            </Button>
            {keyStatus?.source === 'stored' && (
              <ConfirmDialog
                triggerLabel={t('ai.key.delete.trigger')}
                triggerVariant="quiet-danger"
                triggerIcon={Trash2}
                title={t('ai.key.delete.title')}
                description={t('ai.key.delete.description')}
                confirmLabel={t('ai.key.delete.confirm')}
                onConfirm={deleteKey}
              />
            )}
          </div>
        )}
        {renderFeedback('current')}
      </Card>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <TextField
          ref={inputRef}
          type="password"
          label={t(configured === true ? 'ai.key.replaceLabel' : 'ai.key.fieldLabel')}
          description={t(
            configured === true ? 'ai.key.replaceDescription' : 'ai.key.fieldDescription'
          )}
          error={fieldErrorText}
          value={apiKey}
          onChange={(event) => {
            setApiKey(event.target.value)
            setFieldError(null)
          }}
          autoComplete="off"
          spellCheck={false}
          autoCapitalize="off"
        />
        <div>
          <Button ref={submitRef} type="submit" variant="primary" loading={busy === 'testAndSave'}>
            {t('ai.key.testAndSave')}
          </Button>
        </div>
        {renderFeedback('form')}
      </form>
    </section>
  )
}
