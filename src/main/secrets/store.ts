/**
 * Almacén de secretos cifrados (ADR 0001 D6): las claves de API de GetSongBPM
 * (SONA-34) y de Claude (ADR 0006).
 *
 * - Cifra con la API **asíncrona** de `safeStorage` (`isAsyncEncryptionAvailable`,
 *   `encryptStringAsync`, `decryptStringAsync`; la síncrona está deprecada en
 *   Electron 45 y desaparece en la 46). En Windows usa DPAPI: el texto cifrado
 *   solo lo descifra el mismo usuario de Windows.
 * - Guarda el texto cifrado en la tabla `settings` (clave `secrets.<nombre>`,
 *   valor `v1:<base64>`), a través de un `SettingsStore`. Nunca en claro.
 * - Si el cifrado no está disponible, lanza `SecretStoreError`
 *   (`ENCRYPTION_UNAVAILABLE`) y no guarda nada.
 * - Orden de prioridad (ADR 0016 D3): 1) el secreto guardado; 2) solo en
 *   desarrollo (`!app.isPackaged`), las variables de entorno
 *   `SONA_GETSONGBPM_API_KEY` / `SONA_ANTHROPIC_API_KEY`; 3) la clave incluida en
 *   el build (`bundled`), que solo existe para GetSongBPM (`secrets/bundled.ts`).
 *   La de Claude nunca se incluye en el build (ADR 0006).
 *
 * Los secretos no salen del proceso principal: este módulo no se expone por IPC
 * tal cual, nunca registra los valores en el log y los mensajes de error no los
 * incluyen. Los métodos que usan `safeStorage` solo funcionan tras `app.whenReady()`.
 */
import type { SettingsStore } from '../settings/store'

export const SECRET_NAMES = ['getSongBpmApiKey', 'anthropicApiKey'] as const
export type SecretName = (typeof SECRET_NAMES)[number]

/** Variable de entorno de cada secreto (solo se lee sin empaquetar). */
export const SECRET_ENV_VARS = {
  getSongBpmApiKey: 'SONA_GETSONGBPM_API_KEY',
  anthropicApiKey: 'SONA_ANTHROPIC_API_KEY'
} as const satisfies Record<SecretName, string>

/** Clave de `settings` donde se guarda el texto cifrado. */
export function secretSettingsKey(name: SecretName): string {
  return `secrets.${name}`
}

/** Prefijo de formato del valor guardado (por si cambia el cifrado en el futuro). */
const FORMAT_PREFIX = 'v1:'
/** Las claves de API son cortas; esto solo frena valores absurdos. */
export const MAX_SECRET_LENGTH = 1024

export type SecretStoreErrorCode =
  /** `safeStorage` no puede cifrar ni descifrar (p. ej. antes de `ready`). */
  | 'ENCRYPTION_UNAVAILABLE'
  /** Hay un valor guardado pero no se puede descifrar (otro usuario, BD copiada, valor dañado). */
  | 'DECRYPTION_FAILED'
  /** El valor que se quiere guardar está vacío, es demasiado largo o tiene caracteres de control. */
  | 'INVALID_SECRET'

/** Error tipado del almacén. El mensaje nunca incluye el valor del secreto. */
export class SecretStoreError extends Error {
  readonly code: SecretStoreErrorCode
  readonly secretName: SecretName

  constructor(code: SecretStoreErrorCode, secretName: SecretName, message: string) {
    super(message)
    this.name = 'SecretStoreError'
    this.code = code
    this.secretName = secretName
  }
}

export function isSecretStoreError(error: unknown): error is SecretStoreError {
  return error instanceof SecretStoreError
}

/** Lo que se usa de `safeStorage` (para inyectar un doble en los tests). */
export interface AsyncSafeStorage {
  isAsyncEncryptionAvailable(): Promise<boolean>
  encryptStringAsync(plainText: string): Promise<Buffer>
  decryptStringAsync(encrypted: Buffer): Promise<{ shouldReEncrypt: boolean; result: string }>
}

/** Registro mínimo (por defecto, `console`). Nunca recibe el valor de un secreto. */
export interface SecretStoreLogger {
  warn: (message: string) => void
}

export interface SecretStoreDeps {
  /** Normalmente el `SwitchableSettingsStore` de `index.ts` (tabla `settings`). */
  store: SettingsStore
  safeStorage: AsyncSafeStorage
  /** `app.isPackaged`. Si es `true`, nunca se leen variables de entorno. */
  isPackaged: boolean
  /** `process.env`. Solo se consulta sin empaquetar. */
  env?: Readonly<Record<string, string | undefined>>
  /**
   * Claves incluidas en el build (ADR 0016), la última opción. Normalmente
   * `{ getSongBpmApiKey: BUNDLED_GETSONGBPM_API_KEY }`. El tipo no admite la
   * clave de Claude a propósito.
   */
  bundled?: BundledSecrets
  logger?: SecretStoreLogger
}

/** Secretos que pueden ir incluidos en el build: solo el de GetSongBPM (ADR 0016 D2). */
export interface BundledSecrets {
  readonly getSongBpmApiKey?: string | undefined
}

/** De dónde sale el secreto que se usaría ahora mismo. */
export type SecretSource = 'stored' | 'environment' | 'bundled'

