// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GitHubLinkDialog } from './github-link-dialog'

describe('GitHubLinkDialog', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    cleanup()
  })

  it('explains the connection and submits the one-use ticket as a top-level navigation to the API', async () => {
    const ticket = 'test-ticket'
    const bootstrapUrl = 'https://carecahub-api.onrender.com/auth/github/link/bootstrap'
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(function (
      this: HTMLFormElement
    ) {
      expect(this.action).toBe(bootstrapUrl)
      expect(this.method).toBe('post')
      expect(this.target).toBe('_top')
      expect(new FormData(this).get('ticket')).toBe(ticket)
    })
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true, ticket, bootstrapUrl }))
    vi.stubGlobal('fetch', fetch)

    render(<GitHubLinkDialog open onOpenChange={vi.fn()} />)

    expect(screen.getByRole('dialog', { name: 'Vincular conta do GitHub' })).toBeTruthy()
    expect(screen.getByText(/confirmar a autoria/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeTruthy()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Vincular GitHub' }))
    })
    vi.unstubAllGlobals()

    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/auth\/github\/link$/),
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    )
    expect(submit).toHaveBeenCalledOnce()
    submit.mockRestore()
  })
})
