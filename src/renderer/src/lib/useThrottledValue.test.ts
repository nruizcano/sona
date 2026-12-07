import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useThrottledValue } from './useThrottledValue'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('useThrottledValue', () => {
  it('publica el primer cambio enseguida y, dentro del intervalo, solo el último al acabarlo', () => {
    const { result, rerender } = renderHook(({ value }) => useThrottledValue(value, 1000), {
      initialProps: { value: 'a' }
    })
    expect(result.current).toBe('a')

    rerender({ value: 'b' })
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(result.current).toBe('b')

    rerender({ value: 'c' })
    act(() => {
      vi.advanceTimersByTime(300)
    })
    rerender({ value: 'd' })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(result.current).toBe('b')
    act(() => {
      vi.advanceTimersByTime(200)
    })
    expect(result.current).toBe('d')
  })

  it('si vuelve al valor publicado antes de tiempo, no publica nada', () => {
    const { result, rerender } = renderHook(({ value }) => useThrottledValue(value, 1000), {
      initialProps: { value: 'a' }
    })
    rerender({ value: 'b' })
    act(() => {
      vi.advanceTimersByTime(0)
    })
    rerender({ value: 'c' })
    rerender({ value: 'b' })
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(result.current).toBe('b')
  })
})
