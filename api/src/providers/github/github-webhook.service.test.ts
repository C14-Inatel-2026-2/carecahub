import { createHmac } from 'node:crypto'
import { Logger } from '@nestjs/common'
import { Pool, type QueryConfig } from 'pg'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { type GitHubWebhookInput, GitHubWebhookService } from './github-webhook.service'

const secret = 'test-webhook-secret'
const deliveryId = '9ee7cd30-029b-11ef-9083-b37a751e59bf'
const push = Buffer.from(
  '{ "installation": { "id": 42 }, "repository": { "id": 123 }, "commits": [{"message":"é"}] }',
)

function signed(rawBody = push, eventName = 'push') {
  return {
    rawBody,
    signature: `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`,
    eventName,
    deliveryId,
  } satisfies GitHubWebhookInput
}

function queryText(input: QueryConfig | string): string {
  return typeof input === 'string' ? input : input.text
}

describe('GitHubWebhookService', () => {
  const originalEnabled = env.GITHUB_APP_ENABLED
  const originalSecret = env.GITHUB_APP_WEBHOOK_SECRET
  const originalInstallationId = env.GITHUB_APP_INSTALLATION_ID
  let database: DrizzleService
  let service: GitHubWebhookService

  beforeEach(() => {
    env.GITHUB_APP_ENABLED = true
    env.GITHUB_APP_WEBHOOK_SECRET = secret
    env.GITHUB_APP_INSTALLATION_ID = '42'
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test')
    database = new DrizzleService()
    service = new GitHubWebhookService(database)
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await database.onModuleDestroy()
    vi.unstubAllEnvs()
    env.GITHUB_APP_ENABLED = originalEnabled
    env.GITHUB_APP_WEBHOOK_SECRET = originalSecret
    env.GITHUB_APP_INSTALLATION_ID = originalInstallationId
  })

  function trackDeliveries(repositoryExists = true) {
    const rows = new Map<unknown, unknown[]>()
    const lookup = vi.fn()
    const log = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {})
    vi.spyOn(Pool.prototype, 'query').mockImplementation(async (input, params) => {
      const sql = queryText(input)
      if (sql.startsWith('select') && sql.includes('from "Repository"')) {
        lookup(sql, params)
        return { rows: repositoryExists ? [['repository-row-id']] : [] }
      }
      if (sql.startsWith('insert into "GitHubWebhookDelivery"')) {
        if (!params) throw new Error('Missing delivery parameters')
        const existing = rows.get(params[0])
        const hasInstallationUpdatedAt =
          typeof params[7] === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(params[7])
        const persisted = params.slice(0, hasInstallationUpdatedAt ? 8 : 7)
        if (existing) {
          if (
            sql.includes('on conflict ("delivery_id") do update set') &&
            existing[5] === 'ignored'
          ) {
            rows.set(params[0], persisted)
            return { rows: [[params[0]]] }
          }
          return { rows: [] }
        }
        rows.set(params[0], persisted)
        return { rows: [[params[0]]] }
      }
      throw new Error('Unexpected webhook database query')
    })
    const diagnostics = () =>
      log.mock.calls.flat().filter((value) => String(value).startsWith('Received GitHub '))
    return { rows, lookup, diagnostics }
  }

  it('persists the sanitized push envelope once across concurrent redeliveries', async () => {
    const { rows, lookup, diagnostics } = trackDeliveries()

    const results = await Promise.all([service.receive(signed()), service.receive(signed())])

    expect(results.map(({ duplicate }) => duplicate).sort()).toEqual([false, true])
    expect(results.map(({ outcome }) => outcome)).toEqual(['ignored', 'ignored'])
    expect([...rows.values()]).toEqual([
      [deliveryId, 'push', null, 123n, expect.any(String), 'ignored'],
    ])
    expect(lookup).toHaveBeenCalledWith(
      expect.stringMatching(/"github_repository_id" = \$1.*"Repository"."deleted_at" is null/),
      [123n, 1],
    )
    expect(diagnostics()).toEqual(['Received GitHub push webhook'])
  })

  it('matches and persists exact GitHub IDs above the JavaScript safe integer limit', async () => {
    env.GITHUB_APP_INSTALLATION_ID = '9007199254740999'
    const { rows, lookup, diagnostics } = trackDeliveries()
    const payload = Buffer.from(
      '{"installation":{"id":9007199254740999},"repository":{"id":9223372036854775807}}',
    )

    await expect(service.receive(signed(payload))).resolves.toEqual({
      duplicate: false,
      outcome: 'ignored',
    })
    expect(lookup.mock.calls[0]?.[1]).toEqual([9223372036854775807n, 1])
    expect(rows.get(deliveryId)?.[3]).toBe(9223372036854775807n)
    expect(diagnostics()).toEqual(['Received GitHub push webhook'])
  })

  it('ignores a repository ID outside the database bigint range', async () => {
    const { rows, lookup, diagnostics } = trackDeliveries()
    const payload = Buffer.from(
      '{"installation":{"id":42},"repository":{"id":9223372036854775808}}',
    )

    await expect(service.receive(signed(payload))).resolves.toEqual({
      duplicate: false,
      outcome: 'ignored',
    })
    expect(rows.get(deliveryId)?.[3]).toBeNull()
    expect(lookup).not.toHaveBeenCalled()
    expect(diagnostics()).toEqual([])
  })

  it.each([
    ['altered body', { ...signed(), rawBody: Buffer.from('{ malformed') }, 401],
    ['altered signature', { ...signed(), signature: `sha256=${'0'.repeat(64)}` }, 401],
    ['missing signature', { ...signed(), signature: undefined }, 401],
    ['malformed signature', { ...signed(), signature: 'sha256=aa' }, 401],
    ['duplicate event header', { ...signed(), eventName: ['push', 'ping'] }, 400],
    ['malformed event header', { ...signed(), eventName: 'push, ping' }, 400],
    ['missing event header', { ...signed(), eventName: undefined }, 400],
    ['malformed delivery header', { ...signed(), deliveryId: 'not-a-guid' }, 400],
    ['missing delivery header', { ...signed(), deliveryId: undefined }, 400],
    ['missing raw body', { ...signed(), rawBody: undefined }, 400],
  ] as const)('rejects %s before parsing or persistence', async (_name, input, status) => {
    const query = vi.spyOn(Pool.prototype, 'query')
    const parse = vi.spyOn(JSON, 'parse')

    await expect(service.receive(input)).rejects.toMatchObject({ status })

    expect(parse.mock.calls.some(([body]) => body === input.rawBody?.toString())).toBe(false)
    expect(query).not.toHaveBeenCalled()
  })

  it('rejects a valid digest with an uppercase algorithm prefix', async () => {
    const { rows } = trackDeliveries()
    const input = signed()

    await expect(
      service.receive({ ...input, signature: input.signature.replace('sha256=', 'SHA256=') }),
    ).rejects.toMatchObject({ status: 401 })
    expect(rows.size).toBe(0)
  })

  it('accepts uppercase hexadecimal digits with the lowercase algorithm prefix', async () => {
    trackDeliveries()
    const input = signed()
    const [, digest] = input.signature.split('=')

    await expect(
      service.receive({ ...input, signature: `sha256=${digest.toUpperCase()}` }),
    ).resolves.toEqual({ duplicate: false, outcome: 'ignored' })
  })

  it('rejects all intake when disabled even if a secret remains configured', async () => {
    env.GITHUB_APP_ENABLED = false
    const query = vi.spyOn(Pool.prototype, 'query')
    await expect(service.receive(signed())).rejects.toMatchObject({ status: 404 })
    expect(query).not.toHaveBeenCalled()
  })

  it.each(['created', 'suspend', 'deleted', 'unsuspend'])(
    'records the configured installation for %s once, without changing state on duplicate',
    async (action) => {
      const { rows } = trackDeliveries()
      const input = signed(
        Buffer.from(
          JSON.stringify({ installation: { id: 42, updated_at: '2026-11-29T12:00:00Z' }, action }),
        ),
        'installation',
      )
      await expect(service.receive(input)).resolves.toEqual({
        duplicate: false,
        outcome: 'processed',
      })
      await expect(service.receive(input)).resolves.toMatchObject({ duplicate: true })
      expect(rows.get(deliveryId)).toContain(42n)
      expect(rows.get(deliveryId)).toContain('2026-11-29T12:00:00.000Z')
      expect(rows.size).toBe(1)
    },
  )

  it('promotes a previously ignored installation delivery when GitHub redelivers it', async () => {
    const { rows, diagnostics } = trackDeliveries()
    const input = signed(
      Buffer.from(
        JSON.stringify({
          installation: { id: 42, updated_at: '2026-11-29T12:00:00Z' },
          action: 'created',
        }),
      ),
      'installation',
    )

    env.GITHUB_APP_INSTALLATION_ID = '99'
    await expect(service.receive(input)).resolves.toEqual({ duplicate: false, outcome: 'ignored' })

    env.GITHUB_APP_INSTALLATION_ID = '42'
    await expect(service.receive(input)).resolves.toEqual({
      duplicate: false,
      outcome: 'processed',
    })
    expect(rows.get(deliveryId)).toContain(42n)
    expect(diagnostics()).toEqual(['Received GitHub installation webhook'])
  })

  it('fails closed when the webhook secret is absent', async () => {
    env.GITHUB_APP_WEBHOOK_SECRET = undefined
    const query = vi.spyOn(Pool.prototype, 'query')
    await expect(service.receive(signed())).rejects.toMatchObject({ status: 401 })
    expect(query).not.toHaveBeenCalled()
  })

  it.each(['{ malformed', 'null', '[]'])('rejects a signed non-object body %s', async (payload) => {
    const query = vi.spyOn(Pool.prototype, 'query')

    await expect(service.receive(signed(Buffer.from(payload)))).rejects.toMatchObject({
      status: 400,
    })
    expect(query).not.toHaveBeenCalled()
  })

  it.each([
    ['unknown event', 'issues', 42, 123, true, false],
    ['unexpected installation', 'push', 99, 123, true, false],
    ['foreign lifecycle event', 'installation', 99, undefined, true, false],
    ['missing installation', 'push', undefined, 123, true, false],
    ['untracked repository', 'push', 42, 123, false, true],
    ['missing repository', 'push', 42, undefined, true, false],
  ] as const)(
    'records %s without dispatching it',
    async (_name, event, installationId, repositoryId, repositoryExists, shouldLookup) => {
      const { rows, lookup, diagnostics } = trackDeliveries(repositoryExists)
      const rawBody = Buffer.from(
        JSON.stringify({
          action: 'opened\nprivate-value',
          installation: { id: installationId },
          repository: { id: repositoryId },
          body: 'private-value',
        }),
      )

      expect(await service.receive(signed(rawBody, event))).toEqual({
        duplicate: false,
        outcome: 'ignored',
      })
      expect([...rows.values()]).toEqual([
        [
          deliveryId,
          event,
          null,
          repositoryId === undefined ? null : 123n,
          expect.any(String),
          'ignored',
        ],
      ])
      expect(lookup).toHaveBeenCalledTimes(shouldLookup ? 1 : 0)
      expect(diagnostics()).toEqual([])
    },
  )

  it.each([
    ['installation', '{"installation":{"id":42},"action":"created"}', 'created', null],
    [
      'installation_repositories',
      '{"installation":{"id":42},"action":"added","repositories_added":[{"id":123}]}',
      'added',
      null,
    ],
    [
      'pull_request',
      '{"installation":{"id":42},"repository":{"id":123},"action":"opened"}',
      'opened',
      123n,
    ],
  ] as const)(
    'dispatches %s for diagnostics only',
    async (event, payload, action, repositoryId) => {
      const { rows, diagnostics } = trackDeliveries()

      const outcome = event === 'installation' ? 'processed' : 'ignored'
      await expect(service.receive(signed(Buffer.from(payload), event))).resolves.toEqual({
        duplicate: false,
        outcome,
      })
      expect([...rows.values()]).toEqual([
        [
          deliveryId,
          event,
          action,
          repositoryId,
          expect.any(String),
          outcome,
          ...(event === 'installation' ? [42n] : []),
        ],
      ])
      expect(diagnostics()).toEqual([`Received GitHub ${event} webhook`])
    },
  )
})
