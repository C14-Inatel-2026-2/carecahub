import { repositories } from '@db'
import { Logger } from '@nestjs/common'
import { eq } from 'drizzle-orm'
import { Pool } from 'pg'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DrizzleService } from './drizzle.service'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('DrizzleService', () => {
  it('binds native bigint IDs without logging query parameters', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test')
    const query = vi.spyOn(Pool.prototype, 'query').mockImplementation(async () => ({ rows: [] }))
    const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => {})
    const database = new DrizzleService()
    const repositoryId = '27c9bb38-9d0e-4091-a0f5-440abb065cac'

    try {
      await database.db
        .update(repositories)
        .set({ githubRepositoryId: 9007199254740999n })
        .where(eq(repositories.id, repositoryId))

      const sql = 'update "Repository" set "github_repository_id" = $1 where "Repository"."id" = $2'
      expect(query).toHaveBeenCalledWith(expect.objectContaining({ text: sql }), [
        9007199254740999n,
        repositoryId,
      ])
      expect(debug).toHaveBeenCalledWith(sql)
    } finally {
      await database.onModuleDestroy()
    }
  })
})
