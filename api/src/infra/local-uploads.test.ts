import { describe, expect, it } from 'vitest'
import { shouldServeLocalUploads } from './local-uploads'

describe('shouldServeLocalUploads', () => {
  it.each(['local', 'development', 'test'] as const)('serves local uploads in %s', (scope) => {
    expect(shouldServeLocalUploads(scope)).toBe(true)
  })

  it('does not serve local uploads in production', () => {
    expect(shouldServeLocalUploads('production')).toBe(false)
  })
})
