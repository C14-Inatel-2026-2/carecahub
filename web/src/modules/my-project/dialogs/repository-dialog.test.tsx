// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, expect, it, vi } from 'vitest'
import type { Group } from '@/types/group'
import { RepositoryDialog } from './repository-dialog'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([true, false])(
  'explains the saved integration status (integrated=%s)',
  async (githubIntegrated) => {
    const id = 'a3db9879-c0f8-4e21-a22b-5c8df3db688f'
    const repository = {
      id,
      url: 'https://github.com/acme/project',
      ownerId: id,
      commitCount: 0,
      branchCount: 0,
      githubIntegrated: true,
    }
    const group = { members: [{ id, name: 'Ana' }], project: { id } } as Group
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ ...repository, githubIntegrated }))
    )
    const success = vi.spyOn(toast, 'success')
    const onSaved = vi.fn()
    render(<RepositoryDialog group={group} repository={repository} onSaved={onSaved} />)
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    expect(success.mock.calls[0]?.[0]).toBe('Repositório atualizado')
    expect(JSON.stringify(success.mock.calls[0]).includes('Integração pendente')).toBe(
      !githubIntegrated
    )
  }
)
