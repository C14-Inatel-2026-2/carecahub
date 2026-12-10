import { useEffect, useState } from 'react'

const desktopQuery = '(min-width: 1024px)'
const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

type VisualEffectCapabilities = {
  isDesktop: boolean
  prefersReducedMotion: boolean
  supportsWebGL: boolean
}

export function shouldEnableVisualEffects({
  isDesktop,
  prefersReducedMotion,
  supportsWebGL,
}: VisualEffectCapabilities) {
  return isDesktop && !prefersReducedMotion && supportsWebGL
}

function hasWebGLSupport() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'))
  } catch {
    return false
  }
}

export function useVisualEffectsEnabled() {
  const [enabled, setEnabled] = useState(false)

  useEffect(() => {
    if (!window.matchMedia) return

    const desktop = window.matchMedia(desktopQuery)
    const reducedMotion = window.matchMedia(reducedMotionQuery)
    const update = () => {
      const isDesktop = desktop.matches
      const prefersReducedMotion = reducedMotion.matches

      setEnabled(
        shouldEnableVisualEffects({
          isDesktop,
          prefersReducedMotion,
          supportsWebGL: isDesktop && !prefersReducedMotion && hasWebGLSupport(),
        })
      )
    }

    update()
    desktop.addEventListener('change', update)
    reducedMotion.addEventListener('change', update)
    return () => {
      desktop.removeEventListener('change', update)
      reducedMotion.removeEventListener('change', update)
    }
  }, [])

  return enabled
}
