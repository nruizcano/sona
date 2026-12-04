// PreToolUse (Bash|PowerShell): bloquea instalar dependencias o lanzar la app desde WSL.
// better-sqlite3 y otros módulos nativos se compilan para el sistema donde se instalan:
// si se instalan desde WSL quedan compilados para Linux y la app de Windows no arranca.
// Además, el piano MIDI solo se ve desde Windows. Ver CLAUDE.md, "Ubicación y entorno".
import { readFileSync } from 'node:fs'
import { readHookInput, respond } from './lib.mjs'

const input = readHookInput()
const command = typeof input.tool_input?.command === 'string' ? input.tool_input.command : ''
if (!command) process.exit(0)

const NPM_RISKY = String.raw`npm(?:\.cmd)?\s+(?:install|i|ci|add|update|up|rebuild|run\s+dev|run-script\s+dev)\b`

// Solo cuenta si npm se *ejecuta*: al principio de un comando (tras ;, &&, ||, |,
// un salto de línea o sudo), no si aparece dentro de un texto (un mensaje de
// commit, un echo…).
function runsRiskyNpm(cmd) {
  return cmd
    .split(/\r?\n|;|&&|\|\||\|/)
    .map((segment) => segment.trim().replace(/^sudo\s+/, ''))
    .some((segment) => new RegExp(`^${NPM_RISKY}`, 'i').test(segment))
}

// Desde Windows: `wsl` y el npm problemático en la misma línea, wsl delante
// (p. ej. `wsl npm install` o `wsl -e bash -c "cd … && npm run dev"`).
function runsRiskyNpmThroughWsl(cmd) {
  return new RegExp(String.raw`\bwsl(?:\.exe)?\b.*\b${NPM_RISKY}`, 'i').test(cmd)
}

function runningInsideWsl() {
  if (process.platform !== 'linux') return false
  if (process.env.WSL_DISTRO_NAME || process.env.WSL_INTEROP) return true
  try {
    return /microsoft/i.test(readFileSync('/proc/version', 'utf8'))
  } catch {
    return false
  }
}

const blocked = runsRiskyNpmThroughWsl(command) || (runningInsideWsl() && runsRiskyNpm(command))
if (!blocked) process.exit(0)

respond({
  hookSpecificOutput: {
    hookEventName: 'PreToolUse',
    permissionDecision: 'deny',
    permissionDecisionReason:
      'En Sona, `npm install`/`npm ci` y `npm run dev` se ejecutan siempre desde Windows (PowerShell o Windows Terminal), ' +
      'nunca desde WSL: los módulos nativos como better-sqlite3 quedarían compilados para Linux y el piano MIDI solo se ve en Windows. ' +
      'Ejecútalo desde Windows o pídeselo a la usuaria.'
  }
})
