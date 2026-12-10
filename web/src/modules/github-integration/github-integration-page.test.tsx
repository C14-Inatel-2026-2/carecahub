// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { SWRConfig } from 'swr'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetcher } from '@/api'
import { appRouterRoutes } from '@/router/route-config'
import { useUser } from '@/stores/use-user'
import type { UserRole } from '@/types/user'

const integrationPath = '/github-integration'
const statusPath = '/github/integration'
const syncPath = '/github/integration/repositories/sync'
const pendingUrl = 'https://github.com/instituicao/projeto'
const lastWebhookAt = '2026-11-26T17:30:00.000Z'
const status = {
  ok: true,
  installationConfigured: true,
  installationOperational: true,
  installationState: 'active',
  lastWebhookAt,
  integratedCount: 3,
  pendingRepositories: [
    { id: 'repo-1', url: pendingUrl },
    { id: 'repo-2', url: null },
  ],
}

function apiPath(input: string) {
  return new URL(input, window.location.origin).pathname.replace(/^\/api(?=\/)/, '')
}

function openIntegration(
  role: UserRole,
  options: {
    initialStatus?: Omit<typeof status, 'lastWebhookAt'> & { lastWebhookAt: string | null }
    syncResponse?: Promise<Response>
    statusAfterSync?: typeof status | 'failed'
  } = {}
) {
  let synced = false
  let syncAttempted = false
  const requests = vi.fn(async (input: string, init?: RequestInit) => {
    const pathname = apiPath(input)
    if (pathname === '/auth/me') {
      return Response.json({
        id: 'user-1',
        name: 'Ana',
        email: 'ana@example.com',
        role,
        githubName: 'ana',
        githubConnected: true,
      })
    }
    if (pathname === syncPath && init?.method === 'POST' && options.syncResponse) {
      const response = await options.syncResponse
      syncAttempted = true
      synced = response.ok
      return response
    }
    if (pathname === statusPath) {
      if (syncAttempted && options.statusAfterSync === 'failed') {
        return Response.json({ ok: false }, { status: 500 })
      }
      if (syncAttempted && options.statusAfterSync) return Response.json(options.statusAfterSync)
      return Response.json(
        synced
          ? { ...status, integratedCount: 4, pendingRepositories: [status.pendingRepositories[1]] }
          : (options.initialStatus ?? status)
      )
    }
    return Response.json({ ok: true, totalCount: 0, data: [] })
  })
  vi.stubGlobal('fetch', requests)

  const router = createMemoryRouter(appRouterRoutes, { initialEntries: [integrationPath] })
  render(
    <SWRConfig value={{ provider: () => new Map(), fetcher }}>
      <RouterProvider router={router} />
    </SWRConfig>
  )
  return { requests, router }
}

