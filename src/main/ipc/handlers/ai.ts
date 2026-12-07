import type { AiKeyStatus } from '@shared/ai/apiKey'
import type { AnthropicErrorCode } from '../../ai/errors'
import type { AnthropicKeyTester } from '../../ai/keyTester'
import { isSecretStoreError, type SecretStore } from '../../secrets/store'
import type { IpcHandlers } from '../dispatch'
import { AppError } from '../errors'

/** El único secreto que tocan estos canales: la clave de Claude. */
const SECRET = 'anthropicApiKey'

export interface AiHandlersDeps {
  /** Almacén cifrado (`createAppSecretStore`, ADR 0001 D6). */
  secrets: Pick<SecretStore, 'getSecret' | 'setSecret' | 'deleteSecret' | 'getSecretSource'>
  /** Prueba una clave contra la API (`createAnthropicKeyTester`). */
  testKey: AnthropicKeyTester
}

/**
 * Mensajes técnicos de los fallos de la prueba (log y DevTools; la interfaz usa
 * el código). Nunca incluyen la clave.
 */
const TEST_FAILURE_MESSAGES: Record<AnthropicErrorCode, string> = {
  INVALID_API_KEY: 'Anthropic rechaza la clave',
  CREDIT_EXHAUSTED: 'La cuenta de Anthropic no tiene saldo',
  NETWORK_ERROR: 'No se ha podido conectar con Anthropic',
  SERVICE_UNAVAILABLE: 'Anthropic no está disponible o ha respondido algo inesperado',
  RATE_LIMITED: 'Anthropic limita las peticiones'
}

/**
 * Convierte los errores del almacén de secretos en errores del contrato. Los
 * mensajes son fijos: nunca llevan la clave ni el error original.
 */
function toAppError(error: unknown): unknown {
  if (!isSecretStoreError(error)) return error
  switch (error.code) {
    case 'ENCRYPTION_UNAVAILABLE':
      return new AppError('ENCRYPTION_UNAVAILABLE', 'El cifrado del sistema no está disponible')
    case 'DECRYPTION_FAILED':
      // La clave guardada no se puede usar (otro usuario de Windows, BD copiada,
      // valor dañado): para la usuaria, hay que volver a introducirla.
      return new AppError('INVALID_API_KEY', 'No se puede descifrar la clave guardada')
    case 'INVALID_SECRET':
      // No debería llegar aquí: el contrato ya valida la entrada.
      return new AppError('INVALID_INPUT', 'Clave no válida', {
        issues: [{ path: 'apiKey', code: 'invalid_secret' }]
      })
  }
}

/**
 * Handlers del dominio `ai` para la clave de Claude (SONA-29, H-070). La
 * entrada ya llega validada por `dispatch`.
 *
 * **Ninguno devuelve la clave**, ni completa ni enmascarada (CA2): solo el
 * estado o `null`.
 */
export function createAiHandlers(
  deps: AiHandlersDeps
): Pick<IpcHandlers, 'ai:getKeyStatus' | 'ai:setKey' | 'ai:deleteKey' | 'ai:testKey'> {
  const { secrets } = deps

  const getStatus = async (): Promise<AiKeyStatus> => {
    const source = await secrets.getSecretSource(SECRET)
    // Imposible: el almacén solo incluye en el build la de GetSongBPM (ADR 0016 D2).
    if (source === 'bundled') {
      throw new Error('La clave de Claude no puede venir incluida en el build')
    }
    return { configured: source !== null, source }
  }

  /** La clave vigente (guardada o, en desarrollo, la del entorno), o `undefined`. */
  const readCurrentKey = async (): Promise<string | undefined> => {
    try {
      return await secrets.getSecret(SECRET)
    } catch (error) {
      throw toAppError(error)
    }
  }

  return {
    'ai:getKeyStatus': () => getStatus(),

    'ai:setKey': async ({ apiKey }) => {
      try {
        await secrets.setSecret(SECRET, apiKey)
      } catch (error) {
        throw toAppError(error)
      }
      return getStatus()
    },

    'ai:deleteKey': async () => {
      await secrets.deleteSecret(SECRET)
      return getStatus()
    },

    'ai:testKey': async ({ apiKey }) => {
      // Con `apiKey`, se prueba esa sin guardarla; sin ella, la vigente.
      const key = apiKey === undefined ? await readCurrentKey() : apiKey.trim()
      // Sin clave no se llama a la red.
      if (!key) throw new AppError('NO_API_KEY', 'No hay clave de la API de Claude')
      const result = await deps.testKey(key)
      if (!result.ok) throw new AppError(result.code, TEST_FAILURE_MESSAGES[result.code])
      return null
    }
  }
}
