import KeyvRedis from '@keyv/redis'
import { Inject, Injectable } from '@nestjs/common'
import { Cacheable } from 'cacheable'
import { env } from '@/providers/config/env'
import { CustomLogger } from '@/providers/logger/custom-logger.service'
import { LoggerFactory } from '@/providers/logger/logger-factory.service'
import { ONE_MINUTE_IN_MS } from '@/types'
import { CACHE_INSTANCE, CacheKey, CachePayloads } from './cache.types'

@Injectable()
export class CacheService {
  private readonly logger: CustomLogger

  constructor(
    @Inject(CACHE_INSTANCE) private readonly cache: Cacheable,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(CacheService.name)
  }

  private getScopedKey(key: CacheKey, scope?: string) {
    return scope ? `${env.ENV_SCOPE}:${key}:${scope}` : `${env.ENV_SCOPE}:${key}`
  }

  get<K extends CacheKey>({ key, scope }: { key: K; scope?: string }) {
    const builtKey = this.getScopedKey(key, scope)

    this.logger.log(`Trying to get cache key ${builtKey}`)
    return this.cache.get<CachePayloads[K]>(builtKey)
  }

  set<K extends CacheKey>({
    key,
    scope,
    value,
    ttl,
  }: {
    key: K
    scope?: string
    value: CachePayloads[K]
    ttl?: number
  }) {
    const builtKey = this.getScopedKey(key, scope)
    this.logger.log(`Setting cache key ${builtKey} with ttl ${ttl || ONE_MINUTE_IN_MS}`)

    return this.cache.set(builtKey, value, ttl || ONE_MINUTE_IN_MS)
  }

  delete({ key, scope }: { key: CacheKey; scope?: string }) {
    const builtKey = this.getScopedKey(key, scope)
    this.logger.log(`Deleting cache key ${builtKey}`)
    return this.cache.delete(builtKey)
  }

  async setGithubLinkTicket(digest: string, userId: string, ttl: number) {
    const client = await this.getGithubLinkClient()
    await client.set(this.getScopedKey(CacheKey.githubLink, `ticket:${digest}`), userId, {
      PX: ttl,
    })
  }

  async consumeGithubLinkTicket(digest: string) {
    const client = await this.getGithubLinkClient()
    return client.getDel(this.getScopedKey(CacheKey.githubLink, `ticket:${digest}`))
  }

  async setGithubLink(scope: string, value: CachePayloads[CacheKey.githubLink], ttl: number) {
    const client = await this.getGithubLinkClient()
    const key = this.getScopedKey(CacheKey.githubLink, scope)
    return (await client.set(key, JSON.stringify(value), { PX: ttl })) === 'OK'
  }

  async consumeGithubLink(scope: string): Promise<CachePayloads[CacheKey.githubLink] | undefined> {
    const client = await this.getGithubLinkClient()
    const key = this.getScopedKey(CacheKey.githubLink, scope)
    const value = await client.getDel(key)
    return value === null ? undefined : JSON.parse(value)
  }

  private async getGithubLinkClient() {
    // Use Redis directly so GETDEL consumes state once across all API instances.
    const store = this.cache.secondary?.store
    if (!(store instanceof KeyvRedis)) {
      throw new Error('GitHub linking requires the Redis cache')
    }
    return store.getClient()
  }

  reset() {
    this.logger.log('Resetting all cache')
    return this.cache.clear()
  }
}
