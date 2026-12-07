import type { PitchSpelling } from '@shared/music/format'

/**
 * Deletreo de una nota MIDI **sin contexto** (sin tonalidad, acorde ni voz),
 * como la tecla que se acaba de tocar en Ajustes › Piano. Sigue la tabla por
 * defecto de `docs/musica/ortografia.md` (regla 4) tomando do mayor: do♯,
 * mi♭, fa♯, la♭ y si♭. Octava científica (do central = do4, MIDI 60).
 *
 * Pendiente de confirmar con `musicologo` (ver el informe de SONA-32). Cuando
 * exista el deletreo completo en `src/shared/music/`, esto debería ir allí.
 */
const SPELLINGS: readonly Omit<PitchSpelling, 'octave'>[] = [
  { step: 'C', alter: 0 },
  { step: 'C', alter: 1 },
  { step: 'D', alter: 0 },
  { step: 'E', alter: -1 },
  { step: 'E', alter: 0 },
  { step: 'F', alter: 0 },
  { step: 'F', alter: 1 },
  { step: 'G', alter: 0 },
  { step: 'A', alter: -1 },
  { step: 'A', alter: 0 },
  { step: 'B', alter: -1 },
  { step: 'B', alter: 0 }
]

export function defaultSpelling(midi: number): PitchSpelling {
  const pitchClass = ((midi % 12) + 12) % 12
  const base = SPELLINGS[pitchClass] ?? { step: 'C', alter: 0 }
  return { ...base, octave: Math.floor(midi / 12) - 1 }
}
