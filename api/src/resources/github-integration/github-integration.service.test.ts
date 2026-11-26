import { Pool, type QueryConfig } from 'pg'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubIntegrationService } from './github-integration.service'

const originalEnabled = env.GITHUB_APP_ENABLED
let database: DrizzleService

function queryText(input: QueryConfig | string): string {
  return typeof input === 'string' ? input : input.text
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test')
  database = new DrizzleService()
})

afterEach(async () => {
  await database.onModuleDestroy()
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
      lastWebhookAt: new Date(receivedAt),
      integratedCount: 2,
      pendingRepositories: [pending],
    })
    expect(query).toHaveBeenCalledTimes(3)
  })

  it('continues after a lookup failure, clears mappings outside the installation and can be repeated', async () => {
    const failing = { id: 'failing-repo', url: 'https://github.com/acme/failing' }
    const installed = { id: 'installed-repo', url: 'https://github.com/acme/installed' }
    const outside = { id: 'outside-repo', url: 'https://github.com/other/outside' }
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input, params) => {
      const sql = queryText(input)
      if (sql.startsWith('select')) {
        return {
          rows: [
            [failing.id, failing.url],
            [installed.id, installed.url],
            [outside.id, outside.url],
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
      { repositoryId: failing.id, status: 'error' },
      { repositoryId: installed.id, status: 'integrated' },
      { repositoryId: outside.id, status: 'outsideInstallation' },
    ]

    expect(await service.syncRepositories()).toEqual(expected)
    expect(await service.syncRepositories()).toEqual(expected)
    const updates = query.mock.calls.filter(([input]) => queryText(input).startsWith('update'))
    expect(updates.map(([, params]) => params)).toEqual([
      [9007199254740999n, expect.any(String), installed.id, installed.url],
      [null, expect.any(String), outside.id, outside.url],
      [9007199254740999n, expect.any(String), installed.id, installed.url],
      [null, expect.any(String), outside.id, outside.url],
    ])
    expect(updates[0]?.[0]).toMatchObject({
      text: expect.stringMatching(
        /set "github_repository_id" = \$1, "updated_at" = \$2 where .*"url" = \$4.*"deleted_at" is null/,
      ),
    })
  })

  it('reports an error if a repository is removed or its URL changes during reconciliation', async () => {
    vi.spyOn(Pool.prototype, 'query')
      .mockImplementationOnce(async () => ({
        rows: [['racing-repo', 'https://github.com/acme/racing']],
      }))
      .mockImplementationOnce(async () => ({ rows: [] }))
    const getInstalledRepositoryStrict = vi.fn().mockResolvedValue({ id: '123' })
    const service = new GitHubIntegrationService(database, {
      getInstalledRepositoryStrict,
    } as never)

    expect(await service.syncRepositories()).toEqual([
      { repositoryId: 'racing-repo', status: 'error' },
    ])
  })
})
