/**
 * Montaje de la IA de la app (ADR 0006): tipo de cambio, servicio del gasto y
 * pasarela, sobre la BD, los ajustes y el almacén de secretos. Lo llamará
 * `src/main/index.ts` cuando haya canales que lo usen (SONA-31 y las funciones
 * de IA); hasta entonces no se crea nada al arrancar.
 */
import type { Locale } from '@shared/i18n/locales'
import type { SonaDatabase } from '../db/client'
import { createAiUsageRepository } from '../db/repositories/aiUsage'
import type { SecretStore } from '../secrets/store'
import type { SettingsStore } from '../settings/store'
import { createSqliteApiCache } from '../sources/cache'
import { buildUserAgent } from '../sources/http'
import { createFxService, type FxService } from './fx'
import { createAiGateway, type AiGateway } from './gateway'
import { createSpendService, type SpendService } from './spend'

export interface AppAiDeps {
  db: SonaDatabase
  store: SettingsStore
  secrets: Pick<SecretStore, 'getSecret'>
  getLocale: () => Locale
  appVersion: string
}

export interface AppAi {
  gateway: AiGateway
  spend: SpendService
  fx: FxService
}

export function createAppAi(deps: AppAiDeps): AppAi {
  const repository = createAiUsageRepository(deps.db)
  const fx = createFxService({
    store: deps.store,
    cache: createSqliteApiCache(deps.db),
    fetch: (input, init) => fetch(input, init),
    userAgent: buildUserAgent(deps.appVersion)
  })
  const spend = createSpendService({
    repository,
    store: deps.store,
    fx,
    getLocale: deps.getLocale
  })
  const gateway = createAiGateway({
    secrets: deps.secrets,
    repository,
    spend,
    fx,
    getLocale: deps.getLocale
  })
  return { gateway, spend, fx }
}
