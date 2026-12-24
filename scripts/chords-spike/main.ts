/**
 * Lanza la prueba de SONA-53 con el Electron del proyecto (hace falta para
 * descifrar la clave de Claude guardada en Sona). La lanza la autora:
 *
 *   npm run spike:chords              llamadas reales, con tope de gasto
 *   npm run spike:chords -- --dry-run sin clave, sin red y sin gasto
 *
 * Con Sona cerrada. La base de datos se abre solo para leer la clave: no cambia
 * las fichas ni apunta el gasto en `ai_usage` (falsearía la estimación de los
 * acordes). Los resultados quedan en `.spike/`, fuera de git.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import Database from 'better-sqlite3'
import { app, safeStorage } from 'electron'
import { gatewayClientOptions, type AiMessagesClient } from '../../src/main/ai/gateway'
import { createSecretStore } from '../../src/main/secrets/store'
import { fakeClient } from './fakeClient'
import { buildReport } from './report'
import { runSpike, SpikeStopped, type SpikeResult } from './spike'

const dryRun = process.argv.includes('--dry-run')
const folder = resolve(process.cwd(), '.spike')
const name = dryRun ? 'simulacro' : 'resultados'
const jsonFile = join(folder, `${name}.json`)
const reportFile = join(folder, `${name}.md`)

/** Clave guardada en Ajustes. Nunca se escribe en pantalla ni en un fichero. */
async function readApiKey(userData: string): Promise<string | undefined> {
  const file = join(userData, 'sona.db')
  if (!existsSync(file)) return undefined
  const db = new Database(file, { readonly: true, fileMustExist: true })
  try {
    const query = db.prepare<[string], { value: string }>(
      'SELECT value FROM settings WHERE key = ?'
    )
    const secrets = createSecretStore({
      store: { get: (key) => query.get(key)?.value, set: () => {}, remove: () => {} },
      safeStorage,
      isPackaged: false,
      env: process.env
    })
    return await secrets.getSecret('anthropicApiKey')
  } finally {
    db.close()
  }
}

async function createClient(userData: string): Promise<AiMessagesClient> {
  if (dryRun) return fakeClient()
  const apiKey = await readApiKey(userData)
  if (!apiKey) throw new SpikeStopped('No hay clave de Claude guardada en Ajustes de Sona.')
  // Sin reintentos: un reintento tras una espera agotada podría cobrarse dos veces.
  return new Anthropic({ ...gatewayClientOptions(apiKey), maxRetries: 0, timeout: 300_000 })
}

async function main(userData: string): Promise<void> {
  const client = await createClient(userData)
  mkdirSync(folder, { recursive: true })
  const previous =
    !dryRun && existsSync(jsonFile)
      ? (JSON.parse(readFileSync(jsonFile, 'utf8')) as SpikeResult[])
      : []
  await runSpike({
    client,
    previous,
    log: (line) => {
      console.log(line)
    },
    save: (results) => {
      writeFileSync(jsonFile, JSON.stringify(results, null, 2))
      writeFileSync(reportFile, buildReport(results))
    }
  })
  console.log(`\nResultados: ${reportFile}`)
}

// La misma carpeta de datos que Sona: `safeStorage` necesita su `Local State`.
// El simulacro usa otra, para no tocarla.
const userData = dryRun ? join(folder, 'electron') : join(app.getPath('appData'), 'sona')
app.setPath('userData', userData)

if (!dryRun && !app.requestSingleInstanceLock()) {
  console.error('Cierra Sona antes de lanzar la prueba.')
  app.exit(1)
} else {
  void app.whenReady().then(async () => {
    try {
      await main(userData)
      app.exit(0)
    } catch (error) {
      console.error(error instanceof Error ? `\nParado: ${error.message}` : error)
      app.exit(1)
    }
  })
}
