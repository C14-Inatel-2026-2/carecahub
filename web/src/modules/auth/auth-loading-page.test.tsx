// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { appRoutes } from '@/router/routes'
import { AuthLoadingPage, authLoadingRoute } from './auth-loading-page'

const userState = vi.hoisted(() => ({ user: { id: 'user-1' } as { id: string } | undefined }))

vi.mock('@/components/holographic-card', () => ({
  HolographicCard: () => <div data-testid='holographic-card' />,
}))

vi.mock('@/stores/use-user', () => ({
  useUser: <T,>(selector: (state: typeof userState) => T) => selector(userState),
}))

function renderLoadingPage(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path={appRoutes.authLoading} element={<AuthLoadingPage />} />
        <Route path={appRoutes.login} element={<p>Login</p>} />
        <Route path={appRoutes.home} element={<p>Início</p>} />
        <Route path={appRoutes.projects} element={<p>Projetos</p>} />
      </Routes>
    </MemoryRouter>
  )
}

describe('AuthLoadingPage', () => {
  beforeEach(() => {
    userState.user = { id: 'user-1' }
    vi.useFakeTimers()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('redirects unauthenticated visitors to login', () => {
    userState.user = undefined

    renderLoadingPage(appRoutes.authLoading)

    expect(screen.getByText('Login')).toBeTruthy()
  })

  it('redirects to a safe destination after the loading delay', () => {
    renderLoadingPage(`${appRoutes.authLoading}?next=${encodeURIComponent(appRoutes.projects)}`)

    expect(screen.getByText('Aguarde um momento, estamos carregando seus dados...')).toBeTruthy()

    act(() => vi.advanceTimersByTime(2000))

    expect(screen.getByText('Projetos')).toBeTruthy()
  })

  it('falls back to home for a missing or unsafe destination', () => {
    renderLoadingPage(`${appRoutes.authLoading}?next=${encodeURIComponent('//external.example')}`)

    act(() => vi.advanceTimersByTime(2000))

    expect(screen.getByText('Início')).toBeTruthy()
  })

  it('falls back to home when the destination is the loading route itself', () => {
    renderLoadingPage(`${appRoutes.authLoading}?next=${encodeURIComponent(appRoutes.authLoading)}`)

    act(() => vi.advanceTimersByTime(2000))

    expect(screen.getByText('Início')).toBeTruthy()
  })

  it('builds a loading route with a safe encoded destination', () => {
    expect(authLoadingRoute(appRoutes.projects)).toBe(
      `${appRoutes.authLoading}?next=${encodeURIComponent(appRoutes.projects)}`
    )
    expect(authLoadingRoute('//external.example')).toBe(
      `${appRoutes.authLoading}?next=${encodeURIComponent(appRoutes.home)}`
    )
  })
})
