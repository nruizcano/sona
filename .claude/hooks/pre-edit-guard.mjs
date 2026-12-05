// PreToolUse (Edit|Write|MultiEdit): avisa, sin bloquear, cuando
//  - el agente `front` va a tocar src/main/ o src/preload/ (territorio de `back`),
//  - el agente `back` va a tocar src/renderer/ (territorio de `front`),
//  - cualquiera va a tocar src/shared/ (modelo de dominio y contrato IPC compartidos).
// Ver CLAUDE.md, "Forma de trabajo".
import { readHookInput, repoRelativePath, respond } from './lib.mjs'

const input = readHookInput()
const rel = repoRelativePath(input.tool_input?.file_path)
if (!rel) process.exit(0)

const agent = typeof input.agent_type === 'string' ? input.agent_type : ''
const warnings = []

if (agent === 'front' && /^src\/(main|preload)\//.test(rel)) {
  warnings.push(
    `\`front\` va a editar ${rel}, que es territorio de \`back\` (proceso principal y preload). ` +
      'Según CLAUDE.md, front y back no tocan el territorio del otro: pide el cambio a `back` o coordínalo explícitamente.'
  )
}
if (agent === 'back' && rel.startsWith('src/renderer/')) {
  warnings.push(
    `\`back\` va a editar ${rel}, que es territorio de \`front\` (renderer). ` +
      'Según CLAUDE.md, front y back no tocan el territorio del otro: pide el cambio a `front` o coordínalo explícitamente.'
  )
}
if (rel.startsWith('src/shared/')) {
  warnings.push(
    `Cambio en ${rel} (src/shared/: modelo de dominio y contrato IPC). Se coordina explícitamente entre front y back: ` +
      'si cambia un canal IPC, actualiza a la vez src/shared/ipc/ (contrato zod), el preload, el handler de main y sus tests, ' +
      'y anótalo en la sección "Coordinación" del PR.'
  )
}

if (warnings.length === 0) process.exit(0)

const message = warnings.join('\n')
respond({
  systemMessage: `Aviso de Sona: ${message}`,
  hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: message }
})
