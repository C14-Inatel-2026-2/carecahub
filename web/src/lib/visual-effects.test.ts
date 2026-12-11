import { describe, expect, it } from 'vitest'
import { shouldEnableVisualEffects } from './visual-effects'

describe('shouldEnableVisualEffects', () => {
  it('enables effects only on desktop browsers with WebGL available', () => {
    expect(
      shouldEnableVisualEffects({
        isDesktop: true,
        prefersReducedMotion: false,
        supportsWebGL: true,
      })
    ).toBe(true)
  })

  it.each([
    { isDesktop: false, prefersReducedMotion: false, supportsWebGL: true },
    { isDesktop: true, prefersReducedMotion: true, supportsWebGL: true },
    { isDesktop: true, prefersReducedMotion: false, supportsWebGL: false },
  ])('disables effects when a required capability is unavailable', (capabilities) => {
    expect(shouldEnableVisualEffects(capabilities)).toBe(false)
  })
})
