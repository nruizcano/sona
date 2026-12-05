import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '../test/render'
import { useMusicFormatter } from './useMusicFormatter'

function KeyLabel(): React.JSX.Element {
  const format = useMusicFormatter()
  return <p className="music-text">{format.key({ tonic: 'Eb', mode: 'major' })}</p>
}

describe('useMusicFormatter', () => {
  it.each([
    ['es', 'solfege', 'Mi♭ mayor'],
    ['es', 'letters', 'E♭ mayor'],
    // En en-GB se ignora noteNaming.
    ['en-GB', 'solfege', 'E♭ major']
  ] as const)('%s con %s → %s', (locale, noteNaming, expected) => {
    renderWithProviders(<KeyLabel />, { locale, noteNaming })
    expect(screen.getByText(expected)).toBeInTheDocument()
  })
})