export interface SecretStore {
  /**
   * El secreto en claro, o `undefined` si no hay. Solo para uso dentro de `main`
   * (clientes de APIs); nunca se devuelve al renderer.
   * @throws SecretStoreError `ENCRYPTION_UNAVAILABLE` o `DECRYPTION_FAILED`.
   */
  getSecret(name: SecretName): Promise<string | undefined>
  /**
   * Cifra y guarda el secreto (quita espacios al principio y al final).
   * @throws SecretStoreError `INVALID_SECRET` o `ENCRYPTION_UNAVAILABLE` (no se guarda nada).
   */
  setSecret(name: SecretName, value: string): Promise<void>
  /**
   * Borra solo el secreto guardado: la variable de entorno de desarrollo y la
   * clave incluida en el build, si las hay, siguen valiendo.
   */
  deleteSecret(name: SecretName): Promise<void>
  /** Si hay secreto (guardado, en el entorno en desarrollo o incluido en el build). No descifra. */
  hasSecret(name: SecretName): Promise<boolean>
  /** Origen del secreto vigente, o `null` si no hay. Útil para Ajustes. No descifra. */
  getSecretSource(name: SecretName): Promise<SecretSource | null>
}

export function isSecretName(value: unknown): value is SecretName {
  return typeof value === 'string' && (SECRET_NAMES as readonly string[]).includes(value)
}

/** Caracteres de control (C0, DEL y C1), saltos de línea y tabuladores incluidos. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/

export function createSecretStore(deps: SecretStoreDeps): SecretStore {
  const { store, safeStorage, isPackaged } = deps
  const env = deps.env ?? {}
  const logger: SecretStoreLogger = deps.logger ?? console

  const readStored = (name: SecretName): string | undefined => store.get(secretSettingsKey(name))

  const readEnvironment = (name: SecretName): string | undefined => {
    if (isPackaged) return undefined
    const value = env[SECRET_ENV_VARS[name]]?.trim()
    return value ? value : undefined
  }

  const readBundled = (name: SecretName): string | undefined => {
    if (name !== 'getSongBpmApiKey') return undefined
    const value = deps.bundled?.getSongBpmApiKey?.trim()
    return value ? value : undefined
  }

  /** Lo que no está guardado: entorno de desarrollo y, si no, la clave incluida. */
  const readFallback = (name: SecretName): string | undefined =>
    readEnvironment(name) ?? readBundled(name)

  const ensureEncryption = async (name: SecretName): Promise<void> => {
    const available = await safeStorage.isAsyncEncryptionAvailable().catch(() => false)
    if (!available) {
      throw new SecretStoreError(
        'ENCRYPTION_UNAVAILABLE',
        name,
        `El cifrado del sistema no está disponible para el secreto ${name}`
      )
    }
  }

  const encrypt = async (name: SecretName, plainText: string): Promise<string> => {
    await ensureEncryption(name)
    let encrypted: Buffer
    try {
      encrypted = await safeStorage.encryptStringAsync(plainText)
    } catch {
      // Sin `cause`: no hay garantía de que el error original no arrastre datos.
      throw new SecretStoreError(
        'ENCRYPTION_UNAVAILABLE',
        name,
        `No se ha podido cifrar el secreto ${name}`
      )
    }
    return FORMAT_PREFIX + encrypted.toString('base64')
  }

  const decrypt = async (
    name: SecretName,
    stored: string
  ): Promise<{ value: string; shouldReEncrypt: boolean }> => {
    if (!stored.startsWith(FORMAT_PREFIX)) {
      throw new SecretStoreError(
        'DECRYPTION_FAILED',
        name,
        `El secreto ${name} guardado no tiene un formato conocido`
      )
    }
    await ensureEncryption(name)
    try {
      const encrypted = Buffer.from(stored.slice(FORMAT_PREFIX.length), 'base64')
      const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(encrypted)
      return { value: result, shouldReEncrypt }
    } catch {
      throw new SecretStoreError(
        'DECRYPTION_FAILED',
        name,
        `No se ha podido descifrar el secreto ${name}`
      )
    }
  }

  const getSecretSource = (name: SecretName): Promise<SecretSource | null> => {
    if (readStored(name) !== undefined) return Promise.resolve('stored')
    if (readEnvironment(name) !== undefined) return Promise.resolve('environment')
    if (readBundled(name) !== undefined) return Promise.resolve('bundled')
    return Promise.resolve(null)
  }

  return {
    async getSecret(name) {
      const stored = readStored(name)
      if (stored === undefined) return readFallback(name)
      const { value, shouldReEncrypt } = await decrypt(name, stored)
      if (shouldReEncrypt) {
        // La clave del sistema ha rotado: se vuelve a cifrar con la actual. Si
        // falla, el valor descifrado sigue siendo válido y se reintenta la próxima vez.
        try {
          store.set({ [secretSettingsKey(name)]: await encrypt(name, value) })
        } catch {
          logger.warn(`[secrets] No se ha podido volver a cifrar el secreto ${name}`)
        }
      }
      return value
    },

    async setSecret(name, value) {
      const trimmed = value.trim()
      if (trimmed === '' || trimmed.length > MAX_SECRET_LENGTH || CONTROL_CHARS.test(trimmed)) {
        throw new SecretStoreError(
          'INVALID_SECRET',
          name,
          `Valor no válido para el secreto ${name}`
        )
      }
      const encrypted = await encrypt(name, trimmed)
      store.set({ [secretSettingsKey(name)]: encrypted })
    },

    deleteSecret(name) {
      store.remove([secretSettingsKey(name)])
      return Promise.resolve()
    },

    async hasSecret(name) {
      return (await getSecretSource(name)) !== null
    },

    getSecretSource
  }
}
