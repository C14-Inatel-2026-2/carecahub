import { describe, expect, it } from 'vitest'
import config from './vite.config'

describe('Vite development server', () => {
  it('allows Cloudflare Quick Tunnel hosts', () => {
    expect(config.server?.allowedHosts).toContain('.trycloudflare.com')
  })

  it('proxies browser API requests to the local server', () => {
    expect(config.server?.proxy?.['/api']).toMatchObject({
      target: 'http://localhost:3000',
      changeOrigin: true,
      headers: { origin: 'http://localhost:5173' },
      rewrite: expect.any(Function),
    })

    const proxy = config.server?.proxy?.['/api']
    if (typeof proxy === 'string') throw new Error('Expected an object proxy configuration')

    expect(proxy?.rewrite?.('/api/auth/me')).toBe('/auth/me')
  })
})
