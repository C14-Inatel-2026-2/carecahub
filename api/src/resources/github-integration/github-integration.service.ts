import { projects, repositories } from '@db'
import { Injectable } from '@nestjs/common'
import { and, count, desc, eq, exists, isNotNull, isNull } from 'drizzle-orm'
import { githubWebhookDeliveries } from '@/drizzle/schema'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubService } from '@/providers/github/github.service'
import type {
  GitHubIntegrationOutput,
  GitHubRepositorySyncResult,
} from './github-integration.interface'

@Injectable()
export class GitHubIntegrationService {
  constructor(
    private readonly database: DrizzleService,
    private readonly gitHubService: GitHubService,
  ) {}

  async getStatus(): GitHubIntegrationOutput {
    const db = this.database.db
    const activeRepository = this.activeRepository()
    const [[integrated], pendingRepositories, [lastWebhook]] = await Promise.all([
      db
        .select({ count: count() })
        .from(repositories)
        .where(and(activeRepository, isNotNull(repositories.githubRepositoryId))),
      db
        .select({ id: repositories.id, url: repositories.url })
        .from(repositories)
        .where(and(activeRepository, isNull(repositories.githubRepositoryId)))
        .orderBy(repositories.url),
      db
        .select({ receivedAt: githubWebhookDeliveries.receivedAt })
        .from(githubWebhookDeliveries)
        .orderBy(desc(githubWebhookDeliveries.receivedAt))
        .limit(1),
    ])

    return {
      ok: true,
      installationConfigured: env.GITHUB_APP_ENABLED,
      lastWebhookAt: lastWebhook?.receivedAt ?? null,
      integratedCount: integrated?.count ?? 0,
      pendingRepositories,
    }
  }

  async syncRepositories(): Promise<GitHubRepositorySyncResult[]> {
    const db = this.database.db
    const activeRepository = this.activeRepository()
    const rows = await db
      .select({ id: repositories.id, url: repositories.url })
      .from(repositories)
      .where(activeRepository)
      .orderBy(repositories.url)
    const results: GitHubRepositorySyncResult[] = []

    for (const { id: repositoryId, url } of rows) {
      try {
        const installed = await this.gitHubService.getInstalledRepositoryStrict(url)
        const [updated] = await db
          .update(repositories)
          .set({
            githubRepositoryId: installed ? BigInt(installed.id) : null,
            updatedAt: new Date(),
          })
          .where(
            and(eq(repositories.id, repositoryId), eq(repositories.url, url), activeRepository),
          )
          .returning({ id: repositories.id })
        const status = updated ? (installed ? 'integrated' : 'outsideInstallation') : 'error'
        results.push({ repositoryId, status })
      } catch {
        results.push({ repositoryId, status: 'error' })
      }
    }

    return results
  }

  private activeRepository() {
    return and(
      isNull(repositories.deletedAt),
      exists(
        this.database.db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, repositories.projectId), isNull(projects.deletedAt))),
      ),
    )
  }
}
