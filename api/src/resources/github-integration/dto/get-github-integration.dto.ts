import { ApiProperty } from '@nestjs/swagger'

class PendingGitHubRepositoryDto {
  @ApiProperty()
  id: string

  @ApiProperty()
  url: string
}

export class GetGitHubIntegrationDto {
  @ApiProperty()
  installationConfigured: boolean

  @ApiProperty({ type: Date, nullable: true })
  lastWebhookAt: Date | null

  @ApiProperty()
  integratedCount: number

  @ApiProperty({ type: [PendingGitHubRepositoryDto] })
  pendingRepositories: PendingGitHubRepositoryDto[]
}
