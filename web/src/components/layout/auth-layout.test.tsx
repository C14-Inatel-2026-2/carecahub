// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUser } from '@/stores/use-user'
import { AuthLayout, shouldShowScrollFade } from './auth-layout'

vi.mock('./app-sidebar', () => ({
  AppSidebar: () => <aside data-slot='app-sidebar' />,
}))

vi.mock('@/api', () => ({
  useList: () => ({ unreadCount: 2 }),
  useGet: () => ({
    data: {
      gitHubDetails: { avatarUrl: 'https://avatars.githubusercontent.com/u/1' },
    },
  }),
}))

vi.mock('@/lib/use-mobile', () => ({ useIsMobile: () => false }))

const student = {
  id: 'student-1',
  name: 'Ana',
  email: 'ana@example.com',
  role: 'student',
  githubConnected: false,
  githubAppEnabled: true,
  githubName: 'ana-legacy',
} as const

function renderRoutes(path = '/') {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route index element={<Link to='/activities'>Página interna</Link>} />
          <Route path='activities' element={<p>Atividades</p>} />
          <Route path='profile' element={<p>Meu perfil</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  )
}

describe('AuthLayout', () => {
  beforeEach(() => {
    useUser.setState({ user: undefined, isLoading: true })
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

  it('shows the scroll fade only while more content is available below', () => {
    expect(shouldShowScrollFade({ clientHeight: 400, scrollHeight: 800, scrollTop: 0 })).toBe(true)
    expect(shouldShowScrollFade({ clientHeight: 400, scrollHeight: 800, scrollTop: 400 })).toBe(
      false
    )
    expect(shouldShowScrollFade({ clientHeight: 400, scrollHeight: 400, scrollTop: 0 })).toBe(false)
  })

  it('wraps authenticated routes in a sidebar-styled content panel', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          ...student,
          githubConnected: true,
        })
      )
    )
    const { container } = render(renderRoutes())
    await screen.findByRole('link', { name: 'Página interna' })
    const html = container.innerHTML

    expect(html).toContain('data-slot="app-content-panel"')
    expect(html).toContain('bg-sidebar')
    expect(html).toContain('ring-sidebar-border')
    expect(html).toContain('h-svh')
    expect(html).toContain('overflow-y-auto')
    expect(html).toContain('data-slot="mobile-navigation-header"')
    expect(html).toContain('aria-label="Abrir menu"')
    expect(html).toContain('aria-label="Ver notificações"')
    expect(html).toContain('aria-label="Abrir menu da conta"')
    expect(html).toContain('2 notificações não lidas')
    expect(html).toContain('href="/notifications"')
    expect(html).toContain('src="https://avatars.githubusercontent.com/u/1"')
    expect(html).toContain('alt="Ana"')
    expect(html).toContain('Página interna')
  })

  it('waits for the authenticated session and keeps Agora não dismissed through navigation', async () => {
    const session = Promise.withResolvers<Response>()
    useUser.setState({ user: student, isLoading: false })
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(session.promise))

    render(renderRoutes())

    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => session.resolve(Response.json(student)))

    await screen.findByRole('dialog', { name: 'Vincular conta do GitHub' })
    fireEvent.click(screen.getByRole('button', { name: 'Agora não' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    fireEvent.click(screen.getByRole('link', { name: 'Página interna' }))

    expect(screen.getByText('Atividades')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it.each([
    { ...student, githubAppEnabled: false },
    { ...student, role: 'admin' },
    { ...student, role: 'teacher' },
    { ...student, role: 'mentor' },
    { ...student, githubConnected: true },
  ])('leaves the application accessible for $role with linked=$githubConnected', async (user) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(user)))

    render(renderRoutes())

    expect(await screen.findByRole('link', { name: 'Página interna' })).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('leaves the profile available to show a callback failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(student)))

    render(renderRoutes('/profile?github=failed'))

    expect(await screen.findByText('Meu perfil')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
