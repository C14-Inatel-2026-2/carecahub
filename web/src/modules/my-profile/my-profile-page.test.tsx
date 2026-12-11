// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { SWRConfig } from 'swr'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUser } from '@/stores/use-user'
import type { User } from '@/types/user'
import { MyProfilePage } from './my-profile-page'

vi.mock('@/lib/use-mobile', () => ({ useIsMobile: () => false }))

const profile: User = {
  id: 'student-1',
  name: 'Ana',
  email: 'ana@example.com',
  role: 'student',
  status: 'active',
  githubName: 'ana-legacy',
  registration: 42,
  classroom: 'A',
  twoFactor: false,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
}

const student = {
  id: profile.id,
  name: profile.name,
  email: profile.email,
  role: 'student',
  githubConnected: false,
  githubAppEnabled: true,
  githubName: profile.githubName,
} as const

function LocationIndicator() {
  return <output aria-label='Parâmetros da página'>{useLocation().search}</output>
}

function renderProfile({ connected = false, githubAppEnabled = true, path = '/profile' } = {}) {
  let githubConnected = connected
  useUser.setState({ user: { ...student, githubConnected, githubAppEnabled }, isLoading: false })
  const fetch = vi.fn((url: string, options?: RequestInit) => {
    const pathname = new URL(url, window.location.origin).pathname.replace(/^\/api(?=\/)/, '')
    if (pathname === '/auth/github/link' && options?.method === 'DELETE') {
      githubConnected = false
      return Promise.resolve(Response.json({ ok: true }))
    }
    if (pathname === '/auth/me') {
      return Promise.resolve(Response.json({ ...student, githubConnected, githubAppEnabled }))
    }
    if (pathname === '/users/student-1') {
      return Promise.resolve(Response.json(profile))
    }
    throw new Error(`Unexpected request to ${pathname}`)
  })
  vi.stubGlobal('fetch', fetch)

  render(
    <SWRConfig value={{ provider: () => new Map() }}>
      <MemoryRouter initialEntries={[path]}>
        <LocationIndicator />
        <MyProfilePage />
      </MemoryRouter>
    </SWRConfig>
  )
  return fetch
}

describe('MyProfilePage GitHub connection', () => {
  beforeEach(() => {
    useUser.setState({ user: undefined, isLoading: true })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('hides GitHub linking when the API disables it', async () => {
    renderProfile({ githubAppEnabled: false })
    expect(await screen.findByText('@ana-legacy')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Conectar GitHub' })).toBeNull()
  })

  it('keeps unlink available for an already connected student when linking is disabled', async () => {
    renderProfile({ githubAppEnabled: false, connected: true })
    expect(await screen.findByRole('button', { name: 'Desconectar GitHub' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Conectar GitHub' })).toBeNull()
  })

  it('keeps the public login visible without treating it as verified', async () => {
    renderProfile()

    expect(await screen.findByText('@ana-legacy')).toBeTruthy()
    expect(screen.getByText('GitHub não conectado')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Conectar GitHub' })).toBeTruthy()
  })

  it('only disconnects a verified connection after confirmation and then reloads the session', async () => {
    const fetch = renderProfile({ connected: true })
    expect(await screen.findByText('Conexão verificada')).toBeTruthy()
    const disconnect = screen.getByRole('button', { name: 'Desconectar GitHub' })
    const deletion = [
      expect.stringMatching(/\/auth\/github\/link$/),
      expect.objectContaining({ method: 'DELETE' }),
    ]

    fireEvent.click(disconnect)
    const confirmation = await screen.findByRole('dialog', { name: 'Desconectar GitHub' })
    expect(fetch).not.toHaveBeenCalledWith(...deletion)

    fireEvent.click(within(confirmation).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(fetch).not.toHaveBeenCalledWith(...deletion)

    fireEvent.click(disconnect)
    fireEvent.click(
      await within(await screen.findByRole('dialog', { name: 'Desconectar GitHub' })).findByRole(
        'button',
        { name: 'Desconectar GitHub' }
      )
    )

    expect(await screen.findByText('GitHub não conectado')).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith(...deletion)
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/me$/), expect.anything())
    expect(screen.getByText('@ana-legacy')).toBeTruthy()
  })

  it.each([
    ['connected', 'Conta do GitHub conectada.'],
    ['cancelled', 'Conexão com o GitHub cancelada.'],
    ['conflict', 'Esta conta do GitHub já está vinculada a outro usuário.'],
    ['failed', 'Não foi possível conectar sua conta do GitHub. Tente novamente.'],
  ])(
    'shows the %s callback result and refreshes the authenticated session',
    async (status, message) => {
      const fetch = renderProfile({
        connected: status === 'connected',
        path: `/profile?github=${status}&other=retained`,
      })

      expect(await screen.findByText(message)).toBeTruthy()
      expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/me$/), expect.anything())
      expect(screen.getByLabelText('Parâmetros da página').textContent).toBe('?other=retained')
    }
  )
})