describe('Integração GitHub', () => {
  beforeEach(() => {
    useUser.setState({ user: undefined, isLoading: true })
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn()
        disconnect = vi.fn()
      }
    )
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it.each(['admin', 'teacher', 'mentor'] as const)(
    'shows the integration status and navigation to %s',
    async (role) => {
      openIntegration(role)

      expect(await screen.findByRole('heading', { name: 'Integração GitHub' })).toBeTruthy()
      expect(screen.getByRole('link', { name: 'Integração GitHub' }).getAttribute('href')).toBe(
        integrationPath
      )
      expect(await screen.findByText('Ativa')).toBeTruthy()
      expect(
        screen.getByText(new Date(lastWebhookAt).toLocaleString('pt-BR')).getAttribute('datetime')
      ).toBe(lastWebhookAt)
      expect(screen.getByText('3').previousElementSibling?.textContent).toBe('Integrados')
      expect(screen.getByText('2').previousElementSibling?.textContent).toBe('Pendentes')

      const pending = screen.getByRole('list', { name: 'Repositórios pendentes' })
      expect(within(pending).getByRole('link', { name: pendingUrl }).getAttribute('href')).toBe(
        pendingUrl
      )
      expect(within(pending).getByText('repo-2')).toBeTruthy()
      expect(within(pending).getAllByRole('link')).toHaveLength(1)
    }
  )

  it.each([
    ['suspended', 'Suspensa'],
    ['removed', 'Removida'],
    ['restored', 'Restabelecida'],
    ['unknown', 'Aguardando confirmação'],
  ])('shows the last installation transition (%s)', async (installationState, label) => {
    openIntegration('admin', { initialStatus: { ...status, installationState } })
    expect(await screen.findByText(label)).toBeTruthy()
  })

  it.each(['active', 'restored'] as const)(
    'allows synchronization while the installation is %s',
    async (installationState) => {
      openIntegration('admin', {
        initialStatus: { ...status, installationState, installationOperational: true },
      })

      await screen.findByText(installationState === 'active' ? 'Ativa' : 'Restabelecida')
      expect(
        screen.getByRole<HTMLButtonElement>('button', { name: 'Sincronizar repositórios' }).disabled
      ).toBe(false)
    }
  )

  it.each(['suspended', 'removed', 'unknown'] as const)(
    'does not start synchronization while the installation is %s',
    async (installationState) => {
      const { requests } = openIntegration('admin', {
        initialStatus: {
          ...status,
          installationState,
          installationOperational: false,
        },
      })
      await screen.findByText(
        installationState === 'suspended'
          ? 'Suspensa'
          : installationState === 'removed'
            ? 'Removida'
            : 'Aguardando confirmação'
      )
      const button = screen.getByRole<HTMLButtonElement>('button', {
        name: 'Sincronizar repositórios',
      })

      expect(button.disabled).toBe(true)
      fireEvent.click(button)
      expect(requests.mock.calls.some(([input]) => apiPath(input) === syncPath)).toBe(false)
    }
  )

  it('shows an unconfigured installation with no deliveries or pending repositories', async () => {
    openIntegration('teacher', {
      initialStatus: {
        ...status,
        installationConfigured: false,
        installationOperational: false,
        lastWebhookAt: null,
        integratedCount: 0,
        pendingRepositories: [],
      },
    })

    expect(await screen.findByText('Não configurada')).toBeTruthy()
    expect(screen.getByText('Nenhuma entrega recebida')).toBeTruthy()
    expect(screen.getByText('Nenhum repositório pendente')).toBeTruthy()
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Sincronizar repositórios' }).disabled
    ).toBe(true)
  })

  it('runs a single batch, revalidates counts and keeps the individual results visible', async () => {
    let resolveResponse!: (response: Response) => void
    const syncResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve
    })
    const { requests } = openIntegration('mentor', { syncResponse })
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Sincronizar repositórios',
    })
    fireEvent.click(button)
    fireEvent.click(button)
    expect(button.disabled).toBe(true)

    await act(async () =>
      resolveResponse(
        Response.json({
          ok: true,
          data: [
            { repositoryId: 'repo-1', url: pendingUrl, status: 'integrated' },
            {
              repositoryId: 'previously-integrated',
              url: 'https://github.com/acme/removed',
              status: 'outsideInstallation',
            },
            { repositoryId: 'repo-3', url: null, status: 'error' },
          ],
        })
      )
    )
    expect(requests.mock.calls.filter(([input]) => apiPath(input) === syncPath)).toEqual([
      [
        expect.stringMatching(/\/github\/integration\/repositories\/sync$/),
        expect.objectContaining({ method: 'POST' }),
      ],
    ])

    const results = await screen.findByRole('list', { name: 'Resultado da sincronização' })
    const [integrated, outside, failed] = within(results).getAllByRole('listitem')
    expect(integrated.textContent).toContain(pendingUrl)
    expect(integrated.textContent).toContain('Integrado')
    expect(outside.textContent).toContain('https://github.com/acme/removed')
    expect(outside.textContent).toContain('Fora da instalação')
    expect(failed.textContent).toContain('URL indisponível')
    expect(failed.textContent).toContain('Erro na sincronização')
    expect((await screen.findByText('4')).previousElementSibling?.textContent).toBe('Integrados')
    expect(screen.getByText('1').previousElementSibling?.textContent).toBe('Pendentes')
    expect(button.disabled).toBe(false)
  })

  it('reports a failed batch and allows retry', async () => {
    openIntegration('admin', {
      syncResponse: Promise.resolve(Response.json({ ok: false }, { status: 500 })),
    })
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Sincronizar repositórios',
    })
    fireEvent.click(button)

    expect(await screen.findByText('Não foi possível sincronizar os repositórios.')).toBeTruthy()
    expect(button.disabled).toBe(false)
  })

  it('refreshes and blocks another batch when the installation becomes suspended', async () => {
    openIntegration('admin', {
      syncResponse: Promise.resolve(Response.json({ ok: false }, { status: 400 })),
      statusAfterSync: {
        ...status,
        installationState: 'suspended',
        installationOperational: false,
      },
    })
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Sincronizar repositórios',
    })
    fireEvent.click(button)

    expect(await screen.findByText('Suspensa')).toBeTruthy()
    expect(button.disabled).toBe(true)
  })

  it('keeps another batch blocked if revalidation fails after an unavailable installation', async () => {
    openIntegration('admin', {
      syncResponse: Promise.resolve(
        Response.json({ errKey: 'resourceInUseErrKey' }, { status: 400 })
      ),
      statusAfterSync: 'failed',
    })
    const button = await screen.findByRole<HTMLButtonElement>('button', {
      name: 'Sincronizar repositórios',
    })
    fireEvent.click(button)

    expect(await screen.findByText('Não foi possível sincronizar os repositórios.')).toBeTruthy()
    await waitFor(() => expect(button.disabled).toBe(true))
  })

  it('redirects students to the home page without a navigation entry or integration request', async () => {
    const { requests, router } = openIntegration('student')

    expect(await screen.findByRole('heading', { name: 'Olá, Ana.' })).toBeTruthy()
    expect(router.state.location.pathname).toBe('/')
    expect(screen.queryByRole('link', { name: 'Integração GitHub' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sincronizar repositórios' })).toBeNull()
    expect(requests.mock.calls.some(([input]) => apiPath(input) === statusPath)).toBe(false)
  })
})
