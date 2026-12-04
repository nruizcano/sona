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

  // Proceso principal, preload y configuración: Node.
  {
    files: [
      'src/main/**/*.ts',
      'src/preload/**/*.ts',
      '*.config.{ts,mts,mjs}',
      '.claude/hooks/**/*.mjs'
    ],
    languageOptions: { globals: globals.node }
  },

  // Renderer: navegador + React (hooks y Fast Refresh).
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser }
  },

  // Código compartido: ni Node ni DOM.
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:*', 'electron', 'react', 'react-dom'],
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
