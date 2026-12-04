// Utilidades comunes de los hooks de Claude Code de Sona.
// Los hooks reciben por stdin un JSON con la llamada a la herramienta
// (tool_name, tool_input, agent_type…) y responden por stdout/código de salida.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Raíz del repo: dos niveles por encima de este fichero (.claude/hooks/). */
export const PROJECT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

/** Lee y parsea el JSON de entrada del hook. Devuelve {} si no hay o no es válido. */
export function readHookInput() {
  try {
    const raw = readFileSync(0, 'utf8')
    return raw.trim() ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

/**
 * Ruta del fichero relativa a la raíz del repo, con "/" como separador.
 * Devuelve null si el fichero está fuera del repo.
 */
export function repoRelativePath(filePath) {
  if (typeof filePath !== 'string' || filePath === '') return null
  const rel = path.relative(PROJECT_DIR, path.resolve(PROJECT_DIR, filePath)).replaceAll('\\', '/')
  if (rel.startsWith('../') || rel === '..' || path.isAbsolute(rel)) return null
  return rel
}

/** Escribe la respuesta JSON del hook y termina con éxito. */
export function respond(output) {
  process.stdout.write(JSON.stringify(output))
  process.exit(0)
}
