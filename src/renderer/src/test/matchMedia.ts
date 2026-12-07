export interface FakeMatchMedia {
  readonly matchMedia: (query: string) => MediaQueryList
  /** Avisa a los oyentes de `query` (tras cambiar `active`). */
  readonly fire: (query: string) => void
  /** Oyentes suscritos en total. */
  readonly count: () => number
}

/**
 * `matchMedia` falso con las *media queries* que se le digan activas (el
 * conjunto `active` se puede cambiar después y avisar con `fire`).
 */
export function fakeMatchMedia(active: Set<string>): FakeMatchMedia {
  const listeners = new Map<string, Set<() => void>>()
  const matchMedia = (query: string): MediaQueryList =>
    ({
      get matches() {
        return active.has(query)
      },
      media: query,
      addEventListener: (_type: string, listener: () => void) => {
        const set = listeners.get(query) ?? new Set()
        set.add(listener)
        listeners.set(query, set)
      },
      removeEventListener: (_type: string, listener: () => void) => {
        listeners.get(query)?.delete(listener)
      }
    }) as unknown as MediaQueryList
  const fire = (query: string): void => {
    for (const listener of listeners.get(query) ?? []) listener()
  }
  const count = (): number => [...listeners.values()].reduce((n, set) => n + set.size, 0)
  return { matchMedia, fire, count }
}
