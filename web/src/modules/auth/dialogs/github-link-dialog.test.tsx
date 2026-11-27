// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GitHubLinkDialog } from './github-link-dialog'

describe('GitHubLinkDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('explains the connection and opens the authorization URL returned by the API', async () => {
    const authorizationUrl = 'https://github.com/login/oauth/authorize?client_id=carecahub'
    const assign = vi.fn()
    const browser = Object.create(window, { location: { value: { assign } } })
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, authorizationUrl }))
    vi.stubGlobal('fetch', fetch)

    render(<GitHubLinkDialog open onOpenChange={vi.fn()} />)

    expect(screen.getByRole('dialog', { name: 'Conectar GitHub' })).toBeTruthy()
    expect(screen.getByText(/confirmar a autoria/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeTruthy()

    await act(async () => {
      vi.stubGlobal('window', browser)
      fireEvent.click(screen.getByRole('button', { name: 'Conectar GitHub' }))
    })
    vi.unstubAllGlobals()

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/github\/link$/),
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    )
    expect(assign).toHaveBeenCalledExactlyOnceWith(authorizationUrl)
  })
})
