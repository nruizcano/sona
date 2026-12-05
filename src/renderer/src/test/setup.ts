// Preparación común de los tests del renderer (proyecto `renderer` de Vitest, ADR 0011 D3).
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
