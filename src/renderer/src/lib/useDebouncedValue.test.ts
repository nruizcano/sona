import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useDebouncedValue } from './useDebouncedValue'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useDebouncedValue', () => {
  it('al montar devuelve el valor sin esperar', () => {
    const { result } = renderHook(() => useDebouncedValue('a', 500))
    expect(result.current).toBe('a')
  })

  it('publica solo el último valor cuando deja de cambiar durante el retardo', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 500), {
      initialProps: { value: 'a' }
    })

    rerender({ value: 'b' })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    rerender({ value: 'c' })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    // 'b' no ha llegado a publicarse y 'c' aún no ha cumplido el retardo.
    expect(result.current).toBe('a')

    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(result.current).toBe('c')
  })

  it('si vuelve al valor publicado antes de tiempo, no publica nada', () => {
    const { result, rerender } = renderHook(({ value }) => useDebouncedValue(value, 500), {
      initialProps: { value: 1 }
    })
    rerender({ value: 2 })
    rerender({ value: 1 })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(result.current).toBe(1)
  })
})
