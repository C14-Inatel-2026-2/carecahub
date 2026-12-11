import { ApiProperty } from '@nestjs/swagger'
import { installationStates } from '@/providers/github/github-app.types'

export class PendingGitHubRepositoryDto {
  @ApiProperty()
  id: string

  @ApiProperty({ type: String, nullable: true })
  url: string | null

  static toDto(repository: { id: string; url: string }): PendingGitHubRepositoryDto {
    const url = URL.parse(repository.url)
    const isGitHubRepository =
      url?.protocol === 'https:' &&
      (url.hostname === 'github.com' || url.hostname === 'www.github.com') &&
      !url.port &&
      /^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname)
    return {
      id: repository.id,
      url: isGitHubRepository ? `${url.origin}${url.pathname}` : null,
    }
  }
}

export type GitHubInstallationState =
  | (typeof installationStates)[keyof typeof installationStates]
  | 'unknown'

export class GetGitHubIntegrationDto {
  @ApiProperty()
  installationConfigured: boolean

  @ApiProperty()
  installationOperational: boolean

  @ApiProperty({ enum: [...Object.values(installationStates), 'unknown'] })
  installationState: GitHubInstallationState

  @ApiProperty({ type: Date, nullable: true })
  lastWebhookAt: Date | null

  @ApiProperty()
  integratedCount: number

  @ApiProperty({ type: [PendingGitHubRepositoryDto] })
  pendingRepositories: PendingGitHubRepositoryDto[]
}
