// PostToolUse (Edit|Write|MultiEdit): tras editar un .ts/.tsx de src/, ejecuta el
// typecheck del proyecto de TypeScript afectado y los tests relacionados con el fichero.
// Si algo falla, sale con código 2: Claude Code le pasa el error a Claude para que lo
// corrija. No bloquea la edición (ya está hecha).
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { PROJECT_DIR, readHookInput, repoRelativePath } from './lib.mjs'

const MAX_OUTPUT_LINES = 60

const input = readHookInput()
const rel = repoRelativePath(input.tool_input?.file_path)
if (!rel || !/^src\/.+\.tsx?$/.test(rel)) process.exit(0)

// Qué tsconfig cubre el fichero (ver tsconfig.node.json y tsconfig.web.json).
const projects = new Set()
if (rel.startsWith('src/renderer/')) projects.add('tsconfig.web.json')
if (rel.startsWith('src/main/') || rel.startsWith('src/preload/')) projects.add('tsconfig.node.json')
if (/^src\/preload\/[^/]+\.d\.ts$/.test(rel)) projects.add('tsconfig.web.json')
if (rel.startsWith('src/shared/')) {
  projects.add('tsconfig.node.json')
  projects.add('tsconfig.web.json')
}

// Se llama a node directamente (sin shell ni npm) para que funcione igual en
// Windows y no haya que escapar la ruta del fichero.
function run(label, args) {
  const result = spawnSync(process.execPath, args, {
    cwd: PROJECT_DIR,
    encoding: 'utf8',
    env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' }
  })
  if (result.status === 0) return null
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error?.message ?? ''}`.trim()
  const lines = output.split(/\r?\n/)
  const shown = lines.length > MAX_OUTPUT_LINES ? [...lines.slice(0, MAX_OUTPUT_LINES), '…'] : lines
  return `## ${label} (falla)\n${shown.join('\n')}`
}

const tsc = path.join(PROJECT_DIR, 'node_modules', 'typescript', 'bin', 'tsc')
const vitest = path.join(PROJECT_DIR, 'node_modules', 'vitest', 'vitest.mjs')

const failures = []
for (const project of projects) {
  const failure = run(`Typecheck ${project}`, [tsc, '--noEmit', '-p', project, '--composite', 'false'])
  if (failure) failures.push(failure)
}
const testFailure = run(`Tests relacionados con ${rel}`, [
  vitest,
  'related',
  '--run',
  '--passWithNoTests',
  rel
])
if (testFailure) failures.push(testFailure)

if (failures.length > 0) {
  process.stderr.write(
    `Tras editar ${rel}, el typecheck o los tests fallan. Corrígelo antes de seguir ` +
      `(si la edición forma parte de un cambio a medias en varios ficheros, termina el cambio y vuelve a comprobarlo).\n\n` +
      failures.join('\n\n') +
      '\n'
  )
  process.exit(2)
}
process.exit(0)
