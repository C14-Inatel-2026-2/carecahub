import { projects, repositories } from '@db'
import { Injectable } from '@nestjs/common'
import { and, count, desc, eq, exists, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { githubWebhookDeliveries } from '@/drizzle/schema'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { GitHubService } from '@/providers/github/github.service'
import { installationStates } from '@/providers/github/github-app.types'
import { ErrKeys } from '@/types'
import { PendingGitHubRepositoryDto } from './dto/get-github-integration.dto'
import type {
  GitHubIntegrationOutput,
  GitHubRepositorySyncOutput,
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
    const [[integrated], pendingRepositories, [lastWebhook], installationState] = await Promise.all(
      [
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
        this.getInstallationState(),
      ],
    )

    return {
      ok: true,
      installationConfigured: env.GITHUB_APP_ENABLED,
      installationOperational: this.isInstallationOperational(installationState),
      installationState,
      lastWebhookAt: lastWebhook?.receivedAt ?? null,
      integratedCount: integrated?.count ?? 0,
      pendingRepositories: pendingRepositories.map(PendingGitHubRepositoryDto.toDto),
    }
  }

  async syncRepositories(): GitHubRepositorySyncOutput {
    if (!this.isInstallationOperational(await this.getInstallationState())) {
      return { ok: false, errKey: ErrKeys.resourceInUse }
    }

    const db = this.database.db
    const activeRepository = this.activeRepository()
    // xmin changes with each PostgreSQL row version, even when updatedAt is identical.
    const rowRevision = sql<string>`xmin::text`
    const rows = await db
      .select({ id: repositories.id, url: repositories.url, revision: rowRevision })
      .from(repositories)
      .where(activeRepository)
      .orderBy(repositories.url)
    const results: GitHubRepositorySyncResult[] = []

    for (const { id: repositoryId, url, revision } of rows) {
      const displayUrl = PendingGitHubRepositoryDto.toDto({ id: repositoryId, url }).url
      try {
        const installed = await this.gitHubService.getInstalledRepositoryStrict(url)
        const [updated] = await db
          .update(repositories)
          .set({
            githubRepositoryId: installed ? BigInt(installed.id) : null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(repositories.id, repositoryId),
              eq(repositories.url, url),
              eq(rowRevision, revision),
              activeRepository,
            ),
          )
          .returning({ id: repositories.id })
        const status = updated ? (installed ? 'integrated' : 'outsideInstallation') : 'error'
        results.push({ repositoryId, url: displayUrl, status })
      } catch {
        results.push({ repositoryId, url: displayUrl, status: 'error' })
      }
    }

    return { ok: true, data: results }
  }

  private async getInstallationState() {
    const installationId = env.GITHUB_APP_ENABLED && env.GITHUB_APP_INSTALLATION_ID
    if (!installationId) return 'unknown' as const

    const [transition] = await this.database.db
      .select({ action: githubWebhookDeliveries.action })
      .from(githubWebhookDeliveries)
      .where(
        and(
          eq(githubWebhookDeliveries.installationId, BigInt(installationId)),
          eq(githubWebhookDeliveries.eventName, 'installation'),
          inArray(githubWebhookDeliveries.action, Object.keys(installationStates)),
        ),
      )
      .orderBy(
        // For one installation ID creation happens first and deletion is final.
        desc(sql`${githubWebhookDeliveries.action} = 'deleted'`),
        sql`${githubWebhookDeliveries.action} = 'created'`,
        desc(
          sql`coalesce(${githubWebhookDeliveries.installationUpdatedAt}, ${githubWebhookDeliveries.receivedAt})`,
        ),
        desc(githubWebhookDeliveries.receivedAt),
        desc(githubWebhookDeliveries.id),
      )
      .limit(1)

    return installationStates[transition?.action as keyof typeof installationStates] ?? 'unknown'
  }

  private isInstallationOperational(state: string) {
    return env.GITHUB_APP_ENABLED && (state === 'active' || state === 'restored')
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
