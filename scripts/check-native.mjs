// Prueba de humo del módulo nativo (ADR 0009 D3): falla si better-sqlite3 no
// carga con el Node de Electron. Lanza el binario de Electron del proyecto como
// Node (`ELECTRON_RUN_AS_NODE=1`) y abre una BD en memoria. Está en Node (y no
// como variable de entorno en el script de npm) para que funcione igual en
// PowerShell, cmd y CI. El fuse `runAsNode` desactivado (ADR 0010) solo afecta a
// la app empaquetada, no al Electron de node_modules.
import { spawnSync } from 'node:child_process'
import electronPath from 'electron' // desde Node, `electron` exporta la ruta del ejecutable

const code =
  "const D=require('better-sqlite3');const db=new D(':memory:');" +
  "console.log('better-sqlite3 OK, SQLite', db.prepare('select sqlite_version() v').get().v)"
const result = spawnSync(electronPath, ['-e', code], {
  env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
  stdio: 'inherit'
})
if (result.error) console.error(result.error.message)
process.exit(result.status ?? 1)
