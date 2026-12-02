import { Pool, type QueryConfig } from 'pg'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubIntegrationService } from './github-integration.service'

const originalInstallationId = env.GITHUB_APP_INSTALLATION_ID
const originalEnabled = env.GITHUB_APP_ENABLED
let database: DrizzleService

function queryText(input: QueryConfig | string): string {
  return typeof input === 'string' ? input : input.text
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test')
  env.GITHUB_APP_INSTALLATION_ID = '42'
  database = new DrizzleService()
})

afterEach(async () => {
  await database.onModuleDestroy()
  env.GITHUB_APP_INSTALLATION_ID = originalInstallationId
  env.GITHUB_APP_ENABLED = originalEnabled
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('GitHubIntegrationService', () => {
  it('reports configuration, latest webhook and repository counts without GitHub IDs', async () => {
    env.GITHUB_APP_ENABLED = true
    const receivedAt = '2026-11-26T13:00:00.000Z'
    const pending = { id: 'pending-repo', url: 'https://github.com/acme/pending' }
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input) => {
      const sql = queryText(input)
      if (sql.includes('installation_id')) return { rows: [] }
      if (sql.includes('count(*)') && sql.includes('"github_repository_id" is not null')) {
        return { rows: [[2]] }
      }
      if (sql.includes('"github_repository_id" is null'))
        return { rows: [[pending.id, pending.url]] }
      if (sql.includes('order by "GitHubWebhookDelivery"."received_at" desc limit')) {
        return { rows: [[receivedAt]] }
      }
      throw new Error('Unexpected query')
    })
    const service = new GitHubIntegrationService(database, {} as never)

    expect(await service.getStatus()).toEqual({
      ok: true,
      installationConfigured: true,
      installationOperational: false,
      installationState: 'unknown',
      lastWebhookAt: new Date(receivedAt),
      integratedCount: 2,
      pendingRepositories: [pending],
    })
    expect(query).toHaveBeenCalledTimes(4)
  })

  it.each([
    ['created', 'active'],
    ['suspend', 'suspended'],
    ['deleted', 'removed'],
    ['unsuspend', 'restored'],
  ])('shows %s from the latest scoped lifecycle delivery as %s', async (action, state) => {
    env.GITHUB_APP_ENABLED = true
    vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input, params) => {
      const sql = queryText(input)
      if (!sql.includes('installation_id')) return { rows: [] }
      expect(sql).toMatch(
        /where .*installation_id.*event_name.*action.*order by .*received_at.*desc/,
      )
      expect(sql).toContain('installation_updated_at')
      expect(sql).toContain("= 'deleted'")
      expect(sql).toContain("= 'created'")
      expect(params).toEqual([42n, 'installation', 'created', 'suspend', 'deleted', 'unsuspend', 1])
      return { rows: [[action]] }
    })
    expect(await new GitHubIntegrationService(database, {} as never).getStatus()).toMatchObject({
      installationState: state,
      installationOperational: state === 'active' || state === 'restored',
    })
  })

  it.each(['suspend', 'deleted'] as const)(
    'refuses a batch sync when the installation is %s',
    async (action) => {
      env.GITHUB_APP_ENABLED = true
      vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input) => {
        if (queryText(input).includes('installation_id')) return { rows: [[action]] }
        throw new Error('Repository lookup must not start')
      })
      const getInstalledRepositoryStrict = vi.fn()
      const service = new GitHubIntegrationService(database, {
        getInstalledRepositoryStrict,
      } as never)

      await expect(service.syncRepositories()).resolves.toEqual({
        ok: false,
        errKey: 'resourceInUseErrKey',
      })
      expect(getInstalledRepositoryStrict).not.toHaveBeenCalled()
    },
  )

  it('refuses a batch sync until an installation lifecycle delivery confirms it', async () => {
    env.GITHUB_APP_ENABLED = true
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input) => {
      if (queryText(input).includes('installation_id')) return { rows: [] }
      throw new Error('Repository lookup must not start')
    })
    const getInstalledRepositoryStrict = vi.fn()
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)

    await expect(service.syncRepositories()).resolves.toEqual({
      ok: false,
      errKey: 'resourceInUseErrKey',
    })
    expect(getInstalledRepositoryStrict).not.toHaveBeenCalled()
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('refuses a batch sync when the GitHub App is disabled without querying GitHub', async () => {
    env.GITHUB_APP_ENABLED = false
    const query = vi.spyOn(Pool.prototype, 'query')
    const getInstalledRepositoryStrict = vi.fn()
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)

    await expect(service.syncRepositories()).resolves.toEqual({
      ok: false,
      errKey: 'resourceInUseErrKey',
    })
    expect(query).not.toHaveBeenCalled()
    expect(getInstalledRepositoryStrict).not.toHaveBeenCalled()
  })

  it('returns safe display URLs for pending repositories with legacy URL values', async () => {
    vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input) => {
      if (queryText(input).includes('"github_repository_id" is null')) {
        return {
          rows: [
            ['credential', 'https://user:test-password@github.com/acme/credential'],
            ['query', 'https://github.com/acme/query?token=test-query#test-fragment'],
            ['malformed', 'malformed legacy data test-secret'],
          ],
        }
      }
      return { rows: [] }
    })
    const service = new GitHubIntegrationService(database, {} as never)

    expect(await service.getStatus()).toMatchObject({
      pendingRepositories: [
        { id: 'credential', url: 'https://github.com/acme/credential' },
        { id: 'query', url: 'https://github.com/acme/query' },
        { id: 'malformed', url: null },
      ],
    })
  })

  it('continues after a lookup failure, clears mappings outside the installation and can be repeated', async () => {
    env.GITHUB_APP_ENABLED = true
    const failing = { id: 'failing-repo', url: 'https://github.com/acme/failing' }
    const installed = { id: 'installed-repo', url: 'https://github.com/acme/installed' }
    const outside = {
      id: 'outside-repo',
      url: 'https://user:credential@github.com/other/outside?secret=value#fragment',
    }
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input, params) => {
      const sql = queryText(input)
      if (sql.includes('installation_id')) return { rows: [['created']] }
      if (sql.startsWith('select')) {
        return {
          rows: [
            [failing.id, failing.url, '41'],
            [installed.id, installed.url, '41'],
            [outside.id, outside.url, '41'],
          ],
        }
      }
      return { rows: [[params?.[2]]] }
    })
    const getInstalledRepositoryStrict = vi.fn(async (url: string) => {
      if (url === failing.url) throw new Error('test-provider-secret')
      if (url === installed.url) return { id: '9007199254740999' }
      if (url === outside.url) return null
      throw new Error('Unexpected URL')
    })
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)
    const expected = [
      { repositoryId: failing.id, url: failing.url, status: 'error' },
      { repositoryId: installed.id, url: installed.url, status: 'integrated' },
      {
        repositoryId: outside.id,
        url: 'https://github.com/other/outside',
        status: 'outsideInstallation',
      },
    ]

    expect(await service.syncRepositories()).toEqual({ ok: true, data: expected })
    expect(await service.syncRepositories()).toEqual({ ok: true, data: expected })
    const updates = query.mock.calls.filter(([input]) => queryText(input).startsWith('update'))
    expect(updates.map(([, params]) => params)).toEqual([
      [9007199254740999n, expect.any(String), installed.id, installed.url, '41'],
      [null, expect.any(String), outside.id, outside.url, '41'],
      [9007199254740999n, expect.any(String), installed.id, installed.url, '41'],
      [null, expect.any(String), outside.id, outside.url, '41'],
    ])
    expect(updates[0]?.[0]).toMatchObject({
      text: expect.stringMatching(
        /set "github_repository_id" = \$1, "updated_at" = \$2 where .*"url" = \$4.*"deleted_at" is null/,
      ),
    })
  })

  it('keeps the first committed mapping when an overlapping sync finishes with a stale result', async () => {
    env.GITHUB_APP_ENABLED = true
    const repositoryId = 'overlapping-repo'
    const url = 'https://github.com/acme/overlapping'
    let revision = '41'
    let githubRepositoryId = null as bigint | null
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input, params) => {
      const sql = queryText(input)
      if (sql.includes('installation_id')) return { rows: [['created']] }
      if (sql.startsWith('select')) return { rows: [[repositoryId, url, revision]] }
      if (sql.includes('xmin::text') && params?.[4] !== revision) return { rows: [] }
      githubRepositoryId = params?.[0]
      revision = '42'
      return { rows: [[repositoryId]] }
    })
    let signalOlderLookup!: () => void
    let finishOlderLookup!: (repository: { id: string }) => void
    const olderLookupStarted = new Promise<void>((resolve) => {
      signalOlderLookup = resolve
    })
    const olderLookup = new Promise<{ id: string }>((resolve) => {
      finishOlderLookup = resolve
    })
    const getInstalledRepositoryStrict = vi
      .fn()
      .mockImplementationOnce(() => {
        signalOlderLookup()
        return olderLookup
      })
      .mockResolvedValueOnce({ id: '222' })
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)

    const olderSync = service.syncRepositories()
    await olderLookupStarted
    expect(await service.syncRepositories()).toEqual({
      ok: true,
      data: [{ repositoryId, url, status: 'integrated' }],
    })
    finishOlderLookup({ id: '111' })

    expect(await olderSync).toEqual({
      ok: true,
      data: [{ repositoryId, url, status: 'error' }],
    })
    expect(githubRepositoryId).toBe(222n)
    const updates = query.mock.calls.filter(([input]) => queryText(input).startsWith('update'))
    expect(updates.map(([, params]) => params?.[4])).toEqual(['41', '41'])
  })

  it('reports an error if a repository is removed or its URL changes during reconciliation', async () => {
    env.GITHUB_APP_ENABLED = true
    vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input) => {
      const sql = queryText(input)
      if (sql.includes('installation_id')) return { rows: [['created']] }
      if (sql.startsWith('select')) {
        return { rows: [['racing-repo', 'https://github.com/acme/racing', '41']] }
      }
      return { rows: [] }
    })
    const getInstalledRepositoryStrict = vi.fn().mockResolvedValue({ id: '123' })
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)

    expect(await service.syncRepositories()).toEqual({
      ok: true,
      data: [
        { repositoryId: 'racing-repo', url: 'https://github.com/acme/racing', status: 'error' },
      ],
    })
  })
})
