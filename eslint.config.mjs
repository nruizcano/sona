// @ts-check
import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  globalIgnores(['node_modules', 'out', 'dist', 'release', 'coverage']),

  js.configs.recommended,

  // TypeScript con información de tipos (usa tsconfig.node.json y tsconfig.web.json).
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }]
    }
  },

  // Proceso principal, preload, configuración y scripts: Node.
  {
    files: [
      'src/main/**/*.ts',
      'src/preload/**/*.ts',
      '*.config.{ts,mts,mjs}',
      '.claude/hooks/**/*.mjs',
      'scripts/**/*.mjs'
    ],
    languageOptions: { globals: globals.node }
  },

  // Renderer: navegador + React (hooks y Fast Refresh).
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser }
  },

  // Web MIDI (ADR 0010 D7): solo midi/access.ts pide el acceso, y nunca con SysEx.
  // Lo comprueba src/renderer/src/midi/lintRules.test.ts.
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    ignores: ['src/renderer/src/midi/access.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'navigator',
          property: 'requestMIDIAccess',
          message: 'Usa requestMidiInputAccess() de src/renderer/src/midi/access.ts (ADR 0010).'
        }
      ]
    }
  },
  // `no-restricted-syntax` del renderer: todas las prohibiciones van en este
  // bloque (si otro bloque declarara la regla, la sustituiría en vez de sumarse).
  // - Web MIDI sin SysEx (ADR 0010 D7). Lo comprueba src/renderer/src/midi/lintRules.test.ts.
  // - Sin toLocaleString/toLocaleDateString/toLocaleTimeString: usan el idioma por
  //   defecto y no el de la app (ADR 0012 D7). Lo comprueba scripts/eslintRules.test.mjs.
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "Property[key.name='sysex'], Property[key.value='sysex']",
          message: 'Sona no usa SysEx (ADR 0010).'
        },
        {
          selector:
            'MemberExpression[property.name=/^toLocale(Date|Time)?String$/], MemberExpression[property.value=/^toLocale(Date|Time)?String$/]',
          message: 'Usa useFormatters() (ADR 0012 D7).'
        }
      ]
    }
  },

  // Preload (sandbox): no puede importar zod ni el contrato como valor (ADR 0008 D1).
  {
    files: ['src/preload/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'zod',
                'zod/*',
                '@shared/ipc/contract',
                '@shared/domain',
                '@shared/domain/*',
                '@shared/i18n/schema'
              ],
              allowTypeImports: true,
              message:
                'El preload (sandbox) solo puede importar electron y @shared/ipc/channels. Usa import type para los tipos.'
            }
          ]
        }
      ]
    }
  },

  // El driver de SQLite solo se importa en src/main/db/client.ts (ADR 0009 D1):
  // el resto usa el tipo SonaDatabase. Si cambia el driver, cambia un fichero.
  // src/shared repite estos patrones en su bloque (que sustituye a este).
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/main/db/client.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'better-sqlite3',
                'drizzle-orm/better-sqlite3',
                'drizzle-orm/better-sqlite3/*'
              ],
              message: 'El driver de SQLite solo se importa en src/main/db/client.ts (ADR 0009).'
            }
          ]
        }
      ]
    }
  },

  // Código compartido: ni Node ni DOM. Sí puede importar zod y las librerías
  // puras que nombren las ADRs (tonal, fast-xml-parser, @tonejs/midi, fflate…),
  // ADR 0008 D1.
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'node:*',
                'electron',
                'react',
                'react-dom',
                'better-sqlite3',
                'drizzle-orm/better-sqlite3',
                'drizzle-orm/better-sqlite3/*'
              ],
              message: 'src/shared debe ser código puro (sin Node, Electron ni React).'
            }
          ]
        }
      ]
    }
  },

  // Desactiva las reglas de estilo que gestiona Prettier.
  prettier
)
