import assert from 'node:assert/strict'
import KeyvRedis, { createKeyv } from '@keyv/redis'
import { Cacheable } from 'cacheable'
import { it, vi } from 'vitest'
import { env } from '@/providers/config/env'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { CacheService } from './cache.service'

it('atomically consumes a GitHub state once across cache instances without logging it', async () => {
  const entries = new Map<string, string>()
  const set = vi.fn(async (key: string, payload: string) => {
    entries.set(key, payload)
    return 'OK'
  })
  const getDel = vi.fn(async (key: string) => {
    const payload = entries.get(key)
    entries.delete(key)
    return payload ?? null
  })
  const log = vi.fn()
  const loggerFactory = { create: () => ({ log }) } as unknown as LoggerFactory
  const createCache = () => {
    const secondary = createKeyv('redis://localhost:6379')
    vi.spyOn(secondary.store as KeyvRedis<unknown>, 'getClient').mockResolvedValue({
      set,
      getDel,
    } as unknown as Awaited<ReturnType<KeyvRedis<unknown>['getClient']>>)
    return new CacheService(new Cacheable({ secondary }), loggerFactory)
  }
  const firstInstance = createCache()
  const secondInstance = createCache()
  const scope = `${'a'.repeat(64)}:${'b'.repeat(64)}`
  const payload = {
    userId: 'student-id',
    codeVerifier: 'private-verifier',
  }
  const key = `${env.ENV_SCOPE}:githubLink:${scope}`

  assert.equal(await firstInstance.setGithubLink(scope, payload, 600_000), true)
  assert.deepEqual(set.mock.calls, [[key, JSON.stringify(payload), { PX: 600_000 }]])

  const results = await Promise.all([
    firstInstance.consumeGithubLink(scope),
    secondInstance.consumeGithubLink(scope),
  ])

  assert.equal(results.filter((result) => result !== undefined).length, 1)
  assert.deepEqual(
    results.find((result) => result !== undefined),
    payload,
  )
  assert.deepEqual(getDel.mock.calls, [[key], [key]])
  const ticketDigest = 'c'.repeat(64)
  const ticketKey = `${env.ENV_SCOPE}:githubLink:ticket:${ticketDigest}`
  await firstInstance.setGithubLinkTicket(ticketDigest, 'student-id', 60_000)
  assert.deepEqual(set.mock.calls.at(-1), [ticketKey, 'student-id', { PX: 60_000 }])
  assert.deepEqual(
    await Promise.all([
      firstInstance.consumeGithubLinkTicket(ticketDigest),
      secondInstance.consumeGithubLinkTicket(ticketDigest),
    ]),
    ['student-id', null],
  )
  const logs = JSON.stringify(log.mock.calls)
  assert.ok(!logs.includes(ticketDigest))
  assert.ok(!logs.includes(scope))
  assert.ok(!logs.includes('private-verifier'))
})
