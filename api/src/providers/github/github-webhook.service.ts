import { createHmac, timingSafeEqual } from 'node:crypto'
import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import { and, eq, isNull } from 'drizzle-orm'
import { githubWebhookDeliveries, projects, repositories } from '@/drizzle/schema'
import { env } from '@/providers/config/env'
import { DrizzleService } from '@/providers/database/drizzle.service'
import { preserveGitHubId } from './github-app.service'

export interface GitHubWebhookInput {
  rawBody: Buffer | undefined
  signature: string | readonly string[] | undefined
  eventName: string | readonly string[] | undefined
  deliveryId: string | readonly string[] | undefined
}

export type GitHubWebhookOutcome = 'ignored'

function readGitHubId(value: unknown): bigint | null {
  if (!value || typeof value !== 'object' || !('id' in value)) return null
  const { id } = value
  if (typeof id !== 'string' || !/^[1-9]\d{0,18}$/.test(id)) return null
  const parsed = BigInt(id)
  return parsed <= 9223372036854775807n ? parsed : null
}

@Injectable()
export class GitHubWebhookService {
  private readonly logger = new Logger(GitHubWebhookService.name)

  constructor(private readonly database: DrizzleService) {}

  async receive({
    rawBody,
    signature,
    eventName,
    deliveryId,
  }: GitHubWebhookInput): Promise<{ duplicate: boolean; outcome: GitHubWebhookOutcome }> {
    if (
      typeof eventName !== 'string' ||
      !/^[a-z][a-z0-9_]{0,63}$/.test(eventName) ||
      typeof deliveryId !== 'string' ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(deliveryId) ||
      !Buffer.isBuffer(rawBody)
    ) {
      throw new BadRequestException('Invalid GitHub webhook envelope')
    }

    this.verifySignature(rawBody, signature)

    const payload = this.parsePayload(rawBody)
    const action =
      typeof payload.action === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(payload.action)
        ? payload.action
        : null
    const installationId = readGitHubId(payload.installation)
    const githubRepositoryId = readGitHubId(payload.repository)
    const shouldDispatch =
      installationId !== null &&
      installationId.toString() === env.GITHUB_APP_INSTALLATION_ID &&
      (await this.isTrackedEvent(eventName, githubRepositoryId))

    const outcome = 'ignored'
    const [delivery] = await this.database.db
      .insert(githubWebhookDeliveries)
      .values({
        deliveryId,
        eventName,
        action,
        githubRepositoryId,
        processedAt: new Date(),
        outcome,
      })
      .onConflictDoNothing({ target: githubWebhookDeliveries.deliveryId })
      .returning({ deliveryId: githubWebhookDeliveries.deliveryId })

    if (!delivery) return { duplicate: true, outcome }
    if (shouldDispatch) this.dispatch(eventName)
    return { duplicate: false, outcome }
  }

  private verifySignature(rawBody: Buffer, signature: GitHubWebhookInput['signature']): void {
    const secret = env.GITHUB_APP_WEBHOOK_SECRET
    if (!secret || typeof signature !== 'string' || !/^sha256=[a-fA-F0-9]{64}$/.test(signature)) {
      throw new UnauthorizedException('Invalid GitHub webhook signature')
    }

    const received = Buffer.from(signature.slice('sha256='.length), 'hex')
    const expected = createHmac('sha256', secret).update(rawBody).digest()
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new UnauthorizedException('Invalid GitHub webhook signature')
    }
  }

  private parsePayload(rawBody: Buffer): Record<string, unknown> {
    let payload: unknown
    try {
      payload = JSON.parse(rawBody.toString('utf8'), preserveGitHubId)
    } catch {
      throw new BadRequestException('Invalid GitHub webhook payload')
    }

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException('Invalid GitHub webhook payload')
    }
    return payload as Record<string, unknown>
  }

  private async isTrackedEvent(eventName: string, githubRepositoryId: bigint | null) {
    if (eventName === 'installation' || eventName === 'installation_repositories') return true
    if ((eventName !== 'push' && eventName !== 'pull_request') || githubRepositoryId === null) {
      return false
    }

    const [repository] = await this.database.db
      .select({ id: repositories.id })
      .from(repositories)
      .innerJoin(projects, eq(repositories.projectId, projects.id))
      .where(
        and(
          eq(repositories.githubRepositoryId, githubRepositoryId),
          isNull(repositories.deletedAt),
          isNull(projects.deletedAt),
        ),
      )
      .limit(1)
    return Boolean(repository)
  }

  private dispatch(eventName: string): void {
    switch (eventName) {
      case 'installation':
        this.handleInstallation()
        break
      case 'installation_repositories':
        this.handleInstallationRepositories()
        break
      case 'push':
        this.handlePush()
        break
      case 'pull_request':
        this.handlePullRequest()
        break
    }
  }

  private handleInstallation(): void {
    this.logger.debug('Received GitHub installation webhook')
  }

  private handleInstallationRepositories(): void {
    this.logger.debug('Received GitHub installation_repositories webhook')
  }

  private handlePush(): void {
    this.logger.debug('Received GitHub push webhook')
  }

  private handlePullRequest(): void {
    this.logger.debug('Received GitHub pull_request webhook')
  }
}
