import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { isReducedMotion, useReducedMotion } from './motion'

function Probe(): React.JSX.Element {
  return <p>{useReducedMotion() ? 'reduce' : 'normal'}</p>
}

afterEach(() => {
  document.documentElement.removeAttribute('data-motion')
})

describe('useReducedMotion', () => {
  it('lee data-motion de <html>', () => {
    expect(isReducedMotion()).toBe(false)
    document.documentElement.setAttribute('data-motion', 'reduce')
    expect(isReducedMotion()).toBe(true)
  })

  it('se actualiza cuando cambia el ajuste', async () => {
    render(<Probe />)
    expect(screen.getByText('normal')).toBeInTheDocument()
    await act(async () => {
      document.documentElement.setAttribute('data-motion', 'reduce')
      // MutationObserver notifica en una microtarea.
      await Promise.resolve()
    })
    expect(screen.getByText('reduce')).toBeInTheDocument()
  })
})
