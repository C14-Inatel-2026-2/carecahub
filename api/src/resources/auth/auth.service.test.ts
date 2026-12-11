import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { users } from '@db'
import { JwtService } from '@nestjs/jwt'
import { DrizzleQueryError, SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'
import { Response } from 'express'
import { afterEach, beforeEach, describe, it, vi } from 'vitest'
import { CacheService } from '@/providers/cache/cache.service'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubAppService } from '@/providers/github/github-app.service'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { MailService } from '@/providers/mail/mail.service'
import { ErrKeys, UserMetadata } from '@/types'
import { hashPassword } from '@/utils/password'
import { AuthService } from './auth.service'

describe('AuthService', () => {
  let service: AuthService
  let sign: ReturnType<typeof vi.fn>
  let verifyAsync: ReturnType<typeof vi.fn>
  const originalEnabled = env.GITHUB_APP_ENABLED
  const tickets = new Map<string, string>()
  afterEach(() => {
    env.GITHUB_APP_ENABLED = originalEnabled
  })
  let queryResults: unknown[]
  let cacheGet: ReturnType<typeof vi.fn>
  let cacheSet: ReturnType<typeof vi.fn>
  let cacheDelete: ReturnType<typeof vi.fn>
  let sendRegistrationVerificationCode: ReturnType<typeof vi.fn>
  let cacheSetGithubLink: ReturnType<typeof vi.fn>
  let cacheConsumeGithubLink: ReturnType<typeof vi.fn>
  let createUserAuthorizationUrl: ReturnType<typeof vi.fn>
  let exchangeUserAuthorization: ReturnType<typeof vi.fn>
  let updateValues: ReturnType<typeof vi.fn<(values: Partial<typeof users.$inferInsert>) => void>>
  let queryCondition: ReturnType<typeof vi.fn<(query: ReturnType<PgDialect['sqlToQuery']>) => void>>

  const githubState = randomBytes(32).toString('base64url')
  const githubIdentity = { id: '9007199254740993', login: 'verified-student' }
  const githubStateDigest = createHash('sha256').update(githubState).digest('hex')
  const linkIntent = randomBytes(32).toString('base64url')
  const githubLinkScope = `${githubStateDigest}:${createHash('sha256').update(linkIntent).digest('hex')}`
  const githubLinkState = { userId: 'user-1', codeVerifier: 'code-verifier' }

  class QueryResult<T> implements PromiseLike<T> {
    constructor(private readonly result: T) {}
    from() {
      return this
    }
    where(condition: SQL) {
      queryCondition(new PgDialect().sqlToQuery(condition))
      return this
    }
    set(values: Partial<typeof users.$inferInsert>) {
      updateValues(values)
      return this
    }
    values() {
      return this
    }
    returning() {
      return this
    }

    // biome-ignore lint/suspicious/noThenProperty: Drizzle query builders are awaitable
    then<TResult1 = T, TResult2 = never>(
      onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): PromiseLike<TResult1 | TResult2> {
      const execution =
        this.result instanceof Error ? Promise.reject(this.result) : Promise.resolve(this.result)
      return execution.then(onfulfilled, onrejected)
    }
  }

  const makePayload = (overrides: Partial<UserMetadata> = {}): UserMetadata => ({
    userId: 'user-1',
    role: 'student',
    name: 'Test User',
    ...overrides,
  })

  beforeEach(() => {
    env.GITHUB_APP_ENABLED = true
    tickets.clear()
    queryResults = []
    const nextQuery = () => new QueryResult(queryResults.shift())
    let calls = 0
    sign = vi.fn(() => {
      calls += 1
      return calls === 1 ? 'access-token' : 'refresh-token'
    })
    verifyAsync = vi.fn(async () => makePayload())
    cacheGet = vi.fn()
    cacheSet = vi.fn()
    cacheDelete = vi.fn()
    sendRegistrationVerificationCode = vi.fn()
    cacheSetGithubLink = vi.fn().mockResolvedValue(true)
    cacheConsumeGithubLink = vi.fn()
    updateValues = vi.fn()
    queryCondition = vi.fn()
    createUserAuthorizationUrl = vi.fn(({ state, codeChallenge }) => {
      const url = new URL('https://github.com/login/oauth/authorize')
      url.search = new URLSearchParams({ state, code_challenge: codeChallenge }).toString()
      return url.toString()
    })
    exchangeUserAuthorization = vi.fn().mockResolvedValue(githubIdentity)
    service = new AuthService(
      {
        db: { select: nextQuery, insert: nextQuery, update: nextQuery },
      } as unknown as DrizzleService,
      {
        get: cacheGet,
        set: cacheSet,
        delete: cacheDelete,
        setGithubLinkTicket: async (scope: string, userId: string, ttl: number) => {
          assert.equal(ttl, 60_000)
          tickets.set(scope, userId)
        },
        consumeGithubLinkTicket: async (scope: string) => {
          const userId = tickets.get(scope)
          tickets.delete(scope)
          return userId
        },
        setGithubLink: cacheSetGithubLink,
        consumeGithubLink: cacheConsumeGithubLink,
      } as unknown as CacheService,
      { sign, verifyAsync } as unknown as JwtService,
      { sendRegistrationVerificationCode } as unknown as MailService,
      {
        create: vi.fn(() => ({
          log: vi.fn(),
          warn: vi.fn(),
          error: vi.fn(),
        })),
      } as unknown as LoggerFactory,
      { createUserAuthorizationUrl, exchangeUserAuthorization } as unknown as GitHubAppService,
    )
  })

  it('generates access and refresh tokens', async () => {
    const result = await service.prepareNewTokens('user-1', makePayload())

    assert.deepStrictEqual(result, {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    })
    assert.strictEqual(sign.mock.calls.length, 2)
  })

  it('sends a code and keeps a registration pending until the email is confirmed', async () => {
    queryResults.push([{ id: 'classroom-1' }], [])

    const result = await service.register({
      name: 'Ana Silva',
      email: 'ana@example.com',
      registration: 12345,
      classroomId: '7f1a7a62-b0d8-4b97-a1d5-7922fc16d755',
      password: 'SenhaSegura1',
    })

    assert.equal(result.ok, true)
    assert.equal(cacheSet.mock.calls.length, 1)
    assert.equal(sendRegistrationVerificationCode.mock.calls.length, 1)
    assert.match(sendRegistrationVerificationCode.mock.calls[0][0].code, /^\d{6}$/)
    assert.equal(cacheSet.mock.calls[0][0].value.code, undefined)
    assert.equal(queryResults.length, 0)
  })

  it('creates and authenticates the student only after a valid registration code', async () => {
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const updatedAt = new Date('2026-01-01T00:00:00Z')
    let pendingRegistration: unknown
    cacheSet.mockImplementation(async ({ value }) => {
      pendingRegistration = value
    })
    cacheGet.mockImplementation(async () => pendingRegistration)
    queryResults.push(
      [{ id: 'classroom-1' }],
      [],
      [],
      [
        {
          id: 'student-1',
          groupId: null,
          name: 'Ana Silva',
          email: 'ana@example.com',
          role: 'student',
          status: 'active',
          githubName: null,
          githubUserId: null,
          two_factor: false,
          createdAt,
          updatedAt,
          deletedAt: null,
        },
      ],
    )

    const startResult = await service.register({
      name: 'Ana Silva',
      email: 'ana@example.com',
      registration: 12345,
      classroomId: '7f1a7a62-b0d8-4b97-a1d5-7922fc16d755',
      password: 'SenhaSegura1',
    })

    assert.equal(startResult.ok, true)
    const code = sendRegistrationVerificationCode.mock.calls[0][0].code
    const verificationId = cacheSet.mock.calls[0][0].scope
    const result = await service.confirmRegistration({ verificationId, code })

    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.user?.id, 'student-1')
      assert.equal(result.user?.role, 'student')
      assert.equal(result.user?.githubName, null)
      assert.equal(result.user?.githubConnected, false)
      assert.equal(result.twoFactorAuth, false)
    }
    assert.equal(cacheDelete.mock.calls.length, 1)
  })

  it('refreshes tokens with authentication claims instead of profile data', async () => {
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const updatedAt = new Date('2026-01-02T00:00:00Z')
    queryResults.push([
      {
        id: 'user-1',
        groupId: 'group-1',
        name: 'Test User',
        email: 'test@example.com',
        githubName: 'test-user',
        githubUserId: null,
        role: 'student',
        status: 'active',
        two_factor: false,
        createdAt,
        updatedAt,
        deletedAt: null,
      },
    ])

    const result = await service.refresh({ oldRefreshToken: 'old-refresh-token' })

    assert.equal(result.user.githubName, 'test-user')
    assert.equal(result.user.githubConnected, false)

    assert.deepEqual(sign.mock.calls[0][0], {
      userId: 'user-1',
      name: 'Test User',
      role: 'student',
    })
  })

  it('sets both authentication cookies', () => {
    const cookie = vi.fn()
    service.setResponseWithTokens({ cookie } as unknown as Response, {
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    })

    assert.strictEqual(cookie.mock.calls.length, 2)
    assert.strictEqual(cookie.mock.calls[0][2].domain, undefined)
  })

  it('clears both authentication cookies', () => {
    const clearCookie = vi.fn()
    service.clearTokenCookies({ clearCookie } as unknown as Response)

    assert.strictEqual(clearCookie.mock.calls.length, 2)
  })

  it('returns the authenticated user from the database', async () => {
    const createdAt = new Date('2026-01-01T00:00:00Z')
    const updatedAt = new Date('2026-01-02T00:00:00Z')
    queryResults.push([
      {
        id: 'user-1',
        groupId: 'group-1',
        name: 'Test User',
        email: 'test@example.com',
        role: 'student',
        status: 'active',
        two_factor: false,
        githubName: githubIdentity.login,
        githubUserId: BigInt(githubIdentity.id),
        createdAt,
        updatedAt,
        deletedAt: null,
      },
    ])

    const result = await service.me('user-1')

    assert.deepEqual(result, {
      ok: true,
      id: 'user-1',
      groupId: 'group-1',
      name: 'Test User',
      email: 'test@example.com',
      role: 'student',
      status: 'active',
      twoFactor: false,
      githubName: githubIdentity.login,
      githubConnected: true,
      githubAppEnabled: true,
      createdAt,
      updatedAt,
      deletedAt: undefined,
    })
  })

  it('returns a verified profile on login without exposing the GitHub ID', async () => {
    queryResults.push([
      {
        id: 'user-1',
        name: 'Test User',
        email: 'test@example.com',
        password: await hashPassword('secret'),
        role: 'student',
        status: 'active',
        two_factor: false,
        githubName: githubIdentity.login,
        githubUserId: BigInt(githubIdentity.id),
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ])

    const result = await service.login({ username: 'test@example.com', password: 'secret' })

    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.user?.githubName, githubIdentity.login)
      assert.equal(result.user?.githubConnected, true)
      assert.equal(Object.hasOwn(result.user ?? {}, 'githubUserId'), false)
    }
  })

  it('starts a GitHub link with random state, a matching PKCE challenge and a ten-minute TTL', async () => {
    queryResults.push([{ id: 'user-1' }], [{ id: 'user-1' }])

    const first = await service.startGithubLink(makePayload())
    const second = await service.startGithubLink(makePayload())
    assert.ok(first.ok && second.ok)
    assert.deepEqual(Object.keys(first).sort(), ['bootstrapUrl', 'ok', 'ticket'])
    assert.equal(tickets.get(createHash('sha256').update(first.ticket).digest('hex')), 'user-1')
    const result = await service.bootstrapGithubLink(first.ticket)
    const subsequentResult = await service.bootstrapGithubLink(second.ticket)
    assert.equal((await service.bootstrapGithubLink(first.ticket)).ok, false)

    assert.equal(result.ok, true)
    assert.equal(subsequentResult.ok, true)
    if (!result.ok || !subsequentResult.ok) return
    const url = new URL(result.authorizationUrl)
    const state = url.searchParams.get('state')
    assert.match(state ?? '', /^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(state, new URL(subsequentResult.authorizationUrl).searchParams.get('state'))

    const [[cachedState, payload, ttl], [, subsequentPayload]] = cacheSetGithubLink.mock.calls
    const stateDigest = createHash('sha256')
      .update(state ?? '')
      .digest('hex')
    const intentDigest = createHash('sha256').update(result.linkIntent).digest('hex')
    assert.equal(result.stateDigest, stateDigest)
    assert.equal(cachedState, `${stateDigest}:${intentDigest}`)
    assert.ok(!JSON.stringify(cacheSetGithubLink.mock.calls).includes(state ?? ''))
    assert.match(result.linkIntent, /^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(result.linkIntent, subsequentResult.linkIntent)
    assert.notEqual(result.linkIntent, state)
    assert.ok(!JSON.stringify(cacheSetGithubLink.mock.calls).includes(result.linkIntent))
    assert.equal(ttl, 600_000)
    assert.equal(payload.userId, 'user-1')
    assert.deepEqual(Object.keys(payload).sort(), ['codeVerifier', 'userId'])
    assert.match(payload.codeVerifier, /^[A-Za-z0-9_-]{43}$/)
    assert.notEqual(payload.codeVerifier, subsequentPayload.codeVerifier)
    assert.equal(
      url.searchParams.get('code_challenge'),
      createHash('sha256').update(payload.codeVerifier).digest('base64url'),
    )
    assert.equal(url.searchParams.has('code_verifier'), false)
  })

  it('rejects new tickets when the GitHub App is disabled', async () => {
    env.GITHUB_APP_ENABLED = false
    assert.equal((await service.startGithubLink(makePayload())).ok, false)
    assert.equal(tickets.size, 0)
  })

  it('allows only students to start or unlink a GitHub connection', async () => {
    const teacher = makePayload({ role: 'teacher' })

    assert.deepEqual(await service.startGithubLink(teacher), {
      ok: false,
      errKey: ErrKeys.forbidden,
    })
    assert.deepEqual(await service.unlinkGithub(teacher), { ok: false, errKey: ErrKeys.forbidden })
    assert.equal(cacheSetGithubLink.mock.calls.length, 0)
    assert.equal(updateValues.mock.calls.length, 0)
  })

  it('rechecks that the requester is an active student before starting', async () => {
    queryResults.push([])

    assert.deepEqual(await service.startGithubLink(makePayload()), {
      ok: false,
      errKey: ErrKeys.forbidden,
    })
    assert.equal(cacheSetGithubLink.mock.calls.length, 0)
  })

  it('fails link start when the cache did not store the state', async () => {
    queryResults.push([{ id: 'user-1' }])
    cacheSetGithubLink.mockResolvedValue(false)
    const result = await service.startGithubLink(makePayload())
    assert.ok(result.ok)
    assert.deepEqual(await service.bootstrapGithubLink(result.ticket), {
      ok: false,
      errKey: ErrKeys.internalServerError,
    })
  })

  it('consumes the state before exchanging the code and writes only the verified GitHub identity', async () => {
    cacheConsumeGithubLink.mockResolvedValueOnce(githubLinkState)
    queryResults.push([{ id: 'user-1' }])

    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'connected', intentConsumed: true },
    )
    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'failed', intentConsumed: false },
    )
    assert.deepEqual(cacheConsumeGithubLink.mock.calls, [[githubLinkScope], [githubLinkScope]])
    assert.deepEqual(exchangeUserAuthorization.mock.calls, [
      [{ code: 'oauth-code', codeVerifier: 'code-verifier' }],
    ])
    assert.ok(
      cacheConsumeGithubLink.mock.invocationCallOrder[0] <
        exchangeUserAuthorization.mock.invocationCallOrder[0],
    )
    assert.equal(updateValues.mock.calls.length, 1)
    const [[{ githubLinkedAt, ...identityColumns }]] = updateValues.mock.calls
    assert.ok(githubLinkedAt instanceof Date)
    assert.deepEqual(identityColumns, {
      githubUserId: BigInt(githubIdentity.id),
      githubName: githubIdentity.login,
    })
    assert.deepEqual(queryCondition.mock.calls[0][0].params, ['user-1', 'student', 'active'])
  })

  it('preserves the initiating browser’s pending state when another browser opens its authorization URL', async () => {
    const pending = new Map([[githubLinkScope, githubLinkState]])
    cacheConsumeGithubLink.mockImplementation(async (scope: string) => {
      const result = pending.get(scope)
      pending.delete(scope)
      return result
    })
    queryResults.push([{ id: 'user-1' }])
    const query = { state: githubState, code: 'oauth-code' }

    assert.deepEqual(await service.completeGithubLink(query, undefined), {
      status: 'failed',
      intentConsumed: false,
    })
    assert.equal(cacheConsumeGithubLink.mock.calls.length, 0)
    assert.deepEqual(
      await service.completeGithubLink(query, randomBytes(32).toString('base64url')),
      { status: 'failed', intentConsumed: false },
    )
    assert.equal(exchangeUserAuthorization.mock.calls.length, 0)
    assert.equal(updateValues.mock.calls.length, 0)
    assert.deepEqual(await service.completeGithubLink(query, linkIntent), {
      status: 'connected',
      intentConsumed: true,
    })
    assert.equal(exchangeUserAuthorization.mock.calls.length, 1)
  })

  it('reports a GitHub connection already claimed by a different user as a conflict', async () => {
    cacheConsumeGithubLink.mockResolvedValue(githubLinkState)
    const violation = Object.assign(new Error('duplicate GitHub identity'), { code: '23505' })
    queryResults.push(new DrizzleQueryError('update User', [], violation))

    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'conflict', intentConsumed: true },
    )
  })

  it('reports a failure when the student became ineligible before the callback', async () => {
    cacheConsumeGithubLink.mockResolvedValue(githubLinkState)
    queryResults.push([])

    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'failed', intentConsumed: true },
    )
  })

  it('fails safely when state is missing, malformed or expired', async () => {
    for (const state of [undefined, [githubState, githubState], githubState]) {
      assert.deepEqual(
        await service.completeGithubLink({ state, code: 'oauth-code' }, linkIntent),
        { status: 'failed', intentConsumed: false },
      )
    }

    assert.deepEqual(cacheConsumeGithubLink.mock.calls, [[githubLinkScope]])
    assert.equal(exchangeUserAuthorization.mock.calls.length, 0)
  })

  it('consumes a cancelled authorization without exchanging a code', async () => {
    cacheConsumeGithubLink.mockResolvedValueOnce(githubLinkState)

    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, error: 'access_denied' }, linkIntent),
      { status: 'cancelled', intentConsumed: true },
    )
    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'failed', intentConsumed: false },
    )
    assert.equal(exchangeUserAuthorization.mock.calls.length, 0)
  })

  it('returns a generic failure for a GitHub error after consuming the state', async () => {
    cacheConsumeGithubLink.mockResolvedValueOnce(githubLinkState)
    exchangeUserAuthorization.mockRejectedValue(new Error('provider details'))

    assert.deepEqual(
      await service.completeGithubLink({ state: githubState, code: 'oauth-code' }, linkIntent),
      { status: 'failed', intentConsumed: true },
    )
    assert.equal(updateValues.mock.calls.length, 0)
  })

  it('unlinks only the authenticated student’s verified connection and preserves the public login', async () => {
    queryResults.push([{ id: 'user-1' }])

    assert.deepEqual(await service.unlinkGithub(makePayload()), { ok: true })
    assert.deepEqual(updateValues.mock.calls, [[{ githubUserId: null, githubLinkedAt: null }]])
    assert.deepEqual(queryCondition.mock.calls[0][0].params, ['user-1', 'student', 'active'])
  })

  it('rejects login for an inactive user', async () => {
    queryResults.push([
      {
        id: 'user-1',
        name: 'Test User',
        email: 'test@example.com',
        password: 'hashed-password',
        role: 'student',
        status: 'inactive',
        two_factor: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ])

    const result = await service.login({
      username: 'test@example.com',
      password: 'secret',
    })

    assert.deepEqual(result, { ok: false, errKey: 'invalidCredentialsErrKey' })
  })

  it('rejects login with a wrong password using the same error as an unknown email', async () => {
    queryResults.push([
      {
        id: 'user-1',
        name: 'Test User',
        email: 'test@example.com',
        password: 'hashed-password',
        role: 'student',
        status: 'active',
        two_factor: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
      },
    ])

    const result = await service.login({
      username: 'test@example.com',
      password: 'wrong-password',
    })

    assert.deepEqual(result, { ok: false, errKey: 'invalidCredentialsErrKey' })
  })

  it('rejects login for an unknown email', async () => {
    queryResults.push([])

    const result = await service.login({
      username: 'nobody@example.com',
      password: 'secret',
    })

    assert.deepEqual(result, { ok: false, errKey: 'invalidCredentialsErrKey' })
  })
})
